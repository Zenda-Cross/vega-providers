import { Info, Link, ProviderContext } from "../types";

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

export const getMeta = async function ({
  link,
  providerContext,
}: {
  link: string;
  providerContext: ProviderContext;
}): Promise<Info> {
  const { axios, cheerio, commonHeaders } = providerContext;

  const response = await axios.get(link, {
    headers: {
      ...commonHeaders,
      Referer: `${BASE_URL}/`,
    },
  });

  const html = typeof response.data === "string" ? response.data : String(response.data);
  const $ = cheerio.load(html);

  const title =
    $("h1.entry-title").first().text().trim() ||
    $('meta[property="og:title"]').attr("content")?.trim() ||
    $("title").first().text().trim();

  const synopsis =
    $(".description p").first().text().trim() ||
    $(".description").first().text().trim() ||
    $('meta[name="description"]').attr("content")?.trim() ||
    "";

  const rawImage =
    $(".post-thumbnail img").first().attr("data-src")?.trim() ||
    $(".post-thumbnail img").first().attr("src")?.trim() ||
    $('meta[property="og:image"]').attr("content")?.trim() ||
    "";
  const image = toAbsoluteUrl(rawImage);

  const imdbMatch = html.match(/tt\d{7,8}/);
  const imdbId = imdbMatch ? imdbMatch[0] : "";

  const seasonButtons = $(".season-btn");
  const episodeCards = $("article.episodes");
  const isMovie =
    link.includes("/movies/") ||
    (seasonButtons.length === 0 && episodeCards.length === 0);

  const type = isMovie ? "movie" : "series";
  const linkList: Link[] = [];

  if (isMovie) {
    linkList.push({
      title: "Movie",
      directLinks: [
        {
          title: "Movie",
          link,
          type: "movie",
        },
      ],
    });
  } else if (seasonButtons.length > 0) {
    seasonButtons.each((idx, el) => {
      const btn = $(el);
      const href = btn.attr("href")?.trim() || "";
      if (!href) return;
      const seasonTitle = btn.text().replace(/\s+/g, " ").trim() || `Season ${idx + 1}`;
      linkList.push({
        title: seasonTitle,
        episodesLink: toAbsoluteUrl(href),
      });
    });
  } else {
    const directLinks: NonNullable<Link["directLinks"]> = [];
    episodeCards.each((idx, el) => {
      const card = $(el);
      const href = card.find("a.lnk-blk").first().attr("href")?.trim() || "";
      if (!href) return;
      const epTitle = (
        card.find("h2.entry-title").first().text() ||
        card.find(".num-epi").first().text() ||
        `Episode ${idx + 1}`
      )
        .replace(/\s+/g, " ")
        .trim();
      directLinks.push({
        title: epTitle,
        link: toAbsoluteUrl(href),
        type: "series",
      });
    });

    if (directLinks.length > 0) {
      linkList.push({
        title: "Season 1",
        directLinks,
      });
    }
  }

  return {
    title,
    synopsis,
    image,
    imdbId,
    type,
    linkList,
  };
};
