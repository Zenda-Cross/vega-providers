import { ProviderContext, Stream } from "../types";
import { throwProviderError } from "../providerErrors";
import {
  PROVIDER_NAME,
  absoluteUrl,
  cleanUrl,
  getWithWAF,
  normalizeText,
  resolveBaseUrl,
  trimBaseUrl,
} from "./helper";

type StreamArgs = {
  link: string;
  type?: string;
  signal?: AbortSignal;
  providerContext: ProviderContext;
  isDownload?: boolean;
};

const MEDIA_RE =
  /https?:\/\/[^\s"'<>\\]+\.(?:m3u8|mp4|mkv|webm)(?:\?[^\s"'<>\\]*)?/gi;

const PLAY_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

function uaOf(ctx: ProviderContext): string {
  return ctx.commonHeaders?.["User-Agent"] || PLAY_UA;
}

function encodeBase(c: number, a: number): string {
  const prefix = c >= a ? encodeBase(Math.floor(c / a), a) : "";
  const rem = c % a;
  const suffix = rem > 35 ? String.fromCharCode(rem + 29) : rem.toString(36);
  return prefix + suffix;
}

// Dean Edwards packer unpacker (same approach as the missav provider).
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

function unpackPackedScripts(html: string): string[] {
  const out: string[] = [];
  const packerRegex =
    /eval\(function\(p,a,c,k,e,d\)\{[\s\S]*?\}\('((?:\\.|[^'\\])*)',\s*(\d+),\s*(\d+),\s*'((?:\\.|[^'\\])*)'\.split\('\|'\)/g;
  let match: RegExpExecArray | null;
  while ((match = packerRegex.exec(html)) !== null) {
    const payload = match[1].replace(/\\'/g, "'").replace(/\\\\/g, "\\");
    const radix = parseInt(match[2], 10);
    const count = parseInt(match[3], 10);
    const dict = match[4].split("|");
    if (!Number.isFinite(radix) || !Number.isFinite(count)) continue;
    try {
      out.push(unpackPacker(payload, radix, count, dict));
    } catch {}
  }
  return out;
}

function mediaUrlsFromText(text: string): string[] {
  const urls = new Set<string>();
  for (const m of text.match(MEDIA_RE) || []) {
    urls.add(cleanUrl(m));
  }
  return [...urls];
}

function originOf(url: string): string {
  try {
    return new URL(url).origin;
  } catch {
    return url;
  }
}

function extOf(url: string): string {
  try {
    const match = new URL(url).pathname.match(/\.(m3u8|mp4|mkv|webm)$/i);
    return match ? match[1].toLowerCase() : "";
  } catch {
    return "";
  }
}

function finalUrlOf(res: any, fallback: string): string {
  return (
    res?.request?.responseURL ||
    res?.request?.res?.responseUrl ||
    res?.config?.url ||
    fallback
  );
}

type Candidate = { url: string; server: string };

function collectCandidates(
  html: string,
  $: any,
  baseUrl: string,
): Candidate[] {
  const candidates: Candidate[] = [];
  const seen = new Set<string>();
  const push = (rawUrl: string | undefined, server: string) => {
    const url = cleanUrl(rawUrl).replace(/\\\//g, "/");
    if (!url || seen.has(url)) return;
    seen.add(url);
    candidates.push({ url, server: normalizeText(server) });
  };

  $(".stream-link-btn[href]").each((_: number, element: any) => {
    const anchor = $(element);
    push(anchor.attr("href"), anchor.find(".platform-name").first().text());
  });

  const locationsMatch = html.match(/var locations\s*=\s*\[([^\]]*)\]/);
  if (locationsMatch) {
    const segment = locationsMatch[1].replace(/\\\//g, "/");
    for (const m of segment.matchAll(/https?:\/\/[^"'\s,]+/g)) {
      push(m[0].replace(/\\u0026/g, ""), "");
    }
  }

  return candidates.filter((c) => /^https?:\/\//i.test(c.url));
}

// All qualities offered as torrents on the post page (1080p/720p/480p/...).
function collectTorrentStreams($: any): Stream[] {
  const out: Stream[] = [];
  const seen = new Set<string>();
  $(".torrent-btn[href]").each((_: number, element: any) => {
    const anchor = $(element);
    const link = cleanUrl(anchor.attr("href")).replace(/\\\//g, "/");
    if (!link.startsWith("magnet:") || seen.has(link)) return;
    seen.add(link);
    const sizeText = normalizeText(anchor.find(".btn-size").first().text());
    const quality = sizeText.match(/\b(\d{3,4})p\b/i)?.[1];
    const size = sizeText.match(/[\d.]+\s*(?:GB|MB|TB)/i)?.[0];
    out.push({
      server: "MovieRulz Torrent",
      link,
      type: "torrent",
      ...(quality ? { quality } : {}),
      ...(size ? { tag: normalizeText(size).toUpperCase() } : {}),
    });
  });
  return out;
}

type HlsVariant = { link: string; quality?: string };

function parseHlsVariants(playlist: string, playlistUrl: string): HlsVariant[] {
  const lines = playlist.split(/\r?\n/);
  const variants: HlsVariant[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line.startsWith("#EXT-X-STREAM-INF:")) continue;
    const resMatch = line.match(/RESOLUTION=(\d+)x(\d+)/i);
    const nameMatch = line.match(/NAME="([^"]+)"/i);
    let uri = "";
    for (let j = i + 1; j < lines.length; j++) {
      const next = lines[j].trim();
      if (!next) continue;
      if (!next.startsWith("#")) uri = next;
      break;
    }
    if (!uri) continue;
    const link = absoluteUrl(uri, playlistUrl) || uri;
    const height = resMatch?.[2];
    const named = nameMatch?.[1]?.match(/^(\d{3,4})p$/i)?.[1];
    variants.push({ link, quality: named || (height ? height : undefined) });
  }
  return variants;
}

// Expand an HLS master playlist into one stream per quality variant.
// Media playlists (single quality) are returned unchanged.
async function expandHlsQualities(
  ctx: ProviderContext,
  stream: Stream,
  signal?: AbortSignal,
): Promise<Stream[]> {
  if (stream.type !== "m3u8") return [stream];
  try {
    const res = await ctx.axios.get(stream.link, {
      headers: { ...ctx.commonHeaders, ...(stream.headers || {}) },
      timeout: 10000,
    });
    const playlist = String(res.data ?? "");
    if (!playlist.includes("#EXTM3U") || !playlist.includes("#EXT-X-STREAM-INF")) {
      return [stream];
    }
    const variants = parseHlsVariants(playlist, stream.link);
    if (!variants.length) return [stream];
    // Keep the original master playlist as the primary (player-negotiated)
    // stream, and add each variant as an explicit quality option.
    const master: Stream = {
      ...stream,
      ...(variants.length === 1 && variants[0].quality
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

async function expandAllHlsQualities(
  ctx: ProviderContext,
  streams: Stream[],
  signal?: AbortSignal,
): Promise<Stream[]> {
  const out: Stream[] = [];
  for (const s of streams) {
    out.push(...(await expandHlsQualities(ctx, s, signal)));
  }
  return out;
}

async function resolveStreamlare(
  ctx: ProviderContext,
  candidate: Candidate,
  postUrl: string,
  signal?: AbortSignal,
  sizeQuality?: Record<string, string>,
): Promise<Stream[]> {
  const res = await getWithWAF(candidate.url, ctx, { Referer: postUrl }, signal);
  const html = String(res.data ?? "");
  const out: Stream[] = [];

  const sourceMatch =
    html.match(/<source[^>]+src=["']([^"']+)["']/i) ||
    html.match(/["'](https?:\/\/[^"']+\.m3u8[^"']*)["']/i);
  const media = sourceMatch?.[1]
    ? [cleanUrl(sourceMatch[1])]
    : mediaUrlsFromText(html);

  // Label quality by matching the file size in the embed page title
  // (e.g. "...700MB...") against the post's torrent size->quality rows.
  const titleText = html.match(/<title>([^<]+)<\/title>/i)?.[1] || "";
  const sizeMatch = titleText.match(/([\d.]+)\s*(GB|MB)/i);
  const sizeKey = sizeMatch
    ? `${sizeMatch[1]}${sizeMatch[2].toLowerCase()}`
    : "";
  const quality = sizeKey ? sizeQuality?.[sizeKey] : undefined;

  for (const link of media) {
    out.push({
      server: candidate.server || "Streamlare",
      link,
      type: "m3u8",
      ...(quality ? { quality } : {}),
      headers: {
        Referer: `${originOf(candidate.url)}/`,
        Origin: originOf(candidate.url),
        "User-Agent": uaOf(ctx),
      },
    });
  }
  return out;
}

async function resolvePlayerLareApi(
  ctx: ProviderContext,
  candidate: Candidate,
  postUrl: string,
  signal?: AbortSignal,
): Promise<Stream[]> {
  // Streamvin/Streamwish family: POST /player/index.php?data={id}&do=getVideo
  const idMatch = candidate.url.match(/\/(?:video|v|e|embed|d)\/([A-Za-z0-9_-]+)/);
  if (!idMatch) return [];
  const id = idMatch[1];
  const origin = originOf(candidate.url);
  // Proven pattern (extractors/zypter.ts): URLSearchParams object passed
  // directly, r = embed origin, no AbortSignal on the POST.
  const body = new URLSearchParams({ hash: id, r: origin });
  const res = await ctx.axios.post(
    `${origin}/player/index.php?data=${encodeURIComponent(id)}&do=getVideo`,
    body,
    {
      headers: {
        Accept: "*/*",
        "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
        Origin: origin,
        Referer: candidate.url,
        "User-Agent": uaOf(ctx),
        "X-Requested-With": "XMLHttpRequest",
      },
      timeout: 10000,
    },
  );
  let data: any = res.data;
  if (typeof data === "string") {
    try {
      data = JSON.parse(data);
    } catch {
      return [];
    }
  }
  const link = cleanUrl(data?.securedLink || data?.videoSource || "");
  if (!link || !/^https?:\/\//i.test(link)) return [];
  const downloads = Array.isArray(data?.downloadLinks) ? data.downloadLinks : [];
  const out: Stream[] = [
    {
      server: candidate.server || "Streamwish",
      link,
      type: "m3u8",
      headers: {
        Referer: `${origin}/`,
        Origin: origin,
        "User-Agent": uaOf(ctx),
      },
    },
  ];
  for (const d of downloads) {
    const dl = cleanUrl(typeof d === "string" ? d : d?.link || d?.url || "");
    if (dl && extOf(dl)) {
      out.push({
        server: candidate.server || "Streamwish",
        link: dl,
        type: extOf(dl),
        headers: { Referer: `${origin}/`, "User-Agent": uaOf(ctx) },
      });
    }
  }
  return out;
}

async function resolvePackedHost(
  ctx: ProviderContext,
  candidate: Candidate,
  postUrl: string,
  signal?: AbortSignal,
): Promise<Stream[]> {
  try {
    const viaApi = await resolvePlayerLareApi(ctx, candidate, postUrl, signal);
    if (viaApi.length) return viaApi;
  } catch {}

  const res = await getWithWAF(candidate.url, ctx, { Referer: postUrl }, signal);
  const html = String(res.data ?? "");
  const texts = [html, ...unpackPackedScripts(html)].map((t) =>
    t.replace(/\\\//g, "/"),
  );
  const out: Stream[] = [];
  const seen = new Set<string>();

  for (const text of texts) {
    for (const link of mediaUrlsFromText(text)) {
      if (seen.has(link)) continue;
      seen.add(link);
      out.push({
        server: candidate.server || "Streamwish",
        link,
        type: extOf(link) || "mp4",
        headers: {
          Referer: `${originOf(candidate.url)}/`,
          Origin: originOf(candidate.url),
          "User-Agent": uaOf(ctx),
        },
      });
    }
  }
  return out;
}

// Filelions family: the /f/{id} page's packed player yields a direct HLS
// master (no captcha). The /download POST flow is reCAPTCHA-gated, so it is
// only a fallback.
async function resolveFilelions(
  ctx: ProviderContext,
  candidate: Candidate,
  postUrl: string,
  signal?: AbortSignal,
): Promise<Stream[]> {
  const { axios, cheerio, commonHeaders } = ctx;
  const headers = { ...commonHeaders, Referer: postUrl };

  const page = await getWithWAF(candidate.url, ctx, { Referer: postUrl }, signal);
  const pageHtml = String(page.data ?? "");

  const packedTexts = [pageHtml, ...unpackPackedScripts(pageHtml)].map((t) =>
    t.replace(/\\\//g, "/"),
  );
  const packedOut: Stream[] = [];
  const packedSeen = new Set<string>();
  for (const text of packedTexts) {
    for (const link of mediaUrlsFromText(text)) {
      if (packedSeen.has(link)) continue;
      packedSeen.add(link);
      packedOut.push({
        server: candidate.server || "Filelions",
        link,
        type: extOf(link) || "m3u8",
        headers: {
          Referer: `${originOf(candidate.url)}/`,
          Origin: originOf(candidate.url),
          "User-Agent": uaOf(ctx),
        },
      });
    }
  }
  if (packedOut.length) return packedOut;

  const $page = cheerio.load(pageHtml);
  const downloadHref =
    cleanUrl($page('textarea a[href*="/download/"]').attr("href")) ||
    String(page.data ?? "").match(/https?:\/\/[^\s"'<>]+\/download\/[A-Za-z0-9_]+/)?.[0] ||
    "";

  const target = downloadHref ? absoluteUrl(downloadHref, candidate.url) : candidate.url;
  const dlPage = await axios.get(target, { headers, signal });
  const $dl = cheerio.load(String(dlPage.data ?? ""));
  const form = $dl("form#F1").first().length ? $dl("form#F1").first() : $dl("form").first();
  if (!form.length) return [];

  const body = new URLSearchParams();
  form.find("input[name]").each((_: number, el: any) => {
    const name = $dl(el).attr("name");
    if (name) body.set(name, $dl(el).attr("value") || "");
  });
  if (!body.has("op")) body.set("op", "download");

  const action = absoluteUrl(form.attr("action") || "", target) || target;
  const res = await axios.post(action, body.toString(), {
    headers: {
      ...headers,
      "Content-Type": "application/x-www-form-urlencoded",
      Referer: target,
    },
    signal,
    maxRedirects: 0,
    validateStatus: () => true,
  });

  const finalUrl = finalUrlOf(res, action);
  const location = res.headers?.location || res.headers?.Location;
  const resolved = location ? absoluteUrl(location, action) : finalUrl;
  const ext = extOf(resolved);
  const direct = mediaUrlsFromText(String(res.data ?? ""));

  const out: Stream[] = [];
  if (ext && resolved !== action) {
    out.push({
      server: candidate.server || "Filelions",
      link: resolved,
      type: ext,
      headers: { Referer: `${originOf(action)}/`, "User-Agent": uaOf(ctx) },
    });
  }
  for (const link of direct) {
    out.push({
      server: candidate.server || "Filelions",
      link,
      type: extOf(link) || "mp4",
      headers: { Referer: `${originOf(action)}/`, "User-Agent": uaOf(ctx) },
    });
  }
  return out;
}

// EasySyncr / UperBox: page -> /download?token=... -> final file (best effort).
async function resolveDownloadHost(
  ctx: ProviderContext,
  candidate: Candidate,
  postUrl: string,
  signal?: AbortSignal,
): Promise<Stream[]> {
  const { axios, cheerio, commonHeaders } = ctx;
  const page = await getWithWAF(candidate.url, ctx, { Referer: postUrl }, signal);
  const html = String(page.data ?? "");
  const $ = cheerio.load(html);
  const tokenHref =
    cleanUrl($('a[href*="/download?token="]').first().attr("href")) ||
    html.match(/href=["']([^"']*\/download\?token=[^"']+)["']/)?.[1] ||
    "";
  if (!tokenHref) return [];

  const downloadUrl = absoluteUrl(tokenHref, candidate.url);
  const res = await axios.get(downloadUrl, {
    headers: { ...commonHeaders, Referer: candidate.url },
    signal,
    responseType: "text",
    transformResponse: [(d: any) => d],
  });

  const body = String(res.data ?? "");
  const server = candidate.server || "Download";
  const mkStream = (link: string, type: string): Stream => ({
    server,
    link,
    type,
    headers: { Referer: `${originOf(candidate.url)}/`, "User-Agent": uaOf(ctx) },
  });

  // Step 2: the token page links to /dl?code=...&token=... which 302s to the
  // signed file URL. Never GET the file body in the sandbox — HEAD only.
  const $token = cheerio.load(body);
  const dlHref =
    cleanUrl($token('a[href*="/dl?"]').first().attr("href")) ||
    body.match(/href=["']([^"']*\/dl\?[^"']+)["']/)?.[1] ||
    "";
  if (dlHref) {
    const dlUrl = absoluteUrl(dlHref, candidate.url);
    const titleExt =
      html.match(/\.(mkv|mp4|avi|webm)\b/i)?.[1]?.toLowerCase() || "";
    try {
      const dlRes = await axios.get(dlUrl, {
        headers: { ...commonHeaders, Referer: downloadUrl },
        signal,
        maxRedirects: 0,
        validateStatus: () => true,
        responseType: "text",
        transformResponse: [(d: any) => d],
      });
      const location =
        cleanUrl(dlRes.headers?.location || dlRes.headers?.Location || "");
      const signed = location ? absoluteUrl(location, dlUrl) : "";
      if (signed) {
        const signedExt = extOf(signed) || titleExt;
        if (extOf(signed)) return [mkStream(signed, extOf(signed))];
        let finalUrl = signed;
        try {
          const head = await axios.head(signed, {
            headers: { ...ctx.commonHeaders, Referer: downloadUrl },
            signal,
          });
          finalUrl =
            cleanUrl(finalUrlOf(head, signed)) || signed;
        } catch {}
        return [mkStream(finalUrl, extOf(finalUrl) || signedExt || "mkv")];
      }
    } catch {}
  }

  const finalUrl = cleanUrl(finalUrlOf(res, downloadUrl));
  const ext = extOf(finalUrl);
  const contentType = String(res.headers?.["content-type"] || "");
  if (ext && finalUrl !== downloadUrl) return [mkStream(finalUrl, ext)];
  if (/^(video|application\/octet-stream)/i.test(contentType) && finalUrl !== downloadUrl) {
    return [mkStream(finalUrl, ext || "mp4")];
  }

  const refresh = body.match(/url=([^"'\s>]+)/i)?.[1];
  const direct = refresh ? [cleanUrl(refresh)] : mediaUrlsFromText(body);
  return direct.filter((link) => extOf(link)).map((link) => mkStream(link, extOf(link)));
}

function classify(url: string): "streamlare" | "packed" | "filelions" | "download" | "unknown" {
  const host = (() => {
    try {
      return new URL(url).hostname.toLowerCase();
    } catch {
      return "";
    }
  })();
  if (/vcdnlare|streamlare|vcdnx/.test(host)) return "streamlare";
  if (/streamvin|streamwish|filemoon|voe\.sx|linhtinh|midjourney|dumbway|kissvi\.|hxvex|vidoza/.test(host)) return "packed";
  if (/filelions|minochinos|callistanise|morencius|bysekoze|streamhide|filemoon|vidhide|coolflare|zzzzzz/.test(host)) {
    // filemoon is handled by the packed resolver; keep download hosts last.
    return /filelions|minochinos|morencius/.test(host) ? "filelions" : "packed";
  }
  if (/easysyncr|uperbox|uploadbaz|filepress|gdflix/.test(host)) return "download";
  return "unknown";
}

export const getStream = async ({
  link,
  signal,
  providerContext,
  isDownload,
}: StreamArgs): Promise<Stream[]> => {
  try {
    const baseUrl = await resolveBaseUrl(providerContext);
    const postUrl = absoluteUrl(link, baseUrl);
    if (!postUrl) throw new Error(`Invalid link: ${link}`);

    const page = await getWithWAF(postUrl, providerContext, {}, signal);
    const html = String(page.data ?? "");
    const $ = providerContext.cheerio.load(html);
    const candidates = collectCandidates(html, $, baseUrl);

    const streams: Stream[] = [];
    const seen = new Set<string>();
    const add = (list: Stream[]) => {
      for (const s of list) {
        if (!s.link || seen.has(s.link)) continue;
        seen.add(s.link);
        streams.push(s);
      }
    };

    const sizeQuality: Record<string, string> = {};
    for (const t of collectTorrentStreams($)) {
      if (t.tag && t.quality) {
        sizeQuality[t.tag.replace(/\s+/g, "").toLowerCase()] = t.quality;
      }
    }

    for (const candidate of candidates) {
      try {
        switch (classify(candidate.url)) {
          case "streamlare":
            add(await resolveStreamlare(providerContext, candidate, postUrl, signal, sizeQuality));
            break;
          case "packed":
            add(await resolvePackedHost(providerContext, candidate, postUrl, signal));
            break;
          case "filelions":
            add(await resolveFilelions(providerContext, candidate, postUrl, signal));
            break;
          case "download":
            add(await resolveDownloadHost(providerContext, candidate, postUrl, signal));
            break;
          default:
            add(await resolvePackedHost(providerContext, candidate, postUrl, signal));
        }
      } catch {}
    }

    // Expand HLS master playlists into per-quality variant streams.
    const expanded = await expandAllHlsQualities(providerContext, streams, signal);
    streams.length = 0;
    seen.clear();
    add(expanded);

    // Torrent qualities are opt-in: without a torrent/debrid setup in the
    // app they fail with "file not found", so they are hidden by default.
    let showTorrents = false;
    try {
      showTorrents =
        (await providerContext.kvStore?.get<boolean>("showTorrents")) === true;
    } catch {}
    if (showTorrents) {
      add(collectTorrentStreams($));
    }

    if (isDownload) {
      const rank = (s: Stream) => (s.type === "m3u8" ? 1 : 0);
      streams.sort((a, b) => rank(a) - rank(b));
    }

    return streams;
  } catch (error) {
    throwProviderError(PROVIDER_NAME, "stream", error);
  }
};
