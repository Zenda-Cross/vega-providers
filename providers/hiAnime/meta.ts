import { Info, Link, ProviderContext } from "../types";
import { getBaseUrl } from "../getBaseUrl";
import { toValidEpisode } from "../tracking";

export const getMeta = async function ({
  link,
  providerContext,
}: {
  link: string;
  providerContext: ProviderContext;
}): Promise<Info> {
  try {
    const { axios } = providerContext;
    const baseUrl = await getBaseUrl("consumet");
    const url = `${baseUrl}/anime/zoro/info?id=` + link;
    const res = await axios.get(url);
    const data = res.data;
    const isSeries = data.episodes.length > 0;
    const meta = {
      title: data.title,
      synopsis: data.description,
      image: data.image,
      isAnime: true,
      tags: [
        data?.type,
        data?.subOrDub === "both" ? "Sub And Dub" : data?.subOrDub,
      ],
      imdbId: "",
      type: isSeries ? "series" : "movie",
    };
    const linkList: Link[] = [];
    const subLinks: Link["directLinks"] = [];
    data.episodes.forEach((episode: any) => {
      if (!episode?.isSubbed) {
        return;
      }
      const title =
        "Episode " + episode.number + (episode?.isFiller ? " (Filler)" : "");
      const link = episode.id + "$sub";
      const epNumber = toValidEpisode(episode.number);
      if (link && title) {
        subLinks.push({
          ...(isSeries && epNumber !== undefined
            ? { seasonNumber: 1, episodeNumber: epNumber }
            : {}),
          title,
          link,
        });
      }
    });
    linkList.push({
      ...(isSeries ? { seasonNumber: 1 } : {}),
      title: meta.title + " (Sub)",
      directLinks: subLinks,
    });
    if (data?.subOrDub === "both") {
      const dubLinks: Link["directLinks"] = [];
      data.episodes.forEach((episode: any) => {
        if (!episode?.isDubbed) {
          return;
        }
        const title =
          "Episode " + episode.number + (episode?.isFiller ? " (Filler)" : "");
        const link = episode.id + "$dub";
        const epNumber = toValidEpisode(episode.number);
        if (link && title) {
          dubLinks.push({
            ...(isSeries && epNumber !== undefined
              ? { seasonNumber: 1, episodeNumber: epNumber }
              : {}),
            title,
            link,
          });
        }
      });
      linkList.push({
        ...(isSeries ? { seasonNumber: 1 } : {}),
        title: meta.title + " (Dub)",
        directLinks: dubLinks,
      });
    }
    return {
      ...meta,
      linkList: linkList,
    };
  } catch (err) {
    console.error(err);
    return {
      title: "",
      synopsis: "",
      image: "",
      imdbId: "",
      type: "movie",
      linkList: [],
    };
  }
};
