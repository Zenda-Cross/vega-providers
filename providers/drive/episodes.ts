import { EpisodeLink, ProviderContext } from "../types";
import { throwProviderError } from "../providerErrors";
import {
  enrichCinemetaEpisodes,
  getCinemetaMeta,
  readCinemetaContext,
} from "../getCinemetaMeta";
import { enrichEpisodesWithSkipTimings } from "../theintrodb";
import { annotateEpisodeLinks } from "../tracking";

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
    const res = await axios.get(context.requestUrl);
    const html = res.data;
    let $ = cheerio.load(html);

    const episodeLinks: EpisodeLink[] = [];

    // Try old format first (backward compatibility)
    $('a:contains("HubCloud")').map((i, element) => {
      const title = $(element).parent().prev().text();
      const link = $(element).attr("href");
      if (link && (title.includes("Ep") || title.includes("Download"))) {
        episodeLinks.push({
          title: title.includes("Download") ? "Play" : title,
          link,
        });
      }
    });

    // If old format didn't work, try new format
    if (episodeLinks.length === 0) {
      const streamingServices = ["hubcloud", "gdflix", "pixeldrain", "fastdl"];
      let currentTitle = "";

      $("body *").each((i, element) => {
        const tagName = element.tagName.toLowerCase();
        if (["h3", "h4", "h5", "h6", "strong"].includes(tagName)) {
          const text = $(element).text().trim();
          if (
            text &&
            (text.match(/\d{3,4}p/) ||
              text.match(/ep\d+/i) ||
              text.match(/episode/i) ||
              text.match(/season/i))
          ) {
            if (
              !streamingServices.some((s) => text.toLowerCase().includes(s))
            ) {
              currentTitle = text;
            }
          }
        }

        if (tagName === "a") {
          const href = $(element).attr("href");
          if (href && streamingServices.some((s) => href.includes(s))) {
            let serverName = "Play";
            if (href.includes("hubcloud")) serverName = "HubCloud";
            else if (href.includes("gdflix")) serverName = "GDFlix";
            else if (href.includes("pixeldrain")) serverName = "Pixeldrain";
            else if (href.includes("fastdl")) serverName = "FastDL";

            const episodeTitle = currentTitle || "Play";
            const hubCloudTitle = `${episodeTitle} - HubCloud`;

            if (
              serverName !== "HubCloud" &&
              episodeLinks.some((episode) => episode.title === hubCloudTitle)
            ) {
              return;
            }

            if (serverName === "HubCloud") {
              const alternateIndex = episodeLinks.findIndex(
                (episode) =>
                  episode.title.startsWith(`${episodeTitle} - `) &&
                  episode.title !== hubCloudTitle,
              );
              if (alternateIndex !== -1) {
                episodeLinks.splice(alternateIndex, 1);
              }
            }

            if (!episodeLinks.find((episode) => episode.link === href)) {
              episodeLinks.push({
                title:
                  episodeTitle === "Play"
                    ? serverName
                    : `${episodeTitle} - ${serverName}`,
                link: href,
              });
            }
          }
        }
      });
    }
    if (episodeLinks.length === 0) {
      // https://hubcloud.foo/drive/gvdzmpioeeaf8mp
      // find link contain hubcloud  and have drive in url using regex
      const hubcloudLink = html.match(
        /https:\/\/hubcloud\.[^\/]+\/drive\/[^"'\s]+/i,
      )?.[0];
      if (hubcloudLink) {
        episodeLinks.push({ title: "Play", link: hubcloudLink });
      }
    }

    const preferredEpisodeLinks = episodeLinks.filter((episode) => {
      const episodePrefix = episode.title.replace(/ - [^-]+$/, "");
      return (
        episode.title.endsWith(" - HubCloud") ||
        !episodeLinks.some(
          (candidate) =>
            candidate.title === `${episodePrefix} - HubCloud` &&
            candidate.link !== episode.link,
        )
      );
    });

    console.log("episodeLinks:", preferredEpisodeLinks);
    const episodes =
      preferredEpisodeLinks.length > 0
        ? preferredEpisodeLinks
        : [{ title: "Play", link: context.requestUrl }];
    const quickDownload = await providerContext.kvStore?.get<boolean>("drive_quickDownload");
    if (!context.imdbId || !context.season) {
      return annotateEpisodeLinks(episodes, context.season).map((e) => ({
        ...e,
        quickDownload: quickDownload ?? true,
      }));
    }

    let enrichedEpisodes = annotateEpisodeLinks(episodes, context.season);
    try {
      const cinemeta = await getCinemetaMeta(
        context.imdbId,
        "series",
        providerContext,
      );
      if (cinemeta) {
        enrichedEpisodes = enrichCinemetaEpisodes(
          episodes,
          cinemeta.videos || [],
          context.season,
        );
      }
    } catch (e) {
      console.warn("Drive: Cinemeta episode lookup failed", e);
    }

    const skipTimings = await providerContext.kvStore?.get<boolean>("drive_skipTimings");
    if (skipTimings ?? true) {
      try {
        enrichedEpisodes = await enrichEpisodesWithSkipTimings(
          enrichedEpisodes,
          context.imdbId,
          context.season,
          providerContext,
        );
      } catch (e) {
        console.warn("Drive: Skip timings lookup failed", e);
      }
    }
    return enrichedEpisodes.map((e) => ({
      ...e,
      quickDownload: quickDownload ?? true,
    }));
  } catch (err) {
    throwProviderError("Drive", "episodes", err);
  }
};
