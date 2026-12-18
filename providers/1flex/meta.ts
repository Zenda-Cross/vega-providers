import { Info, ProviderContext } from "../types";
import { toValidSeason } from "../tracking";

const DB_BASE = "https://db.1flow.st";

function parseLink(link: string): { id: string; type: string } {
  try {
    if (link.startsWith("{")) {
      const parsed = JSON.parse(link);
      return { id: String(parsed.id), type: parsed.type || "movie" };
    }
    const url = new URL(link);
    const id = url.searchParams.get("id") || "";
    const type = url.searchParams.get("type") || "movie";
    return { id, type };
  } catch {
    const idMatch = link.match(/id=([^&]+)/);
    const typeMatch = link.match(/type=([^&]+)/);
    return {
      id: idMatch ? idMatch[1] : link,
      type: typeMatch ? typeMatch[1] : "movie",
    };
  }
}

export const getMeta = async function ({
  link,
  providerContext,
}: {
  link: string;
  providerContext: ProviderContext;
}): Promise<Info> {
  const { axios } = providerContext;
  const { id, type } = parseLink(link);
  const isMovie = type === "movie";

  const endpoint = isMovie
    ? `${DB_BASE}/movie/${id}?append_to_response=images,videos,releases,credits,similar`
    : `${DB_BASE}/tv/${id}?append_to_response=images,videos,content_ratings,credits,similar,external_ids`;

  const response = await axios.get(endpoint, {
    headers: {
      ...providerContext.commonHeaders,
      Referer: "https://www.1flow.st/",
      Origin: "https://www.1flow.st",
    },
  });

  const data = response.data;
  if (!data) {
    throw new Error(`Media metadata not found for ID: ${id}`);
  }

  const title = (isMovie ? data.title : data.name) || "Untitled";
  const image = data.poster_path
    ? `https://image.tmdb.org/t/p/w500${data.poster_path}`
    : "";
  const rating = data.vote_average
    ? Number(data.vote_average).toFixed(1)
    : undefined;

  const imdbId = isMovie
    ? data.imdb_id || ""
    : data.external_ids?.imdb_id || "";
  const year = (isMovie ? data.release_date : data.first_air_date || "").slice(0, 4);
  const genres: any[] = Array.isArray(data.genres) ? data.genres : [];
  const originCountries: string[] = Array.isArray(data.origin_country)
    ? data.origin_country
    : [];
  const hasAnimation = genres.some(
    (g) => g?.id === 16 || /^animation$/i.test(String(g?.name || "")),
  );
  const isJapanese =
    data.original_language === "ja" || originCountries.includes("JP");
  const isAnime = hasAnimation && isJapanese ? true : undefined;

  if (isMovie) {
    return {
      title,
      synopsis: data.overview || "",
      image,
      poster: image,
      ...(isAnime ? { isAnime: true } : {}),
      imdbId,
      tmdbId: id,
      type: "movie",
      rating,
      linkList: [
        {
          title: "Movie",
          quality: "1080p",
          directLinks: [
            {
              title: data.title || "Play Movie",
              link: JSON.stringify({ id, type: "movie", title, year, imdbId }),
              type: "movie",
            },
          ],
        },
      ],
    };
  }

  const seasons: any[] = data.seasons || [];
  return {
    title,
    synopsis: data.overview || "",
    image,
    poster: image,
    ...(isAnime ? { isAnime: true } : {}),
    imdbId,
    tmdbId: id,
    type: "series",
    rating,
    linkList: seasons
      .filter((s) => s.season_number > 0)
      .map((s) => {
        const seasonNumber = toValidSeason(s.season_number);
        return {
          ...(seasonNumber !== undefined ? { seasonNumber } : {}),
          title: s.name || `Season ${s.season_number}`,
          episodesLink: JSON.stringify({
            id,
            season: s.season_number,
            type: "tv",
            title,
            year,
            imdbId,
          }),
        };
      }),
  };
};
