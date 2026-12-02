import type { ProviderContext } from "../types";

const BROWSER_HEADERS: Record<string, string> = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  Accept:
    "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8,application/signed-exchange;v=b3;q=0.7",
  "Accept-Language": "en-US,en;q=0.9",
  "sec-ch-ua":
    '"Google Chrome";v="131", "Chromium";v="131", "Not_A Brand";v="24"',
  "sec-ch-ua-mobile": "?0",
  "sec-ch-ua-platform": '"Windows"',
  "Sec-Fetch-Dest": "document",
  "Sec-Fetch-Mode": "navigate",
  "Sec-Fetch-Site": "same-origin",
  "Sec-Fetch-User": "?1",
  "Upgrade-Insecure-Requests": "1",
};

function isChallenged(response: any): boolean {
  const data = typeof response?.data === "string" ? response.data : "";
  return (
    /<title>\s*(?:Just a moment|Attention Required)[^<]*<\/title>|<form[^>]+id=["']challenge-form["']|id=["']cf-challenge-running["']/i.test(
      data,
    ) || response?.headers?.["cf-mitigated"] === "challenge"
  );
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
  const headers: Record<string, string> = {
    ...context.commonHeaders,
    ...BROWSER_HEADERS,
    Referer: `${origin}/`,
    ...(session?.cookies ? { Cookie: session.cookies } : {}),
    ...(session?.userAgent ? { "User-Agent": session.userAgent } : {}),
  };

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

  await context.kvStore?.delete(cacheKey);
  const verificationHeaders = Object.fromEntries(
    Object.entries(headers).filter(([name]) => name.toLowerCase() !== "cookie"),
  );
  const result = await context.openWebView(url, {
    title: "Verify access to MissAV",
    description: "Complete the website verification to continue.",
    headers: verificationHeaders,
    waitForCookie: "cf_clearance",
    force: true,
    timeoutMs: 120000,
  });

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
    cookies: result.cookies || "",
    userAgent: result.userAgent || headers["User-Agent"] || "",
  };
  await context.kvStore?.set(cacheKey, verified);

  if (rendered) {
    return { data: result.data as string, status: 200, url: result.url || url };
  }

  const response = await context.axios.get<string>(url, {
    signal,
    headers: {
      ...headers,
      Cookie: verified.cookies,
      ...(verified.userAgent ? { "User-Agent": verified.userAgent } : {}),
    },
  });
  if (isChallenged(response)) {
    throw new Error("MissAV: verification was not accepted; please retry");
  }
  return response;
}
