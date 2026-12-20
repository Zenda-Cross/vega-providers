import { ProviderContext, Stream } from "../types";
import { throwProviderError } from "../providerErrors";
import { hubcloudExtractor } from "../extractors/hubcloud";
import { vegadriveExtractor } from "../extractors/vegadrive";
import { gofileExtractor } from "../extractors/gofile";
import {
  PROVIDER_NAME,
  absoluteUrl,
  cleanUrl,
  getWithWAF,
  normalizeText,
  resolveBaseUrl,
} from "./helper";
import { parseDownloadItems } from "./meta";

type StreamArgs = {
  link: string;
  type?: string;
  signal?: AbortSignal;
  providerContext: ProviderContext;
  isDownload?: boolean;
};

const PLAY_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

function uaOf(ctx: ProviderContext): string {
  return ctx.commonHeaders?.["User-Agent"] || PLAY_UA;
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return "";
  }
}

function extOf(url: string): string {
  try {
    const match = new URL(url).pathname.match(/\.(m3u8|mp4|mkv|webm|avi)$/i);
    return match ? match[1].toLowerCase() : "";
  } catch {
    return "";
  }
}

function qualityFromUrl(url: string): string | undefined {
  const m = decodeURIComponent(url).match(/\b(2160|1440|1080|720|480|360)p\b/i);
  return m ? m[1] : undefined;
}

function isDirectMedia(url: string): boolean {
  if (extOf(url)) return true;
  const host = hostOf(url);
  return (
    host.endsWith(".r2.cloudflarestorage.com") ||
    host === "video-downloads.googleusercontent.com" ||
    (host.includes("pixeldrain") && url.includes("/api/file/"))
  );
}

function serverNameFor(url: string): string {
  const host = hostOf(url);
  if (host.includes("hubcloud")) return "HubCloud";
  if (host.includes("gofile")) return "GoFile";
  if (host.includes("pixeldrain")) return "Pixeldrain";
  if (host.endsWith(".r2.cloudflarestorage.com")) return "CF Storage";
  if (host === "video-downloads.googleusercontent.com") return "GDrive";
  if (host.includes("gdflix")) return "GDFlix";
  if (host.includes("filepress")) return "FilePress";
  return "Direct";
}

type ResolveState = {
  ctx: ProviderContext;
  signal?: AbortSignal;
  isDownload?: boolean;
  qualityHint?: string;
  streams: Stream[];
  seen: Set<string>;
  visited: Set<string>;
};

function addStream(state: ResolveState, stream: Stream) {
  if (!stream?.link || !/^https?:\/\//i.test(stream.link)) return;
  // Vega treats servers named "... (download only)" as non-streamable.
  // Google-drive/CDN mirror links returned by extractors carry that suffix,
  // which makes every server show as download-only. Strip it so they play
  // in-app like other providers' direct CDN streams.
  const server =
    normalizeText(stream.server).replace(/\s*\(download only\)\s*$/i, "").trim() ||
    stream.server;
  const key = `${server}|${stream.link}`;
  if (state.seen.has(key)) return;
  state.seen.add(key);
  state.streams.push({
    ...stream,
    server,
    type: stream.type || extOf(stream.link) || "mp4",
    quality: stream.quality || state.qualityHint || qualityFromUrl(stream.link),
  });
}

async function dispatchExtractor(
  state: ResolveState,
  url: string,
): Promise<boolean> {
  const { ctx, signal, isDownload } = state;
  const headers = {
    ...ctx.commonHeaders,
    "User-Agent": uaOf(ctx),
    Referer: "https://v7.olamovies.mov/",
  };
  const host = hostOf(url);

  try {
    if (host.includes("hubcloud")) {
      const out = await hubcloudExtractor(
        url,
        signal as AbortSignal,
        ctx.axios,
        ctx.cheerio,
        { ...headers },
        ctx,
        isDownload,
      );
      (out || []).forEach((s: Stream) => addStream(state, s));
      return true;
    }
    if (
      host.includes("vegadrive") ||
      host.includes("transferit") ||
      host.includes("buzzheavier") ||
      host.includes("gofile")
    ) {
      if (host.includes("gofile")) {
        const contents = await gofileExtractor(
          url.split("/d/")[1]?.split("/")[0] || url,
          ctx.axios,
          ctx,
        );
        if (contents?.link) {
          addStream(state, {
            server: "GoFile",
            link: contents.link,
            type: extOf(contents.link) || "mp4",
          });
        }
        return true;
      }
      const out = await vegadriveExtractor(url, ctx.axios as any, ctx);
      (out || []).forEach((s: Stream) => addStream(state, s));
      return true;
    }
  } catch {}
  return false;
}

async function resolvePage(
  state: ResolveState,
  url: string,
  depth: number,
): Promise<void> {
  if (!url || state.visited.has(url) || depth > 3) return;
  state.visited.add(url);

  if (isDirectMedia(url)) {
    addStream(state, {
      server: serverNameFor(url),
      link: url,
      type: extOf(url) || "mp4",
    });
    return;
  }

  if (await dispatchExtractor(state, url)) return;

  let res: any;
  try {
    res = await getWithWAF(url, state.ctx, { Referer: "https://v7.olamovies.mov/" }, state.signal);
  } catch {
    return;
  }
  const html = String(res?.data ?? "");
  if (!html || html.includes("522: Connection timed out")) return;
  const $ = state.ctx.cheerio.load(html);

  // Meta refresh / JS-free redirect targets.
  const refresh = html.match(/http-equiv=["']refresh["'][^>]*content=["'][^"']*url=([^"']+)/i)?.[1];
  const candidates: string[] = [];
  const pushCandidate = (raw: string | undefined) => {
    const href = absoluteUrl(cleanUrl(raw)?.replace(/&amp;/g, "&"), url);
    if (href && /^https?:\/\//i.test(href) && !candidates.includes(href)) {
      candidates.push(href);
    }
  };
  pushCandidate(refresh);
  $("a[href]").each((_: number, el: any) => pushCandidate($(el).attr("href")));
  $("form[action]").each((_: number, el: any) => pushCandidate($(el).attr("action")));

  const interesting = candidates.filter(
    (c) =>
      isDirectMedia(c) ||
      /hubcloud|gdflix|gofile|vegadrive|filepress|pixeldrain|transferit|buzzheavier|drive\.google|googleusercontent/i.test(c),
  );

  for (const candidate of interesting) {
    if (isDirectMedia(candidate)) {
      addStream(state, {
        server: serverNameFor(candidate),
        link: candidate,
        type: extOf(candidate) || "mp4",
      });
    } else {
      await resolvePage(state, candidate, depth + 1);
    }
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
    const qualityHint = link.match(/#q=(\d{3,4}p?)/i)?.[1]?.replace(/p$/i, "");
    const cleanLink = link.split("#")[0];
    const target = absoluteUrl(cleanLink, baseUrl);
    if (!target) throw new Error(`Invalid link: ${link}`);

    const isGate = hostOf(target).includes("ol-am.top") || hostOf(target).includes("links.");

    const state: ResolveState = {
      ctx: providerContext,
      signal,
      isDownload,
      ...(qualityHint ? { qualityHint } : {}),
      streams: [],
      seen: new Set(),
      visited: new Set(),
    };

    if (isGate) {
      await resolvePage(state, target, 0);
      if (!state.streams.length) {
        throw new Error(
          "Download link gate (links.ol-am.top) could not be resolved right now — try again in a few minutes",
        );
      }
    } else if (isDirectMedia(target)) {
      addStream(state, {
        server: serverNameFor(target),
        link: target,
        type: extOf(target) || "mp4",
      });
    } else {
      // Post page link: resolve every download item's gate.
      const page = await getWithWAF(target, providerContext, {}, signal);
      const items = parseDownloadItems(String(page.data ?? ""));
      if (!items.length) throw new Error("No download links found on this page");
      for (const item of items) {
        const prevHint = state.qualityHint;
        state.qualityHint = item.quality?.replace(/p$/i, "") || prevHint;
        await resolvePage(state, item.url, 0);
        state.qualityHint = prevHint;
      }
      if (!state.streams.length) {
        throw new Error(
          "Download link gate (links.ol-am.top) could not be resolved right now — try again in a few minutes",
        );
      }
    }

    if (isDownload) {
      const rank = (s: Stream) => (s.type === "m3u8" ? 1 : 0);
      state.streams.sort((a, b) => rank(a) - rank(b));
    }

    return state.streams;
  } catch (error) {
    throwProviderError(PROVIDER_NAME, "stream", error);
  }
};
