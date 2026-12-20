import { ProviderContext, Stream, TextTracks } from "../types";
import { throwProviderError } from "../providerErrors";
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
const CINEZO_REFERER = "https://player.cinezo.live/embed/movie/693134";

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

    const apiUrl =
      target.kind === "movie"
        ? `https://punkflix.net/movie/${target.tmdbId}.json`
        : `https://punkflix.net/tv/${target.tmdbId}/${target.season}/${target.episode}.json`;

    const headers = {
      ...providerContext.commonHeaders,
      "User-Agent": uaOf(providerContext),
      Referer: CINEZO_REFERER,
    };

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
    if (!hlsUrl && !remuxUrl) {
      throw new Error("No playable stream found for this title");
    }

    const quality = qualityFromResolution(data?.quality?.resolution);
    const serverLabel = "Jennifer 4K";
    const streamHeaders = {
      Referer: CINEZO_REFERER,
      Origin: "https://player.cinezo.live",
      "User-Agent": uaOf(providerContext),
    };

    const subtitles: TextTracks | undefined = Array.isArray(data?.subtitles)
      ? data.subtitles
          .filter((s: any) => s?.url)
          .map((s: any) => ({
            title: normalizeText(s.title || s.language || "Subtitles"),
            language: normalizeText(s.language || s.title || "eng"),
            type: "text/vtt" as const,
            uri: cleanUrl(s.url),
          }))
      : undefined;

    const streams: Stream[] = [];

    if (hlsUrl) {
      streams.push({
        server: serverLabel,
        link: hlsUrl,
        type: "m3u8",
        ...(quality ? { quality } : {}),
        ...(subtitles?.length ? { subtitles } : {}),
        headers: streamHeaders,
      });
    }
    if (remuxUrl && isDownload) {
      // Remux is a direct-download file (mkv): Vega refuses to play
      // direct-download streams in its player ("try online servers"),
      // so only offer it when the user actually asked to download.
      const container = normalizeText(data?.container || extOf(remuxUrl) || "mkv").toLowerCase();
      streams.push({
        server: `${serverLabel} Remux`,
        link: remuxUrl,
        type: container === "mov" ? "mp4" : container || "mkv",
        ...(quality ? { quality } : {}),
        headers: streamHeaders,
      });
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
