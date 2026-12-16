import { Info, ProviderContext } from "../types";
import { channelImage, decodeLinkRef } from "./sources";

export async function getMeta({
  link,
}: {
  link: string;
  providerContext?: ProviderContext;
}): Promise<Info> {
  const ref = decodeLinkRef(link);
  const country = ref.src.startsWith("tvgarden:") ? ref.src.slice(9) : undefined;
  const tags = ["Live TV"];
  if (ref.g && !tags.includes(ref.g)) tags.push(ref.g);

  return {
    title: ref.t,
    image: channelImage(ref.i, "backdrop", country),
    poster: channelImage(ref.i, "poster", country),
    synopsis: `Watch ${ref.t} live.`,
    imdbId: "",
    type: "movie",
    quickDownload: false,
    tags,
    linkList: [
      {
        title: "Live TV",
        quickDownload: false,
        directLinks: [
          {
            title: "Watch Live",
            link,
            type: "movie",
            quickDownload: false,
          },
        ],
      },
    ],
  };
}
