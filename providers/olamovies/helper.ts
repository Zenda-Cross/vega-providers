import { ProviderContext } from "../types";

export const PROVIDER_NAME = "OlaMovies";
export const DEFAULT_BASE_URL = "https://v7.olamovies.mov";

// Bookmarked mirrors that always redirect to the live domain when the
// primary domain is blocked (verified at runtime by following redirects).
export const MIRROR_CANDIDATES = [
  "https://v7.olamovies.mov",
  "https://olamovies.top",
  "https://m.ol-am.top",
  "https://olamovies.dad",
];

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

let primaryChecked = false;
let resolvedCache: string | undefined;

async function probeMovieSite(url: string): Promise<string> {
  try {
    const res = await fetch(url, { redirect: "follow" });
    const finalUrl =
      (res as any)?.url || url;
    const text = (await res.text()).slice(0, 40000);
    if (/href="\/movies\//.test(text) || /href="\/tv-series\//.test(text)) {
      try {
        return trimBaseUrl(new URL(finalUrl).origin);
      } catch {
        return trimBaseUrl(url);
      }
    }
  } catch {}
  return "";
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

  if (resolvedCache) return resolvedCache;
  try {
    const cached = await providerContext?.kvStore?.get<string>(
      "resolvedBaseUrl",
    );
    const cleaned = cleanUrl(cached);
    if (cleaned && /^https?:\/\//i.test(cleaned)) {
      resolvedCache = trimBaseUrl(cleaned);
      return resolvedCache;
    }
  } catch {}

  if (!primaryChecked) {
    primaryChecked = true;
    for (const candidate of MIRROR_CANDIDATES) {
      const live = await probeMovieSite(candidate);
      if (live) {
        resolvedCache = live;
        try {
          await providerContext?.kvStore?.set("resolvedBaseUrl", live);
        } catch {}
        return live;
      }
    }
  }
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
