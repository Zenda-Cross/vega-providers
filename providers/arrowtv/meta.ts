import { Info, ProviderContext } from "../types";
import { throwProviderError } from "../providerErrors";
import {
  PROVIDER_NAME,
  absoluteUrl,
  getWithWAF,
  normalizeText,
  resolveBaseUrl,
  tmdbImage,
  trimBaseUrl,
  unescapeRsc,
} from "./helper";

type MetaArgs = {
  link: string;
  providerContext: ProviderContext;
};

function cleanTitle(value: string): string {
  return normalizeText(value)
    .replace(/\s*[—-]\s*ArrowTV\s*$/i, "")
    .trim();
}

export const getMeta = async ({ link, providerContext }: MetaArgs): Promise<Info> => {
  try {
    const baseUrl = await resolveBaseUrl(providerContext);
    const postUrl = absoluteUrl(link, baseUrl);
    if (!postUrl) throw new Error(`Invalid link: ${link}`);

    const path = new URL(postUrl).pathname;
    const isSeries = path.startsWith("/tv/");
    const tmdbId = Number(path.match(/\/(?:movie|tv)\/(\d+)/)?.[1] || NaN);

    const response = await getWithWAF(postUrl, providerContext);
    const html = String(response.data ?? "");
    const text = unescapeRsc(html);
    const $ = providerContext.cheerio.load(html);

    const title =
      cleanTitle($("title").first().text()) ||
      cleanTitle($("h1").first().text());

    const posterPath = text.match(/"poster_path":"([^"]+)"/)?.[1];
    const backdropPath = text.match(/"backdrop_path":"([^"]+)"/)?.[1];
    const titledImg = $("img")
      .filter((_: number, el: any) => normalizeText($(el).attr("alt")) === title)
      .first()
      .attr("src");
    const image =
      absoluteUrl(titledImg, baseUrl) ||
      tmdbImage(posterPath, "w500") ||
      normalizeText($('meta[property="og:image"]').attr("content")) ||
      absoluteUrl($("img").first().attr("src"), baseUrl);

    const overviewMatch =
      text.match(/"overview":"([^"]{20,1200})"/)?.[1] ||
      normalizeText($('meta[property="og:description"]').attr("content")) ||
      normalizeText($('meta[name="description"]').attr("content"));
    const synopsis = normalizeText(overviewMatch);

    const rating = Number(text.match(/"vote_average":([\d.]+)/)?.[1]);
    const year =
      text.match(/"release_date":"(\d{4})/)?.[1] ||
      text.match(/"first_air_date":"(\d{4})/)?.[1];

    const genresBlock = text.match(/"genres":\[([^\]]+)\]/)?.[1] || "";
    const genres = [...genresBlock.matchAll(/"name":"([^"]+)"/g)].map((m) =>
      normalizeText(m[1]),
    );

    const castBlock = text.match(/"cast":\[([^\]]{0,4000})\]/)?.[1] || "";
    const cast = [...castBlock.matchAll(/"name":"([^"]+)"/g)]
      .map((m) => normalizeText(m[1]))
      .slice(0, 12);

    const imdbId =
      text.match(/"imdb_id":"(tt\d+)"/)?.[1] ||
      html.match(/imdb\.com\/title\/(tt\d+)/i)?.[1] ||
      "";

    let linkList: Info["linkList"];
    if (isSeries && Number.isFinite(tmdbId)) {
      const seasons: { season: number; count: number }[] = [];
      const seasonRe =
        /"episode_count":(\d+),"id":\d+,"name":"Season (\d+)"/g;
      let m: RegExpExecArray | null;
      while ((m = seasonRe.exec(text)) !== null) {
        const count = Number(m[1]);
        const season = Number(m[2]);
        if (count > 0 && count <= 200 && !seasons.some((s) => s.season === season)) {
          seasons.push({ season, count });
        }
      }
      seasons.sort((a, b) => a.season - b.season);

      linkList = seasons.length
        ? seasons.map(({ season, count }) => ({
            title: `Season ${season}`,
            seasonNumber: season,
            directLinks: Array.from({ length: count }, (_, i) => ({
              title: `Episode ${i + 1}`,
              link: `/watch/tv/${tmdbId}?s=${season}&e=${i + 1}`,
              type: "series" as const,
              seasonNumber: season,
              episodeNumber: i + 1,
            })),
          }))
        : [
            {
              title: "Season 1",
              seasonNumber: 1,
              directLinks: [
                {
                  title: "Episode 1",
                  link: `/watch/tv/${tmdbId}?s=1&e=1`,
                  type: "series" as const,
                  seasonNumber: 1,
                  episodeNumber: 1,
                },
              ],
            },
          ];
    } else {
      linkList = [
        {
          title: "Movie",
          directLinks: [{ title: "Movie", link: path, type: "movie" as const }],
        },
      ];
    }

    return {
      title,
      synopsis,
      image,
      poster: image || undefined,
      ...(backdropPath ? { } : {}),
      imdbId,
      type: isSeries ? "series" : "movie",
      ...(Number.isFinite(rating) && rating > 0
        ? { rating: String(Math.round(rating * 10) / 10) }
        : {}),
      ...(cast.length ? { cast } : {}),
      ...(genres.length ? { tags: genres } : {}),
      webUrl: trimBaseUrl(baseUrl),
      linkList,
    };
  } catch (error) {
    throwProviderError(PROVIDER_NAME, "meta", error);
  }
};
