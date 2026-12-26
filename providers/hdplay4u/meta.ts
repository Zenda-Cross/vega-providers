import { Info, ProviderContext } from "../types";
import { getBaseUrl } from "../getBaseUrl";
import { throwProviderError } from "../providerErrors";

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
    const baseUrl = (configuredBaseUrl || "https://hdplay4u.net").replace(/\/$/, "");
    const url = link.startsWith("http") ? link : new URL(link, baseUrl).href;
    const { axios, commonHeaders } = providerContext;
    const response = await axios.get(url, { headers: commonHeaders, signal });
    const html = response.data || "";

    const series = scriptObject(html, "window.__PA_SERIES__");
    if (series) {
      const linkList = Object.values(series.seasons || {}).map((season: any) => ({
        seasonNumber: Number(season.number),
        title: season.label || season.name || `Season ${season.number}`,
        directLinks: Object.values(season.episodes || {}).map((episode: any) => ({
          seasonNumber: Number(season.number),
          episodeNumber: Number(episode.number),
          title: episode.title || `Episode ${episode.number}`,
          link: `${url.replace(/\/s-\d+\/ep-\d+.*$/i, "")}/s-${String(season.number).padStart(2, "0")}/ep-${String(episode.number).padStart(2, "0")}`,
          type: "series" as const,
          description: episode.overview,
          image: episode.still,
        })),
      }));

      return {
        title: series.title,
        image: series.poster || series.backdrop || "",
        poster: series.poster,
        synopsis: series.overview || "",
        imdbId: series.imdb_id || "",
        tmdbId: series.tmdb_id,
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
      tmdbId: movie.tmdb_id,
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
