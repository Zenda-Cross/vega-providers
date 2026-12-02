import type { Info, ProviderContext } from "../types";
import { throwProviderError } from "../providerErrors";
import { getWithRetry } from "./request";

function parseFlashvars(html: string): any {
  const match = html.match(/var\s+flashvars_\d+\s*=\s*(\{[\s\S]*?\});/);
  if (!match?.[1]) return null;
  try {
    return JSON.parse(match[1]);
  } catch {
    return null;
  }
}

export async function getMeta({
  link,
  signal,
  providerContext,
}: {
  link: string;
  signal?: AbortSignal;
  providerContext: ProviderContext;
}): Promise<Info> {
  try {
    const { axios, cheerio } = providerContext;
    const { data } = await getWithRetry<string>(link, axios, signal);
    const html = data || "";
    const $ = cheerio.load(html);
    const meta = (property: string) =>
      $(`meta[property="${property}"]`).attr("content")?.trim() ?? "";

    const flashvars = parseFlashvars(html);
    const title =
      flashvars?.video_title ||
      meta("og:title") ||
      $("h1").first().text().trim() ||
      "Pornhub";
    const image = flashvars?.image_url || meta("og:image") || "";
    const synopsis = meta("og:description") || title;

    const tags = Array.from(
      new Set(
        $(".categoriesWrapper a, .tagsWrapper a")
          .map((_, el) => $(el).text().trim())
          .get()
          .filter((t) => t.length > 0 && !t.startsWith("+")),
      ),
    );

    return {
      title,
      image,
      synopsis,
      imdbId: "",
      type: "movie",
      ...(tags.length > 0 ? { tags } : {}),
      webUrl: link,
      linkList: [
        {
          title: "Watch",
          directLinks: [
            {
              title: "Watch",
              link,
              type: "movie",
            },
          ],
        },
      ],
    };
  } catch (err) {
    throwProviderError("Pornhub", "meta", err);
  }
}
