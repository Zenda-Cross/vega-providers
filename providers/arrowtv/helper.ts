import { ProviderContext } from "../types";

export const PROVIDER_NAME = "ArrowTV";
export const DEFAULT_BASE_URL = "https://arrowtv.net";

export function normalizeText(value: string | undefined | null): string {
  return (value || "").replace(/\s+/g, " ").trim();
}

export function trimBaseUrl(baseUrl: string): string {
  return (baseUrl || "").replace(/\/+$/, "");
}

export function cleanUrl(value: string | undefined | null): string {
  return (value || "").replace(/\s+/g, "").trim();
}

export function absoluteUrl(
  value: string | undefined | null,
  baseUrl: string,
): string {
  const cleaned = cleanUrl(value);
  if (!cleaned) return "";
  try {
    return new URL(cleaned, `${trimBaseUrl(baseUrl)}/`).href;
  } catch {
    return "";
  }
}

export async function resolveBaseUrl(
  providerContext?: ProviderContext,
): Promise<string> {
  try {
    const override = await providerContext?.kvStore?.get<string>(
      "baseUrlOverride",
    );
    const cleaned = cleanUrl(override);
    if (cleaned && /^https?:\/\//i.test(cleaned)) {
      return trimBaseUrl(cleaned);
    }
  } catch {}
  return DEFAULT_BASE_URL;
}

export function isWafChallenge(html: unknown): boolean {
  if (!html || typeof html !== "string") return false;
  return (
    html.includes("<title>Just a moment...</title>") ||
    html.includes("challenges.cloudflare.com") ||
    html.includes("cf-mitigated") ||
    html.includes("cf-chl-widget") ||
    html.includes("Attention Required! | Cloudflare")
  );
}

export async function getWithWAF(
  url: string,
  providerContext: ProviderContext,
  extraHeaders: Record<string, string> = {},
  signal?: AbortSignal,
): Promise<any> {
  const { axios, commonHeaders, openWebView } = providerContext;
  const baseOrigin = url.split("/").slice(0, 3).join("/");
  const headers = { ...commonHeaders, Referer: `${baseOrigin}/`, ...extraHeaders };

  try {
    const res = await axios.get(url, { headers, signal });
    if (!isWafChallenge(res.data)) return res;
    if (typeof openWebView !== "function") return res;
    throw Object.assign(new Error("WAF challenge page"), { response: { status: 403 } });
  } catch (error: any) {
    if (error?.response?.status !== 403 || typeof openWebView !== "function") {
      throw error;
    }
    const wafResult = await openWebView(url, {
      title: "Solve the captcha below and click done",
      description: "Required to bypass anti-bot protection.",
      headers,
      waitForCookie: "cf_clearance",
      force: true,
    });

    if (
      wafResult.data &&
      !isWafChallenge(wafResult.data) &&
      wafResult.data.trim().length > 50
    ) {
      return { data: wafResult.data };
    }

    const targetUrl = wafResult.url || url;
    const targetOrigin = targetUrl.split("/").slice(0, 3).join("/");
    return await axios.get(targetUrl, {
      headers: {
        ...headers,
        Referer: `${targetOrigin}/`,
        "User-Agent": wafResult.userAgent || headers["User-Agent"],
        Cookie: wafResult.cookies || (wafResult as any).cookie,
      },
      signal,
    });
  }
}

// RSC payloads escape quotes as \" — normalize once for regex parsing.
export function unescapeRsc(html: string): string {
  return html
    .replace(/\\u0026/g, "&")
    .replace(/\\"/g, '"')
    .replace(/&quot;/g, '"');
}

export type TmdbItem = {
  id: number;
  title: string;
  posterPath?: string;
  backdropPath?: string;
  year?: number;
  rating?: number;
  overview?: string;
  mediaType: "movie" | "tv";
};

export function parseTmdbItems(
  html: string,
  fallbackType: "movie" | "tv",
): TmdbItem[] {
  const text = unescapeRsc(html);
  const items: TmdbItem[] = [];
  const seen = new Set<string>();

  const segments = text.split('{"adult":');
  for (const seg of segments) {
    if (!seg.includes('"poster_path"')) continue;
    const id = Number(seg.match(/"id":(\d+)/)?.[1]);
    const title =
      seg.match(/"title":"([^"]{1,200})"/)?.[1] ||
      seg.match(/"name":"([^"]{1,200})"/)?.[1];
    if (!id || !title) continue;
    const mediaType =
      (seg.match(/"media_type":"(movie|tv)"/)?.[1] as "movie" | "tv" | undefined) ||
      fallbackType;
    const key = `${mediaType}:${id}`;
    if (seen.has(key)) continue;
    seen.add(key);

    const posterPath = seg.match(/"poster_path":"([^"]*)"/)?.[1] || undefined;
    const backdropPath = seg.match(/"backdrop_path":"([^"]*)"/)?.[1] || undefined;
    const date =
      seg.match(/"release_date":"(\d{4})/)?.[1] ||
      seg.match(/"first_air_date":"(\d{4})/)?.[1];
    const rating = Number(seg.match(/"vote_average":([\d.]+)/)?.[1]);
    const overview = seg.match(/"overview":"([^"]{0,600})"/)?.[1];

    items.push({
      id,
      title: normalizeText(title),
      ...(posterPath && posterPath !== "null" ? { posterPath } : {}),
      ...(backdropPath && backdropPath !== "null" ? { backdropPath } : {}),
      ...(date ? { year: Number(date) } : {}),
      ...(Number.isFinite(rating) && rating > 0 ? { rating: Math.round(rating * 10) / 10 } : {}),
      ...(overview ? { overview: normalizeText(overview) } : {}),
      mediaType,
    });
  }
  return items;
}

export function tmdbImage(path: string | undefined, size = "w342"): string {
  if (!path) return "";
  if (/^https?:\/\//i.test(path)) return path;
  return `https://image.tmdb.org/t/p/${size}${path.startsWith("/") ? path : `/${path}`}`;
}
