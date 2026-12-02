import type { Info, ProviderContext } from "../types";
import { throwProviderError } from "../providerErrors";
import { REQUEST_HEADERS } from "./posts";

function parseInitials(html: string): any {
  const match = html.match(/window\.initials\s*=\s*(\{[\s\S]*?\});\s*<\/script>/);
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
    const { data } = await axios.get<string>(link, {
      headers: REQUEST_HEADERS,
      signal,
    });
    const html = data || "";
    const $ = cheerio.load(html);
    const meta = (property: string) =>
      $(`meta[property="${property}"]`).attr("content")?.trim() ?? "";

    const initials = parseInitials(html);
    const video = initials?.videoModel;

    const title =
      video?.title ||
      meta("og:title") ||
      $("h1").first().text().trim() ||
      "xHamster";

    const image = video?.thumbURL || meta("og:image") || "";
    const synopsis = video?.description || meta("og:description") || "";

    const tags = Array.isArray(initials?.videoTagsComponent?.tags)
      ? initials.videoTagsComponent.tags
          .map((t: any) => t?.name)
          .filter((name: unknown): name is string => typeof name === "string" && name.length > 0)
      : undefined;

    return {
      title,
      image,
      synopsis,
      imdbId: "",
      type: "movie",
      ...(tags && tags.length > 0 ? { tags } : {}),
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
    throwProviderError("xHamster", "meta", err);
  }
}
