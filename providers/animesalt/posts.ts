import { Post, ProviderContext } from "../types";
import {
  buildHtmlHeaders,
  buildJsonHeaders,
  resolveAbsoluteUrl,
  resolveAnimeSaltBaseUrl,
  unwrapImageUrl,
} from "./shared";

function mapCatalogUrl(baseUrl: string, filter?: string): string {
  const raw = String(filter || "").trim().replace(/^\/+/, "");
  if (!raw || raw === "browse/trending") return `${baseUrl}/browse/trending`;
  if (raw === "series" || raw === "browse/tv") return `${baseUrl}/browse/tv`;
  if (raw === "movies" || raw === "browse/movies") return `${baseUrl}/browse/movies`;
  return `${baseUrl}/${raw}`;
}

function scrapeNextCards(
  $: any,
  container: any,
  baseUrl: string,
): Post[] {
  const seen = new Set<string>();
  const catalog: Post[] = [];

  container.find("a[href^='/series/'], a[href^='/movies/']").each((_: number, el: any) => {
    const anchor = $(el);
    const imgEl = anchor.find("img").first();
    if (!imgEl.length) return;

    const rawHref = anchor.attr("href") || "";
    const link = resolveAbsoluteUrl(rawHref, baseUrl);
    if (!link || seen.has(link)) return;

    const rawTitle =
      imgEl.attr("alt")?.trim() ||
      anchor.find("h2, h3, [class*='title']").first().text().trim() ||
      anchor.text().trim();
    const title = rawTitle
      .replace(/^Play Now\s*/i, "")
      .replace(/^Image\s+/i, "")
      .trim();
    if (!title) return;

    const rawImg = imgEl.attr("data-src") || imgEl.attr("src") || "";
    const image = unwrapImageUrl(rawImg, baseUrl);

    seen.add(link);
    catalog.push({ title, link, image });
  });

  return catalog;
}

function scrapeLegacyCards(
  $: any,
  filter: string | undefined,
  query: string | undefined,
  baseUrl: string,
): Post[] {
  let container = $("body");
  if (!query) {
    if (filter && /series/i.test(filter)) {
      const sec = $("h2")
        .filter((_: number, el: any) => /series/i.test($(el).text()))
        .closest("section");
      if (sec.length) container = sec;
    } else if (filter && /movie/i.test(filter)) {
      const sec = $("h2")
        .filter((_: number, el: any) => /movie/i.test($(el).text()))
        .closest("section");
      if (sec.length) container = sec;
    } else {
      const sec = $("h2")
        .filter((_: number, el: any) => /recent/i.test($(el).text()))
        .closest("section");
      if (sec.length) container = sec;
    }
  }

  const seen = new Set<string>();
  const catalog: Post[] = [];
  const POST_SELECTORS = [
    ".anime-blog",
    "article",
    "li.post",
    ".swiper-slide li",
    ".latest-movies-series-swiper-slide li",
    "ul.post-lst li",
  ].join(",");

  container.find(POST_SELECTORS).each((_: number, el: any) => {
    const card = $(el);
    let link =
      card.find(".action-overlay a[href]").attr("href") ||
      card.find("a.lnk-blk[href]").attr("href") ||
      card.find("a[href*='/series/'], a[href*='/movies/']").first().attr("href") ||
      card.find("a[href]").first().attr("href") ||
      "";
    if (!link) return;

    link = resolveAbsoluteUrl(link, baseUrl);
    if (seen.has(link)) return;

    let title =
      card.find("img").attr("alt")?.trim() ||
      card.find("h2.entry-title").first().text().trim() ||
      card.find(".entry-title").first().text().trim() ||
      card.find("p[style*='medium']").first().text().trim() ||
      card.find("a[href]").last().text().trim() ||
      "";
    title = title.replace(/^Play Now\s*/i, "").replace(/^Image\s+/i, "").trim();
    if (!title) return;

    const img =
      card.find("img").attr("data-src") ||
      card.find("img").attr("src") ||
      "";
    const image = unwrapImageUrl(img, baseUrl);

    seen.add(link);
    catalog.push({ title, link, image });
  });

  return catalog;
}

export async function getPosts({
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
  return fetchPosts({ filter, page, query: "", signal, providerContext });
}

export async function getSearchPosts({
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
  return fetchPosts({ filter: "", page, query: searchQuery, signal, providerContext });
}

async function fetchPosts({
  filter,
  query,
  page = 1,
  signal,
  providerContext,
}: {
  filter?: string;
  query?: string;
  page?: number;
  signal?: AbortSignal;
  providerContext: ProviderContext;
}): Promise<Post[]> {
  try {
    if (page > 1) return [];

    const { axios, cheerio } = providerContext;
    const baseUrl = await resolveAnimeSaltBaseUrl();
    const trimmedQuery = String(query || "").trim();

    if (trimmedQuery) {
      try {
        const typeaheadRes = await axios.get(
          `${baseUrl}/api/typeahead?q=${encodeURIComponent(trimmedQuery)}`,
          {
            headers: buildJsonHeaders(baseUrl, providerContext),
            signal,
            timeout: 12000,
          },
        );
        const results = Array.isArray(typeaheadRes?.data?.results)
          ? typeaheadRes.data.results
          : [];
        if (results.length > 0) {
          const seen = new Set<string>();
          const posts: Post[] = [];
          for (const item of results) {
            const id = item?.anilistId;
            const title = typeof item?.title === "string" ? item.title.trim() : "";
            if (!id || !title) continue;
            const segment =
              String(item?.format || "").toUpperCase() === "MOVIE"
                ? "movies"
                : "series";
            const link = `${baseUrl}/${segment}/${id}`;
            if (seen.has(link)) continue;
            seen.add(link);
            posts.push({
              title,
              link,
              image: unwrapImageUrl(item?.image || "", baseUrl),
            });
          }
          if (posts.length > 0) return posts;
        }
      } catch {}

      const searchUrl = `${baseUrl}/search?q=${encodeURIComponent(trimmedQuery)}`;
      const searchRes = await axios.get(searchUrl, {
        headers: buildHtmlHeaders(baseUrl, providerContext),
        signal,
        timeout: 15000,
      });
      const $search = cheerio.load(searchRes.data || "");
      const nextPosts = scrapeNextCards($search, $search("body"), baseUrl);
      if (nextPosts.length > 0) return nextPosts;
      return scrapeLegacyCards($search, filter, trimmedQuery, baseUrl);
    }

    const url = mapCatalogUrl(baseUrl, filter);
    const res = await axios.get(url, {
      headers: buildHtmlHeaders(baseUrl, providerContext),
      signal,
      timeout: 15000,
    });
    const $ = cheerio.load(res.data || "");

    const nextPosts = scrapeNextCards($, $("body"), baseUrl);
    if (nextPosts.length > 0) return nextPosts;

    return scrapeLegacyCards($, filter, "", baseUrl);
  } catch (err) {
    console.error(
      "Animesalt fetchPosts error:",
      err instanceof Error ? err.message : String(err),
    );
    return [];
  }
}
