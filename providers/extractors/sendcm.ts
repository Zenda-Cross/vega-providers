import type { AxiosInstance } from "axios";
import type { ProviderContext, Stream } from "../types";

const videoExtension = /\.(mkv|mp4|webm|mov|avi|m4v)$/i;

export async function sendcmExtractor(
  url: string,
  axios: AxiosInstance,
  cheerio: ProviderContext["cheerio"],
  headers: Record<string, string>,
  signal?: AbortSignal,
): Promise<Stream | null> {
  try {
    const page = await axios.get(url, { headers, signal, timeout: 6000 });
    const pageUrl = page.request?.res?.responseUrl || page.request?.responseURL || url;
    const $ = cheerio.load(page.data);
    const candidates = new Set<string>();
    for (const anchor of $("a[href]")) {
      const element = $(anchor);
      const href = element.attr("href")?.trim();
      if (!href || href.startsWith("#")) continue;
      let target: URL;
      try {
        target = new URL(href, pageUrl);
      } catch {
        continue;
      }
      if (!/^https?:$/.test(target.protocol) || target.href === pageUrl) continue;
      if (element.is("[download], #downloadbtn, #download-button, .download-btn") ||
          videoExtension.test(target.pathname)) {
        candidates.add(target.href);
      }
    }

    const playbackHeaders = { ...headers, Referer: pageUrl };
    for (const link of [...candidates].slice(0, 3)) {
      const media = await axios.head(link, {
        headers: playbackHeaders,
        signal,
        timeout: 5000,
        validateStatus: (status) => status >= 200 && status < 400,
      }).catch(() => null);
      if (!media || media.status >= 300) continue;
      const contentType = String(media.headers["content-type"] || "");
      const disposition = String(media.headers["content-disposition"] || "");
      const filename = disposition.match(/filename\*?\s*=\s*(?:UTF-8'')?"?([^";]+)/i)?.[1];
      const extension = (filename?.match(videoExtension) ||
        new URL(link).pathname.match(videoExtension))?.[1]?.toLowerCase();
      if (!/^video\//i.test(contentType) &&
          !(/^application\/octet-stream\b/i.test(contentType) && filename && videoExtension.test(filename))) {
        continue;
      }
      const type = extension || (/matroska/i.test(contentType) ? "mkv" : contentType.split(/[\/;]/)[1]);
      return { server: "SendCM", link, type, headers: playbackHeaders };
    }
  } catch {
    // A file may be expired or require verification on SendCM's site.
  }
  return null;
}
