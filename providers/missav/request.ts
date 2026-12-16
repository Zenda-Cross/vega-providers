import type { ProviderContext } from "../types";

const BASE_HEADERS: Record<string, string> = {
  Accept:
    "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8,application/signed-exchange;v=b3;q=0.7",
  "Accept-Language": "en-US,en;q=0.9",
  "Upgrade-Insecure-Requests": "1",
};

const AUTO_RESOLVE_READY_JS = `(function () {
  if (window.__vegaMissavReadyPoll) return;
  window.__vegaMissavReadyPoll = true;
  var readyAt = 0;

  function isChallengePage() {
    var title = (document.title || "").trim();
    if (/^(?:just a moment|attention required)/i.test(title)) return true;
    if (document.getElementById("challenge-form") || document.getElementById("cf-challenge-running")) return true;
    if (document.querySelector("iframe[src*='challenges.cloudflare.com'], input[name='cf-turnstile-response']")) return true;
    return false;
  }

  function hasContent() {
    return Boolean(
      document.querySelector("div.aspect-w-16, h1, meta[property='og:title']") &&
      document.documentElement &&
      document.documentElement.innerHTML.length > 500
    );
  }

  function sendHtml() {
    if (!window.ReactNativeWebView) return false;
    try {
      window.ReactNativeWebView.postMessage(JSON.stringify({
        __waf: true,
        data: document.documentElement.outerHTML
      }));
      return true;
    } catch (e) {
      return false;
    }
  }

  var timer = setInterval(function () {
    if (isChallengePage()) {
      readyAt = 0;
      return;
    }
    if (!hasContent()) return;
    if (!readyAt) readyAt = Date.now();
    // Resolve right away once cf_clearance is present, or after a brief settle
    // window if the WebView loaded the page without needing a cookie challenge.
    var hasClearance = /(?:^|;\\s*)cf_clearance=/.test(document.cookie || "");
    if (hasClearance || Date.now() - readyAt >= 1200) {
      if (sendHtml()) clearInterval(timer);
    }
  }, 400);
})(); true;`;

function isChallenged(response: any): boolean {
  const data = typeof response?.data === "string" ? response.data : "";
  return (
    /<title>\s*(?:Just a moment|Attention Required)[^<]*<\/title>|<form[^>]+id=["']challenge-form["']|id=["']cf-challenge-running["']/i.test(
      data,
    ) || response?.headers?.["cf-mitigated"] === "challenge"
  );
}

function buildCookieHeader(map: Record<string, string> | undefined): string {
  if (!map || typeof map !== "object") return "";
  return Object.entries(map)
    .filter(([k, v]) => k && typeof v === "string" && v)
    .map(([k, v]) => `${k}=${v}`)
    .join("; ");
}

function buildRequestHeaders(
  origin: string,
  commonHeaders: Record<string, string> | undefined,
  cookies: string,
  sessionUserAgent?: string,
): Record<string, string> {
  const headers: Record<string, string> = {
    ...(commonHeaders || {}),
    ...BASE_HEADERS,
    Referer: `${origin}/`,
  };
  if (sessionUserAgent) {
    // Drop client-hint headers from commonHeaders if the WebView User-Agent differs,
    // because mismatched sec-ch-ua / sec-ch-ua-platform causes Cloudflare 403 loops.
    const commonUa =
      commonHeaders?.["User-Agent"] || commonHeaders?.["user-agent"] || "";
    if (commonUa !== sessionUserAgent) {
      for (const key of Object.keys(headers)) {
        if (/^sec-ch-ua/i.test(key)) delete headers[key];
      }
    }
    headers["User-Agent"] = sessionUserAgent;
  }
  if (cookies) {
    headers.Cookie = cookies;
  }
  return headers;
}

async function openMissAvWebView(
  url: string,
  origin: string,
  context: ProviderContext,
  force: boolean,
) {
  const baseOptions = {
    title: "Verify access to MissAV",
    description: "Complete the website verification to continue.",
    headers: { Referer: `${origin}/` },
    waitForCookie: "cf_clearance",
    force,
    timeoutMs: 120000,
  };
  try {
    return await context.openWebView(url, {
      ...baseOptions,
      injectedJavaScript: AUTO_RESOLVE_READY_JS,
    });
  } catch (err: any) {
    const msg = String(err?.message || "");
    if (/does not run provider JavaScript/i.test(msg)) {
      return await context.openWebView(url, baseOptions);
    }
    throw err;
  }
}

export async function getPage(
  url: string,
  context: ProviderContext,
  signal?: AbortSignal,
): Promise<{ data: string; status: number; url?: string }> {
  const origin = new URL(url).origin;
  const cacheKey = `cloudflare:${origin}`;
  const session = await context.kvStore?.get<{
    cookies: string;
    userAgent: string;
  }>(cacheKey);
  const jarCookies = buildCookieHeader(await context.getCookies?.(url).catch(() => undefined));
  const initialCookies = /(?:^|;\s*)cf_clearance=/.test(jarCookies)
    ? jarCookies
    : session?.cookies || jarCookies;
  const hadClearance = /(?:^|;\s*)cf_clearance=/.test(initialCookies);
  const headers = buildRequestHeaders(
    origin,
    context.commonHeaders,
    initialCookies,
    session?.userAgent,
  );

  let original: any;
  try {
    const response = await context.axios.get<string>(url, { signal, headers });
    if (!isChallenged(response)) {
      return response;
    }
    original = new Error("MissAV: Cloudflare verification required");
  } catch (error: any) {
    const isForbidden = error?.response?.status === 403;
    if (!isChallenged(error?.response) && !isForbidden) {
      throw error;
    }
    original = error;
  }

  if (signal?.aborted) {
    throw original;
  }
  if (typeof context.openWebView !== "function") {
    throw new Error(
      "MissAV: Cloudflare verification requires an app with WebView support",
    );
  }

  if (hadClearance) {
    await context.kvStore?.delete(cacheKey);
  }

  const result = await openMissAvWebView(url, origin, context, hadClearance);

  if (signal?.aborted) {
    throw new Error("MissAV: request cancelled");
  }
  if (new URL(result.url || url).origin !== origin) {
    throw new Error("MissAV: verification returned a different website");
  }

  const rendered = !!result.data && !isChallenged({ data: result.data });
  if (!result.cookies && !rendered) {
    throw new Error(
      "MissAV: verification did not return cookies or a usable page",
    );
  }

  const verified = {
    cookies: result.cookies || initialCookies || "",
    userAgent: result.userAgent || headers["User-Agent"] || "",
  };
  if (verified.cookies || verified.userAgent) {
    await context.kvStore?.set(cacheKey, verified);
  }

  if (rendered) {
    return { data: result.data as string, status: 200, url: result.url || url };
  }

  const retryHeaders = buildRequestHeaders(
    origin,
    context.commonHeaders,
    verified.cookies,
    verified.userAgent,
  );
  const response = await context.axios.get<string>(url, {
    signal,
    headers: retryHeaders,
  });
  if (isChallenged(response)) {
    throw new Error("MissAV: verification was not accepted; please retry");
  }
  return response;
}
