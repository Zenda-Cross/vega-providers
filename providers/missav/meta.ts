import type { Info, ProviderContext } from "../types";
import { throwProviderError } from "../providerErrors";
import { getPage } from "./request";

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
    const { cheerio } = providerContext;
    const { data } = await getPage(link, providerContext, signal);
    const $ = cheerio.load(data || "");
    const meta = (property: string) =>
      $(`meta[property="${property}"]`).attr("content")?.trim() ?? "";

    const title =
      meta("og:title") || $("h1").first().text().trim() || "MissAV";
    const isUncensored =
      /uncensored/i.test(`${link} ${title}`) ||
      $("a[href*='uncensored']").length > 0;

    return {
      title,
      image: meta("og:image"),
      synopsis: meta("og:description"),
      imdbId: "",
      type: "movie",
      ...(isUncensored ? { tags: ["Uncensored"] } : {}),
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
    throwProviderError("MissAV", "meta", err);
  }
}
