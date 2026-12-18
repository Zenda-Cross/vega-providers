import { getBaseUrl } from "../getBaseUrl";

export const DEFAULT_KAA_BASE_URL = "https://kaa.al";

export const KAA_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Safari/537.36",
  Accept: "application/json, text/plain, */*",
};

const ORIGIN_CACHE_TTL_MS = 10 * 60 * 1000;
let cachedResolvedOrigin = "";
let cachedOriginExpiresAt = 0;

function normalizeOrigin(url: string): string {
  const trimmed = (url || "").trim().replace(/\/+$/, "");
  if (!trimmed) return "";
  try {
    return new URL(trimmed).origin;
  } catch {
    return trimmed;
  }
}

export function formatPoster(
  poster: { hq?: string; sm?: string; url?: string } | undefined,
  baseUrl: string,
): string {
  if (!poster) return "";
  if (poster.hq) return `${baseUrl}/image/poster/${poster.hq}.webp`;
  if (poster.sm) return `${baseUrl}/image/poster/${poster.sm}.webp`;
  if (poster.url) {
    return poster.url.startsWith("http")
      ? poster.url
      : `${baseUrl}/${poster.url.replace(/^\/+/, "")}`;
  }
  return "";
}

export async function probeRedirectOrigin(
  axios: any,
  candidateUrl: string,
  signal?: AbortSignal,
): Promise<string> {
  try {
    const res = await axios.get(`${candidateUrl}/`, {
      headers: KAA_HEADERS,
      maxRedirects: 0,
      validateStatus: (status: number) => status >= 200 && status < 400,
      signal,
    });
    const location = res?.headers?.location || res?.headers?.Location;
    if (location && [301, 302, 303, 307, 308].includes(res?.status)) {
      return normalizeOrigin(new URL(String(location), candidateUrl).origin);
    }
    const finalUrl = res?.request?.res?.responseUrl || res?.request?.responseURL;
    if (finalUrl) {
      return normalizeOrigin(finalUrl);
    }
  } catch {
    // Ignore probe errors and keep fallback origin
  }
  return "";
}

export async function resolveKaaBaseUrl(
  axios: any,
  signal?: AbortSignal,
  forceRefresh = false,
): Promise<string> {
  if (!forceRefresh && cachedResolvedOrigin && Date.now() < cachedOriginExpiresAt) {
    return cachedResolvedOrigin;
  }

  let configuredUrl = "";
  try {
    configuredUrl = normalizeOrigin(await getBaseUrl("kickAssAnime"));
  } catch {
    configuredUrl = "";
  }

  let origin = configuredUrl || DEFAULT_KAA_BASE_URL;
  const probed = await probeRedirectOrigin(axios, origin, signal);
  if (probed) {
    origin = probed;
  }

  cachedResolvedOrigin = origin;
  cachedOriginExpiresAt = Date.now() + ORIGIN_CACHE_TTL_MS;
  return origin;
}

export function setCachedKaaOrigin(origin: string): void {
  const normalized = normalizeOrigin(origin);
  if (!normalized) return;
  cachedResolvedOrigin = normalized;
  cachedOriginExpiresAt = Date.now() + ORIGIN_CACHE_TTL_MS;
}
