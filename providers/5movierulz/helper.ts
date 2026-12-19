import { ProviderContext } from "../types";

export const PROVIDER_NAME = "5MovieRulz";
export const DEFAULT_BASE_URL = "https://www.5movierulz.boutique";

export function normalizeText(value: string | undefined | null): string {
  return (value || "").replace(/\s+/g, " ").trim();
}

export function trimBaseUrl(baseUrl: string): string {
  return (baseUrl || "").replace(/\/+$/, "");
}

// Site hrefs sometimes contain a literal newline inside the URL.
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

type WafHeaders = Record<string, string>;

export async function getWithWAF(
  url: string,
  providerContext: ProviderContext,
  extraHeaders: WafHeaders = {},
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
