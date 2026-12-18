import { EpisodeLink, ProviderContext } from "../types";
import { toValidEpisode, toValidSeason } from "../tracking";

export const getEpisodes = async function ({
  url,
  providerContext,
}: {
  url: string;
  providerContext: ProviderContext;
}): Promise<EpisodeLink[]> {
  const { axios, cheerio } = providerContext;
  try {
    const episodeLinks: EpisodeLink[] = [];

    const proxyUrl = `https://worker.zendax.me/api/moviebox?url=${encodeURIComponent(url)}`;
    const response = await fetch(proxyUrl);

    const data = await response.json();
    const list = data?.data?.list || [];

    list.forEach((item: any) => {
      const seriesTitle = item?.ep
        ? `S-${item?.se} E-${item?.ep}`
        : item?.title || "";
      const episodesLink = item?.resourceLink || "";
      const seasonNumber = toValidSeason(item?.se);
      const episodeNumber = toValidEpisode(item?.ep);
      if (episodesLink) {
        episodeLinks.push({
          ...(seasonNumber !== undefined ? { seasonNumber } : {}),
          ...(episodeNumber !== undefined ? { episodeNumber } : {}),
          title: seriesTitle.trim(),
          link: JSON.stringify({
            url: episodesLink,
            title: seriesTitle.trim(),
          }),
        });
      }
    });

    return episodeLinks;
  } catch (err) {
    console.error(err);
    return [];
  }
};
