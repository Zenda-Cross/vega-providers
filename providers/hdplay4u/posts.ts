import { Post, ProviderContext } from "../types";
import { getBaseUrl } from "../getBaseUrl";
import { throwProviderError } from "../providerErrors";

const providerName = "HDPlay4u";

function resolveUrl(baseUrl: string, href: string): string {
  return href.startsWith("http") ? href : new URL(href, baseUrl).href;
}

async function fetchPosts({
  filter,
  query,
  page,
  signal,
  providerContext,
}: {
  filter?: string;
  query?: string;
  page: number;
  signal?: AbortSignal;
  providerContext: ProviderContext;
}) {
  const configuredBaseUrl = await getBaseUrl("hdplay4u").catch(() => "");
  const baseUrl = (configuredBaseUrl || "https://hdplay4u.net").replace(/\/$/, "");
  const url = new URL(filter || "/", baseUrl);
  if (query?.trim()) url.searchParams.set("q", query.trim());
  if (page > 1) url.searchParams.set("page", String(page));

  const { axios, cheerio, commonHeaders } = providerContext;
  const response = await axios.get(url.href, {
    headers: commonHeaders,
    signal,
  });
  const $ = cheerio.load(response.data || "");
  const posts: Post[] = [];
  const seen = new Set<string>();

  $("article.poster-card").each((_: number, element: any) => {
    const card = $(element);
    const link = card.find("a.poster-link").first();
    const href = link.attr("href");
    if (!href) return;
    const postUrl = resolveUrl(url.href, href);
    if (seen.has(postUrl)) return;

    const title =
      link.attr("aria-label")?.trim() ||
      card.attr("data-title")?.trim() ||
      card.find(".poster-name").first().text().trim();
    if (!title) return;

    if (query?.trim()) {
      const haystack = `${card.attr("data-search") || ""} ${card.attr("data-title") || ""} ${title}`.toLowerCase();
      const terms = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
      if (!terms.every((term) => haystack.includes(term))) return;
    }

    const image =
      card.find("img").first().attr("src") ||
      card.find("img").first().attr("data-src") ||
      "";
    const imdbMatch = postUrl.match(/(?:tt\d+)$/);
    const isSeries = /\/series\//.test(postUrl);
    seen.add(postUrl);
    posts.push({
      title,
      link: postUrl,
      image: image ? resolveUrl(url.href, image) : "",
      id: imdbMatch?.[0],
      type: isSeries ? "series" : "movie",
      ids: imdbMatch ? { imdb: imdbMatch[0] } : undefined,
    });
  });

  return posts;
}

export const getPosts = async function ({
  filter,
  page = 1,
  signal,
  providerContext,
}: {
  filter?: string;
  page?: number;
  signal?: AbortSignal;
  providerContext: ProviderContext;
}): Promise<Post[]> {
  try {
    return await fetchPosts({
      filter,
      page,
      signal,
      providerContext,
    });
  } catch (error) {
    throwProviderError(providerName, "getPosts", error);
  }
};

export const getSearchPosts = async function ({
  searchQuery,
  page = 1,
  signal,
  providerContext,
}: {
  searchQuery: string;
  page?: number;
  signal?: AbortSignal;
  providerContext: ProviderContext;
}): Promise<Post[]> {
  try {
    return await fetchPosts({
      query: searchQuery,
      page,
      signal,
      providerContext,
    });
  } catch (error) {
    throwProviderError(providerName, "getSearchPosts", error);
  }
};
