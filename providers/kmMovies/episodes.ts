import { EpisodeLink, ProviderContext } from "../types";
import { throwProviderError } from "../providerErrors";
import {
  enrichCinemetaEpisodes,
  getCinemetaMeta,
  readCinemetaContext,
} from "../getCinemetaMeta";
import { enrichEpisodesWithSkipTimings } from "../theintrodb";

const headers = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/149.0.0.0 Safari/537.36 Edg/149.0.0.0",
  Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
  "Accept-Language": "en-US,en;q=0.9",
  Pragma: "no-cache",
  "Cache-Control": "no-cache",
};

export const getEpisodes = async function ({
  url,
  providerContext,
}: {
  url: string;
  providerContext: ProviderContext;
}): Promise<EpisodeLink[]> {
  try {
    const { axios, cheerio } = providerContext;
    const context = readCinemetaContext(url);
    const res = await axios.get(context.requestUrl, { headers });
    const $ = cheerio.load(res.data);
    const episodes: EpisodeLink[] = [];

    let epCount = 1;
    $("a.dl-btn, a.epx-btn").each((_, el) => {
      const anchor = $(el);
      const href = anchor.attr("href")?.trim();
      if (!href) return;
      const cardText = anchor
        .closest(".epx-card")
        .text()
        .replace(/\s+/g, " ")
        .trim();
      const epMatch = cardText.match(/\bEP\s*0*(\d+)\b/i);
      const epNumber = epMatch ? Number(epMatch[1]) : epCount;
      episodes.push({
        title: `Episode ${epNumber}`,
        link: href,
      });
      epCount++;
    });

    const quickDownload = await providerContext.kvStore?.get<boolean>("kmMovies_quickDownload");
    if (!context.imdbId || !context.season) {
      return episodes.map((e) => ({
        ...e,
        quickDownload: quickDownload ?? true,
      }));
    }

    let enriched = episodes;
    try {
      const cinemeta = await getCinemetaMeta(
        context.imdbId,
        "series",
        providerContext,
      );
      if (cinemeta) {
        enriched = enrichCinemetaEpisodes(
          episodes,
          cinemeta.videos || [],
          context.season,
        );
      }
    } catch (e) {
      console.warn("KMMovies: Cinemeta episode lookup failed", e);
    }

    const skipTimings = await providerContext.kvStore?.get<boolean>("kmMovies_skipTimings");
    if (skipTimings ?? true) {
      try {
        enriched = await enrichEpisodesWithSkipTimings(
          enriched,
          context.imdbId,
          context.season,
          providerContext,
        );
      } catch (e) {
        console.warn("KMMovies: Skip timings lookup failed", e);
      }
    }
    return enriched.map((e) => ({
      ...e,
      quickDownload: quickDownload ?? true,
    }));
  } catch (err) {
    throwProviderError("KMMovies", "episodes", err);
  }
};
