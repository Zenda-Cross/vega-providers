import { throwProviderError } from "../providerErrors";
import { EpisodeLink, ProviderContext } from "../types";
import {
  buildAnimeUrl,
  fetchAllEpisodes,
  mapEpisodesToLinks,
  parseAnimeId,
  resolveBaseUrl,
} from "./client";

export const getEpisodes = async function ({
  url,
  providerContext,
}: {
  url: string;
  providerContext: ProviderContext;
}): Promise<EpisodeLink[]> {
  try {
    const baseUrl = await resolveBaseUrl();
    const animeId = parseAnimeId(url);
    const episodes = await fetchAllEpisodes(animeId, {
      providerContext,
      baseUrl,
      referer: buildAnimeUrl(baseUrl, animeId),
    });

    return mapEpisodesToLinks(episodes || [], {
      baseUrl,
      animeId,
    });
  } catch (err) {
    throwProviderError("AniDream", "episodes", err);
  }
};
