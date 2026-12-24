import { Post, ProviderContext } from "../types";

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

function parsePosts($: ReturnType<ProviderContext["cheerio"]["load"]>): Post[] {
  const posts: Post[] = [];
  const seen = new Set<string>();

  $("article.post").each((_, el) => {
    const card = $(el);
    const title = card.find("h2.entry-title").first().text().trim();
    const rawHref = card.find("a.lnk-blk").first().attr("href")?.trim() || "";

    if (!title || !rawHref || title.includes("${") || rawHref.includes("${")) {
      return;
    }

    const link = toAbsoluteUrl(rawHref);
    if (!link || seen.has(link)) {
      return;
    }

    const imgEl = card.find("img").first();
    const rawImage =
      imgEl.attr("data-src")?.trim() ||
      imgEl.attr("data-lazy-src")?.trim() ||
      imgEl.attr("src")?.trim() ||
      "";
    const image = rawImage && !rawImage.includes("${") ? toAbsoluteUrl(rawImage) : "";

    seen.add(link);
    posts.push({ title, link, image });
  });

  return posts;
}

export const getPosts = async function ({
  filter,
  page,
  signal,
  providerContext,
}: {
  filter: string;
  page: number;
  providerValue: string;
  signal: AbortSignal;
  providerContext: ProviderContext;
}): Promise<Post[]> {
  const { axios, cheerio, commonHeaders } = providerContext;
  const normalizedFilter = filter.trim();

  if (normalizedFilter === "/home" && page > 1) {
    return [];
  }

  const basePath = normalizedFilter.replace(/\/$/, "");
  const url =
    normalizedFilter === "/home"
      ? `${BASE_URL}/home`
      : page > 1
        ? `${BASE_URL}${basePath}/page/${page}/`
        : `${BASE_URL}${normalizedFilter}`;

  try {
    const response = await axios.get(url, {
      headers: {
        ...commonHeaders,
        Referer: `${BASE_URL}/`,
      },
      signal,
    });
    const $ = cheerio.load(response.data);
    return parsePosts($);
  } catch (err) {
    console.error("piratexplay getPosts error:", err);
    return [];
  }
};

export const getSearchPosts = async function ({
  searchQuery,
  page,
  signal,
  providerContext,
}: {
  searchQuery: string;
  page: number;
  providerValue: string;
  signal: AbortSignal;
  providerContext: ProviderContext;
}): Promise<Post[]> {
  const { axios, cheerio, commonHeaders } = providerContext;
  const encodedQuery = encodeURIComponent(searchQuery.trim());
  if (!encodedQuery) {
    return [];
  }

  const url =
    page > 1
      ? `${BASE_URL}/page/${page}/?s=${encodedQuery}`
      : `${BASE_URL}/?s=${encodedQuery}`;

  try {
    const response = await axios.get(url, {
      headers: {
        ...commonHeaders,
        Referer: `${BASE_URL}/`,
      },
      signal,
    });
    const $ = cheerio.load(response.data);
    return parsePosts($);
  } catch (err) {
    console.error("piratexplay getSearchPosts error:", err);
    return [];
  }
};
