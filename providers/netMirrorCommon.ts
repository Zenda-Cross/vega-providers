import {
  EpisodeLink,
  Info,
  Link,
  Post,
  ProviderContext,
  Stream,
  TextTracks,
} from "./types";
import { attachHlsDownloadOptions } from "./hlsDownloadOptions";
import { toValidEpisode, toValidSeason } from "./tracking";

export type NetMirrorOtt = "" | "pv" | "hs";

export const DEFAULT_NETMIRROR_BASE_URL = "https://net90.cc";

const NETMIRROR_DISCOVERY_DOMAINS = [
  "https://mobiledetects.com",
  "https://mobiledetect.app",
  "https://mobidetect.art",
  "https://mobidetect.cc",
  "https://mobidetect.shop",
  "https://mobidetects.top",
];

const BASE_URL_CACHE_KEY = "netmirror_base_url";
const BASE_URL_CACHE_TTL_MS = 3600000;
const CF_SESSION_TTL_MS = 43200000;

export const NETMIRROR_APP_UA =
  "Mozilla/5.0 (Linux; Android 13; Pixel 5 Build/TQ3A.230901.001; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/144.0.7559.132 Safari/537.36 /OS.Gatu v3.0";

interface NetMirrorCfSession {
  cookies: string;
  userAgent: string;
  ts: number;
  sessionToken?: string;
}

const decodeBase64Utf8 = (value: string): string => {
  const normalized = String(value || "")
    .trim()
    .replace(/-/g, "+")
    .replace(/_/g, "/");
  if (!normalized) return "";
  const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "=");
  if (typeof atob === "function") {
    const binary = atob(padded);
    if (typeof TextDecoder === "function") {
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }
      return new TextDecoder().decode(bytes);
    }
    return binary;
  }
  if (typeof Buffer !== "undefined") {
    return Buffer.from(padded, "base64").toString("utf-8");
  }
  return "";
};

const extractOrigin = (rawUrl: unknown): string | undefined => {
  if (typeof rawUrl !== "string") return undefined;
  const trimmed = rawUrl.trim();
  if (!/^https?:\/\//i.test(trimmed)) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return undefined;
    }
    return parsed.origin;
  } catch {
    return undefined;
  }
};

const parseJsonBody = <T = any>(data: unknown): T | null => {
  if (data && typeof data === "object") {
    return data as T;
  }
  if (typeof data === "string") {
    const trimmed = data.trim();
    if (!trimmed || trimmed.startsWith("<")) return null;
    try {
      const parsed = JSON.parse(trimmed);
      return parsed && typeof parsed === "object" ? (parsed as T) : null;
    } catch {
      return null;
    }
  }
  return null;
};

// Discovery can return a connection-check page instead of a mobile API URL.
const resolveDiscoveryOrigin = async (
  url: string,
  providerContext: ProviderContext
): Promise<string | undefined> => {
  const target = new URL(url);
  if (target.pathname !== "/check.php") return extractOrigin(url);
  if (!/^https:\/\/net\d+\.cc$/.test(target.origin)) return;

  const { data } = await providerContext.axios.get(target.href, {
    headers: providerContext.commonHeaders,
    timeout: 3500,
    responseType: "text",
  });
  if (typeof data !== "string") return;
  const match = data.match(/\bCHECK_URL\s*=\s*["'](https:\/\/net\d+\.cc)\/block-check\.php["']/);
  return match?.[1];
};

let resolvedBaseUrlCache: { baseUrl: string; ts: number } | null = null;
let inFlightBaseUrl: Promise<string> | null = null;

const getBaseUrlOverride = async (
  providerContext?: ProviderContext
): Promise<string | undefined> => {
  try {
    if (providerContext?.kvStore) {
      const override = await providerContext.kvStore.get<string>("baseUrlOverride");
      if (override && override.trim().startsWith("http")) {
        return override.trim().replace(/\/+$/, "");
      }
    }
  } catch {}
  return undefined;
};

const cacheResolvedBaseUrl = async (
  providerContext: ProviderContext | undefined,
  origin: string
): Promise<void> => {
  const cleanOrigin = extractOrigin(origin);
  if (!cleanOrigin) return;
  resolvedBaseUrlCache = { baseUrl: cleanOrigin, ts: Date.now() };
  try {
    if (providerContext?.kvStore) {
      await providerContext.kvStore.set(BASE_URL_CACHE_KEY, resolvedBaseUrlCache);
    }
  } catch {}
};

export const getNetMirrorBaseUrl = async (
  providerContext?: ProviderContext,
  options?: { forceRefresh?: boolean }
): Promise<string> => {
  const override = await getBaseUrlOverride(providerContext);
  if (override) {
    return override;
  }

  const now = Date.now();
  if (!options?.forceRefresh) {
    if (resolvedBaseUrlCache && now - resolvedBaseUrlCache.ts < BASE_URL_CACHE_TTL_MS) {
      return resolvedBaseUrlCache.baseUrl;
    }
    try {
      if (providerContext?.kvStore) {
        const cached = await providerContext.kvStore.get<{
          baseUrl: string;
          ts: number;
        }>(BASE_URL_CACHE_KEY);
        const cachedOrigin = extractOrigin(cached?.baseUrl);
        if (
          cachedOrigin &&
          cachedOrigin !== "https://net9000.cc" &&
          typeof cached?.ts === "number" &&
          now - cached.ts < BASE_URL_CACHE_TTL_MS
        ) {
          resolvedBaseUrlCache = { baseUrl: cachedOrigin, ts: cached.ts };
          return cachedOrigin;
        }
      }
    } catch {}
  }

  if (typeof providerContext?.axios?.get === "function") {
    if (!inFlightBaseUrl) {
      inFlightBaseUrl = (async (): Promise<string> => {
        for (const domain of NETMIRROR_DISCOVERY_DOMAINS) {
          try {
            const res = await providerContext.axios.get(`${domain}/check.php`, {
              headers: {
                "User-Agent": NETMIRROR_APP_UA,
                "X-Requested-With": "com.netmirror.app",
                Accept: "application/json, text/plain, */*",
              },
              validateStatus: () => true,
              timeout: 3500,
            });
            const body = parseJsonBody<{ token_hash?: string }>(res?.data);
            if (body?.token_hash) {
              const decodedUrl = decodeBase64Utf8(body.token_hash);
              const origin = await resolveDiscoveryOrigin(decodedUrl, providerContext);
              if (origin) {
                await cacheResolvedBaseUrl(providerContext, origin);
                return origin;
              }
            }
          } catch {}
        }
        return DEFAULT_NETMIRROR_BASE_URL;
      })().finally(() => {
        inFlightBaseUrl = null;
      });
    }
    return inFlightBaseUrl;
  }

  return DEFAULT_NETMIRROR_BASE_URL;
};

export const getNetMirrorMobileHeaders = (
  baseUrl: string,
  cookieStr?: string,
  userAgent?: string
) => {
  const normalizedBase = baseUrl.replace(/\/+$/, "");
  const headers: Record<string, string> = {
    "User-Agent": userAgent || NETMIRROR_APP_UA,
    Referer: `${normalizedBase}/home`,
    Origin: normalizedBase,
    Accept: "application/json, text/plain, */*",
  };
  if (cookieStr) {
    headers["Cookie"] = cookieStr;
  }
  return headers;
};

export const mergeCookieHeaders = (...parts: Array<string | undefined>): string => {
  const cookies = new Map<string, string>();
  for (const part of parts) {
    if (!part || typeof part !== "string") continue;
    for (const segment of part.split(";")) {
      const trimmed = segment.trim();
      if (!trimmed) continue;
      const eq = trimmed.indexOf("=");
      if (eq <= 0) continue;
      const name = trimmed.slice(0, eq).trim();
      const value = trimmed.slice(eq + 1).trim();
      if (!name) continue;
      cookies.set(name, value);
    }
  }
  return Array.from(cookies.entries())
    .map(([name, value]) => `${name}=${value}`)
    .join("; ");
};

const MANAGED_COOKIE_NAMES = new Set([
  "ott",
  "hd",
  "addhash",
  "ext_name",
  "t_hash_t",
]);

export const stripNetMirrorManagedCookies = (cookieStr: string): string => {
  if (!cookieStr || typeof cookieStr !== "string") return "";
  const kept: string[] = [];
  for (const segment of cookieStr.split(";")) {
    const trimmed = segment.trim();
    if (!trimmed) continue;
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    const name = trimmed.slice(0, eq).trim().toLowerCase();
    if (!MANAGED_COOKIE_NAMES.has(name)) {
      kept.push(trimmed);
    }
  }
  return kept.join("; ");
};

const extractCookiesFromWebViewResult = (wafResult: any): string => {
  if (typeof wafResult?.cookies === "string" && wafResult.cookies.trim()) {
    return wafResult.cookies.trim();
  }
  const map = wafResult?.cookieMap;
  if (map && typeof map === "object") {
    return Object.entries(map)
      .filter(([k, v]) => Boolean(k) && v !== undefined && v !== null)
      .map(([k, v]) => `${k}=${String(v)}`)
      .join("; ");
  }
  return "";
};

const sharesRegistrableDomain = (originA: string, originB: string): boolean => {
  try {
    const hostA = new URL(originA).hostname.toLowerCase();
    const hostB = new URL(originB).hostname.toLowerCase();
    if (hostA === hostB) return true;
    if (hostA.endsWith(`.${hostB}`) || hostB.endsWith(`.${hostA}`)) return true;
    const partsA = hostA.split(".");
    const partsB = hostB.split(".");
    if (partsA.length >= 2 && partsB.length >= 2) {
      return partsA.slice(-2).join(".") === partsB.slice(-2).join(".");
    }
  } catch {}
  return false;
};

const getHeaderValue = (headers: any, targetName: string): string => {
  if (!headers || typeof headers !== "object") return "";
  if (typeof headers.get === "function") {
    return String(headers.get(targetName) || "");
  }
  const needle = targetName.toLowerCase();
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === needle && value !== undefined && value !== null) {
      return Array.isArray(value) ? value.join(", ") : String(value);
    }
  }
  return "";
};

const getSetCookieList = (headers: any): string[] => {
  if (!headers || typeof headers !== "object") return [];
  const raw =
    headers["set-cookie"] ||
    headers["Set-Cookie"] ||
    headers["x-set-cookie"] ||
    headers["X-Set-Cookie"] ||
    (typeof headers.get === "function"
      ? headers.get("set-cookie") || headers.get("x-set-cookie")
      : undefined);
  if (!raw) return [];
  return Array.isArray(raw) ? raw.map(String) : [String(raw)];
};

export const isCloudflareChallenge = (response: any): boolean => {
  if (!response) return false;
  const cfMitigated = getHeaderValue(response.headers, "cf-mitigated");
  if (cfMitigated.toLowerCase() === "challenge") {
    return true;
  }
  const data = typeof response.data === "string" ? response.data : "";
  if (
    /<title>\s*(?:Just a moment|Attention Required)[^<]*<\/title>|<form[^>]+id=["']challenge-form["']|id=["']cf-challenge-running["']|challenges\.cloudflare\.com\/turnstile|\/cdn-cgi\/challenge-platform/i.test(
      data
    )
  ) {
    return true;
  }
  const server = getHeaderValue(response.headers, "server");
  return response.status === 403 && server.toLowerCase().includes("cloudflare");
};

export const extractNetMirrorVerifyConfig = (
  html: string,
  baseUrl: string,
  addhash: string,
  rand: number = Math.random()
): { userverUrl: string; verifyUrl: string; verifyField: string } => {
  const normalizedBase = baseUrl.replace(/\/+$/, "");
  const hostDomain = normalizedBase.replace(/^https?:\/\//, "").replace(/\/.*$/, "");
  const activeHtml = String(html || "")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^[ \t]*\/\/.*$/gm, "");

  const vsiteMatch = activeHtml.match(/\b(?:var|let|const)\s+Vsite2?\s*=\s*["']([^"']+)["']/);
  const vsite = vsiteMatch ? vsiteMatch[1] : "userver";

  const quryMatch = activeHtml.match(/\b(?:var|let|const)\s+Qury\s*=\s*["']([^"']+)["']/);
  const qury = quryMatch ? quryMatch[1] : "ffr455";

  const msiteDynMatch = activeHtml.match(
    /\b(?:var|let|const)\s+Msite\s*=\s*["'](https?:\/\/)["']\s*\+\s*Vsite2?\s*\+\s*["']([^"']+)["']/
  );
  const msiteLitMatch = activeHtml.match(
    /\b(?:var|let|const)\s+Msite\s*=\s*["'](https?:\/\/[^"']+)["']/
  );
  const msite = msiteDynMatch
    ? `${msiteDynMatch[1]}${vsite}${msiteDynMatch[2]}`
    : msiteLitMatch
    ? msiteLitMatch[1]
    : `https://${vsite}.${hostDomain}/`;

  let userverUrl = "";
  const caseAMatch = activeHtml.match(
    /window\.open\(\s*Msite\s*\+\s*["']([^"']*?)["']\s*\+\s*Qury\s*\+\s*["']([^"']*?)["']\s*\+\s*\w+(?:\s*\+\s*["']([^"']*?)["'])?/
  );
  if (caseAMatch) {
    const sep1 = caseAMatch[1] || "";
    const sep2 = caseAMatch[2] || "";
    const suffix = caseAMatch[3] || "";
    userverUrl = `${msite}${sep1}${qury}${sep2}${addhash}${suffix}${
      suffix.endsWith("=") ? String(rand) : ""
    }`;
  } else {
    const caseBMatch = activeHtml.match(
      /(?:window\.open\(\s*|window\.location(?:\.href)?\s*=\s*)["'](https?:\/\/[^"']+|\/[^"']+)["']\s*\+\s*addhash\w*(?:\s*\+\s*["']([^"']*)["'])?/
    );
    if (caseBMatch) {
      const rawPrefix = caseBMatch[1];
      const prefixUrl = rawPrefix.startsWith("/")
        ? `${normalizedBase}${rawPrefix}`
        : rawPrefix;
      const suffix = caseBMatch[2] || "";
      userverUrl = `${prefixUrl}${addhash}${suffix}${
        suffix.endsWith("=") ? String(rand) : ""
      }`;
    } else {
      userverUrl = `${msite.replace(/\/?$/, "/")}?${qury}=${addhash}&a=y&t=${rand}`;
    }
  }

  const ajaxMatch = activeHtml.match(
    /\$\.ajax\(\s*\{[\s\S]*?url\s*:\s*["']([^"']*verify[^"']*)["'][\s\S]*?data\s*:\s*\{\s*([a-zA-Z0-9_]+)\s*:/
  );
  let verifyUrl = `${normalizedBase}/mobile/verify2.php`;
  let verifyField = "verify";
  if (ajaxMatch) {
    const verifyPath = ajaxMatch[1];
    verifyUrl = verifyPath.startsWith("http")
      ? verifyPath
      : verifyPath.startsWith("/")
      ? `${normalizedBase}${verifyPath}`
      : `${normalizedBase}/${verifyPath}`;
    verifyField = ajaxMatch[2] || "verify";
  }

  return { userverUrl, verifyUrl, verifyField };
};

const extractHeaderSessionToken = (headers: any): string | undefined => {
  for (const cookie of getSetCookieList(headers)) {
    const token = usableSessionToken(cookie.match(/t_hash_t=([^;]+)/)?.[1]);
    if (token) return token;
  }
  return undefined;
};

const buildPollCookie = (addhash: string, initialCookie: string): string =>
  mergeCookieHeaders(
    "ext_name=ojplmecpdpgccookcobabopnaifgidhf",
    initialCookie,
    `addhash=${encodeURIComponent(addhash)}`
  );

const readJarSessionToken = async (
  providerContext: ProviderContext,
  baseUrl: string
): Promise<string | undefined> => {
  try {
    if (!providerContext.getCookies) return undefined;
    const siteCookies = await providerContext.getCookies(baseUrl);
    return usableSessionToken(siteCookies?.t_hash_t);
  } catch {
    return undefined;
  }
};

const persistSessionToken = async (
  kvStore: ProviderContext["kvStore"] | undefined,
  token: string
): Promise<void> => {
  if (!kvStore) return;
  try {
    await kvStore.set("t_hash_t", token);
    await kvStore.set("t_hash_t_data", { token, ts: Date.now() });
  } catch {}
};

const siteCfCache = new Map<string, NetMirrorCfSession>();
const cfChallengePromises = new Map<string, Promise<NetMirrorCfSession | null>>();

const readSiteCfSession = async (
  providerContext: ProviderContext,
  origin: string
): Promise<NetMirrorCfSession | undefined> => {
  const normalizedOrigin = extractOrigin(origin) || origin.replace(/\/+$/, "");
  const now = Date.now();
  const mem = siteCfCache.get(normalizedOrigin);
  if (mem) {
    if (now - mem.ts < CF_SESSION_TTL_MS && /cf_clearance=/i.test(mem.cookies)) {
      return mem;
    }
    siteCfCache.delete(normalizedOrigin);
  }

  const cfCacheKey = `netmirror_cf:${normalizedOrigin}`;
  try {
    if (providerContext.kvStore) {
      const cached = await providerContext.kvStore.get<NetMirrorCfSession>(cfCacheKey);
      if (
        cached &&
        typeof cached.cookies === "string" &&
        typeof cached.ts === "number" &&
        now - cached.ts < CF_SESSION_TTL_MS
      ) {
        const cleanedCookies = stripNetMirrorManagedCookies(cached.cookies);
        if (/cf_clearance=/i.test(cleanedCookies)) {
          const session: NetMirrorCfSession = {
            cookies: cleanedCookies,
            userAgent: cached.userAgent || NETMIRROR_APP_UA,
            ts: cached.ts,
          };
          siteCfCache.set(normalizedOrigin, session);
          return session;
        }
      }
    }
  } catch {}

  return undefined;
};

const clearSiteCfSession = async (
  providerContext: ProviderContext,
  origin: string
): Promise<void> => {
  const normalizedOrigin = extractOrigin(origin) || origin.replace(/\/+$/, "");
  siteCfCache.delete(normalizedOrigin);
  try {
    if (providerContext.kvStore) {
      await providerContext.kvStore.delete(`netmirror_cf:${normalizedOrigin}`);
    }
  } catch {}
};

const solveSiteCloudflare = (
  providerContext: ProviderContext,
  origin: string,
  challengeUrl: string,
  signal?: AbortSignal
): Promise<NetMirrorCfSession | null> => {
  const normalizedOrigin = extractOrigin(origin) || origin.replace(/\/+$/, "");
  const existing = cfChallengePromises.get(normalizedOrigin);
  if (existing) {
    return existing;
  }

  const promise = (async (): Promise<NetMirrorCfSession | null> => {
    await clearSiteCfSession(providerContext, normalizedOrigin);
    if (signal?.aborted || typeof providerContext.openWebView !== "function") {
      console.log(
        "NetMirror requires Cloudflare WebView verification or manual t_hash_t in Provider Settings."
      );
      return null;
    }

    try {
      const wafResult = await providerContext.openWebView(challengeUrl, {
        title: "Verify NetMirror",
        description: "Complete the Cloudflare security check to continue.",
        headers: {
          "User-Agent": NETMIRROR_APP_UA,
          "X-Requested-With": "com.netmirror.app",
        },
        waitForCookie: "cf_clearance",
        force: true,
        timeoutMs: 120000,
      });

      const rawCookies = extractCookiesFromWebViewResult(wafResult);
      const rawToken =
        wafResult?.cookieMap?.t_hash_t ??
        rawCookies.match(/(?:^|;\s*)t_hash_t=([^;]+)/)?.[1];
      const usableToken = usableSessionToken(rawToken);
      if (usableToken) {
        await persistSessionToken(providerContext.kvStore, usableToken);
      }

      const cleanedCookies = stripNetMirrorManagedCookies(rawCookies);
      const renderedOk =
        Boolean(wafResult?.data) && !isCloudflareChallenge({ data: wafResult.data });
      const hasClearance = /cf_clearance=/i.test(cleanedCookies);
      if (!hasClearance && !renderedOk) {
        return null;
      }

      const session: NetMirrorCfSession = {
        cookies: cleanedCookies,
        userAgent: wafResult?.userAgent || NETMIRROR_APP_UA,
        ts: Date.now(),
      };
      if (hasClearance) {
        siteCfCache.set(normalizedOrigin, session);
        if (providerContext.kvStore) {
          try {
            await providerContext.kvStore.set(`netmirror_cf:${normalizedOrigin}`, session);
          } catch {}
        }
      }

      return {
        ...session,
        ...(usableToken ? { sessionToken: usableToken } : {}),
      };
    } catch {
      return null;
    }
  })().finally(() => {
    if (cfChallengePromises.get(normalizedOrigin) === promise) {
      cfChallengePromises.delete(normalizedOrigin);
    }
  });

  cfChallengePromises.set(normalizedOrigin, promise);
  return promise;
};

interface NetMirrorRequestOptions {
  method?: "get" | "post";
  baseUrl: string;
  path: string;
  data?: string;
  cookieStr?: string;
  extraHeaders?: Record<string, string>;
  signal?: AbortSignal;
  timeout?: number;
  allowCloudflarePrompt?: boolean;
  maxRedirects?: number;
}

const buildTargetUrl = (baseOrigin: string, pathOrUrl: string): string => {
  if (/^https?:\/\//i.test(pathOrUrl)) {
    return pathOrUrl;
  }
  const cleanOrigin = baseOrigin.replace(/\/+$/, "");
  const cleanPath = pathOrUrl.startsWith("/") ? pathOrUrl : `/${pathOrUrl}`;
  return `${cleanOrigin}${cleanPath}`;
};

const toRelativePath = (pathOrUrl: string): string => {
  if (!/^https?:\/\//i.test(pathOrUrl)) {
    return pathOrUrl.startsWith("/") ? pathOrUrl : `/${pathOrUrl}`;
  }
  try {
    const parsed = new URL(pathOrUrl);
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return pathOrUrl;
  }
};

const buildRequestHeaders = (
  origin: string,
  cfSession: NetMirrorCfSession | undefined,
  opts: NetMirrorRequestOptions,
  injectSessionToken?: string
): Record<string, string> => {
  const initialOrigin = extractOrigin(opts.baseUrl) || opts.baseUrl.replace(/\/+$/, "");
  const baseHeaders = getNetMirrorMobileHeaders(origin, undefined, cfSession?.userAgent);
  const extra = opts.extraHeaders ? { ...opts.extraHeaders } : {};
  let extraCookie = "";
  for (const key of Object.keys(extra)) {
    const lower = key.toLowerCase();
    if (lower === "cookie") {
      extraCookie = mergeCookieHeaders(extraCookie, extra[key]);
      delete extra[key];
    } else if (
      origin !== initialOrigin &&
      (lower === "referer" || lower === "origin") &&
      typeof extra[key] === "string" &&
      extra[key].startsWith(initialOrigin)
    ) {
      extra[key] = origin + extra[key].slice(initialOrigin.length);
    }
  }
  const tokenFallback =
    injectSessionToken && !/(?:^|;\s*)t_hash_t=/i.test(opts.cookieStr || "")
      ? `t_hash_t=${injectSessionToken}`
      : undefined;
  const mergedCookie = mergeCookieHeaders(
    cfSession?.cookies,
    tokenFallback,
    extraCookie,
    opts.cookieStr
  );
  const headers: Record<string, string> = {
    ...baseHeaders,
    ...extra,
  };
  if (mergedCookie) {
    headers.Cookie = mergedCookie;
  }
  return headers;
};

const executeNetMirrorAxios = async (
  providerContext: ProviderContext,
  method: "get" | "post",
  url: string,
  headers: Record<string, string>,
  opts: NetMirrorRequestOptions
): Promise<any> => {
  const config: any = {
    signal: opts.signal,
    headers,
    validateStatus: () => true,
    timeout: opts.timeout ?? 10000,
  };
  if (typeof opts.maxRedirects === "number") {
    config.maxRedirects = opts.maxRedirects;
  }
  try {
    return method === "post"
      ? await providerContext.axios.post(url, opts.data ?? "", config)
      : await providerContext.axios.get(url, config);
  } catch (err: any) {
    if (err?.response) {
      return err.response;
    }
    throw err;
  }
};

export const netMirrorRequest = async (
  providerContext: ProviderContext,
  opts: NetMirrorRequestOptions
): Promise<{ response: any; baseUrl: string }> => {
  let activeOrigin = extractOrigin(opts.baseUrl) || opts.baseUrl.replace(/\/+$/, "");
  const method = opts.method ?? "get";
  let cfSession = await readSiteCfSession(providerContext, activeOrigin);
  let targetUrl = buildTargetUrl(activeOrigin, opts.path);

  let response = await executeNetMirrorAxios(
    providerContext,
    method,
    targetUrl,
    buildRequestHeaders(activeOrigin, cfSession, opts),
    opts
  );

  // If the domain rotated and redirected cross-origin (which strips cookies and converts POST -> GET),
  // heal the cached base URL and replay the request directly against the new origin.
  const responseUrl =
    response?.request?.res?.responseUrl || response?.request?.responseURL;
  const redirectedOrigin = extractOrigin(responseUrl);
  if (redirectedOrigin && redirectedOrigin !== activeOrigin) {
    let redirectedPath = "";
    try {
      redirectedPath = new URL(responseUrl).pathname;
    } catch {}
    const isNetMirrorPath = /^\/(?:mobile\/|home\b|play\.php|playlist\.php)/i.test(
      redirectedPath
    );
    if (isNetMirrorPath && !(await getBaseUrlOverride(providerContext))) {
      await cacheResolvedBaseUrl(providerContext, redirectedOrigin);
      activeOrigin = redirectedOrigin;
      cfSession = await readSiteCfSession(providerContext, activeOrigin);
      targetUrl = buildTargetUrl(activeOrigin, toRelativePath(opts.path));
      response = await executeNetMirrorAxios(
        providerContext,
        method,
        targetUrl,
        buildRequestHeaders(activeOrigin, cfSession, opts),
        opts
      );
    }
  }

  if (isCloudflareChallenge(response)) {
    await clearSiteCfSession(providerContext, activeOrigin);
    if (opts.allowCloudflarePrompt !== false && !opts.signal?.aborted) {
      const freshCf = await solveSiteCloudflare(
        providerContext,
        activeOrigin,
        `${activeOrigin}/mobile/home?app=1`,
        opts.signal
      );
      if (freshCf) {
        response = await executeNetMirrorAxios(
          providerContext,
          method,
          targetUrl,
          buildRequestHeaders(activeOrigin, freshCf, opts, freshCf.sessionToken),
          opts
        );
      }
    }
  }

  return { response, baseUrl: activeOrigin };
};

const triggerNetMirrorUserver = async (
  providerContext: ProviderContext,
  baseUrl: string,
  userverUrl: string,
  initialCookie: string
): Promise<boolean> => {
  const { axios, kvStore } = providerContext;
  let userverOrigin = "";
  try {
    userverOrigin = new URL(userverUrl).origin;
  } catch {
    userverOrigin = baseUrl.replace(/\/+$/, "");
  }
  const cfCacheKey = `netmirror_cf:${userverOrigin}`;

  let cachedCf: { cookies: string; userAgent: string; ts: number } | undefined;
  try {
    if (kvStore) {
      cachedCf = await kvStore.get<{ cookies: string; userAgent: string; ts: number }>(
        cfCacheKey
      );
    }
  } catch {}

  if (!cachedCf && sharesRegistrableDomain(userverOrigin, baseUrl)) {
    cachedCf = await readSiteCfSession(providerContext, baseUrl);
  }

  let initialRes: any;
  try {
    initialRes = await axios.get(userverUrl, {
      headers: {
        "User-Agent": cachedCf?.userAgent || NETMIRROR_APP_UA,
        Referer: `${baseUrl}/mobile/home?app=1`,
        Cookie: mergeCookieHeaders(cachedCf?.cookies, initialCookie),
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      },
      maxRedirects: 0,
      validateStatus: () => true,
      timeout: 6000,
    });
  } catch (err: any) {
    if (err?.response && isCloudflareChallenge(err.response)) {
      initialRes = err.response;
    } else {
      return false;
    }
  }

  if (!isCloudflareChallenge(initialRes)) {
    return true;
  }

  try {
    if (kvStore) {
      await kvStore.delete(cfCacheKey);
    }
  } catch {}

  if (typeof providerContext.openWebView !== "function") {
    console.log(
      "NetMirror userver requires Cloudflare WebView verification or manual t_hash_t in Provider Settings."
    );
    return false;
  }

  try {
    const wafResult = await providerContext.openWebView(userverUrl, {
      title: "Verify NetMirror",
      description: "Complete the Cloudflare security check to unlock NetMirror.",
      waitForCookie: "cf_clearance",
      force: true,
      timeoutMs: 120000,
    });

    if (wafResult?.cookies && /cf_clearance=/i.test(wafResult.cookies) && kvStore) {
      try {
        await kvStore.set(cfCacheKey, {
          cookies: wafResult.cookies,
          userAgent: wafResult.userAgent || "",
          ts: Date.now(),
        });
      } catch {}
    }

    await axios
      .get(userverUrl, {
        headers: {
          ...(wafResult?.userAgent ? { "User-Agent": wafResult.userAgent } : {}),
          Referer: `${baseUrl}/mobile/home?app=1`,
          Cookie: mergeCookieHeaders(wafResult?.cookies, initialCookie),
          Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        },
        maxRedirects: 0,
        validateStatus: () => true,
        timeout: 6000,
      })
      .catch(() => null);

    return true;
  } catch (err: any) {
    const msg = String(err?.message || err || "");
    if (/navigated to another website/i.test(msg)) {
      return true;
    }
    return false;
  }
};

export const unlockNetMirrorMobileSession = async (
  providerContext: ProviderContext,
  baseUrl: string,
  options?: {
    pollIntervalMs?: number;
    maxWaitMs?: number;
    maxWaitingClickPolls?: number;
  }
): Promise<string | undefined> => {
  const { kvStore } = providerContext;
  const pollIntervalMs = options?.pollIntervalMs ?? 2000;
  const maxWaitMs = options?.maxWaitMs ?? 45000;
  const maxWaitingClickPolls = options?.maxWaitingClickPolls ?? 5;

  try {
    const { response: homeRes, baseUrl: effectiveBaseUrl } = await netMirrorRequest(
      providerContext,
      {
        method: "get",
        baseUrl,
        path: "/mobile/home?app=1",
        extraHeaders: {
          "X-Requested-With": "com.netmirror.app",
          Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        },
        timeout: 8000,
        allowCloudflarePrompt: true,
      }
    );

    if (isCloudflareChallenge(homeRes)) {
      return undefined;
    }

    const initialCookie = getSetCookieList(homeRes.headers)
      .map((c: string) => c.split(";")[0].trim())
      .filter(Boolean)
      .join("; ");

    // A session can already be verified (e.g. another mirror unlocked it).
    // Cache a returned token even when the page has no verification form.
    const directToken = extractHeaderSessionToken(homeRes.headers);
    if (directToken) {
      await persistSessionToken(kvStore, directToken);
      return directToken;
    }

    const html = typeof homeRes.data === "string" ? homeRes.data : "";
    const matchAddHash = html.match(/data-addhash=["']([^"']+)["']/);
    const addhash = matchAddHash ? matchAddHash[1] : null;

    if (!addhash) {
      const jarToken = await readJarSessionToken(providerContext, effectiveBaseUrl);
      if (jarToken) {
        await persistSessionToken(kvStore, jarToken);
        return jarToken;
      }
      return undefined;
    }

    const { userverUrl, verifyUrl, verifyField } = extractNetMirrorVerifyConfig(
      html,
      effectiveBaseUrl,
      addhash
    );

    const triggered = await triggerNetMirrorUserver(
      providerContext,
      effectiveBaseUrl,
      userverUrl,
      initialCookie
    );
    if (!triggered) {
      return undefined;
    }

    // Poll verify endpoint until verified (server timer runs ~20-25 seconds)
    const pollCookie = buildPollCookie(addhash, initialCookie);
    const verifyOrigin = extractOrigin(verifyUrl) || effectiveBaseUrl;
    const startTime = Date.now();
    let verifiedToken: string | undefined;
    let waitingClickCount = 0;

    while (Date.now() - startTime < maxWaitMs) {
      if (pollIntervalMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, pollIntervalMs));
      }
      try {
        const { response: vRes } = await netMirrorRequest(providerContext, {
          method: "post",
          baseUrl: verifyOrigin,
          path: verifyUrl,
          data: `${verifyField}=${encodeURIComponent(addhash)}`,
          cookieStr: pollCookie,
          extraHeaders: {
            "X-Requested-With": "XMLHttpRequest",
            "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
            Referer: `${effectiveBaseUrl}/mobile/home`,
            Origin: effectiveBaseUrl,
          },
          timeout: 5000,
          allowCloudflarePrompt: false,
        });

        const vData = parseJsonBody<{ statusup?: string; c?: string }>(vRes.data);
        verifiedToken =
          extractHeaderSessionToken(vRes.headers) ||
          (await readJarSessionToken(providerContext, effectiveBaseUrl));

        if (verifiedToken) {
          break;
        }

        if (isCloudflareChallenge(vRes)) {
          break;
        }

        const statusUp = vData?.statusup || "";
        if (statusUp.toLowerCase().includes("all done")) {
          // In the browser, 'location.reload()' is called upon 'All Done', which refreshes the cookie
          const reloadRes = await netMirrorRequest(providerContext, {
            method: "get",
            baseUrl: effectiveBaseUrl,
            path: "/mobile/home?app=1",
            cookieStr: pollCookie,
            extraHeaders: {
              "X-Requested-With": "com.netmirror.app",
              Accept:
                "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
            },
            timeout: 6000,
            allowCloudflarePrompt: false,
          })
            .then((r) => r.response)
            .catch(() => null);

          verifiedToken =
            extractHeaderSessionToken(reloadRes?.headers) ||
            (await readJarSessionToken(providerContext, effectiveBaseUrl));
          break;
        }

        if (/waiting for your ads click/i.test(statusUp)) {
          waitingClickCount++;
          if (waitingClickCount >= maxWaitingClickPolls) {
            break;
          }
        } else {
          waitingClickCount = 0;
        }
      } catch {}
    }

    if (verifiedToken) {
      await persistSessionToken(kvStore, verifiedToken);
    }

    return verifiedToken;
  } catch (err: any) {
    console.log("Mobile ad verification notice:", err?.message || err);
    return undefined;
  }
};

const unlockPromises = new Map<string, Promise<string | undefined>>();

const unlockSharedSession = (
  providerContext: ProviderContext,
  baseUrl: string
): Promise<string | undefined> => {
  let promise = unlockPromises.get(baseUrl);
  if (!promise) {
    promise = unlockNetMirrorMobileSession(providerContext, baseUrl).finally(() => {
      unlockPromises.delete(baseUrl);
    });
    unlockPromises.set(baseUrl, promise);
  }
  return promise;
};

// The server owns the token format. Only reject a known failure marker or an
// identifiable expired Unix timestamp; opaque/manual tokens are valid inputs.
const usableSessionToken = (value: unknown): string | undefined => {
  if (typeof value !== "string" || !value.trim()) return undefined;
  let token = value.trim();
  try { token = decodeURIComponent(token); } catch {}
  if (token.includes("::99")) return undefined;
  const timestamp = token.split("::")[2];
  if (timestamp && /^\d{10}$/.test(timestamp) &&
      Date.now() / 1000 - Number(timestamp) >= 43200) return undefined;
  return token;
};

export const getNetMirrorCookie = async (
  providerContext: ProviderContext,
  ott: NetMirrorOtt,
  unlockIfMissing = true
): Promise<string> => {
  const { kvStore } = providerContext;
  const baseUrl = await getNetMirrorBaseUrl(providerContext);
  const ottCookie = ott === "hs" ? "dp" : ott === "pv" ? "pv" : "nf";

  let t_hash_t: string | undefined;
  try {
    if (kvStore) {
      const cached = await kvStore.get<{ token: string; ts: number }>("t_hash_t_data");
      const userToken = usableSessionToken(await kvStore.get<string>("t_hash_t"));
      // A newly pasted setting takes precedence over an older automatic cache.
      if (userToken && userToken !== usableSessionToken(cached?.token)) {
        t_hash_t = userToken;
        await kvStore.set("t_hash_t_data", { token: t_hash_t, ts: Date.now() });
      }
      if (!t_hash_t && cached && Date.now() - cached.ts < 43200000) {
        t_hash_t = usableSessionToken(cached.token);
      }
    }
  } catch {}

  if (!t_hash_t) {
    t_hash_t = await readJarSessionToken(providerContext, baseUrl);
    if (t_hash_t) {
      await persistSessionToken(kvStore, t_hash_t);
    }
  }

  if (!t_hash_t && unlockIfMissing) {
    t_hash_t = await unlockSharedSession(providerContext, baseUrl);
    if (t_hash_t) {
      await persistSessionToken(kvStore, t_hash_t);
    }
  }

  // Never overwrite a shared valid site cookie with an empty token.
  return [t_hash_t ? `t_hash_t=${t_hash_t}` : "", "hd=on", `ott=${ottCookie}`]
    .filter(Boolean).join("; ");
};

export const resolveNewTvApiBase = async (
  providerContext: ProviderContext
): Promise<string> => {
  const { axios, kvStore } = providerContext;
  try {
    if (kvStore) {
      const cached = await kvStore.get<{ apiBase: string; ts: number }>("newtv_api_base");
      if (cached && cached.apiBase && Date.now() - cached.ts < 86400000) {
        return cached.apiBase;
      }
    }
  } catch {}

  for (const domain of NETMIRROR_DISCOVERY_DOMAINS) {
    try {
      const res = await axios.get(`${domain}/checknewtv.php`, {
        headers: {
          "X-Requested-With": "NetmirrorNewTV v1.0",
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:136.0) Gecko/20100101 Firefox/136.0 /OS.GatuNewTV v1.0",
          Accept: "application/json, text/plain, */*",
        },
        timeout: 4000,
      });

      const tokenHash = parseJsonBody<{ token_hash?: string }>(res.data)?.token_hash;
      if (tokenHash) {
        const apiBase = decodeBase64Utf8(tokenHash).trim().replace(/\/+$/, "");
        if (extractOrigin(apiBase)) {
          if (kvStore) {
            await kvStore.set("newtv_api_base", { apiBase, ts: Date.now() });
          }
          return apiBase;
        }
      }
    } catch {}
  }

  return "https://tv.imgcdn.kim";
};

export const getPosterUrl = (id: string, prefix: NetMirrorOtt): string => {
  if (prefix === "pv") {
    return id.length > 10
      ? `https://imgcdn.kim/pv/v/350/${id}.jpg`
      : `https://imgcdn.kim/pv/341/${id}.jpg`;
  }
  if (prefix === "hs") {
    return `https://imgcdn.kim/hs/v/166/${id}.jpg`;
  }
  return `https://imgcdn.kim/poster/v/${id}.jpg`;
};

export const getEpisodePosterUrl = (id: string, prefix: NetMirrorOtt): string => {
  if (prefix === "pv") {
    return `https://img.nfmirrorcdn.top/pvepimg/${id}.jpg`;
  }
  if (prefix === "hs") {
    return `https://imgcdn.kim/hsepimg/${id}.jpg`;
  }
  return `https://imgcdn.kim/poster/v/150/${id}.jpg`;
};

function parseSearchPosts(response: any, prefix: NetMirrorOtt): Post[] | undefined {
  if (!response || response.status < 200 || response.status >= 300 || isCloudflareChallenge(response)) {
    return undefined;
  }
  const body = parseJsonBody(response.data);
  const data = parseJsonBody(body?.data) ?? body;
  if (body?.error || body?.success === false || data?.error || data?.success === false) {
    return undefined;
  }
  const rows = Array.isArray(data) ? data : data?.searchResult ?? body?.searchResult;
  if (!Array.isArray(rows)) return undefined;

  const posts: Post[] = [];
  const seen = new Set<string>();
  for (const item of rows) {
    const service = String(item?.ott || "").toLowerCase();
    if (service && ["nf", "pv", "dp", "hs"].includes(service)) {
      const owner = service === "dp" ? "hs" : service === "nf" ? "" : service;
      if (owner !== prefix) continue;
    }
    const id = String(item?.id ?? "").trim();
    const title = String(item?.t || item?.title || "").trim();
    if (!id || id.includes("|") || !title || seen.has(id)) continue;
    seen.add(id);
    titleCache.set(id, title);
    const year = item.y || item.year || (item.r !== "Series" && item.r);
    posts.push({
      title,
      link: `${id}|${prefix}|${encodeURIComponent(title)}`,
      image: getPosterUrl(id, prefix),
      tag: year ? String(year) : undefined,
      aspectRatio: prefix === "pv" ? 16 / 9 : undefined,
    });
  }
  return rows.length && !posts.length ? undefined : posts;
}

// Vega runs catalog and search in separate workers. Keep a compact title index
// per origin and service so a failed search can still find recent catalog items.
const searchIndexKey = (baseUrl: string, prefix: NetMirrorOtt) =>
  `netmirror_titles:${baseUrl}|${prefix}`;

function searchText(value: string): string {
  return value.toLowerCase().normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, "");
}

const replaceOttCookie = (cookieStr: string, ott: string): string => {
  if (/(?:^|;\s*)ott=/i.test(cookieStr)) {
    return cookieStr.replace(/(^|;\s*)ott=[^;]*/i, `$1ott=${ott}`);
  }
  return mergeCookieHeaders(cookieStr, `ott=${ott}`);
};

export const netMirrorSearch = async ({
  searchQuery,
  page,
  prefix,
  signal,
  providerContext,
}: {
  searchQuery: string;
  page: number;
  prefix: NetMirrorOtt;
  providerValue?: string;
  signal?: AbortSignal;
  providerContext: ProviderContext;
}): Promise<Post[]> => {
  const query = searchQuery?.trim();
  const needle = searchText(query || "");
  if (!needle || signal?.aborted) return [];
  let baseUrl = await getNetMirrorBaseUrl(providerContext);
  let cookies = await getNetMirrorCookie(providerContext, prefix);
  const t = Math.round(Date.now() / 1000);
  const matches = (title: string) => searchText(title).includes(needle);
  const encodedQuery = encodeURIComponent(query);

  const buildAttempts = (cookieStr: string): Array<{ path: string; cookieStr: string }> => {
    const genericPath = `/mobile/search.php?s=${encodedQuery}&t=${t}`;
    if (prefix === "hs") {
      const hsPath = `/mobile/hs/search.php?s=${encodedQuery}&t=${t}`;
      const dpCookies = replaceOttCookie(cookieStr, "dp");
      const hsCookies = replaceOttCookie(cookieStr, "hs");
      return [
        { path: genericPath, cookieStr: dpCookies },
        { path: hsPath, cookieStr: dpCookies },
        { path: hsPath, cookieStr: hsCookies },
        { path: genericPath, cookieStr: hsCookies },
      ];
    }
    if (prefix === "pv") {
      return [
        { path: genericPath, cookieStr },
        { path: `/mobile/pv/search.php?s=${encodedQuery}&t=${t}`, cookieStr },
      ];
    }
    return [{ path: genericPath, cookieStr }];
  };

  let posts: Post[] | undefined;
  let sawValidResponse = false;
  let refreshedSession = false;
  let status: number | undefined;
  const candidateMap = new Map<string, Post>();
  const attempts = buildAttempts(cookies);

  for (let i = 0; i < attempts.length; i++) {
    if (signal?.aborted) return [];
    let attempt = attempts[i];
    try {
      let result = await netMirrorRequest(providerContext, {
        method: "get",
        baseUrl,
        path: attempt.path,
        cookieStr: attempt.cookieStr,
        signal,
        allowCloudflarePrompt: i === 0,
      });
      baseUrl = result.baseUrl;
      status = result.response?.status;

      if (!refreshedSession && isInvalidSessionBody(parseJsonBody(result.response?.data))) {
        refreshedSession = true;
        const freshCookies = await refreshNetMirrorSessionCookie(
          providerContext,
          baseUrl,
          prefix
        );
        if (freshCookies) {
          cookies = freshCookies;
          const updated = buildAttempts(cookies);
          for (let j = i; j < attempts.length; j++) attempts[j] = updated[j];
          attempt = attempts[i];
          result = await netMirrorRequest(providerContext, {
            method: "get",
            baseUrl,
            path: attempt.path,
            cookieStr: attempt.cookieStr,
            signal,
            allowCloudflarePrompt: false,
          });
          baseUrl = result.baseUrl;
          status = result.response?.status;
        }
      }

      const parsed = parseSearchPosts(result.response, prefix);
      if (parsed !== undefined) {
        sawValidResponse = true;
        posts = parsed;
        for (const post of parsed) {
          const id = post.link.split("|")[0];
          if (matches(post.title) && !candidateMap.has(id)) {
            candidateMap.set(id, post);
          }
        }
        // Stop early once we have matching candidates or when the primary endpoint returns
        // non-empty results for the default Netflix mirror.
        if (candidateMap.size > 0 || (prefix === "" && parsed.length > 0)) {
          cookies = attempt.cookieStr;
          break;
        }
      }
    } catch {
      // Try remaining endpoints/cookies or fall back to cached catalog titles.
    }
  }
  if (signal?.aborted) return [];

  if (sawValidResponse && !posts) posts = [];
  const candidates = Array.from(candidateMap.values());
  if (!sawValidResponse || (posts && posts.length > 0)) {
    const cached = await providerContext.kvStore?.get<{
      timestamp: number;
      titles: [string, string][];
    }>(searchIndexKey(baseUrl, prefix)).catch(() => undefined);
    const titles = new Map<string, string>();
    if (cached && Date.now() - cached.timestamp < 86400000) {
      for (const [id, title] of cached.titles) titles.set(id, title);
    } else if (posts && !candidates.length) {
      // A first search may only return recommendations, before the catalog has loaded.
      for (const tray of await getCachedHomeTrays(providerContext, prefix)) {
        for (const item of tray.items) {
          if (item.alt?.trim()) titles.set(item.id, item.alt.trim());
        }
      }
    }
    for (const post of candidates) titles.delete(post.link.split("|")[0]);
    for (const [id, title] of titles) {
      if (!matches(title)) continue;
      candidates.push({
        title,
        link: `${id}|${prefix}|${encodeURIComponent(title)}`,
        image: getPosterUrl(id, prefix),
        aspectRatio: prefix === "pv" ? 16 / 9 : undefined,
      });
    }
    if (!sawValidResponse && !candidates.length) {
      throw new Error(`NetMirror search unavailable${status ? ` (HTTP ${status})` : ""}.`);
    }
  }

  // Search is shared across services. Confirm the ID on the same service
  // that getMeta will use, including when the result omits its OTT field.
  // For DisneyMirror, try both ott=dp and ott=hs since Hotstar titles split across both.
  const prefixPath = prefix ? `${prefix}/` : "";
  const verifyCookieOrder =
    prefix === "hs"
      ? [
          cookies,
          /(?:^|;\s*)ott=hs/i.test(cookies)
            ? replaceOttCookie(cookies, "dp")
            : replaceOttCookie(cookies, "hs"),
        ]
      : [cookies];
  const verify = async (post: Post): Promise<Post | undefined> => {
    const id = post.link.split("|")[0];
    for (const cookieStr of verifyCookieOrder) {
      try {
        const { response } = await netMirrorRequest(providerContext, {
          method: "get",
          baseUrl,
          path: `/mobile/${prefixPath}post.php?id=${encodeURIComponent(id)}&t=${t}`,
          cookieStr,
          signal,
          timeout: 5000,
          allowCloudflarePrompt: false,
        });
        const details = readTitleResponse(response, "details");
        const title = typeof details.title === "string" ? details.title.trim() : "";
        if (!title) continue;
        if (!matches(title)) return;
        return { ...post, title, link: `${id}|${prefix}|${encodeURIComponent(title)}` };
      } catch {
        // Try alternate ott cookie for hs if available.
      }
    }
    return undefined;
  };

  const start = Math.max(0, ((page || 1) - 1) * 12);
  const batch = candidates.slice(start, start + 12);
  const results: Post[] = [];
  for (let i = 0; i < batch.length; i += 4) {
    if (signal?.aborted) return [];
    const checked = await Promise.all(batch.slice(i, i + 4).map(verify));
    for (const post of checked) if (post) results.push(post);
  }
  return results;
};

interface HomeTrayItem {
  id: string;
  image: string;
  alt?: string;
}

interface HomeTray {
  title: string;
  items: HomeTrayItem[];
}

const homeTrayCache = new Map<string, { trays: HomeTray[]; timestamp: number }>();
const inFlightHomeTrays = new Map<string, Promise<HomeTray[]>>();
const titleCache = new Map<string, string>();

const parseHtmlTrays = (html: string, cheerio: any): HomeTray[] => {
  const trays: HomeTray[] = [];
  if (!html || typeof html !== "string") return trays;

  if (cheerio && typeof cheerio.load === "function") {
    try {
      const $ = cheerio.load(html);
      $(".tray-container").each((_i: number, el: any) => {
        const title = $(el).find("h2").first().text().trim();
        const items: HomeTrayItem[] = [];

        $(el).find("article").each((_j: number, art: any) => {
          const a = $(art).find("a[data-post]").first();
          const id = a.attr("data-post") || $(art).attr("data-post");
          const img =
            $(art).find("img").attr("data-src") || $(art).find("img").attr("src");
          const alt = $(art).find("img").attr("alt") || "";
          if (id) {
            items.push({ id, image: img || "", alt });
          }
        });

        if (title && items.length > 0) {
          trays.push({ title, items });
        }
      });

      $("#top10, .top10").each((_i: number, el: any) => {
        const title = $(el).find("span").first().text().trim() || "Top 10 Today";
        const items: HomeTrayItem[] = [];
        $(el).find(".top10-post, article").each((_j: number, art: any) => {
          const a = $(art).find("a[data-post]").first();
          const id = a.attr("data-post") || $(art).attr("data-post");
          const img =
            $(art).find("img").attr("data-src") || $(art).find("img").attr("src");
          if (id) {
            items.push({ id, image: img || "", alt: "" });
          }
        });
        if (title && items.length > 0 && !trays.some((t) => t.title.toLowerCase() === title.toLowerCase())) {
          trays.push({ title, items });
        }
      });
      if (trays.length > 0) return trays;
    } catch {}
  }

  // Regex fallback
  const traySections = html.split(/class="[^"]*tray-container[^"]*"/);
  for (let i = 1; i < traySections.length; i++) {
    const sec = traySections[i];
    const h2Match = sec.match(/<h2[^>]*>([^<]+)<\/h2>/);
    const title = h2Match ? h2Match[1].trim() : "";
    const items: HomeTrayItem[] = [];
    const artMatches = sec.match(/<article[\s\S]*?<\/article>/g) || [];
    for (const art of artMatches) {
      const idMatch = art.match(/data-post="([^"]+)"/);
      const imgMatch = art.match(/data-src="([^"]+)"/) || art.match(/src="([^"]+)"/);
      const altMatch = art.match(/alt="([^"]*)"/);
      if (idMatch) {
        items.push({
          id: idMatch[1],
          image: imgMatch ? imgMatch[1] : "",
          alt: altMatch ? altMatch[1] : "",
        });
      }
    }
    if (title && items.length > 0 && !trays.some((t) => t.title.toLowerCase() === title.toLowerCase())) {
      trays.push({ title, items });
    }
  }

  return trays;
};

export const getCachedHomeTrays = async (
  providerContext: ProviderContext,
  prefix: NetMirrorOtt
): Promise<HomeTray[]> => {
  const baseUrl = await getNetMirrorBaseUrl(providerContext);
  const cacheKey = `${baseUrl}|${prefix}`;
  const cached = homeTrayCache.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < 900000) {
    return cached.trays;
  }

  const existingRequest = inFlightHomeTrays.get(cacheKey);
  if (existingRequest) {
    return existingRequest;
  }

  const requestPromise = (async (): Promise<HomeTray[]> => {
    try {
      const { cheerio } = providerContext;
      // First ask the site with the author-scoped cookie jar. A sibling mirror
      // may already have verified this domain, even when this provider's KV is
      // empty. The HTTP layer adds that cookie automatically.
      let cookies = await getNetMirrorCookie(providerContext, prefix, false);
      const path = "/mobile/home?app=1";

      const homeAcceptHeaders = {
        Accept:
          "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8,application/signed-exchange;v=b3;q=0.7",
        "Accept-Language": "en-IN,en-US;q=0.9,en;q=0.8",
        "X-Requested-With": "XMLHttpRequest",
      };

      const { response: res, baseUrl: effectiveBaseUrl } = await netMirrorRequest(
        providerContext,
        {
          method: "get",
          baseUrl,
          path,
          cookieStr: cookies,
          extraHeaders: {
            ...homeAcceptHeaders,
            Referer: `${baseUrl}/mobile/home?app=1`,
          },
          timeout: 10000,
          allowCloudflarePrompt: true,
        }
      );

      if (isCloudflareChallenge(res)) {
        return cached ? cached.trays : [];
      }

      const html = typeof res.data === "string" ? res.data : "";
      let trays: HomeTray[] = parseHtmlTrays(html, cheerio);

      // If home page returned the ad verification screen (data-addhash) or 0 trays because session is unverified:
      if (
        trays.length === 0 &&
        (html.includes("data-addhash") ||
          html.includes("verify2.php") ||
          !cookies.includes("t_hash_t="))
      ) {
        if (providerContext.kvStore) {
          try {
            await providerContext.kvStore.delete("t_hash_t");
            await providerContext.kvStore.delete("t_hash_t_data");
          } catch {}
        }

        const newCookie = await unlockSharedSession(providerContext, effectiveBaseUrl);

        if (newCookie && !newCookie.includes("::99")) {
          const freshCookies = `t_hash_t=${newCookie}; hd=on; ott=${
            prefix === "hs" ? "dp" : prefix === "pv" ? "pv" : "nf"
          }`;
          cookies = freshCookies;
          const { response: retryRes } = await netMirrorRequest(providerContext, {
            method: "get",
            baseUrl: effectiveBaseUrl,
            path,
            cookieStr: freshCookies,
            extraHeaders: {
              ...homeAcceptHeaders,
              Referer: `${effectiveBaseUrl}/mobile/home?app=1`,
            },
            timeout: 10000,
            allowCloudflarePrompt: false,
          });
          trays = parseHtmlTrays(
            typeof retryRes?.data === "string" ? retryRes.data : "",
            cheerio
          );
        }
      }

      if (prefix === "hs") {
        try {
          const hsCookies = cookies
            .replace("ott=dp", "ott=hs")
            .replace("ott=nf", "ott=hs");
          const { response: hsRes } = await netMirrorRequest(providerContext, {
            method: "get",
            baseUrl: effectiveBaseUrl,
            path,
            cookieStr: hsCookies,
            extraHeaders: {
              ...homeAcceptHeaders,
              Referer: `${effectiveBaseUrl}/mobile/home?app=1`,
            },
            timeout: 10000,
            allowCloudflarePrompt: false,
          });
          const hsTrays = parseHtmlTrays(
            typeof hsRes?.data === "string" ? hsRes.data : "",
            cheerio
          );
          for (const ht of hsTrays) {
            if (!trays.some((t) => t.title.toLowerCase() === ht.title.toLowerCase())) {
              trays.push(ht);
            }
          }
        } catch {}
      }

      if (trays.length > 0) {
        const entry = { trays, timestamp: Date.now() };
        homeTrayCache.set(`${effectiveBaseUrl}|${prefix}`, entry);
        if (effectiveBaseUrl !== baseUrl) {
          homeTrayCache.set(cacheKey, entry);
        }
        const titles = new Map<string, string>();
        for (const tray of trays) {
          for (const item of tray.items) {
            const title = item.alt?.trim();
            if (title) titles.set(item.id, title);
          }
        }
        if (titles.size && providerContext.kvStore) {
          await providerContext.kvStore.set(searchIndexKey(effectiveBaseUrl, prefix), {
            timestamp: entry.timestamp,
            titles: [...titles],
          }).catch(() => {});
        }
        return trays;
      }
    } catch (err) {
      console.error(`getCachedHomeTrays error [${prefix}]:`, err);
    }

    return cached ? cached.trays : [];
  })().finally(() => {
    if (inFlightHomeTrays.get(cacheKey) === requestPromise) {
      inFlightHomeTrays.delete(cacheKey);
    }
  });

  inFlightHomeTrays.set(cacheKey, requestPromise);
  return requestPromise;
};

const CATALOG_STOP_WORDS = new Set([
  "a",
  "an",
  "and",
  "for",
  "in",
  "of",
  "on",
  "the",
  "to",
  "with",
]);

const CATALOG_SLOT_BY_PREFIX: Record<NetMirrorOtt, Record<string, number>> = {
  "": {
    "only on netflix": 0,
    "new on netflix": 1,
    "blockbuster movies": 2,
    "us tv shows dubbed in hindi": 3,
  },
  pv: {
    "featured originals: movies": 0,
    "featured originals: series": 1,
    "drama tv": 2,
    "comedy series": 3,
  },
  hs: {
    "hotstar specials": 0,
    "walt disney animation studios": 1,
    "princesses & fairy tales": 2,
    "live action movies": 3,
  },
};

const tokenizeTrayLabel = (value: string): string[] =>
  value
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length >= 2 && !CATALOG_STOP_WORDS.has(token));

const getFallbackTrayIndex = (
  cleanFilter: string,
  prefix: NetMirrorOtt,
  trayCount: number
): number => {
  if (trayCount <= 1) return 0;
  const knownSlot = CATALOG_SLOT_BY_PREFIX[prefix]?.[cleanFilter];
  if (typeof knownSlot === "number") {
    return knownSlot % trayCount;
  }
  let hash = 0;
  for (let i = 0; i < cleanFilter.length; i++) {
    hash = (hash * 31 + cleanFilter.charCodeAt(i)) >>> 0;
  }
  return hash % trayCount;
};

const findDirectTrayMatch = (
  trays: HomeTray[],
  cleanFilter: string,
  aliasMap: Record<string, string>
): HomeTray | undefined => {
  if (!cleanFilter) return undefined;

  const exact = trays.find((tr) => tr.title.toLowerCase() === cleanFilter);
  if (exact) return exact;

  const alias = aliasMap[cleanFilter];
  if (alias) {
    const aliasMatch = trays.find((tr) => tr.title.toLowerCase() === alias);
    if (aliasMatch) return aliasMatch;
  }

  const substring = trays.find((tr) => {
    const trTitle = tr.title.toLowerCase().trim();
    return (
      trTitle.length >= 4 &&
      cleanFilter.length >= 4 &&
      (trTitle.includes(cleanFilter) || cleanFilter.includes(trTitle))
    );
  });
  if (substring) return substring;

  const filterTokens = new Set(tokenizeTrayLabel(cleanFilter));
  if (filterTokens.size > 0) {
    let bestTray: HomeTray | undefined;
    let bestScore = 0;
    for (const tr of trays) {
      let score = 0;
      for (const token of tokenizeTrayLabel(tr.title)) {
        if (filterTokens.has(token)) score++;
      }
      if (score > bestScore) {
        bestScore = score;
        bestTray = tr;
      }
    }
    if (bestTray) return bestTray;
  }

  return undefined;
};

const selectTrayForFilter = (
  trays: HomeTray[],
  cleanFilter: string,
  prefix: NetMirrorOtt,
  aliasMap: Record<string, string>
): HomeTray | undefined => {
  if (trays.length === 0) return undefined;

  const directMatch = findDirectTrayMatch(trays, cleanFilter, aliasMap);
  if (directMatch) return directMatch;

  const claimed = new Set<HomeTray>();
  const unmatchedSiblings: string[] = [];
  const knownFilters = Object.keys(CATALOG_SLOT_BY_PREFIX[prefix] || {});
  for (const sibling of knownFilters) {
    const match = findDirectTrayMatch(trays, sibling, aliasMap);
    if (match) {
      claimed.add(match);
    } else {
      unmatchedSiblings.push(sibling);
    }
  }

  const unmatchedPos = unmatchedSiblings.indexOf(cleanFilter);
  const unclaimed = trays.filter((tr) => !claimed.has(tr));
  if (unmatchedPos >= 0 && unclaimed.length > 0) {
    return unclaimed[unmatchedPos % unclaimed.length];
  }

  const startIndex = getFallbackTrayIndex(cleanFilter, prefix, trays.length);
  return unclaimed.length > 0
    ? unclaimed[startIndex % unclaimed.length]
    : trays[startIndex];
};

export const netMirrorGetPosts = async ({
  filter,
  page,
  prefix,
  signal,
  providerContext,
}: {
  filter: string;
  page: number;
  prefix: NetMirrorOtt;
  providerValue?: string;
  signal?: AbortSignal;
  providerContext: ProviderContext;
}): Promise<Post[]> => {
  try {
    if (page > 1) return [];
    const { axios } = providerContext;
    const baseUrl = await getNetMirrorBaseUrl(providerContext);
    const prefixPath = prefix ? `${prefix}/` : "";
    const t = Math.round(Date.now() / 1000);
    const cleanFilter = (filter || "").trim().toLowerCase();

    // 1. Get OTT-specific trays from mobile/home
    const trays = await getCachedHomeTrays(providerContext, prefix);

    // Map common aliases to tray names
    const aliasMap: Record<string, string> = {
      "us tv shows": "us tv shows",
      "us & international tv shows": "us tv shows dubbed in hindi",
      "action": prefix === "pv" ? "action films" : "blockbuster movies",
      "action & adventure": prefix === "pv" ? "action films" : "blockbuster movies",
      "get in on the action": prefix === "pv" ? "action films" : "blockbuster movies",
      "action films": "action films",
      "drama": prefix === "pv" ? "drama series" : "emotional tv shows",
      "tv dramas": prefix === "pv" ? "drama series" : "emotional tv shows",
      "drama series": "drama series",
      "sci-fi": prefix === "pv" ? "science fiction movies" : "exciting tv shows",
      "sci-fi & fantasy": prefix === "pv" ? "science fiction movies" : "exciting tv shows",
      "tv sci-fi & fantasy": prefix === "pv" ? "science fiction movies" : "exciting tv shows",
      "mystery & thriller": prefix === "pv" ? "mystery and thriller movies" : "crime tv shows",
      "tv thrillers & mysteries": prefix === "pv" ? "mystery and thriller movies" : "crime tv shows",
      "suspense & thriller": prefix === "pv" ? "mystery and thriller movies" : "crime tv shows",
      "comedy": prefix === "pv" ? "comedy movies" : "casual viewing",
      "comedy movies": "comedy movies",
      "kids & family": prefix === "pv" ? "kids and family movies" : "teen tv shows",
      "kids & family movies": "kids and family movies",
      "children & family tv": prefix === "pv" ? "kids and family movies" : "teen tv shows",
      "asian movies & tv": "hindi movies & tv",
      "exciting movies": "exciting tv shows",
      "your next watch": "crowd pleasers",
      "gems for you": "gems for you",
      "international tv shows": "us tv shows dubbed in hindi",
      "korean": "korean",
      "korean dramas": "korean",
      "hotstar specials": "hotstar specials",
      "latest releases": "latest releases",
      "horror": prefix === "pv" ? "horror films" : "horror stories",
      "horror films": "horror films",
      "horror stories": "horror stories",
      "only on netflix": "only on netflix",
      "new on netflix": "new on netflix",
      "top movies": "top 10 movies in netflix today",
      "featured originals: series": "featured originals: series",
      "featured originals: movies": "featured originals: movies",
      "latest movies": "latest movies",
    };

    const matchedTray = selectTrayForFilter(trays, cleanFilter, prefix, aliasMap);

    if (matchedTray && matchedTray.items.length > 0) {
      const effectiveBaseUrl = await getNetMirrorBaseUrl(providerContext);
      const cookies = await getNetMirrorCookie(providerContext, prefix);

      // Most trays include a usable image alt title. Avoid a request per card
      // on the catalog path; only fetch titles for cards without one.
      const itemsToFetch = matchedTray.items.filter(
        (it) => !titleCache.has(it.id) && !it.alt?.trim()
      );

      if (itemsToFetch.length > 0) {
        await Promise.all(
          itemsToFetch.map(async (it) => {
            try {
              const { response: postRes } = await netMirrorRequest(providerContext, {
                method: "get",
                baseUrl: effectiveBaseUrl,
                path: `/mobile/${prefixPath}post.php?id=${it.id}&t=${t}`,
                cookieStr: cookies,
                timeout: 6000,
                allowCloudflarePrompt: false,
              });
              const tData =
                postRes.status >= 200 &&
                postRes.status < 300 &&
                !isCloudflareChallenge(postRes)
                  ? parseJsonBody<{ title?: string }>(postRes.data)
                  : null;
              if (tData && tData.title) {
                titleCache.set(it.id, tData.title);
              }
            } catch {}
          })
        );
      }

      const catalog: Post[] = [];
      for (const it of matchedTray.items) {
        const title = titleCache.get(it.id) || it.alt?.trim() || `Item ${it.id}`;
        const image = it.image || getPosterUrl(it.id, prefix);
        const link = `${it.id}|${prefix}|${encodeURIComponent(title)}`;

        catalog.push({
          title,
          link,
          image,
          aspectRatio: prefix === "pv" ? 16 / 9 : undefined,
        });
      }

      return catalog;
    }

    // 3. Fallback: query search.php?s=
    const effectiveBaseUrl = await getNetMirrorBaseUrl(providerContext);
    const cookies = await getNetMirrorCookie(providerContext, prefix, false);
    const { response: res } = await netMirrorRequest(providerContext, {
      method: "get",
      baseUrl: effectiveBaseUrl,
      path: `/mobile/search.php?s=${encodeURIComponent(filter)}&t=${t}`,
      cookieStr: cookies,
      signal,
      allowCloudflarePrompt: false,
    });

    const catalog = parseSearchPosts(res, prefix) ?? [];

    // Ultimate fallback if search returned 0 results: use the filter's mapped OTT tray
    const fallbackTray =
      trays.length > 0
        ? trays[getFallbackTrayIndex(cleanFilter, prefix, trays.length)]
        : undefined;
    if (catalog.length === 0 && fallbackTray && fallbackTray.items.length > 0) {
      for (const it of fallbackTray.items) {
        const title = titleCache.get(it.id) || it.alt?.trim() || `Item ${it.id}`;
        const image = it.image || getPosterUrl(it.id, prefix);
        const link = `${it.id}|${prefix}|${encodeURIComponent(title)}`;
        catalog.push({
          title,
          link,
          image,
          aspectRatio: prefix === "pv" ? 16 / 9 : undefined,
        });
      }
    }

    return catalog;
  } catch (err) {
    console.error(`netMirrorGetPosts error [${prefix}]:`, err);
    return [];
  }
};

const isInvalidSessionBody = (body: any): boolean => {
  if (!body || typeof body !== "object") return false;
  const errorText = typeof body.error === "string" ? body.error : "";
  return /invalid\s+user|session\s+expired/i.test(errorText);
};

const refreshNetMirrorSessionCookie = async (
  providerContext: ProviderContext,
  baseUrl: string,
  prefix: NetMirrorOtt
): Promise<string | undefined> => {
  if (providerContext.kvStore) {
    try {
      await providerContext.kvStore.delete("t_hash_t");
      await providerContext.kvStore.delete("t_hash_t_data");
    } catch {}
  }
  const freshToken = await unlockSharedSession(providerContext, baseUrl);
  if (!freshToken || freshToken.includes("::99")) return undefined;
  return `t_hash_t=${freshToken}; hd=on; ott=${
    prefix === "hs" ? "dp" : prefix === "pv" ? "pv" : "nf"
  }`;
};

function readTitleResponse(response: any, section: "details" | "episodes") {
  if (!response || response.status < 200 || response.status >= 300) {
    const reason = response?.status ? `HTTP ${response.status}` : "no response";
    throw new Error(`NetMirror could not load ${section} (${reason}).`);
  }
  if (isCloudflareChallenge(response)) {
    throw new Error(`NetMirror requires verification to load ${section}.`);
  }
  const body = parseJsonBody(response.data);
  if (isInvalidSessionBody(body)) {
    throw new Error(
      `NetMirror session is invalid or expired. Verify NetMirror or update t_hash_t in Provider Settings.`
    );
  }
  if (!body || body.success === false || body.error) {
    throw new Error(`NetMirror returned invalid ${section}.`);
  }
  return parseJsonBody(body.data) ?? body;
}

export const netMirrorGetMeta = async ({
  link,
  prefix: defaultPrefix,
  providerContext,
}: {
  link: string;
  prefix: NetMirrorOtt;
  providerContext: ProviderContext;
}): Promise<Info> => {
  const { axios } = providerContext;
  const baseUrl = await getNetMirrorBaseUrl(providerContext);

  let id = "";
  let prefix: NetMirrorOtt = defaultPrefix;
  let titleFromLink = "";

  if (link.includes("|")) {
    const parts = link.split("|");
    id = parts[0];
    prefix = (parts[1] as NetMirrorOtt) || defaultPrefix;
    if (parts[2]) {
      try {
        titleFromLink = decodeURIComponent(parts[2]);
      } catch {
        titleFromLink = parts[2];
      }
    }
  } else if (link.includes("id=")) {
    try {
      id = link.split("id=")[1].split("&")[0];
      if (link.includes("title=")) {
        titleFromLink = decodeURIComponent(link.split("title=")[1].split("&")[0]);
      }
    } catch {}
  } else {
    id = link;
  }

  const cookies = await getNetMirrorCookie(providerContext, prefix);
  const prefixPath = prefix ? `${prefix}/` : "";
  const t = Math.round(Date.now() / 1000);

  let title = titleFromLink;
  let synopsis = "";
  let image = getPosterUrl(id, prefix);
  let poster = prefix === "pv" ? `https://imgcdn.kim/pv/v/${id}.jpg` : undefined;
  let cast: string[] = [];
  const tags: string[] = [];
  let imdbId = "";
  let type = "movie";
  const linkList: Link[] = [];

  let { response: res, baseUrl: effectiveBaseUrl } = await netMirrorRequest(
    providerContext,
    {
      method: "get",
      baseUrl,
      path: `/mobile/${prefixPath}post.php?id=${id}&t=${t}`,
      cookieStr: cookies,
      allowCloudflarePrompt: true,
    }
  );
  let activeCookies = cookies;
  if (isInvalidSessionBody(parseJsonBody(res?.data))) {
    const freshCookies = await refreshNetMirrorSessionCookie(
      providerContext,
      effectiveBaseUrl,
      prefix
    );
    if (freshCookies) {
      activeCookies = freshCookies;
      ({ response: res } = await netMirrorRequest(providerContext, {
        method: "get",
        baseUrl: effectiveBaseUrl,
        path: `/mobile/${prefixPath}post.php?id=${id}&t=${t}`,
        cookieStr: activeCookies,
        allowCloudflarePrompt: false,
      }));
    }
  }
  if (prefix === "hs" && !isInvalidSessionBody(parseJsonBody(res?.data))) {
    const body = parseJsonBody(res?.data);
    const inner = parseJsonBody(body?.data) ?? body;
    const missingDetails =
      !res ||
      res.status < 200 ||
      res.status >= 300 ||
      !body ||
      body.success === false ||
      body.error ||
      !inner?.title;
    if (missingDetails) {
      const altCookies = replaceOttCookie(activeCookies, "hs");
      const alt = await netMirrorRequest(providerContext, {
        method: "get",
        baseUrl: effectiveBaseUrl,
        path: `/mobile/${prefixPath}post.php?id=${id}&t=${t}`,
        cookieStr: altCookies,
        allowCloudflarePrompt: false,
      });
      if (alt.response && alt.response.status >= 200 && alt.response.status < 300) {
        res = alt.response;
      }
    }
  }
  const data = readTitleResponse(res, "details");
  const validSeasons = Array.isArray(data.season)
    ? data.season.filter((s: any) => s && typeof s === "object" && Boolean(s.id))
    : [];
  const validEpisodes = Array.isArray(data.episodes)
    ? data.episodes.filter((ep: any) => ep && typeof ep === "object" && Boolean(ep.id))
    : [];
  const isExplicitMovie =
    typeof data.type === "string" && /^(m|movie)$/i.test(data.type.trim());
  const isSelfMoviePlaceholder =
    validEpisodes.length === 1 &&
    String(validEpisodes[0].id) === String(id) &&
    !validEpisodes[0].ep;

  if (!data.title && !data.desc && validSeasons.length === 0 && validEpisodes.length === 0) {
    throw new Error("NetMirror returned empty title details.");
  }

  title = data.title || title;
  synopsis = data.desc || "";
  if (data.year) tags.push(String(data.year));
  if (typeof data.genre === "string") {
    data.genre.split(",").forEach((g: string) => {
      const trimmed = g.trim();
      if (trimmed) tags.push(trimmed);
    });
  }
  if (typeof data.match === "string" && data.match.includes("IMDb")) {
    tags.push(data.match);
  }
  if (typeof data.cast === "string") {
    cast = data.cast.split(",").map((c: string) => c.trim()).filter(Boolean);
  }

  if (validSeasons.length > 0) {
    type = "series";
    validSeasons.forEach((s: any) => {
      const sNum = String(s.s || s.name || "1").replace(/[^0-9]/g, "") || "1";
      const seasonNumber = toValidSeason(sNum);
      linkList.push({
        ...(seasonNumber !== undefined ? { seasonNumber } : {}),
        title: `Season ${s.s || s.name || "1"}`,
        episodesLink: `${s.id}|${id}|${prefix}|${encodeURIComponent(title)}|${sNum}`,
      });
    });
  } else if (!isExplicitMovie && !isSelfMoviePlaceholder && validEpisodes.length > 0) {
    type = "series";
    linkList.push({
      seasonNumber: 1,
      title: "Season 1",
      episodesLink: `${id}|${id}|${prefix}|${encodeURIComponent(title)}|1`,
    });
  } else {
    type = "movie";
    linkList.push({
      title: title || "Movie",
      directLinks: [
        {
          title: title || "Movie",
          link: `${id}|${prefix}|${encodeURIComponent(title)}`,
          type: "movie",
        },
      ],
    });
  }

  return {
    title: title || "Unknown Title",
    synopsis: synopsis || "",
    image: image || "",
    poster,
    imdbId,
    type,
    cast: cast.length > 0 ? cast : undefined,
    tags: tags.length > 0 ? tags : undefined,
    linkList,
  };
};

export const netMirrorGetEpisodes = async ({
  seasonId,
  prefix: defaultPrefix,
  signal,
  providerContext,
}: {
  seasonId: string;
  prefix: NetMirrorOtt;
  signal?: AbortSignal;
  providerContext: ProviderContext;
}): Promise<EpisodeLink[]> => {
  const { axios } = providerContext;
  const baseUrl = await getNetMirrorBaseUrl(providerContext);
  const t = Math.round(Date.now() / 1000);

  let sid = seasonId;
  let seriesId = seasonId;
  let prefix = defaultPrefix;
  let seriesTitle = "";
  let seasonNumber = 1;

  if (seasonId.includes("|")) {
    const parts = seasonId.split("|");
    sid = parts[0];
    seriesId = parts[1] || sid;
    prefix = (parts[2] as NetMirrorOtt) || defaultPrefix;
    if (parts[3]) {
      try {
        seriesTitle = decodeURIComponent(parts[3]);
      } catch {
        seriesTitle = parts[3];
      }
    }
    if (parts[4]) {
      seasonNumber = parseInt(parts[4], 10) || 1;
    }
  }

  const cookies = await getNetMirrorCookie(providerContext, prefix);
  const prefixPath = prefix ? `${prefix}/` : "";
  const episodeList: EpisodeLink[] = [];

  let effectiveBaseUrl = baseUrl;
  let page = 1;
  let hasMorePages = true;

  while (hasMorePages && page <= 6) {
    try {
      const reqResult = await netMirrorRequest(providerContext, {
        method: "get",
        baseUrl: effectiveBaseUrl,
        path: `/mobile/${prefixPath}episodes.php?s=${sid}&series=${seriesId}&t=${t}&page=${page}`,
        cookieStr: cookies,
        signal,
        allowCloudflarePrompt: page === 1,
      });
      effectiveBaseUrl = reqResult.baseUrl;
      let episodeResponse = reqResult.response;
      if (page === 1 && isInvalidSessionBody(parseJsonBody(episodeResponse?.data))) {
        const freshCookies = await refreshNetMirrorSessionCookie(
          providerContext,
          effectiveBaseUrl,
          prefix
        );
        if (freshCookies) {
          episodeResponse = (
            await netMirrorRequest(providerContext, {
              method: "get",
              baseUrl: effectiveBaseUrl,
              path: `/mobile/${prefixPath}episodes.php?s=${sid}&series=${seriesId}&t=${t}&page=${page}`,
              cookieStr: freshCookies,
              signal,
              allowCloudflarePrompt: false,
            })
          ).response;
        }
      }
      const data = readTitleResponse(episodeResponse, "episodes");
      if (!Array.isArray(data.episodes)) {
        throw new Error("NetMirror returned invalid episodes.");
      }

      if (data.episodes.length > 0) {
        data.episodes.forEach((episode: any) => {
          if (!episode || typeof episode !== "object" || !episode.id) return;
          const epNum =
            String(episode?.ep || "").replace(/[^0-9]/g, "").trim() ||
            `${episodeList.length + 1}`;
          const sNum =
            String(episode?.s || "").replace(/[^0-9]/g, "").trim() ||
            `${seasonNumber}`;
          const epTitle = episode?.t
            ? `Episode ${epNum}: ${episode.t}`
            : `Episode ${epNum}`;
          const validSeason = toValidSeason(sNum);
          const validEpisode = toValidEpisode(episode?.ep != null ? epNum : undefined);
          episodeList.push({
            ...(validSeason !== undefined ? { seasonNumber: validSeason } : {}),
            ...(validEpisode !== undefined ? { episodeNumber: validEpisode } : {}),
            title: epTitle,
            link: `${episode?.id}|${prefix}|${encodeURIComponent(seriesTitle)}|${sNum}|${epNum}`,
            description: episode?.ep_desc || undefined,
          });
        });

        if (data?.nextPageShow && data.nextPageShow > 0) {
          page++;
        } else {
          hasMorePages = false;
        }
      } else {
        hasMorePages = false;
      }
    } catch (err) {
      if (signal?.aborted || episodeList.length === 0) throw err;
      console.error(`netMirrorGetEpisodes error [${prefix}]:`, err);
      break;
    }
  }

  return episodeList;
};

const buildStreamPlaybackHeaders = async (
  providerContext: ProviderContext,
  baseUrl: string,
  cookies?: string
): Promise<Record<string, string>> => {
  const normalizedOrigin = extractOrigin(baseUrl) || baseUrl.replace(/\/+$/, "");
  const cachedCf = await readSiteCfSession(providerContext, normalizedOrigin);
  let jarCfCookie: string | undefined;
  try {
    if (providerContext.getCookies) {
      const siteCookies = await providerContext.getCookies(normalizedOrigin);
      if (siteCookies?.cf_clearance) {
        jarCfCookie = `cf_clearance=${siteCookies.cf_clearance}`;
      }
    }
  } catch {}

  const mergedCookie = mergeCookieHeaders(
    jarCfCookie,
    cachedCf?.cookies,
    cookies
  );
  return getNetMirrorMobileHeaders(
    normalizedOrigin,
    mergedCookie,
    cachedCf?.userAgent
  );
};

export const netMirrorGetStream = async ({
  id: rawId,
  type,
  prefix: defaultPrefix,
  signal,
  providerContext,
  isDownload,
}: {
  id: string;
  type?: string;
  prefix: NetMirrorOtt;
  signal?: AbortSignal;
  providerContext: ProviderContext;
  isDownload?: boolean;
}): Promise<Stream[]> => {
  const { axios } = providerContext;
  const baseUrl = await getNetMirrorBaseUrl(providerContext);
  let effectiveBaseUrl = baseUrl;

  let id = rawId;
  let prefix = defaultPrefix;
  let title = "";
  let seasonNum: number | undefined;
  let episodeNum: number | undefined;

  if (rawId.includes("|")) {
    const parts = rawId.split("|");
    id = parts[0];
    prefix = (parts[1] as NetMirrorOtt) || defaultPrefix;
    if (parts[2]) {
      try {
        title = decodeURIComponent(parts[2]);
      } catch {
        title = parts[2];
      }
    }
    if (parts[3]) seasonNum = parseInt(parts[3], 10) || undefined;
    if (parts[4]) episodeNum = parseInt(parts[4], 10) || undefined;
  }

  // Fallback title lookup if missing
  if (!title) {
    const cachedTitle = titleCache.get(id);
    if (cachedTitle) {
      title = cachedTitle;
    } else {
      try {
        const cookies = await getNetMirrorCookie(providerContext, prefix);
        const prefixPath = prefix ? `${prefix}/` : "";
        const t = Math.round(Date.now() / 1000);
        const postReq = await netMirrorRequest(providerContext, {
          method: "get",
          baseUrl: effectiveBaseUrl,
          path: `/mobile/${prefixPath}post.php?id=${id}&t=${t}`,
          cookieStr: cookies,
          signal,
          timeout: 3000,
          allowCloudflarePrompt: true,
        });
        effectiveBaseUrl = postReq.baseUrl;
        const pData =
          postReq.response.status >= 200 &&
          postReq.response.status < 300 &&
          !isCloudflareChallenge(postReq.response)
            ? parseJsonBody(postReq.response.data)
            : null;
        if (pData?.title) {
          title = pData.title;
          titleCache.set(id, title);
          if (pData.s && seasonNum === undefined) {
            seasonNum = parseInt(String(pData.s).replace(/[^0-9]/g, ""), 10) || undefined;
          }
          if (pData.ep && episodeNum === undefined) {
            episodeNum = parseInt(String(pData.ep).replace(/[^0-9]/g, ""), 10) || undefined;
          }
        }
      } catch {}
    }
  }

  const ottHeader = prefix === "hs" ? "hs" : prefix === "pv" ? "pv" : "nf";
  const serverName =
    prefix === "hs" ? "Disney+" : prefix === "pv" ? "Prime Video" : "Netflix";
  const streamLinks: Stream[] = [];
  const preloadedPlaylists = new Map<string, string>();
  let cookies = "";

  try {
    cookies = await getNetMirrorCookie(providerContext, prefix);
    const tm = Math.round(Date.now() / 1000);

    const prefixPath = prefix === "hs" ? "hs/" : prefix === "pv" ? "pv/" : "";

    // 1. Primary Native Mobile App Playlist flow: try with prefixPath first, then generic fallback
    let plData: any = null;
    const plPathsToTry = [
      ...(prefixPath
        ? [
            `/mobile/${prefixPath}playlist.php?id=${id}&t=${encodeURIComponent(
              title || "Title"
            )}&tm=${tm}`,
          ]
        : []),
      `/mobile/playlist.php?id=${id}&t=${encodeURIComponent(title || "Title")}&tm=${tm}`,
    ];

    for (const plPath of plPathsToTry) {
      try {
        const plReq = await netMirrorRequest(providerContext, {
          method: "get",
          baseUrl: effectiveBaseUrl,
          path: plPath,
          cookieStr: cookies,
          signal,
          timeout: 6000,
          allowCloudflarePrompt: true,
        });
        effectiveBaseUrl = plReq.baseUrl;
        if (
          plReq.response.status < 200 ||
          plReq.response.status >= 300 ||
          isCloudflareChallenge(plReq.response)
        ) {
          continue;
        }
        const parsed = parseJsonBody(plReq.response.data);
        const resData = Array.isArray(parsed) ? parsed[0] : parsed;
        if (resData && Array.isArray(resData.sources) && resData.sources.length > 0) {
          plData = resData;
          break;
        }
      } catch {}
    }

    // 2. Secondary Native play.php -> playlist.php flow on current mirror host
    if (!plData || !Array.isArray(plData.sources)) {
      try {
        const playReq = await netMirrorRequest(providerContext, {
          method: "post",
          baseUrl: effectiveBaseUrl,
          path: "/play.php",
          data: `id=${id}`,
          cookieStr: cookies,
          extraHeaders: {
            "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
            "X-Requested-With": "XMLHttpRequest",
          },
          signal,
          timeout: 5000,
          allowCloudflarePrompt: false,
        });
        effectiveBaseUrl = playReq.baseUrl;

        const playData =
          playReq.response.status >= 200 &&
          playReq.response.status < 300 &&
          !isCloudflareChallenge(playReq.response)
            ? parseJsonBody<{ h?: string }>(playReq.response.data)
            : null;
        if (playData && playData.h) {
          const playlistPath = `/playlist.php?id=${id}&t=${encodeURIComponent(
            title || "Title"
          )}&tm=${tm}&h=${encodeURIComponent(playData.h)}`;

          const plReq = await netMirrorRequest(providerContext, {
            method: "get",
            baseUrl: effectiveBaseUrl,
            path: playlistPath,
            cookieStr: cookies,
            extraHeaders: {
              Accept: "application/json, text/javascript, */*; q=0.01",
              "X-Requested-With": "XMLHttpRequest",
            },
            signal,
            timeout: 5000,
            allowCloudflarePrompt: false,
          });
          effectiveBaseUrl = plReq.baseUrl;

          if (
            plReq.response.status >= 200 &&
            plReq.response.status < 300 &&
            !isCloudflareChallenge(plReq.response)
          ) {
            const parsedPl = parseJsonBody(plReq.response.data);
            plData = Array.isArray(parsedPl) ? parsedPl[0] : parsedPl;
          }
        }
      } catch {}
    }

    if (plData && Array.isArray(plData.sources)) {
      const subtitles: TextTracks = [];
      if (Array.isArray(plData.tracks)) {
        plData.tracks.forEach((track: any) => {
          let uri = track.file || "";
          if (uri.startsWith("//")) uri = "https:" + uri;
          if (!uri) return;

          const isVtt = uri.endsWith(".vtt");
          subtitles.push({
            title: track.label || "Subtitle",
            language: track.label || "English",
            type: isVtt ? "text/vtt" : "application/x-subrip",
            uri,
          });
        });
      }

      const resolveStreamFileUrl = (rawFile: string): string => {
        if (rawFile.startsWith("//")) return `https:${rawFile}`;
        if (/^https?:\/\//i.test(rawFile)) return rawFile;
        return `${effectiveBaseUrl}${rawFile.startsWith("/") ? "" : "/"}${rawFile}`;
      };

      let streamHeaders = await buildStreamPlaybackHeaders(
        providerContext,
        effectiveBaseUrl,
        cookies
      );

      // Quick check of the first source to detect unverified session / 220884
      let hadAbuseVideo = false;
      const firstSource = plData.sources[0];
      if (firstSource && firstSource.file) {
        const testUrl = resolveStreamFileUrl(firstSource.file);
        try {
          const checkRes = await axios.get(testUrl, {
            signal,
            headers: streamHeaders,
            timeout: 2500,
          });
          const content = typeof checkRes.data === "string" ? checkRes.data : "";
          if (content.includes("220884") || content.includes("Only Valid Users Allowed")) {
            hadAbuseVideo = true;
          } else if (content.includes("#EXT-X-STREAM-INF")) {
            preloadedPlaylists.set(testUrl, content);
          }
        } catch {}
      }

      let validSources: any[] = [];
      if (!hadAbuseVideo) {
        for (const s of plData.sources) {
          const fUrl = s.file || "";
          if (!fUrl) continue;
          validSources.push({ ...s, file: resolveStreamFileUrl(fUrl) });
        }
      }

      // If NetMirror returned the STOP Abuse screen due to unverified session:
      // Run automated mobile ad verification directly in background
      if (hadAbuseVideo) {
        if (providerContext.kvStore) {
          try {
            await providerContext.kvStore.delete("t_hash_t");
            await providerContext.kvStore.delete("t_hash_t_data");
          } catch {}
        }

        const newCookie = await unlockSharedSession(providerContext, effectiveBaseUrl);

        if (newCookie && !newCookie.includes("::99")) {
          if (providerContext.kvStore) {
            await providerContext.kvStore.set("t_hash_t", newCookie);
            await providerContext.kvStore.set("t_hash_t_data", {
              token: newCookie,
              ts: Date.now(),
            });
          }
          cookies = `t_hash_t=${newCookie}; hd=on; ott=${ottHeader === "hs" ? "dp" : ottHeader}`;
          streamHeaders = await buildStreamPlaybackHeaders(
            providerContext,
            effectiveBaseUrl,
            cookies
          );

          // Re-fetch playlist with the newly verified session
          const retryTm = Math.round(Date.now() / 1000);
          const retryPaths = [
            ...(prefixPath
              ? [
                  `/mobile/${prefixPath}playlist.php?id=${id}&t=${encodeURIComponent(
                    title || "Title"
                  )}&tm=${retryTm}`,
                ]
              : []),
            `/mobile/playlist.php?id=${id}&t=${encodeURIComponent(
              title || "Title"
            )}&tm=${retryTm}`,
          ];
          for (const rPath of retryPaths) {
            try {
              const retryReq = await netMirrorRequest(providerContext, {
                method: "get",
                baseUrl: effectiveBaseUrl,
                path: rPath,
                cookieStr: cookies,
                signal,
                timeout: 5000,
                allowCloudflarePrompt: false,
              });
              if (
                retryReq.response.status < 200 ||
                retryReq.response.status >= 300 ||
                isCloudflareChallenge(retryReq.response)
              ) {
                continue;
              }
              const parsedRetry = parseJsonBody(retryReq.response.data);
              const newPlData = Array.isArray(parsedRetry) ? parsedRetry[0] : parsedRetry;
              if (newPlData && Array.isArray(newPlData.sources) && newPlData.sources.length > 0) {
                validSources = [];
                for (const s of newPlData.sources) {
                  const fUrl = s.file || "";
                  if (!fUrl) continue;
                  validSources.push({ ...s, file: resolveStreamFileUrl(fUrl) });
                }
                break;
              }
            } catch {}
          }
        }
      }

      validSources.forEach((source: any) => {
        const fileUrl = source.file;
        let quality: Stream["quality"] = "1080";
        const label = (source.label || "").toLowerCase();
        if (label.includes("full hd") || fileUrl.includes("1080p")) quality = "1080";
        else if (label.includes("mid hd") || fileUrl.includes("720p")) quality = "720";
        else if (label.includes("low hd") || fileUrl.includes("480p")) quality = "480";
        else if (label.includes("360p")) quality = "360";

        streamLinks.push({
          server: `${serverName} ${source.label || "HLS"}`,
          link: fileUrl,
          type: "m3u8",
          quality,
          subtitles: subtitles.length > 0 ? subtitles : undefined,
          headers: streamHeaders,
        });
      });
    }
  } catch (err) {
    console.log(`Native NetMirror playlist flow for ${id}:`, err);
  }

  // 3. Official NewTV Player API (only if needed, strictly rejecting status otp / 220884)
  if (streamLinks.length === 0) {
    try {
      const apiBase = await resolveNewTvApiBase(providerContext);
      const playerUrl = `${apiBase}/newtv/player.php?id=${id}`;

      const res = await axios.get(playerUrl, {
        signal,
        headers: {
          Ott: ottHeader,
          "X-Requested-With": "NetmirrorNewTV v1.0",
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:136.0) Gecko/20100101 Firefox/136.0 /OS.GatuNewTV v1.0",
          Accept: "application/json, text/plain, */*",
        },
        timeout: 5000,
      });

      const data = res.data;
      if (
        data &&
        data.status === "ok" &&
        data.video_link &&
        !data.video_link.includes("220884")
      ) {
        try {
          const m3u8Res = await axios.get(data.video_link, {
            signal,
            headers: { Referer: data.referer || `${effectiveBaseUrl}/` },
            timeout: 4000,
          });
          const m3u8Text = typeof m3u8Res.data === "string" ? m3u8Res.data : "";
          if (!m3u8Text.includes("220884")) {
            const variantLines = m3u8Text
              .split("\n")
              .map((l: string) => l.trim())
              .filter((l: string) => l.startsWith("http") && !l.includes("220884"));

            for (const vUrl of variantLines) {
              let q: Stream["quality"] = "1080";
              if (vUrl.includes("720p")) q = "720";
              else if (vUrl.includes("480p")) q = "480";
              else if (vUrl.includes("360p")) q = "360";

              streamLinks.push({
                server: `${serverName} HLS (${q}p)`,
                link: vUrl,
                type: "m3u8",
                quality: q,
                headers: {
                  Referer: `${effectiveBaseUrl}/`,
                  Origin: effectiveBaseUrl,
                },
              });
            }
          }
        } catch {}
      }
    } catch (err) {
      console.error(`NewTV player API failed for ${id}:`, err);
    }
  }

  // 4. Strict filter to purge ANY fake teaser/abuse video (ID 220884)
  const cleanStreamLinks = streamLinks.filter(
    (s) => !s.link.includes("220884") && !s.server.includes("220884")
  );

  // Fallback stream if all parsed variants were filtered
  if (cleanStreamLinks.length === 0) {
    cleanStreamLinks.push({
      server: `${serverName} HLS`,
      link: `${effectiveBaseUrl}/mobile/hls/${id}.m3u8`,
      type: "m3u8",
      quality: "1080",
      headers: await buildStreamPlaybackHeaders(
        providerContext,
        effectiveBaseUrl,
        cookies
      ),
    });
  }

  // 5. Sort streams: download-optimized if isDownload; otherwise quality descending
  await attachHlsDownloadOptions(cleanStreamLinks, axios, signal, {
    preloaded: preloadedPlaylists,
  });
  cleanStreamLinks.sort((a, b) => {
    if (isDownload) {
      if (a.type === "mp4" && b.type !== "mp4") return -1;
      if (b.type === "mp4" && a.type !== "mp4") return 1;
    }
    const qA = parseInt(a.quality || "0", 10);
    const qB = parseInt(b.quality || "0", 10);
    return qB - qA;
  });

  return cleanStreamLinks;
};
