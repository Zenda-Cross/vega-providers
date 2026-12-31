import { Post, ProviderContext } from "../types";
import { getBaseUrl } from "../getBaseUrl";
import { throwProviderError } from "../providerErrors";

const providerName = "HDPlay4u";
const fallbackBaseUrl = "https://hdplay4u.net";

function resolveUrl(baseUrl: string, href: string): string {
  return /^https?:\/\//i.test(href) ? href : new URL(href, baseUrl).href;
}

async function resolveBaseUrl(): Promise<string> {
  const configuredBaseUrl = await getBaseUrl("hdplay4u").catch(() => "");
  return (configuredBaseUrl || fallbackBaseUrl).replace(/\/+$/, "");
}

function mapSearchItem(baseUrl: string, item: any): Post | null {
  const title = typeof item?.title === "string" ? item.title.trim() : "";
  const key = String(item?.key || item?.imdb_id || item?.imdb || "").trim();
  const isSeries = item?.media_type === "series";
  const rawWatch =
    typeof item?.watch === "string" && item.watch.trim()
      ? item.watch.trim()
      : key
        ? `/${isSeries ? "series" : "watch"}/${key}`
        : "";
  if (!title || !rawWatch) return null;

  const imdb =
    typeof item?.imdb_id === "string" && /^tt\d+$/i.test(item.imdb_id.trim())
      ? item.imdb_id.trim()
      : typeof item?.imdb === "string" && /^tt\d+$/i.test(item.imdb.trim())
        ? item.imdb.trim()
        : undefined;
  const tmdb = Number.isFinite(Number(item?.tmdb_id)) && Number(item.tmdb_id) > 0
    ? Number(item.tmdb_id)
    : undefined;
  const rawImage =
    item?.poster || item?.poster_sm || item?.poster_url || item?.backdrop || "";
  const ids = imdb || tmdb ? { ...(imdb ? { imdb } : {}), ...(tmdb ? { tmdb } : {}) } : undefined;
  const year = item?.year ? String(item.year).trim() : undefined;

  return {
    title,
    link: resolveUrl(baseUrl, rawWatch),
    image: rawImage ? resolveUrl(baseUrl, String(rawImage)) : "",
    ...(imdb ? { id: imdb } : {}),
    type: isSeries ? "series" : "movie",
    ...(ids ? { ids } : {}),
    ...(year ? { tag: year } : {}),
  };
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
    const baseUrl = await resolveBaseUrl();
    const url = new URL(filter || "/", `${baseUrl}/`);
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
      const postUrl = resolveUrl(`${baseUrl}/`, href);
      if (seen.has(postUrl)) return;

      const title =
        link.attr("aria-label")?.trim() ||
        card.attr("data-title")?.trim() ||
        card.find(".poster-name").first().text().trim();
      if (!title) return;

      const image =
        card.find("img").first().attr("src") ||
        card.find("img").first().attr("data-src") ||
        "";
      const imdbMatch = postUrl.match(/(tt\d+)(?:[/?#]|$)/i);
      const isSeries = /\/series\//.test(postUrl);
      seen.add(postUrl);
      posts.push({
        title,
        link: postUrl,
        image: image ? resolveUrl(`${baseUrl}/`, image) : "",
        ...(imdbMatch ? { id: imdbMatch[1] } : {}),
        type: isSeries ? "series" : "movie",
        ...(imdbMatch ? { ids: { imdb: imdbMatch[1] } } : {}),
      });
    });

    return posts;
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
    const query = searchQuery?.trim();
    if (!query) return [];

    const baseUrl = await resolveBaseUrl();
    const url = new URL("/api/search.php", `${baseUrl}/`);
    url.searchParams.set("q", query);
    url.searchParams.set("page", String(page > 0 ? page : 1));

    const { axios, commonHeaders } = providerContext;
    const response = await axios.get(url.href, {
      headers: {
        ...commonHeaders,
        Referer: `${baseUrl}/`,
      },
      signal,
    });
    const data =
      typeof response.data === "string"
        ? JSON.parse(response.data)
        : response.data;
    if (!data || !Array.isArray(data.items)) return [];
    if (Number.isFinite(Number(data.pages)) && Number(data.pages) > 0 && page > Number(data.pages)) {
      return [];
    }

    const posts: Post[] = [];
    const seen = new Set<string>();
    for (const item of data.items) {
      const post = mapSearchItem(`${baseUrl}/`, item);
      if (!post || seen.has(post.link)) continue;
      seen.add(post.link);
      posts.push(post);
    }
    return posts;
  } catch (error) {
    throwProviderError(providerName, "getSearchPosts", error);
  }
};
