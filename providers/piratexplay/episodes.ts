import { EpisodeLink, ProviderContext } from "../types";

const BASE_URL = "https://piratexplay.cc";

function toAbsoluteUrl(url: string): string {
  const trimmed = url.trim();
  if (!trimmed) return "";
  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
    return trimmed;
  }
  if (trimmed.startsWith("//")) {
    return `https:${trimmed}`;
  }
  return `${BASE_URL}${trimmed.startsWith("/") ? "" : "/"}${trimmed}`;
}

export const getEpisodes = async function ({
  url,
  providerContext,
}: {
  url: string;
  providerContext: ProviderContext;
}): Promise<EpisodeLink[]> {
  const { axios, cheerio, commonHeaders } = providerContext;

  const response = await axios.get(url, {
    headers: {
      ...commonHeaders,
      Referer: `${BASE_URL}/`,
    },
  });

  const $ = cheerio.load(response.data);
  const episodes: EpisodeLink[] = [];
  const seen = new Set<string>();

  $("article.episodes").each((idx, el) => {
    const card = $(el);
    const rawHref = card.find("a.lnk-blk").first().attr("href")?.trim() || "";
    if (!rawHref) return;

    const link = toAbsoluteUrl(rawHref);
    if (!link || seen.has(link)) return;

    const title =
      (
        card.find("h2.entry-title").first().text() ||
        card.find(".num-epi").first().text() ||
        `Episode ${idx + 1}`
      )
        .replace(/\s+/g, " ")
        .trim();

    seen.add(link);
    episodes.push({ title, link });
  });

  return episodes;
};
