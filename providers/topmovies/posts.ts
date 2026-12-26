import { Post, ProviderContext } from "../types";
import { getBaseUrl } from "../getBaseUrl";
import { throwProviderError } from "../providerErrors";

async function fetchWithRetry(axios: any, url: string, config: any, retries = 2): Promise<any> {
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await axios.get(url, config);
    } catch (err: any) {
      if ((err.code === "ECONNRESET" || err.message?.includes("ECONNRESET")) && attempt < retries) {
        await new Promise((r) => setTimeout(r, 400));
        continue;
      }
      throw err;
    }
  }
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
  const baseUrl = await getBaseUrl("Topmovies");
  const url = `${baseUrl + filter}/page/${page}/`;

  return posts(baseUrl, url, signal, providerContext, "posts");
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
  const baseUrl = (await getBaseUrl("Topmovies")).replace(/\/+$/, "");
  const query = searchQuery.trim();
  if (!query) return [];

  if (page <= 1) {
    try {
      return await searchViaAjax(baseUrl, query, signal, providerContext);
    } catch {
      // Fallback to standard search path below
    }
  }

  const url = `${baseUrl}/search/${encodeURIComponent(query)}/page/${page}/`;
  return posts(baseUrl, url, signal, providerContext, "search posts");
};

function normalizePostLink(baseUrl: string, link: string): string {
  const postUrl = new URL(link, `${baseUrl}/`);
  return `${postUrl.pathname}${postUrl.search}${postUrl.hash}`;
}

async function searchViaAjax(
  baseUrl: string,
  searchQuery: string,
  signal: AbortSignal,
  providerContext: ProviderContext,
): Promise<Post[]> {
  const { axios, cheerio, commonHeaders } = providerContext;
  const ajaxUrl = `${baseUrl}/wp-admin/admin-ajax.php`;
  const body = `action=mts_search&q=${encodeURIComponent(searchQuery)}`;
  const res = await axios.post(ajaxUrl, body, {
    signal,
    headers: {
      ...commonHeaders,
      "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
      Referer: `${baseUrl}/`,
      "X-Requested-With": "XMLHttpRequest",
    },
  });
  const $ = cheerio.load(res.data);
  const catalog: Post[] = [];
  $("ul.ajax-search-results li").each((_, element) => {
    const anchor = $(element).find("a").first();
    const img = $(element).find("img").first();
    const link = anchor.attr("href") || "";
    const rawTitle =
      img.attr("title") ||
      img.attr("alt") ||
      anchor.attr("title") ||
      anchor.text() ||
      "";
    const title = rawTitle.replace(/\s+/g, " ").replace(/^Download\s+/i, "").trim();
    const image = img.attr("data-src") || img.attr("src") || "";
    if (title && link) {
      catalog.push({
        title,
        link: normalizePostLink(baseUrl, link),
        image,
      });
    }
  });
  return catalog;
}

async function posts(
  baseUrl: string,
  url: string,
  signal: AbortSignal,
  providerContext: ProviderContext,
  operation: string,
): Promise<Post[]> {
  try {
    const { axios, cheerio, commonHeaders } = providerContext;
    const res = await fetchWithRetry(axios, url, { headers: commonHeaders, signal });
    const data = res.data;
    const $ = cheerio.load(data);
    const catalog: Post[] = [];
    $(".post-cards")
      .find("article")
      .map((i, element) => {
        const title = $(element).find("a").attr("title");
        const link = $(element).find("a").attr("href");
        const image =
          $(element).find("img").attr("data-src") ||
          $(element).find("img").attr("src") ||
          "";
        if (title && link) {
          catalog.push({
            title: title.replace("Download", "").trim(),
            link: (() => {
              const postUrl = new URL(link, `${baseUrl}/`);
              return `${postUrl.pathname}${postUrl.search}${postUrl.hash}`;
            })(),
            image: image,
          });
        }
      });
    // console.log(catalog);
    return catalog;
  } catch (err) {
    throwProviderError("TopMovies", operation, err);
  }
}
