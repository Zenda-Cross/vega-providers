import { Info, LinkList, ProviderContext } from "../types";
import { KAA_HEADERS as headers, formatPoster, resolveKaaBaseUrl } from "./baseUrl";
import { toValidEpisode } from "../tracking";

function formatThumbnail(
  thumbnail: { hq?: string; sm?: string; url?: string } | undefined,
  baseUrl: string,
): string | undefined {
  if (!thumbnail) return undefined;
  if (thumbnail.hq) return `${baseUrl}/image/thumbnail/${thumbnail.hq}.webp`;
  if (thumbnail.sm) return `${baseUrl}/image/thumbnail/${thumbnail.sm}.webp`;
  if (thumbnail.url) return thumbnail.url.startsWith("http") ? thumbnail.url : `${baseUrl}/${thumbnail.url}`;
  return undefined;
}

function getLangLabel(lang: string): string {
  if (lang === "ja-JP") return "Sub";
  if (lang === "en-US") return "Dub";
  if (lang === "es-419" || lang === "es-ES") return "Spanish";
  if (lang === "ko-KR") return "Korean";
  if (lang === "zh-CN") return "Chinese";
  return lang;
}

export const getMeta = async function ({
  link,
  providerContext,
}: {
  link: string;
  providerValue?: string;
  providerContext: ProviderContext;
}): Promise<Info> {
  const { axios } = providerContext;
  const baseUrl = await resolveKaaBaseUrl(axios);

  const slug = link
    .replace(/^https?:\/\/[^/]+\//, "")
    .replace(/^\//, "")
    .split("/")[0];

  const detailRes = await axios.get(`${baseUrl}/api/show/${slug}`, { headers });
  const data = detailRes.data || {};

  const title = data.title_en || data.title || slug;
  const synopsis = data.synopsis || "";
  const image = formatPoster(data.poster, baseUrl);
  const type: "movie" | "series" = data.type === "movie" ? "movie" : "series";

  let languages: string[] = ["ja-JP"];
  try {
    const langRes = await axios.get(`${baseUrl}/api/show/${slug}/language`, { headers });
    if (Array.isArray(langRes.data?.result) && langRes.data.result.length > 0) {
      languages = langRes.data.result;
    }
  } catch {
    // fallback to ja-JP
  }

  const linkList: LinkList[] = [];

  for (const lang of languages) {
    try {
      const epRes = await axios.get(`${baseUrl}/api/show/${slug}/episodes?page=1&lang=${lang}`, {
        headers,
      });
      let episodes = epRes.data?.result || [];
      const pages = epRes.data?.pages || [];

      if (pages.length > 1) {
        const remainingPages = await Promise.all(
          pages.slice(1).map((_: any, idx: number) =>
            axios
              .get(`${baseUrl}/api/show/${slug}/episodes?page=${idx + 2}&lang=${lang}`, { headers })
              .then((r: any) => r.data?.result || [])
              .catch(() => [])
          )
        );
        episodes = episodes.concat(remainingPages.flat());
      }

      if (episodes.length > 0) {
        if (lang !== "ja-JP") {
          try {
            const firstEp = episodes[0];
            const checkRes = await axios.get(
              `${baseUrl}/api/show/${slug}/episode/ep-${firstEp.episode_string}-${firstEp.slug}`,
              { headers }
            );
            if (!checkRes.data?.servers || checkRes.data.servers.length === 0) {
              continue;
            }
          } catch {
            // ignore check error
          }
        }

        const directLinks = episodes.map((ep: any) => {
          const epTitle = `Episode ${ep.episode_string}${ep.title ? ` - ${ep.title}` : ""}`;
          const epNumber = toValidEpisode(ep.episode_string);
          return {
            ...(type === "series" && epNumber !== undefined
              ? { seasonNumber: 1, episodeNumber: epNumber }
              : {}),
            title: epTitle,
            link: JSON.stringify({
              slug,
              epSlug: ep.slug,
              epNum: ep.episode_string,
              lang,
            }),
            type,
            image: formatThumbnail(ep.thumbnail, baseUrl),
          };
        });

        const langLabel = getLangLabel(lang);
        linkList.push({
          ...(type === "series" ? { seasonNumber: 1 } : {}),
          title: languages.length > 1 ? `Episodes (${langLabel})` : "Episodes",
          directLinks,
        });
      }
    } catch {
      // ignore single language failure
    }
  }

  return {
    title,
    synopsis,
    image,
    isAnime: true,
    imdbId: "",
    type,
    linkList,
    webUrl: `${baseUrl}/${slug}`,
  };
};
