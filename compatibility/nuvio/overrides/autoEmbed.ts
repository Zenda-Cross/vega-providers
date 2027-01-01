import { NuvioProviderOptions } from "../types";

const autoEmbedOverride: NuvioProviderOptions = {
  directMetaLinks(media) {
    if (!media.imdbId) return [];
    const stremioType = media.mediaType === "tv" ? "series" : "movie";
    return [
      {
        title: media.title,
        link: `https://v3-cinemeta.strem.io/meta/${stremioType}/${media.imdbId}.json`,
        image: "",
        year: media.year,
        type: stremioType,
        ids: { imdb: media.imdbId },
      },
    ];
  },
};

export default autoEmbedOverride;
