import { Info, ProviderContext } from "../types";
import { throwProviderError } from "../providerErrors";
import {
  PROVIDER_NAME,
  absoluteUrl,
  cleanUrl,
  getWithWAF,
  normalizeText,
  resolveBaseUrl,
  trimBaseUrl,
} from "./helper";

type MetaArgs = {
  link: string;
  providerContext: ProviderContext;
};

function cleanTitle(value: string): string {
  return normalizeText(value)
    .replace(/\s*(HDRip|BRRip|DVDScr|DVDRip|CAMRip)\b.*$/i, "")
    .replace(/[\s|:]+$/g, "")
    .trim();
}

function fieldLinks($: any, label: string): { text: string; href: string }[] {
  const out: { text: string; href: string }[] = [];
  $(".movie-info-block p").each((_: number, element: any) => {
    const paragraph = $(element);
    const strong = paragraph.find("strong").first();
    if (!strong.length) return;
    const strongLabel = normalizeText(strong.text()).replace(/:\s*$/, "");
    if (strongLabel.toLowerCase() !== label.toLowerCase()) return;
    paragraph.find("a[href]").each((__: number, a: any) => {
      const text = normalizeText($(a).text());
      if (text) out.push({ text, href: cleanUrl($(a).attr("href")) });
    });
  });
  return out;
}

function fieldText($: any, label: string): string {
  let value = "";
  $(".movie-info-block p").each((_: number, element: any) => {
    if (value) return;
    const paragraph = $(element);
    const strong = paragraph.find("strong").first();
    if (!strong.length) return;
    const strongLabel = normalizeText(strong.text()).replace(/:\s*$/, "");
    if (strongLabel.toLowerCase() !== label.toLowerCase()) return;
    const clone = paragraph.clone();
    clone.find("strong").first().remove();
    value = normalizeText(clone.text()).replace(/^[:\s]+/, "");
  });
  return value;
}

export const getMeta = async ({ link, providerContext }: MetaArgs): Promise<Info> => {
  try {
    const baseUrl = await resolveBaseUrl(providerContext);
    const postUrl = absoluteUrl(link, baseUrl);
    if (!postUrl) throw new Error(`Invalid link: ${link}`);

    const response = await getWithWAF(postUrl, providerContext);
    const $ = providerContext.cheerio.load(String(response.data ?? ""));

    const rawTitle =
      normalizeText($("h2.entry-title").first().text()) ||
      normalizeText($('meta[property="og:title"]').attr("content")).replace(
        /\s*\|\s*MovieRulz\s*$/i,
        "",
      );
    const title = cleanTitle(rawTitle) || rawTitle;

    const image =
      normalizeText($('meta[property="og:image"]').attr("content")) ||
      absoluteUrl(
        $(".movie-poster-wrapper img").first().attr("src"),
        baseUrl,
      );

    const synopsis =
      normalizeText($(".synopsis-section p").first().text()) ||
      normalizeText($('meta[name="description"]').attr("content"));

    const cast = fieldLinks($, "Starring by").map((a) => a.text);
    const genres = fieldLinks($, "Genres").map((a) => a.text);
    const quality = fieldText($, "Quality") || undefined;

    const postPath = new URL(postUrl).pathname;

    return {
      title,
      synopsis,
      image,
      imdbId: "",
      type: "movie",
      ...(cast.length ? { cast } : {}),
      ...(genres.length ? { tags: genres } : {}),
      webUrl: trimBaseUrl(baseUrl),
      linkList: [
        {
          title: "Movie",
          ...(quality ? { quality } : {}),
          directLinks: [{ title: "Movie", link: postPath, type: "movie" as const }],
        },
      ],
    };
  } catch (error) {
    throwProviderError(PROVIDER_NAME, "meta", error);
  }
};
