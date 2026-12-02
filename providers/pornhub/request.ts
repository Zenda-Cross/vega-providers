import type { ProviderContext } from "../types";

export const BASE_URL = "https://www.pornhub.org";

export const REQUEST_HEADERS: Record<string, string> = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  Accept:
    "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
  "Accept-Language": "en-US,en;q=0.9",
  Cookie: "accessAgeDisclaimerPH=1; accessAgeDisclaimerUK=1; platform=pc",
  Referer: `${BASE_URL}/`,
};

export async function getWithRetry<T = string>(
  url: string,
  axios: ProviderContext["axios"],
  signal?: AbortSignal,
  extraHeaders: Record<string, string> = {},
): Promise<{ data: T }> {
  const headers = { ...REQUEST_HEADERS, ...extraHeaders };
  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return await axios.get<T>(url, { headers, signal });
    } catch (error: any) {
      lastError = error;
      if (signal?.aborted) throw error;
      const code = error?.code || "";
      const transient =
        code === "ECONNRESET" ||
        code === "ETIMEDOUT" ||
        code === "ECONNABORTED";
      if (!transient || attempt === 2) throw error;
    }
  }
  throw lastError;
}
