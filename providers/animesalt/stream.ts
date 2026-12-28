import { Stream, ProviderContext } from "../types";
import { attachHlsDownloadOptions } from "../hlsDownloadOptions";
import { abyssExtractor } from "../extractors/abbasy";
import { resolveFlixCloudMkv } from "../extractors/flixcloud";
import { megaPlayExtractor } from "../extractors/megaplay";
import { zypterExtractor } from "../extractors/zypter";
import {
  buildHtmlHeaders,
  buildJsonHeaders,
  decodeNextFlightText,
  extractJsonArrayAfter,
  getOrigin,
  getUserAgent,
  resolveAbsoluteUrl,
  resolveAnimeSaltBaseUrl,
} from "./shared";

const BASE64_CHARS =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

function decodeBase64(input: string): string {
  const clean = String(input || "")
    .replace(/-/g, "+")
    .replace(/_/g, "/")
    .replace(/=+$/, "")
    .replace(/[^A-Za-z0-9+/]/g, "");
  let buffer = 0;
  let bits = 0;
  const bytes: number[] = [];
  for (let i = 0; i < clean.length; i++) {
    const idx = BASE64_CHARS.indexOf(clean[i]);
    if (idx < 0) continue;
    buffer = (buffer << 6) | idx;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((buffer >> bits) & 0xff);
    }
  }
  let out = "";
  let i = 0;
  while (i < bytes.length) {
    const b0 = bytes[i++];
    if (b0 < 0x80) {
      out += String.fromCharCode(b0);
    } else if ((b0 & 0xe0) === 0xc0 && i < bytes.length) {
      const b1 = bytes[i++];
      out += String.fromCharCode(((b0 & 0x1f) << 6) | (b1 & 0x3f));
    } else if ((b0 & 0xf0) === 0xe0 && i + 1 < bytes.length) {
      const b1 = bytes[i++];
      const b2 = bytes[i++];
      out += String.fromCharCode(
        ((b0 & 0x0f) << 12) | ((b1 & 0x3f) << 6) | (b2 & 0x3f),
      );
    } else if ((b0 & 0xf8) === 0xf0 && i + 2 < bytes.length) {
      const b1 = bytes[i++];
      const b2 = bytes[i++];
      const b3 = bytes[i++];
      const cp =
        (((b0 & 0x07) << 18) |
          ((b1 & 0x3f) << 12) |
          ((b2 & 0x3f) << 6) |
          (b3 & 0x3f)) -
        0x10000;
      out += String.fromCharCode(0xd800 + (cp >> 10), 0xdc00 + (cp & 0x3ff));
    }
  }
  return out;
}

const ZYPTER_HOSTS = ["zephyrix.org", "zephyr", "ravok.buzz", "ravok"];
const ABYSS_MARKERS = [
  "abyssplayer",
  "abysssplayer",
  "dub-player",
  "/plyr/player.php",
];

const isZypterUrl = (u: string) => ZYPTER_HOSTS.some((h) => u.includes(h));
const isAbyssUrl = (u: string) => ABYSS_MARKERS.some((m) => u.includes(m));
const isPlyrWrapper = (u: string) => u.includes("player.php?data=");
const isMegaPlayUrl = (u: string) => /megaplay(?:-\d+)?\./i.test(u);

function extractDataParam(playerUrl: string): string | null {
  try {
    const u = new URL(playerUrl);
    const direct = u.searchParams.get("data");
    if (direct) return direct;
    const wrapped = u.searchParams.get("url");
    if (wrapped) {
      const inner = new URL(wrapped);
      const innerData = inner.searchParams.get("data");
      if (innerData) return innerData;
    }
  } catch {}
  const match = playerUrl.match(/[?&]data=([^&#]+)/);
  if (match?.[1]) {
    try {
      return decodeURIComponent(match[1]);
    } catch {
      return match[1];
    }
  }
  return null;
}

async function plyrWrapperExtractor(
  playerUrl: string,
  signal: AbortSignal,
  axios: any,
  cheerio: any,
  headers: any,
  providerContext: ProviderContext,
): Promise<Stream[]> {
  const options: { language: string; link: string }[] = [];

  try {
    const data = extractDataParam(playerUrl);
    if (data) {
      const decoded = decodeBase64(data);
      if (decoded) {
        const parsed = JSON.parse(decoded);
        if (Array.isArray(parsed)) {
          for (const item of parsed) {
            if (item && item.link) {
              options.push({
                language: String(item.language || "").trim(),
                link: String(item.link).trim(),
              });
            }
          }
        }
      }
    }
  } catch (e) {
    console.log("plyrWrapperExtractor: data decode failed", e);
  }

  if (options.length === 0) {
    try {
      const res = await axios.get(playerUrl, { headers, signal, timeout: 8000 });
      const $ = cheerio.load(res.data || "");

      $(".modal-option").each((_: any, el: any) => {
        const link = $(el).attr("data-link")?.trim();
        const language = $(el).attr("data-language")?.trim() || "";
        if (link) options.push({ language, link });
      });
    } catch (e) {
      console.log("plyrWrapperExtractor: HTML fetch failed", e);
    }
  }

  if (options.length === 0) return [];

  const results = await Promise.allSettled(
    options.map((opt) =>
      abyssExtractor(
        opt.link,
        signal,
        axios,
        cheerio,
        headers,
        providerContext,
      ).then((streams) =>
        streams.map((s) => ({
          ...s,
          server: opt.language ? `${opt.language} • ${s.server}` : s.server,
        })),
      ),
    ),
  );

  const merged: Stream[] = [];
  for (const r of results) {
    if (r.status === "fulfilled" && Array.isArray(r.value)) {
      merged.push(...r.value);
    }
  }

  const seen = new Set<string>();
  return merged.filter((s) => {
    if (!s.link || seen.has(s.link)) return false;
    seen.add(s.link);
    return true;
  });
}

function parseAnimeSaltTarget(
  url: string,
  defaultBaseUrl: string,
): { origin: string; animeId: string; episode: number } | null {
  const fullUrl = resolveAbsoluteUrl(url, defaultBaseUrl);
  const origin = getOrigin(fullUrl, defaultBaseUrl);
  const epMatch = fullUrl.match(/\/episode\/(\d+)x(\d+)/i);
  if (epMatch) {
    return {
      origin,
      animeId: epMatch[1],
      episode: parseInt(epMatch[2], 10) || 1,
    };
  }
  const movieMatch = fullUrl.match(/\/movies?\/(\d+)/i);
  if (movieMatch) {
    return {
      origin,
      animeId: movieMatch[1],
      episode: 1,
    };
  }
  return null;
}

function extractServersFromHtml(html: string): any[] {
  const flightText = decodeNextFlightText(html);
  if (!flightText) return [];
  for (const marker of ['"initialStreamServers":[', '"fallbackServers":[']) {
    const idx = flightText.indexOf(marker);
    if (idx < 0) continue;
    const arr = extractJsonArrayAfter(
      flightText,
      idx + marker.length - 1,
    );
    if (arr && arr.length > 0) return arr;
  }
  return [];
}

function formatServerLabel(serverObj: any, fallbackName: string): string {
  const baseName = String(serverObj?.server || fallbackName || "Stream").trim();
  const langs = Array.isArray(serverObj?.languages)
    ? serverObj.languages.filter((l: unknown) => typeof l === "string" && l.trim())
    : [];
  if (langs.length > 0) {
    return `${baseName} (${langs.join("/")})`;
  }
  const type = typeof serverObj?.type === "string" ? serverObj.type.trim() : "";
  if (type) {
    return `${baseName} (${type.toUpperCase()})`;
  }
  return baseName;
}

function formatFlixCloudAudioSuffix(types: Set<string>): string {
  const hasSub = types.has("sub");
  const hasDub = types.has("dub");
  if (hasSub && hasDub) return " (Dual Audio)";
  if (hasDub) return " (Dub)";
  if (hasSub) return " (Sub)";
  return "";
}

async function extractNextJsServers(
  url: string,
  target: { origin: string; animeId: string; episode: number },
  signal: AbortSignal,
  providerContext: ProviderContext,
): Promise<Stream[]> {
  const { axios, cheerio } = providerContext;
  const cleanHeaders = {
    "User-Agent": getUserAgent(providerContext),
    Accept: "*/*",
    Referer: `${target.origin}/`,
  };

  let servers: any[] = [];
  try {
    const apiRes = await axios.get(
      `${target.origin}/api/servers?id=${encodeURIComponent(target.animeId)}&ep=${encodeURIComponent(String(target.episode))}`,
      {
        headers: buildJsonHeaders(target.origin, providerContext),
        signal,
        timeout: 12000,
        validateStatus: () => true,
      },
    );
    if (apiRes?.status === 200 && Array.isArray(apiRes?.data?.servers)) {
      servers = apiRes.data.servers;
    }
  } catch {}

  if (servers.length === 0) {
    try {
      const pageRes = await axios.get(resolveAbsoluteUrl(url, target.origin), {
        headers: buildHtmlHeaders(target.origin, providerContext),
        signal,
        timeout: 12000,
        validateStatus: () => true,
      });
      if (pageRes?.status === 200 && typeof pageRes.data === "string") {
        servers = extractServersFromHtml(pageRes.data);
      }
    } catch {}
  }

  if (servers.length === 0) return [];

  const flixCloudTargets = new Map<string, Set<string>>();
  const otherTasks: Promise<Stream[]>[] = [];

  const queueNonFlixServer = (serverObj: any, candidateUrl: string) => {
    if (!candidateUrl) return;
    if (isZypterUrl(candidateUrl)) {
      otherTasks.push(
        zypterExtractor(
          candidateUrl,
          signal,
          axios,
          cheerio,
          cleanHeaders,
          providerContext,
        ).then((streams) =>
          streams.map((s) => ({
            ...s,
            server:
              s.server === "ZephyrFlick"
                ? formatServerLabel(serverObj, "Multi-Audio")
                : s.server,
          })),
        ),
      );
    } else if (isPlyrWrapper(candidateUrl)) {
      otherTasks.push(
        plyrWrapperExtractor(
          candidateUrl,
          signal,
          axios,
          cheerio,
          cleanHeaders,
          providerContext,
        ),
      );
    } else if (isMegaPlayUrl(candidateUrl)) {
      otherTasks.push(
        megaPlayExtractor(candidateUrl, {
          providerContext,
          signal,
          referer: `${target.origin}/`,
          serverName: formatServerLabel(serverObj, "MegaPlay"),
        }),
      );
    } else if (isAbyssUrl(candidateUrl)) {
      otherTasks.push(
        abyssExtractor(
          candidateUrl,
          signal,
          axios,
          cheerio,
          cleanHeaders,
          providerContext,
        ),
      );
    }
  };

  for (const s of servers) {
    const serverUrl = typeof s?.url === "string" ? s.url.trim() : "";
    const flixMatch = serverUrl.match(/flixcloud\.cc\/(?:e|d)\/([A-Za-z0-9_-]+)/i);
    if (flixMatch?.[1]) {
      const code = flixMatch[1];
      if (!flixCloudTargets.has(code)) flixCloudTargets.set(code, new Set());
      const audioType = typeof s?.type === "string" ? s.type.toLowerCase().trim() : "";
      if (audioType) flixCloudTargets.get(code)!.add(audioType);
      continue;
    }

    if (Array.isArray(s?.tracks) && s.tracks.length > 0) {
      for (const track of s.tracks) {
        const trackUrl = typeof track?.link === "string" ? track.link.trim() : "";
        if (!trackUrl) continue;
        const lang = typeof track?.language === "string" ? track.language.trim() : "";
        queueNonFlixServer(
          { ...s, server: lang ? `${s.server || "Stream"} (${lang})` : s.server },
          trackUrl,
        );
      }
      continue;
    }

    queueNonFlixServer(s, serverUrl);
  }

  for (const [fileCode, types] of flixCloudTargets.entries()) {
    otherTasks.push(
      resolveFlixCloudMkv(fileCode, { providerContext, signal }).then((mkv) => [
        {
          server: `FlixCloud MKV${mkv.sizeHuman ? ` (${mkv.sizeHuman})` : ""}${formatFlixCloudAudioSuffix(types)}`,
          link: mkv.url,
          type: "mkv",
          ...(mkv.quality ? { quality: mkv.quality } : {}),
          ...(mkv.sizeHuman ? { tag: mkv.sizeHuman } : {}),
        },
      ]),
    );
  }

  const settled = await Promise.allSettled(otherTasks);
  const merged: Stream[] = [];
  const seenLinks = new Set<string>();
  for (const result of settled) {
    if (result.status !== "fulfilled" || !Array.isArray(result.value)) continue;
    for (const stream of result.value) {
      if (!stream?.link || seenLinks.has(stream.link)) continue;
      seenLinks.add(stream.link);
      merged.push(stream);
    }
  }

  return merged;
}

const getEpisodeStreams = async function ({
  url,
  providerContext,
}: {
  url: string;
  providerContext: ProviderContext;
}): Promise<Stream[]> {
  const { axios, cheerio, commonHeaders: headers } = providerContext;

  try {
    const res = await axios.get(url, { headers, timeout: 8000 });
    const $ = cheerio.load(res.data);

    const iframeUrls: string[] = [];
    const pick = (sel: string) => {
      $(sel).each((_: any, el: any) => {
        const src = $(el).attr("data-src") || $(el).attr("src") || "";
        if (src) {
          const abs = resolveAbsoluteUrl(src, url);
          if (!iframeUrls.includes(abs)) {
            iframeUrls.push(abs);
          }
        }
      });
    };

    pick(".video-box iframe");
    pick("#responsiveIframe");
    pick("section.video iframe");
    pick(".video-content iframe");
    pick("#options-0 iframe");
    pick("#options-1 iframe");
    pick(".video-player iframe");
    pick("#aa-options iframe");
    pick("aside.video-player iframe");

    if (iframeUrls.length === 0) {
      $("iframe").each((_: any, el: any) => {
        const src = $(el).attr("data-src") || $(el).attr("src") || "";
        if (
          src &&
          !/google|doubleclick|highrevenueformat|adservice|disqus|llvpn/i.test(src)
        ) {
          const abs = resolveAbsoluteUrl(src, url);
          if (!iframeUrls.includes(abs)) iframeUrls.push(abs);
        }
      });
    }

    if (!iframeUrls.length) return [];

    const signal = new AbortController().signal;
    const results = await Promise.allSettled(
      iframeUrls.map((u) => {
        if (isPlyrWrapper(u)) {
          return plyrWrapperExtractor(
            u,
            signal,
            axios,
            cheerio,
            headers,
            providerContext,
          );
        }
        if (isZypterUrl(u)) {
          return zypterExtractor(
            u,
            signal,
            axios,
            cheerio,
            headers,
            providerContext,
          );
        }
        return abyssExtractor(
          u,
          signal,
          axios,
          cheerio,
          headers,
          providerContext,
        );
      }),
    );

    const merged: Stream[] = [];
    for (const r of results) {
      if (r.status === "fulfilled" && Array.isArray(r.value)) {
        merged.push(...r.value);
      }
    }

    if (!merged.length) return [];

    return merged.map((s) => ({
      ...s,
      server: s.server === "ZephyrFlick" ? "HLS (Multi-Audio)" : s.server,
    }));
  } catch (err: any) {
    console.error("[episode] error:", err?.message || err);
    return [];
  }
};

export const getStream = async function ({
  link: url,
  signal,
  providerContext,
}: {
  link: string;
  type: string;
  signal?: AbortSignal;
  providerContext: ProviderContext;
}): Promise<Stream[]> {
  console.log("[getStream]", url);
  const { axios, cheerio, commonHeaders: headers } = providerContext;
  const activeSignal = signal || new AbortController().signal;

  const resolveRawStreams = async (): Promise<Stream[]> => {
    const defaultBaseUrl = await resolveAnimeSaltBaseUrl();
    const target = parseAnimeSaltTarget(url, defaultBaseUrl);
    if (target) {
      const nextStreams = await extractNextJsServers(
        url,
        target,
        activeSignal,
        providerContext,
      );
      if (nextStreams.length > 0) {
        return nextStreams;
      }
    }

    if (
      url.includes("/episode/") ||
      url.includes("/movies/") ||
      url.includes("/movie/")
    ) {
      return getEpisodeStreams({ url, providerContext });
    }

    if (isPlyrWrapper(url)) {
      return plyrWrapperExtractor(
        url,
        activeSignal,
        axios,
        cheerio,
        headers,
        providerContext,
      );
    }

    if (isZypterUrl(url)) {
      return zypterExtractor(
        url,
        activeSignal,
        axios,
        cheerio,
        headers,
        providerContext,
      );
    }

    if (isMegaPlayUrl(url)) {
      return megaPlayExtractor(url, {
        providerContext,
        signal: activeSignal,
        referer: `${defaultBaseUrl}/`,
      });
    }

    if (isAbyssUrl(url)) {
      return abyssExtractor(
        url,
        activeSignal,
        axios,
        cheerio,
        headers,
        providerContext,
      );
    }

    return zypterExtractor(
      url,
      activeSignal,
      axios,
      cheerio,
      headers,
      providerContext,
    );
  };

  const streams = await resolveRawStreams();
  return attachHlsDownloadOptions(streams, axios, activeSignal);
};
