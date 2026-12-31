import { Stream, ProviderContext } from "../types";
import { getBaseUrl } from "../getBaseUrl";
import { attachHlsDownloadOptions } from "../hlsDownloadOptions";
import { throwProviderError } from "../providerErrors";

const providerName = "HDPlay4u";
const fallbackBaseUrl = "https://hdplay4u.net";

export const getStream = async function ({
  link,
  signal,
  isDownload,
  providerContext,
}: {
  link: string;
  type?: string;
  signal?: AbortSignal;
  providerContext: ProviderContext;
  isDownload?: boolean;
}): Promise<Stream[]> {
  try {
    if (signal?.aborted) return [];

    const pageUrl = /^https?:\/\//i.test(link)
      ? new URL(link)
      : new URL(link, (await getBaseUrl("hdplay4u").catch(() => "")) || fallbackBaseUrl);
    if (!/^https?:$/.test(pageUrl.protocol) || signal?.aborted) return [];

    const { axios, commonHeaders } = providerContext;
    const response = await axios.get(pageUrl.href, { headers: commonHeaders, signal });
    if (typeof response.data !== "string" || signal?.aborted) return [];

    const html = response.data.replace(/\\u0026|&amp;/gi, "&").replace(/\\\//g, "/");
    const candidates = html.match(/\bhttps?:\/\/[^"'<>\\\s]+/gi) || [];
    const links = new Set<string>();
    for (const candidate of candidates) {
      try {
        const url = new URL(candidate);
        if (/\.m3u8$/i.test(url.pathname)) links.add(url.href);
      } catch {
        continue;
      }
    }

    const headers = { Referer: `${pageUrl.origin}/` };
    const streams: Stream[] = Array.from(links, (link, index) => ({
      server: index === 0 ? providerName : `${providerName} ${index + 1}`,
      link,
      type: "m3u8",
      headers,
    }));

    return isDownload ? attachHlsDownloadOptions(streams, axios, signal) : streams;
  } catch (error) {
    throwProviderError(providerName, "getStream", error);
  }
};
