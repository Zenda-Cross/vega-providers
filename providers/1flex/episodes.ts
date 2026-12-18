import { EpisodeLink, ProviderContext } from "../types";
import { toValidEpisode, toValidSeason } from "../tracking";

const DB_BASE = "https://db.1flow.st";

function parseEpisodeUrl(url: string): {
  id: string;
  season: number;
  title?: string;
  year?: string;
  imdbId?: string;
} {
  try {
    if (url.startsWith("{")) {
      const parsed = JSON.parse(url);
      return {
        id: String(parsed.id),
        season: Number(parsed.season) || 1,
        title: parsed.title,
        year: parsed.year,
        imdbId: parsed.imdbId,
      };
    }
    const u = new URL(url);
    const id = u.searchParams.get("id") || "";
    const season = Number(u.searchParams.get("season")) || 1;
    return { id, season };
  } catch {
    const idMatch = url.match(/id=([^&]+)/);
    const seasonMatch = url.match(/season=([^&]+)/);
    return {
      id: idMatch ? idMatch[1] : url,
      season: seasonMatch ? Number(seasonMatch[1]) : 1,
    };
  }
}

export const getEpisodes = async function ({
  url,
  providerContext,
}: {
  url: string;
  providerContext: ProviderContext;
}): Promise<EpisodeLink[]> {
  const { axios } = providerContext;
  const { id, season, title, year, imdbId } = parseEpisodeUrl(url);

  const endpoint = `${DB_BASE}/tv/${id}/season/${season}`;
  const response = await axios.get(endpoint, {
    headers: {
      ...providerContext.commonHeaders,
      Referer: "https://www.1flow.st/",
      Origin: "https://www.1flow.st",
    },
  });

  const episodes: any[] = response.data?.episodes || [];
  const validSeason = toValidSeason(season);
  return episodes.map((ep) => {
    const validEpisode = toValidEpisode(ep.episode_number);
    return {
      ...(validSeason !== undefined ? { seasonNumber: validSeason } : {}),
      ...(validEpisode !== undefined ? { episodeNumber: validEpisode } : {}),
      title: `Episode ${ep.episode_number}: ${ep.name || ""}`.trim(),
      link: JSON.stringify({
        id: String(id),
        season: Number(season),
        episode: Number(ep.episode_number),
        type: "tv",
        ...(title ? { title } : {}),
        ...(year ? { year } : {}),
        ...(imdbId ? { imdbId } : {}),
      }),
      id: String(ep.id || `${id}-${season}-${ep.episode_number}`),
      description: ep.overview || undefined,
      image: ep.still_path
        ? `https://image.tmdb.org/t/p/w500${ep.still_path}`
        : undefined,
    };
  });
};
