import { ProviderContext, Stream, TextTracks } from "../types";
import { throwProviderError } from "../providerErrors";
import { vidboltExtractor } from "../extractors/vidbolt";
import {
  PROVIDER_NAME,
  absoluteUrl,
  cleanUrl,
  normalizeText,
  resolveBaseUrl,
} from "./helper";

type StreamArgs = {
  link: string;
  type?: string;
  signal?: AbortSignal;
  providerContext: ProviderContext;
  isDownload?: boolean;
};

const PLAY_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

// Embed-mode referer: punkflix/proxy media only serve with a
// player.cinezo.live referer (verified: 403 without it).
function embedReferer(target: { kind: string; tmdbId: string; season?: number; episode?: number }): string {
  return target.kind === "tv"
    ? `https://player.cinezo.live/embed/tv/${target.tmdbId}/${target.season ?? 1}/${target.episode ?? 1}`
    : `https://player.cinezo.live/embed/movie/${target.tmdbId}`;
}

function uaOf(ctx: ProviderContext): string {
  return ctx.commonHeaders?.["User-Agent"] || PLAY_UA;
}

function extOf(url: string): string {
  try {
    const clean = url.split("?")[0];
    const m = clean.match(/\.(m3u8|mp4|mkv|webm|mov)$/i);
    return m ? m[1].toLowerCase() : "";
  } catch {
    return "";
  }
}

function parseTarget(link: string, baseUrl: string) {
  const abs = absoluteUrl(link, baseUrl);
  if (!abs) return null;
  const u = new URL(abs);
  const movieMatch = u.pathname.match(/\/(?:movie|watch\/movie)\/(\d+)/);
  const tvMatch =
    u.pathname.match(/\/(?:tv|watch\/tv)\/(\d+)/) ||
    u.pathname.match(/^\/tv\/(\d+)$/);
  const season = Number(u.searchParams.get("s") || u.searchParams.get("season") || NaN);
  const episode = Number(u.searchParams.get("e") || u.searchParams.get("episode") || NaN);

  if (movieMatch && !u.pathname.includes("/tv/")) {
    return { kind: "movie" as const, tmdbId: movieMatch[1] };
  }
  if (tvMatch) {
    return {
      kind: "tv" as const,
      tmdbId: tvMatch[1],
      season: Number.isFinite(season) && season > 0 ? season : 1,
      episode: Number.isFinite(episode) && episode > 0 ? episode : 1,
    };
  }
  return null;
}

function qualityFromResolution(resolution: unknown): string | undefined {
  const m = String(resolution || "").match(/x(\d{3,4})$/i);
  return m ? m[1] : undefined;
}

type HlsVariant = { link: string; quality?: string };

function parseHlsVariants(playlist: string, playlistUrl: string): HlsVariant[] {
  const lines = playlist.split(/\r?\n/);
  const variants: HlsVariant[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line.startsWith("#EXT-X-STREAM-INF:")) continue;
    const resMatch = line.match(/RESOLUTION=(\d+)x(\d+)/i);
    let uri = "";
    for (let j = i + 1; j < lines.length; j++) {
      const next = lines[j].trim();
      if (!next) continue;
      if (!next.startsWith("#")) uri = next;
      break;
    }
    if (!uri) continue;
    const link = absoluteUrl(uri, playlistUrl.split("/").slice(0, -1).join("/")) || uri;
    variants.push({
      link,
      ...(resMatch ? { quality: resMatch[2] } : {}),
    });
  }
  return variants;
}

async function expandHls(
  ctx: ProviderContext,
  stream: Stream,
  signal?: AbortSignal,
): Promise<Stream[]> {
  if (stream.type !== "m3u8") return [stream];
  try {
    const res = await ctx.axios.get(stream.link, {
      headers: { ...ctx.commonHeaders, ...(stream.headers || {}) },
      signal,
      timeout: 10000,
    });
    const playlist = String(res.data ?? "");
    if (!playlist.includes("#EXTM3U") || !playlist.includes("#EXT-X-STREAM-INF")) {
      return [stream];
    }
    const variants = parseHlsVariants(playlist, stream.link);
    if (!variants.length) return [stream];
    const master: Stream = {
      ...stream,
      ...(!stream.quality && variants.length === 1 && variants[0].quality
        ? { quality: variants[0].quality }
        : {}),
    };
    return [
      master,
      ...variants
        .filter((v) => v.link !== stream.link)
        .map((v) => ({
          ...stream,
          link: v.link,
          ...(v.quality ? { quality: v.quality } : {}),
        })),
    ];
  } catch {
    return [stream];
  }
}

type Target =
  | { kind: "movie"; tmdbId: string }
  | { kind: "tv"; tmdbId: string; season: number; episode: number };

function classifyStreamUrl(url: string): string {
  if (/\.mpd($|\?)/i.test(url)) return "mpd";
  if (/\.m3u8($|\?)/i.test(url) || url.includes("/hls") || url.includes("playlist")) return "m3u8";
  return extOf(url) || "mp4";
}

async function fetchProxySource(
  ctx: ProviderContext,
  target: Target,
  sourceId: string,
  label: string,
  signal?: AbortSignal,
): Promise<Stream | null> {
  const base =
    sourceId === "scarlet"
      ? "https://proxy.yenime.net"
      : sourceId === "zendaya"
        ? "https://proxy.yenime.net"
        : "https://proxy1.flikhub.net";
  const hevc = sourceId === "scarlet" ? "" : "&hevc=1";
  const url =
    target.kind === "movie"
      ? `${base}/movie?id=${target.tmdbId}&mode=json&sources=${sourceId}${hevc}`
      : `${base}/tv?id=${target.tmdbId}&season=${target.season}&episode=${target.episode}&mode=json&sources=${sourceId}${hevc}`;
  try {
    const res = await ctx.axios.get(url, {
      headers: {
        ...ctx.commonHeaders,
        "User-Agent": uaOf(ctx),
        Referer: embedReferer(target),
        Accept: "application/json, text/plain, */*",
      },
      signal,
      timeout: 20000,
    });
    const data: any = typeof res.data === "string" ? JSON.parse(res.data) : res.data;
    const link = cleanUrl(
      data?.source?.url ||
        data?.url ||
        data?.file ||
        data?.sources?.[0]?.file ||
        data?.sources?.[0]?.url ||
        "",
    );
    if (!link || !/^https?:\/\//i.test(link)) return null;
    return {
      server: label,
      link,
      type: classifyStreamUrl(link),
      headers: {
        Referer: embedReferer(target),
        Origin: "https://player.cinezo.live",
        "User-Agent": uaOf(ctx),
      },
    };
  } catch {
    return null;
  }
}

async function fetchAnneSource(
  ctx: ProviderContext,
  target: Target,
  signal?: AbortSignal,
): Promise<Stream | null> {
  const url =
    target.kind === "movie"
      ? `https://q.vidgold.vip/pk/movie/${target.tmdbId}/index.m3u8`
      : `https://q.vidgold.vip/pk/tv/${target.tmdbId}/${target.season}/${target.episode}/index.m3u8`;
  try {
    const res = await ctx.axios.get(url, {
      headers: { ...ctx.commonHeaders, "User-Agent": uaOf(ctx), Referer: embedReferer(target) },
      signal,
      timeout: 20000,
    });
    const text = String(res.data ?? "");
    if (!text.startsWith("#EXTM3U")) return null;
    const finalUrl =
      (res as any)?.request?.responseURL ||
      (res as any)?.request?.res?.responseUrl ||
      url;
    return {
      server: "Anne",
      link: cleanUrl(finalUrl),
      type: "m3u8",
      headers: {
        Referer: embedReferer(target),
        Origin: "https://player.cinezo.live",
        "User-Agent": uaOf(ctx),
      },
    };
  } catch {
    return null;
  }
}

async function fetchFlikhubSubtitles(
  ctx: ProviderContext,
  target: Target,
  signal?: AbortSignal,
): Promise<TextTracks> {
  const url =
    target.kind === "movie"
      ? `https://proxy1.flikhub.net/subtitles/movie/${target.tmdbId}`
      : `https://proxy1.flikhub.net/subtitles/tv/${target.tmdbId}`;
  try {
    const res = await ctx.axios.get(url, {
      headers: {
        ...ctx.commonHeaders,
        "User-Agent": uaOf(ctx),
        Referer: embedReferer(target),
        Accept: "application/json, text/plain, */*",
      },
      signal,
      timeout: 15000,
    });
    const data: any = typeof res.data === "string" ? JSON.parse(res.data) : res.data;
    const list = Array.isArray(data) ? data : data?.subtitles || [];
    return list
      .filter((s: any) => s?.file)
      .slice(0, 30)
      .map((s: any) => ({
        title: normalizeText(s.label || s.language || "Subtitles"),
        language: normalizeText(s.label || s.language || "eng"),
        type:
          normalizeText(s.type).toLowerCase() === "vtt"
            ? ("text/vtt" as const)
            : ("application/x-subrip" as const),
        uri: cleanUrl(s.file),
      }));
  } catch {
    return [];
  }
}

async function fetchVidboltStreams(
  ctx: ProviderContext,
  target: Target,
  signal?: AbortSignal,
): Promise<Stream[]> {
  const url =
    target.kind === "movie"
      ? `https://vidbolt.xyz/movie/${target.tmdbId}`
      : `https://vidbolt.xyz/tv/${target.tmdbId}/${target.season}/${target.episode}`;
  try {
    const out = await vidboltExtractor(
      url,
      signal as AbortSignal,
      ctx.axios,
      ctx.cheerio,
      {
        ...ctx.commonHeaders,
        "User-Agent": uaOf(ctx),
        Referer: "https://vidbolt.xyz/",
        Origin: "https://vidbolt.xyz",
      },
      ctx,
    );
    return (out || []).map((s: Stream) => ({
      ...s,
      server: s.server.toLowerCase().includes("vidbolt")
        ? s.server
        : `VidBolt · ${s.server}`,
    }));
  } catch {
    return [];
  }
}

async function fetchVidriftStream(
  ctx: ProviderContext,
  target: Target,
  signal?: AbortSignal,
): Promise<Stream | null> {
  const embedUrl =
    target.kind === "movie"
      ? `https://embed.vidrift.net/embed/movie/${target.tmdbId}`
      : `https://embed.vidrift.net/embed/tv/${target.tmdbId}/${target.season}/${target.episode}`;
  try {
    const res = await ctx.axios.get(embedUrl, {
      headers: {
        ...ctx.commonHeaders,
        "User-Agent": uaOf(ctx),
        Referer:
          target.kind === "movie"
            ? `https://arrowtv.net/watch/movie/${target.tmdbId}`
            : `https://arrowtv.net/watch/tv/${target.tmdbId}?s=${target.season}&e=${target.episode}`,
        Accept: "text/html,application/xhtml+xml,*/*",
      },
      signal,
      timeout: 20000,
    });
    const html = String(res.data ?? "");
    const urlMatch = html.match(/"url":"(\/api\/orion\/[^"]+\.m3u8)"/);
    if (!urlMatch) return null;
    const height = html.match(/"rungs":\[\{"width":\d+,"height":(\d+)\}\]/)?.[1];
    return {
      server: "VidRift (Orion)",
      link: `https://embed.vidrift.net${urlMatch[1]}`,
      type: "m3u8",
      ...(height ? { quality: height } : {}),
      headers: {
        Referer: embedUrl,
        Origin: "https://embed.vidrift.net",
        "User-Agent": uaOf(ctx),
      },
    };
  } catch {
    return null;
  }
}

export const getStream = async ({
  link,
  signal,
  providerContext,
  isDownload,
}: StreamArgs): Promise<Stream[]> => {
  try {
    const baseUrl = await resolveBaseUrl(providerContext);
    const target = parseTarget(link, baseUrl);
    if (!target) throw new Error(`Invalid link: ${link}`);

    const referer = embedReferer(target);
    const streamHeaders = {
      Referer: referer,
      Origin: "https://player.cinezo.live",
      "User-Agent": uaOf(providerContext),
    };
    const headers = {
      ...providerContext.commonHeaders,
      "User-Agent": uaOf(providerContext),
      Referer: referer,
    };

    const streams: Stream[] = [];
    const seenLinks = new Set<string>();
    const add = (s: Stream | null) => {
      if (!s?.link || seenLinks.has(s.link)) return;
      seenLinks.add(s.link);
      streams.push(s);
    };

    // Embed source 1 (primary): Jennifer 4K via punkflix.
    let punkflixSubs: TextTracks = [];
    try {
      const apiUrl =
        target.kind === "movie"
          ? `https://punkflix.net/movie/${target.tmdbId}.json`
          : `https://punkflix.net/tv/${target.tmdbId}/${target.season}/${target.episode}.json`;
      const res = await providerContext.axios.get(apiUrl, {
        headers,
        signal,
        timeout: 25000,
      });
      const data: any =
        typeof res.data === "string" ? JSON.parse(res.data) : res.data;
      const streamObj = data?.stream || {};
      const hlsUrl = cleanUrl(streamObj.original || streamObj.hls || "");
      const remuxUrl = cleanUrl(streamObj.remux || "");
      const quality = qualityFromResolution(data?.quality?.resolution);

      if (Array.isArray(data?.subtitles)) {
        punkflixSubs = data.subtitles
          .filter((s: any) => s?.url)
          .map((s: any) => ({
            title: normalizeText(s.title || s.language || "Subtitles"),
            language: normalizeText(s.language || s.title || "eng"),
            type: "text/vtt" as const,
            uri: cleanUrl(s.url),
          }));
      }

      if (hlsUrl) {
        add({
          server: "Jennifer 4K",
          link: hlsUrl,
          type: "m3u8",
          ...(quality ? { quality } : {}),
          headers: streamHeaders,
        });
      }
      if (remuxUrl && isDownload) {
        // Remux is a direct-download file (mkv): Vega refuses to play
        // direct-download streams in its player ("try online servers"),
        // so only offer it when the user actually asked to download.
        const container = normalizeText(data?.container || extOf(remuxUrl) || "mkv").toLowerCase();
        add({
          server: "Jennifer 4K Remux",
          link: remuxUrl,
          type: container === "mov" ? "mp4" : container || "mkv",
          ...(quality ? { quality } : {}),
          headers: streamHeaders,
        });
      }
    } catch {}

    // Embed fallbacks (best-effort; some proxies geo/IP-restrict):
    // VidBolt (scraper API), Anne (vidgold HLS), Zendaya/Scarlet (yenime),
    // Berlin/Sadie/LookMovie/MeowTV (flikhub), VidRift (Orion embed).
    for (const s of await fetchVidboltStreams(providerContext, target, signal)) {
      add(s);
    }
    add(await fetchAnneSource(providerContext, target, signal));
    add(await fetchProxySource(providerContext, target, "zendaya", "Zendaya", signal));
    add(await fetchProxySource(providerContext, target, "scarlet", "Scarlet", signal));
    add(await fetchProxySource(providerContext, target, "berlin", "Berlin", signal));
    add(await fetchProxySource(providerContext, target, "sadie", "Sadie (Hindi)", signal));
    add(await fetchProxySource(providerContext, target, "lookmovie", "LookMovie", signal));
    add(await fetchProxySource(providerContext, target, "meowtv", "MeowTV", signal));
    add(await fetchVidriftStream(providerContext, target, signal));

    if (!streams.length) {
      throw new Error("No playable stream found for this title");
    }

    // Merge subtitle tracks (punkflix embedded + OpenSubtitles via flikhub).
    const flikhubSubs = await fetchFlikhubSubtitles(providerContext, target, signal);
    const subByUri = new Map<string, TextTracks[number]>();
    for (const s of [...punkflixSubs, ...flikhubSubs]) subByUri.set(s.uri, s);
    const allSubs: TextTracks = [...subByUri.values()];
    if (allSubs.length) {
      for (const s of streams) {
        if (s.type === "m3u8") s.subtitles = allSubs;
      }
    }

    const expanded: Stream[] = [];
    for (const s of streams) {
      expanded.push(...(await expandHls(providerContext, s, signal)));
    }

    if (isDownload) {
      const rank = (s: Stream) => (s.type === "m3u8" ? 1 : 0);
      expanded.sort((a, b) => rank(a) - rank(b));
    }

    return expanded;
  } catch (error) {
    throwProviderError(PROVIDER_NAME, "stream", error);
  }
};
