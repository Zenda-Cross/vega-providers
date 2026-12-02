import type { ProviderContext, Stream } from "../types";
import { throwProviderError } from "../providerErrors";
import { BASE_URL, getWithRetry, REQUEST_HEADERS } from "./request";

const STREAM_HEADERS = {
  "User-Agent": REQUEST_HEADERS["User-Agent"],
  Referer: `${BASE_URL}/`,
  Origin: BASE_URL,
};

type MediaDef = {
  format?: string;
  videoUrl?: string;
  quality?: string | string[];
  height?: number;
};

function parseFlashvars(html: string): any {
  const match = html.match(/var\s+flashvars_\d+\s*=\s*(\{[\s\S]*?\});/);
  if (!match?.[1]) return null;
  try {
    return JSON.parse(match[1]);
  } catch {
    return null;
  }
}

function qualityLabel(def: MediaDef): string {
  if (typeof def.quality === "string" && def.quality) {
    return def.quality.endsWith("p") ? def.quality : `${def.quality}p`;
  }
  if (def.height) return `${def.height}p`;
  return "auto";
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
    const { axios } = providerContext;
    const { data } = await getWithRetry<string>(link, axios, signal);
    const flashvars = parseFlashvars(data || "");
    const defs: MediaDef[] = Array.isArray(flashvars?.mediaDefinitions)
      ? flashvars.mediaDefinitions
      : [];

    const streams: Stream[] = [];
    const seen = new Set<string>();

    const hlsDefs = defs
      .filter((d) => d.format === "hls" && typeof d.videoUrl === "string" && d.videoUrl)
      .sort((a, b) => (b.height || 0) - (a.height || 0));

    for (const def of hlsDefs) {
      const url = def.videoUrl!;
      if (seen.has(url)) continue;
      seen.add(url);
      const q = qualityLabel(def);
      streams.push({
        server: `Pornhub HLS (${q})`,
        link: url,
        type: "m3u8",
        quality: q,
        headers: STREAM_HEADERS,
      });
    }

    const mp4Endpoint = defs.find(
      (d) => d.format === "mp4" && typeof d.videoUrl === "string" && d.videoUrl.includes("get_media"),
    )?.videoUrl;

    if (mp4Endpoint) {
      try {
        const mp4Res = await getWithRetry<MediaDef[]>(mp4Endpoint, axios, signal, {
          Referer: link,
        });
        const mp4List = Array.isArray(mp4Res.data) ? mp4Res.data : [];
        mp4List.sort((a, b) => (b.height || 0) - (a.height || 0));
        for (const def of mp4List) {
          if (!def.videoUrl || seen.has(def.videoUrl)) continue;
          seen.add(def.videoUrl);
          const q = qualityLabel(def);
          streams.push({
            server: `Pornhub MP4 (${q})`,
            link: def.videoUrl,
            type: "mp4",
            quality: q,
            headers: STREAM_HEADERS,
          });
        }
      } catch {
        // HLS streams are already collected; ignore optional MP4 endpoint errors.
      }
    }

    return streams;
  } catch (err) {
    throwProviderError("Pornhub", "stream", err);
  }
}
