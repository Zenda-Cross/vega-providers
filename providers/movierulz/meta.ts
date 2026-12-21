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
    const html = String(response.data ?? "");
    const imdbId = html.match(/imdb\.com\/title\/(tt\d{7,8})/i)?.[1] ||
      html.match(/\b(tt\d{7,8})\b/)?.[1] ||
      "";
    const rating =
      html.match(/IMDb Rating[^0-9]*(\d+(?:\.\d+)?)/i)?.[1] || undefined;

    // Series: episode rows in .show_season groups, else a season in the title.
    const seasonFromTitle =
      title.match(/season\s*(\d{1,3})/i)?.[1] ||
      title.match(/\bS(\d{1,2})\s*\(/i)?.[1] ||
      undefined;
    const seasonGroups: { season?: number; links: { title: string; link: string }[] }[] = [];
    $(".show_season").each((_: number, element: any) => {
      const group = $(element);
      const groupId = group.attr("data-id") || "";
      const toggleText = normalizeText(
        $(`a.season-toggle[data-id="${groupId}"]`).first().text(),
      );
      const seasonNum = Number(toggleText.match(/\d+/)?.[0] || seasonFromTitle || NaN);
      const links: { title: string; link: string }[] = [];
      group.find("a[href]").each((__: number, a: any) => {
        const href = cleanUrl($(a).attr("href"));
        const text = normalizeText($(a).text()) || `Episode ${links.length + 1}`;
        if (href && !links.some((l) => l.link === href)) links.push({ title: text, link: href });
      });
      if (links.length) {
        seasonGroups.push({
          ...(Number.isFinite(seasonNum) ? { season: seasonNum } : {}),
          links,
        });
      }
    });

    const isSeries = seasonGroups.length > 0 || !!seasonFromTitle;

    const linkList = isSeries
      ? seasonGroups.length
        ? seasonGroups.map((g, gi) => ({
            title: g.season ? `Season ${g.season}` : `Season ${gi + 1}`,
            ...(g.season ? { seasonNumber: g.season } : {}),
            directLinks: g.links.map((l, li) => ({
              title: l.title,
              link: l.link,
              type: "series" as const,
              ...(g.season ? { seasonNumber: g.season } : {}),
              episodeNumber: li + 1,
            })),
          }))
        : [
            {
              title: `Season ${Number(seasonFromTitle)}`,
              seasonNumber: Number(seasonFromTitle),
              ...(quality ? { quality } : {}),
              directLinks: [
                {
                  title: "Episode 1",
                  link: postPath,
                  type: "series" as const,
                  seasonNumber: Number(seasonFromTitle),
                  episodeNumber: 1,
                },
              ],
            },
          ]
      : [
          {
            title: "Movie",
            ...(quality ? { quality } : {}),
            directLinks: [{ title: "Movie", link: postPath, type: "movie" as const }],
          },
        ];

    return {
      title,
      synopsis,
      image,
      poster: image || undefined,
      imdbId,
      type: isSeries ? "series" : "movie",
      ...(rating ? { rating } : {}),
      ...(cast.length ? { cast } : {}),
      ...(genres.length ? { tags: genres } : {}),
      webUrl: trimBaseUrl(baseUrl),
      linkList,
    };
  } catch (error) {
    throwProviderError(PROVIDER_NAME, "meta", error);
  }
};
