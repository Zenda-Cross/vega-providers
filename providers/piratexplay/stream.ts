import { ProviderContext, Stream, TextTracks } from "../types";
import { attachHlsDownloadOptions } from "../hlsDownloadOptions";

const BASE_URL = "https://piratexplay.cc";
const M3U8_REGEX = /https?:\/\/[^"'\s<>\\]+\.m3u8[^"'\s<>\\]*/gi;
const MP4_REGEX = /https?:\/\/[^"'\s<>\\]+\.mp4[^"'\s<>\\]*/gi;

interface EmbedTarget {
  url: string;
  label: string;
}

function normalizeUrl(url: string): string {
  const trimmed = url.trim().replace(/\\\//g, "/");
  if (!trimmed) return "";
  if (trimmed.startsWith("//")) return `https:${trimmed}`;
  if (trimmed.startsWith("/")) return `${BASE_URL}${trimmed}`;
  return trimmed;
}

function unwrapProxyUrl(url: string): string {
  if (!url.includes("/proxy/play.php")) return url;
  const match = url.match(/[?&]url=([^&]+)/i);
  if (!match) return url;
  try {
    return normalizeUrl(decodeURIComponent(match[1]));
  } catch {
    return url;
  }
}

function unpackDeanEdwards(packed: string): string {
  const match = packed.match(
    /eval\(function\(p,a,c,k,e,[dr]\)\{[\s\S]*?\}\('([\s\S]*?)',\s*(\d+),\s*(\d+),\s*'([\s\S]*?)'\.split\('\|'\)/,
  );
  if (!match) return "";

  const payload = match[1];
  const radix = parseInt(match[2], 10);
  const count = parseInt(match[3], 10);
  const symtab = match[4].split("|");

  const digits =
    "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";

  const encodeBase = (num: number, base: number): string => {
    if (num < base) {
      return num < 36 ? num.toString(36) : String.fromCharCode(num + 29);
    }
    const q = Math.floor(num / base);
    const r = num % base;
    return encodeBase(q, base) + (base <= 62 ? digits[r] : r.toString(36));
  };

  let decoded = payload;
  for (let c = count - 1; c >= 0; c--) {
    if (symtab[c]) {
      const token = encodeBase(c, radix);
      const tokenRegex = new RegExp(`\\b${token}\\b`, "g");
      decoded = decoded.replace(tokenRegex, symtab[c]);
    }
  }

  return decoded;
}

function decodeBase64(input: string): string {
  const chars =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/=";
  const clean = input.replace(/[^A-Za-z0-9+/=]/g, "");
  let output = "";
  let i = 0;

  while (i < clean.length) {
    const enc1 = chars.indexOf(clean.charAt(i++));
    const enc2 = chars.indexOf(clean.charAt(i++));
    const enc3 = chars.indexOf(clean.charAt(i++));
    const enc4 = chars.indexOf(clean.charAt(i++));

    const chr1 = (enc1 << 2) | (enc2 >> 4);
    const chr2 = ((enc2 & 15) << 4) | (enc3 >> 2);
    const chr3 = ((enc3 & 3) << 6) | enc4;

    output += String.fromCharCode(chr1);
    if (enc3 !== 64 && enc3 !== -1) output += String.fromCharCode(chr2);
    if (enc4 !== 64 && enc4 !== -1) output += String.fromCharCode(chr3);
  }

  return output;
}

function extractDirectStreams(
  text: string,
  server: string,
  referer: string,
): Stream[] {
  const results: Stream[] = [];
  const normalized = text.replace(/\\\//g, "/");

  const m3u8Matches = normalized.match(M3U8_REGEX) || [];
  for (const rawUrl of m3u8Matches) {
    results.push({
      server,
      link: rawUrl,
      type: "m3u8",
      headers: { Referer: referer },
    });
  }

  const mp4Matches = normalized.match(MP4_REGEX) || [];
  for (const rawUrl of mp4Matches) {
    if (
      rawUrl.includes("test-videos.co.uk") ||
      rawUrl.toLowerCase().includes("bigbuckbunny")
    ) {
      continue;
    }
    results.push({
      server,
      link: rawUrl,
      type: "mp4",
      headers: { Referer: referer },
    });
  }

  return results;
}

function getHostname(url: string): string {
  const match = url.match(/^https?:\/\/([^/]+)/i);
  return match ? match[1].toLowerCase() : "";
}

function getOrigin(url: string): string {
  const match = url.match(/^(https?:\/\/[^/]+)/i);
  return match ? `${match[1]}/` : `${BASE_URL}/`;
}

async function resolveRavok(
  url: string,
  label: string,
  providerContext: ProviderContext,
  signal?: AbortSignal,
): Promise<Stream[]> {
  const { axios, commonHeaders } = providerContext;
  const hashMatch = url.match(/\/video\/([a-zA-Z0-9]+)/i);
  if (!hashMatch) return [];

  const hash = hashMatch[1];
  const origin = getOrigin(url);
  const originHeader = origin.replace(/\/$/, "");
  const apiUrl = `${origin}player/index.php?data=${encodeURIComponent(hash)}&do=getVideo`;
  const body = `hash=${encodeURIComponent(hash)}&r=${encodeURIComponent(`${BASE_URL}/`)}`;

  const response = await axios.post(apiUrl, body, {
    headers: {
      ...commonHeaders,
      "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
      "X-Requested-With": "XMLHttpRequest",
      Referer: url,
      Origin: originHeader,
    },
    signal,
    timeout: 12000,
  });

  const data = response.data;
  const m3u8Url =
    typeof data === "object" && data !== null
      ? data.videoSource || data.securedLink || ""
      : "";
  if (!m3u8Url || typeof m3u8Url !== "string") return [];

  return [
    {
      server: "Ravok",
      link: m3u8Url,
      type: "m3u8",
      headers: { Referer: origin },
    },
  ];
}

async function resolveVidara(
  url: string,
  label: string,
  providerContext: ProviderContext,
  signal?: AbortSignal,
): Promise<Stream[]> {
  const { axios, commonHeaders } = providerContext;
  const codeMatch = url.match(/\/e\/([a-zA-Z0-9_-]+)/i);
  if (!codeMatch) return [];

  const filecode = codeMatch[1];
  const origin = "https://vidara.to";

  const response = await axios.post(
    `${origin}/api/stream`,
    { filecode, device: "desktop" },
    {
      headers: {
        ...commonHeaders,
        "Content-Type": "application/json",
        Referer: url,
        Origin: origin,
      },
      signal,
      timeout: 12000,
    },
  );

  const data = response.data;
  const streamingUrl =
    typeof data === "object" && data !== null ? data.streaming_url || "" : "";
  if (!streamingUrl || typeof streamingUrl !== "string") return [];

  const subtitles: TextTracks = [];
  if (Array.isArray(data?.subtitles)) {
    for (const sub of data.subtitles) {
      const filePath = typeof sub?.file_path === "string" ? sub.file_path : "";
      if (!filePath || !filePath.toLowerCase().includes(".vtt")) continue;
      const language =
        typeof sub?.language === "string" && sub.language.trim()
          ? sub.language.trim()
          : "en";
      subtitles.push({
        title: language,
        language,
        type: "text/vtt",
        uri: filePath,
      });
    }
  }

  return [
    {
      server: "Vidara",
      link: streamingUrl,
      type: "m3u8",
      headers: { Referer: `${origin}/` },
      ...(subtitles.length > 0 ? { subtitles } : {}),
    },
  ];
}

async function resolveStreamHG(
  url: string,
  serverName: string,
  providerContext: ProviderContext,
  signal?: AbortSignal,
): Promise<Stream[]> {
  const { axios, commonHeaders } = providerContext;
  const response = await axios.get(url, {
    headers: {
      ...commonHeaders,
      Referer: "https://pro.theneozen.com/",
    },
    signal,
    timeout: 12000,
  });

  const html = typeof response.data === "string" ? response.data : String(response.data);
  const origin = getOrigin(url);
  const unpacked = unpackDeanEdwards(html);
  const direct = extractDirectStreams(html, serverName, origin);
  if (direct.length > 0) return direct;
  if (unpacked) {
    return extractDirectStreams(unpacked, serverName, origin);
  }
  return [];
}

async function resolveStreamtape(
  url: string,
  serverName: string,
  providerContext: ProviderContext,
  signal?: AbortSignal,
): Promise<Stream[]> {
  const { axios, commonHeaders } = providerContext;
  const response = await axios.get(url, {
    headers: {
      ...commonHeaders,
      Referer: "https://pro.theneozen.com/",
    },
    signal,
    timeout: 12000,
  });

  const html = typeof response.data === "string" ? response.data : String(response.data);
  const match = html.match(
    /robotlink['"]\)\.innerHTML\s*=\s*['"]([^'"]+)['"]\s*\+\s*\(['"]([^'"]+)['"]\)\.substring\((\d+)\)(?:\.substring\((\d+)\))?/,
  );
  if (!match) return [];

  const part1 = match[1];
  let part2 = match[2].substring(parseInt(match[3], 10));
  if (match[4]) {
    part2 = part2.substring(parseInt(match[4], 10));
  }
  const rawLink = `${part1}${part2}`;
  const fullUrl = rawLink.startsWith("//")
    ? `https:${rawLink}`
    : rawLink.startsWith("http")
      ? rawLink
      : `https://${rawLink.replace(/^\/+/, "")}`;
  const mp4Url = fullUrl.includes("stream=1")
    ? fullUrl
    : `${fullUrl}${fullUrl.includes("?") ? "&" : "?"}stream=1`;

  return [
    {
      server: serverName,
      link: mp4Url,
      type: "mp4",
      headers: { Referer: getOrigin(url) },
    },
  ];
}

async function resolveFilesForever(
  url: string,
  label: string,
  providerContext: ProviderContext,
  signal?: AbortSignal,
): Promise<Stream[]> {
  const { axios, commonHeaders } = providerContext;
  const sidMatch = url.match(/\/embed\/([a-zA-Z0-9_-]+)/i);
  if (!sidMatch) return [];

  const sid = sidMatch[1];
  const baseLabel = label || "FilesForever";
  const origin = "https://pro.theneozen.com";
  const body = `sid=${encodeURIComponent(sid)}&UserFavSite=&currentDomain=%5B%5D`;

  const response = await axios.post(`${origin}/embedhelper2.php`, body, {
    headers: {
      ...commonHeaders,
      "Content-Type": "application/x-www-form-urlencoded",
      Referer: `${origin}/embed/${sid}`,
      Origin: origin,
    },
    signal,
    timeout: 12000,
  });

  const data = response.data;
  if (typeof data !== "object" || data === null || !data.mresult || !data.sources) {
    return [];
  }

  let mresult: Record<string, string>;
  try {
    mresult = JSON.parse(decodeBase64(String(data.mresult)));
  } catch {
    return [];
  }

  const tasks: Promise<Stream[]>[] = [];

  const smwh = data.sources.smwh;
  if (smwh?.siteUrl && mresult.smwh) {
    const embedUrl = `${smwh.siteUrl}${mresult.smwh}${smwh.embed_suffix || ""}`;
    tasks.push(resolveStreamHG(embedUrl, "StreamHG", providerContext, signal));
  }

  const strmtp = data.sources.strmtp;
  if (strmtp?.siteUrl && mresult.strmtp) {
    const embedUrl = `${strmtp.siteUrl}${mresult.strmtp}${strmtp.embed_suffix || ""}`;
    tasks.push(
      resolveStreamtape(embedUrl, "Streamtape", providerContext, signal),
    );
  }

  if (tasks.length === 0) return [];

  const settled = await Promise.allSettled(tasks);
  const streams: Stream[] = [];
  for (const res of settled) {
    if (res.status === "fulfilled") {
      streams.push(...res.value);
    }
  }
  return streams;
}

async function resolveVidmoly(
  url: string,
  label: string,
  providerContext: ProviderContext,
  signal?: AbortSignal,
): Promise<Stream[]> {
  const { axios, commonHeaders } = providerContext;
  const response = await axios.get(url, {
    headers: {
      ...commonHeaders,
      Referer: `${BASE_URL}/`,
    },
    signal,
    timeout: 12000,
  });

  const html = typeof response.data === "string" ? response.data : String(response.data);
  const serverName = "Vidmoly";
  const streams = extractDirectStreams(html, serverName, "https://vidmoly.net/");
  if (streams.length > 0) return streams;

  const unpacked = unpackDeanEdwards(html);
  if (unpacked) {
    return extractDirectStreams(unpacked, serverName, "https://vidmoly.net/");
  }

  return [];
}

async function resolveVoe(
  url: string,
  label: string,
  providerContext: ProviderContext,
  signal?: AbortSignal,
): Promise<Stream[]> {
  const { axios, commonHeaders } = providerContext;
  const response = await axios.get(url, {
    headers: {
      ...commonHeaders,
      Referer: `${BASE_URL}/`,
    },
    signal,
    timeout: 12000,
  });

  let html = typeof response.data === "string" ? response.data : String(response.data);
  const serverName = "VOE";
  const origin = getOrigin(url);

  const redirectMatch = html.match(/window\.location\.href\s*=\s*['"](https?:\/\/[^'"]+)['"]/i);
  if (redirectMatch) {
    const redirected = await axios.get(redirectMatch[1], {
      headers: {
        ...commonHeaders,
        Referer: origin,
      },
      signal,
      timeout: 12000,
    });
    html =
      typeof redirected.data === "string"
        ? redirected.data
        : String(redirected.data);
  }

  const direct = extractDirectStreams(html, serverName, origin);
  if (direct.length > 0) return direct;

  const hlsMatch = html.match(/['"]hls['"]\s*:\s*['"]([^'"]+)['"]/i);
  if (hlsMatch) {
    const candidate = hlsMatch[1];
    if (candidate.startsWith("http")) {
      return [
        {
          server: serverName,
          link: candidate,
          type: "m3u8",
          headers: { Referer: origin },
        },
      ];
    }
    try {
      const decoded = decodeBase64(candidate);
      if (decoded.startsWith("http")) {
        return [
          {
            server: serverName,
            link: decoded,
            type: "m3u8",
            headers: { Referer: origin },
          },
        ];
      }
    } catch {
      // ignore invalid base64
    }
  }

  const b64Regex = /['"]([A-Za-z0-9+/=]{40,})['"]/g;
  let match: RegExpExecArray | null;
  while ((match = b64Regex.exec(html)) !== null) {
    try {
      const decoded = decodeBase64(match[1]);
      if (decoded.includes(".m3u8")) {
        const extracted = extractDirectStreams(decoded, serverName, origin);
        if (extracted.length > 0) return extracted;
      }
    } catch {
      // continue scanning
    }
  }

  return [];
}

async function resolveStreamRuby(
  url: string,
  label: string,
  providerContext: ProviderContext,
  signal?: AbortSignal,
): Promise<Stream[]> {
  const { axios, commonHeaders } = providerContext;
  const response = await axios.get(url, {
    headers: {
      ...commonHeaders,
      Referer: `${BASE_URL}/`,
    },
    signal,
    timeout: 12000,
  });

  const html = typeof response.data === "string" ? response.data : String(response.data);
  const serverName = "StreamRuby";
  const origin = getOrigin(url);

  const direct = extractDirectStreams(html, serverName, origin);
  if (direct.length > 0) return direct;

  const unpacked = unpackDeanEdwards(html);
  if (unpacked) {
    return extractDirectStreams(unpacked, serverName, origin);
  }

  return [];
}

async function resolveGenericEmbed(
  url: string,
  label: string,
  providerContext: ProviderContext,
  signal?: AbortSignal,
): Promise<Stream[]> {
  const { axios, commonHeaders } = providerContext;
  const response = await axios.get(url, {
    headers: {
      ...commonHeaders,
      Referer: `${BASE_URL}/`,
    },
    signal,
    timeout: 12000,
  });

  const html = typeof response.data === "string" ? response.data : String(response.data);
  const host = getHostname(url) || "Server";
  const serverName = host;
  const origin = getOrigin(url);

  const direct = extractDirectStreams(html, serverName, origin);
  if (direct.length > 0) return direct;

  const unpacked = unpackDeanEdwards(html);
  if (unpacked) {
    return extractDirectStreams(unpacked, serverName, origin);
  }

  return [];
}

async function resolveEmbed(
  target: EmbedTarget,
  providerContext: ProviderContext,
  signal?: AbortSignal,
): Promise<Stream[]> {
  const resolvedUrl = unwrapProxyUrl(target.url);
  const host = getHostname(resolvedUrl);

  if (host.includes("ravok.buzz")) {
    return resolveRavok(resolvedUrl, target.label, providerContext, signal);
  }
  if (host.includes("vidara.to")) {
    return resolveVidara(resolvedUrl, target.label, providerContext, signal);
  }
  if (host.includes("filesforever.link") || host.includes("pro.theneozen.com")) {
    return resolveFilesForever(resolvedUrl, target.label, providerContext, signal);
  }
  if (host.includes("vidmoly.net") || host.includes("vidmoly.to")) {
    return resolveVidmoly(resolvedUrl, target.label, providerContext, signal);
  }
  if (host.includes("voe.sx")) {
    return resolveVoe(resolvedUrl, target.label, providerContext, signal);
  }
  if (host.includes("rubystm.com")) {
    return resolveStreamRuby(resolvedUrl, target.label, providerContext, signal);
  }

  return resolveGenericEmbed(resolvedUrl, target.label, providerContext, signal);
}

export const getStream = async function ({
  link,
  signal,
  providerContext,
}: {
  link: string;
  type: string;
  signal?: AbortSignal;
  providerContext: ProviderContext;
  isDownload?: boolean;
}): Promise<Stream[]> {
  const { axios, cheerio, commonHeaders } = providerContext;

  const response = await axios.get(link, {
    headers: {
      ...commonHeaders,
      Referer: `${BASE_URL}/`,
    },
    signal,
  });

  const $ = cheerio.load(response.data);

  const tabLabels = new Map<string, string>();
  $(".aa-tbs a, .aa-tbs li a").each((_, el) => {
    const anchor = $(el);
    const href = anchor.attr("href")?.trim() || "";
    const text = anchor.text().replace(/\s+/g, " ").trim();
    if (href.startsWith("#") && text) {
      tabLabels.set(href.slice(1), text);
    }
  });

  const targets: EmbedTarget[] = [];
  const seenEmbeds = new Set<string>();

  $("#aa-options .video iframe").each((_, el) => {
    const iframe = $(el);
    const rawUrl = iframe.attr("src")?.trim() || iframe.attr("data-src")?.trim() || "";
    if (!rawUrl) return;

    const embedUrl = unwrapProxyUrl(normalizeUrl(rawUrl));
    if (
      !embedUrl ||
      embedUrl.includes("youtube.com") ||
      embedUrl.includes("youtu.be") ||
      seenEmbeds.has(embedUrl)
    ) {
      return;
    }

    const parentId = iframe.closest(".video").attr("id") || "";
    const label = tabLabels.get(parentId) || "";

    seenEmbeds.add(embedUrl);
    targets.push({ url: embedUrl, label });
  });

  const settled = await Promise.allSettled(
    targets.map((target) => resolveEmbed(target, providerContext, signal)),
  );

  const streams: Stream[] = [];
  const seenStreamLinks = new Set<string>();

  for (const result of settled) {
    if (result.status !== "fulfilled") continue;
    for (const stream of result.value) {
      if (!stream.link || seenStreamLinks.has(stream.link)) continue;
      seenStreamLinks.add(stream.link);
      streams.push(stream);
    }
  }

  return attachHlsDownloadOptions(streams, providerContext.axios, signal);
};
