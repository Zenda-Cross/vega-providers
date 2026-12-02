import type { ProviderContext, Stream } from "../types";
import { throwProviderError } from "../providerErrors";
import { getPage } from "./request";

const STREAM_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  Referer: "https://missav.live/",
  Origin: "https://missav.live",
};

function encodeBase(c: number, a: number): string {
  const prefix = c >= a ? encodeBase(Math.floor(c / a), a) : "";
  const rem = c % a;
  const suffix =
    rem > 35 ? String.fromCharCode(rem + 29) : rem.toString(36);
  return prefix + suffix;
}

function unpackPacker(p: string, a: number, c: number, k: string[]): string {
  if (a < 2 || a > 62) return p;
  let index = c;
  while (index--) {
    if (k[index]) {
      const token = encodeBase(index, a);
      p = p.replace(new RegExp(`\\b${token}\\b`, "g"), k[index]);
    }
  }
  return p;
}

function extractStreamsFromHtml(html: string): Stream[] {
  const urls = new Map<string, { label: string; quality?: string }>();

  const packerRegex =
    /eval\(function\(p,a,c,k,e,d\)\{[\s\S]*?\}\('((?:\\.|[^'\\])*)',\s*(\d+),\s*(\d+),\s*'((?:\\.|[^'\\])*)'\.split\('\|'\)/g;

  let match: RegExpExecArray | null;
  while ((match = packerRegex.exec(html)) !== null) {
    const payload = match[1].replace(/\\'/g, "'").replace(/\\\\/g, "\\");
    const radix = parseInt(match[2], 10);
    const count = parseInt(match[3], 10);
    const dict = match[4].split("|");
    if (!Number.isFinite(radix) || !Number.isFinite(count)) continue;

    const unpacked = unpackPacker(payload, radix, count, dict);

    const masterMatch = unpacked.match(/source\s*=\s*['"](https?:\/\/[^'"]+\.m3u8[^'"]*)['"]/);
    if (masterMatch?.[1]) {
      urls.set(masterMatch[1], { label: "MissAV HLS (Auto)", quality: "auto" });
    }

    const variantRegex = /source(\d+)\s*=\s*['"](https?:\/\/[^'"]+\.m3u8[^'"]*)['"]/g;
    let varMatch: RegExpExecArray | null;
    while ((varMatch = variantRegex.exec(unpacked)) !== null) {
      const streamUrl = varMatch[2];
      if (!urls.has(streamUrl)) {
        const resMatch = streamUrl.match(/\/(\d+p)\//i);
        const quality = resMatch?.[1] || `${varMatch[1]}p`;
        urls.set(streamUrl, { label: `MissAV HLS (${quality})`, quality });
      }
    }

    const anyM3u8 = unpacked.match(/https?:\/\/[^\s'"]+\.m3u8[^\s'"]*/g) || [];
    for (const m3u8Url of anyM3u8) {
      if (!urls.has(m3u8Url)) {
        urls.set(m3u8Url, { label: "MissAV HLS" });
      }
    }
  }

  if (urls.size === 0) {
    const directMatches =
      html.match(/https?:\/\/[^\s"'<>]+\.m3u8[^\s"'<>]*/g) || [];
    for (const m3u8Url of directMatches) {
      if (!urls.has(m3u8Url)) {
        urls.set(m3u8Url, { label: "MissAV HLS" });
      }
    }
  }

  return [...urls.entries()].map(([streamUrl, info]) => ({
    server: info.label,
    link: streamUrl,
    type: "m3u8",
    ...(info.quality ? { quality: info.quality } : {}),
    headers: STREAM_HEADERS,
  }));
}

export async function getStream({
  link,
  signal,
  providerContext,
}: {
  link: string;
  type?: string;
  signal?: AbortSignal;
  providerContext: ProviderContext;
}): Promise<Stream[]> {
  try {
    const { data } = await getPage(link, providerContext, signal);
    return extractStreamsFromHtml(data || "");
  } catch (err) {
    throwProviderError("MissAV", "stream", err);
  }
}
