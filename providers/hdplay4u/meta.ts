import { Info, ProviderContext } from "../types";
import { getBaseUrl } from "../getBaseUrl";
import { throwProviderError } from "../providerErrors";
import { toValidEpisode, toValidSeason } from "../tracking";

const providerName = "HDPlay4u";

function scriptObject(html: string, name: string): any {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = html.match(new RegExp(`${escaped}\\s*=\\s*(\\{.*?\\});`, "s"));
  if (!match) return null;
  try {
    return JSON.parse(match[1]);
  } catch {
    return null;
  }
}

export const getMeta = async function ({
  link,
  signal,
  providerContext,
}: {
  link: string;
  signal?: AbortSignal;
  providerContext: ProviderContext;
}): Promise<Info> {
  try {
    const configuredBaseUrl = await getBaseUrl("hdplay4u").catch(() => "");
    const baseUrl = (configuredBaseUrl || "https://hdplay4u.net").replace(/\/+$/, "");
    const url = /^https?:\/\//i.test(link) ? link : new URL(link, `${baseUrl}/`).href;
    const { axios, commonHeaders } = providerContext;
    const response = await axios.get(url, { headers: commonHeaders, signal });
    const html = typeof response.data === "string" ? response.data : "";

    const series = scriptObject(html, "window.__PA_SERIES__");
    if (series) {
      const seriesBaseUrl = url
        .replace(/[?#].*$/, "")
        .replace(/\/s-\d+\/ep-\d+.*$/i, "")
        .replace(/\/+$/, "");

      const sortedSeasons = Object.values(series.seasons || {}).sort(
        (a: any, b: any) => (Number(a?.number) || 0) - (Number(b?.number) || 0),
      );

      const linkList = sortedSeasons.map((season: any) => {
        const seasonNumber = toValidSeason(season?.number);
        const seasonPath = String(seasonNumber ?? Number(season?.number ?? 0)).padStart(2, "0");
        const sortedEpisodes = Object.values(season?.episodes || {}).sort(
          (a: any, b: any) => (Number(a?.number) || 0) - (Number(b?.number) || 0),
        );

        return {
          ...(seasonNumber !== undefined ? { seasonNumber } : {}),
          title: season?.label || season?.name || `Season ${season?.number ?? ""}`.trim(),
          directLinks: sortedEpisodes.map((episode: any) => {
            const episodeNumber = toValidEpisode(episode?.number);
            const epPath = String(episodeNumber ?? Number(episode?.number ?? 0)).padStart(2, "0");
            return {
              ...(seasonNumber !== undefined ? { seasonNumber } : {}),
              ...(episodeNumber !== undefined ? { episodeNumber } : {}),
              title: episode?.title || `Episode ${episode?.number ?? ""}`.trim(),
              link: `${seriesBaseUrl}/s-${seasonPath}/ep-${epPath}`,
              type: "series" as const,
              description: episode?.overview,
              image: episode?.still,
            };
          }),
        };
      });

      const tmdbId =
        Number.isFinite(Number(series.tmdb_id)) && Number(series.tmdb_id) > 0
          ? Number(series.tmdb_id)
          : undefined;

      return {
        title: series.title,
        image: series.poster || series.backdrop || "",
        poster: series.poster,
        synopsis: series.overview || "",
        imdbId: series.imdb_id || "",
        ...(tmdbId !== undefined ? { tmdbId } : {}),
        type: "series",
        linkList,
        webUrl: url,
      };
    }

    const play = scriptObject(html, "window.__PA_PLAY__");
    const movie = play?.movie;
    if (!movie) throw new Error("HDPlay4u metadata not found");

    return {
      title: movie.title,
      image: movie.cover_url || movie.poster_url || "",
      poster: movie.poster_url,
      synopsis: movie.overview || "",
      imdbId: movie.imdb_id || "",
      ...(movie.tmdb_id ? { tmdbId: movie.tmdb_id } : {}),
      type: "movie",
      linkList: [
        {
          title: "Movie",
          quality: play.streams?.[0]?.qualities?.slice(-1)?.[0]?.label,
          directLinks: [
            { title: "Movie", link: url, type: "movie" },
          ],
        },
      ],
      webUrl: url,
    };
  } catch (error) {
    throwProviderError(providerName, "getMeta", error);
  }
};
