import { throwProviderError } from "../providerErrors";
import { Info, Link, ProviderContext } from "../types";
import {
  buildAnimeUrl,
  callServerFn,
  cleanSynopsis,
  extractMediaBackdrop,
  extractMediaPoster,
  extractMediaTitle,
  fetchAllEpisodes,
  mapEpisodesToLinks,
  parseAnimeId,
  resolveBaseUrl,
  resolveConfidentAnimeSeason,
  SERVER_FNS,
} from "./client";

export const getMeta = async function ({
  link,
  providerContext,
}: {
  link: string;
  provider: string;
  providerContext: ProviderContext;
}): Promise<Info> {
  try {
    const baseUrl = await resolveBaseUrl();
    const animeId = parseAnimeId(link);
    const referer = buildAnimeUrl(baseUrl, animeId);

    const [info, episodes, logoRes] = await Promise.all([
      callServerFn<any>(
        SERVER_FNS.INFO,
        { id: animeId, type: "ANIME", watchOrder: false },
        { providerContext, baseUrl, referer },
      ),
      fetchAllEpisodes(animeId, { providerContext, baseUrl, referer }).catch(
        (err) => {
          console.warn("[AniDream] episodes fetch failed:", err?.message || err);
          return [];
        },
      ),
      callServerFn<{ logo?: string | null } | null>(
        SERVER_FNS.LOGO,
        { id: animeId, type: "ANIME", lang: "en" },
        { providerContext, baseUrl, referer },
      ).catch(() => null),
    ]);

    if (!info || !info.id) {
      throw new Error(`Anime ${animeId} not found`);
    }

    const title = extractMediaTitle(info.title) || `Anime ${animeId}`;
    const isMovie = info.format === "MOVIE";
    const poster = extractMediaPoster(info) || undefined;
    const image = extractMediaBackdrop(info) || poster || "";
    const rawLogo =
      (typeof info.logo_image === "string" && info.logo_image.trim()) ||
      (typeof logoRes?.logo === "string" && logoRes.logo.trim()) ||
      "";
    const logo = rawLogo || undefined;
    const synopsis = cleanSynopsis(info.description);
    const rating =
      typeof info.average_score === "number" && info.average_score > 0
        ? (info.average_score / 10).toFixed(1)
        : undefined;

    const tags = [
      info.format === "TV" ? "TV Series" : info.format,
      info.status,
      ...(Array.isArray(info.genres) ? info.genres : []),
    ]
      .filter((v): v is string => typeof v === "string" && v.trim().length > 0);

    const seasonNumber = !isMovie
      ? resolveConfidentAnimeSeason(info.title)
      : undefined;

    const directLinks = mapEpisodesToLinks(episodes || [], {
      baseUrl,
      animeId,
      isMovie,
      seasonNumber,
    });

    const linkList: Link[] =
      directLinks.length > 0
        ? [
            {
              ...(seasonNumber !== undefined ? { seasonNumber } : {}),
              title,
              directLinks,
            },
          ]
        : [];

    return {
      title,
      image,
      poster,
      logo,
      synopsis,
      isAnime: true,
      imdbId: "",
      tmdbId: info.tmdb_id ? String(info.tmdb_id) : undefined,
      type: isMovie ? "movie" : "series",
      tags: tags.length > 0 ? tags : undefined,
      rating,
      linkList,
      webUrl: referer,
    };
  } catch (err) {
    throwProviderError("AniDream", "metadata", err);
  }
};
