import type { ProviderContext, Stream } from "../types";
import { throwProviderError } from "../providerErrors";
import { BASE_URL, REQUEST_HEADERS } from "./posts";

const STREAM_HEADERS = {
  "User-Agent": REQUEST_HEADERS["User-Agent"],
  Referer: `${BASE_URL}/`,
  Origin: BASE_URL,
};

export async function getStream({
  link,
  signal,
  providerContext,
}: {
  link: string;
  type?: string;
  signal?: AbortSignal;
  providerContext: ProviderContext;
}): Promise<Stream[]> {
  try {
    const { axios, cheerio } = providerContext;
    const { data } = await axios.get<string>(link, {
      headers: REQUEST_HEADERS,
      signal,
    });
    const html = data || "";
    const $ = cheerio.load(html);
    const urls = new Set<string>();

    $('link[rel="preload"][as="fetch"]').each((_, el) => {
      const href = $(el).attr("href") || "";
      if (href.includes(".m3u8")) {
        urls.add(href);
      }
    });

    if (urls.size === 0) {
      const matches =
        html.match(/https?:\/\/[^\s"'<>]+\.m3u8[^\s"'<>]*/g) || [];
      for (const m3u8Url of matches) {
        urls.add(m3u8Url);
      }
    }

    return [...urls].map((streamUrl) => ({
      server: "xHamster HLS",
      link: streamUrl,
      type: "m3u8",
      quality: "auto",
      headers: STREAM_HEADERS,
    }));
  } catch (err) {
    throwProviderError("xHamster", "stream", err);
  }
}
