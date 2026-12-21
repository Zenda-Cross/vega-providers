import { Post, ProviderContext } from "../types";
import { throwProviderError } from "../providerErrors";
import {
  PROVIDER_NAME,
  absoluteUrl,
  cleanUrl,
  getWithWAF,
  normalizeText,
  resolveBaseUrl,
  trimBaseUrl,
} from "./helper";

type PostsArgs = {
  filter: string;
  page: number;
  providerValue: string;
  signal?: AbortSignal;
  providerContext: ProviderContext;
};

type SearchArgs = {
  searchQuery: string;
  page: number;
  providerValue: string;
  signal?: AbortSignal;
  providerContext: ProviderContext;
};

function normalizePage(page: number): number {
  return Number.isFinite(page) && page > 0 ? Math.floor(page) : 1;
}

function buildListingUrl(baseUrl: string, filter: string, page: number): string {
  const cleanFilter = (filter || "").trim() || "/";
  const path = cleanFilter.startsWith("/") ? cleanFilter : `/${cleanFilter}`;
  const currentPage = normalizePage(page);
  const base = `${trimBaseUrl(baseUrl)}${path === "/" ? "" : path}`;
  return currentPage > 1 ? `${base}?page=${currentPage}` : base || `${trimBaseUrl(baseUrl)}/`;
}

function decodeNextImage(src: string): string {
  if (!src.startsWith("/_next/image")) return src;
  try {
    const url = new URL(src, "https://v7.olamovies.mov");
    return url.searchParams.get("url") || src;
  } catch {
    return src;
  }
}

export function parseCards(
  html: string,
  baseUrl: string,
  cheerio: ProviderContext["cheerio"],
): Post[] {
  const $ = cheerio.load(html);
  const posts: Post[] = [];
  const seen = new Set<string>();

  $('a[href^="/movies/"], a[href^="/tv-series/"], a[href^="/tv-shows/"]').each(
    (_: number, element: any) => {
      const anchor = $(element);
      // Cards live outside header/nav/sidebar chrome and carry a poster
      // image plus a card title span; plain text links do not.
      if (anchor.closest("header, nav, aside, footer").length) return;
      if (!anchor.find("img").length) return;
      if (
        !anchor.find('span[class*="sr-only"]').length &&
        !anchor.find("span[title]").length
      ) {
        return;
      }
      const rawHref = cleanUrl(anchor.attr("href")).split("#")[0];
      if (!rawHref) return;

      let postUrl: URL;
      try {
        postUrl = new URL(rawHref, `${trimBaseUrl(baseUrl)}/`);
      } catch {
        return;
      }
      const link = postUrl.pathname;
      if (seen.has(link)) return;
      seen.add(link);

      const srOnlyTexts: string[] = [];
      anchor.find('span[class*="sr-only"]').each((__: number, s: any) => {
        const t = normalizeText($(s).text());
        if (t && !/^imdb rating$/i.test(t)) srOnlyTexts.push(t);
      });
      srOnlyTexts.sort((a, b) => b.length - a.length);
      const fullTitle =
        srOnlyTexts[0] ||
        normalizeText(anchor.find("span[title]").first().attr("title")) ||
        normalizeText(anchor.find("span[title]").first().text());
      const title = fullTitle || normalizeText(anchor.text());
      if (!title || /^imdb rating$/i.test(title)) return;

      let image = "";
      anchor.find("img").each((__: number, img: any) => {
        if (image) return;
        const src = cleanUrl($(img).attr("src"));
        if (src.includes("/posters/tt")) image = src;
      });
      if (!image) {
        const first = anchor.find("img").first();
        image = decodeNextImage(
          cleanUrl(first.attr("src") || first.attr("data-src")),
        );
      }

      let ratingValue: number | undefined;
      anchor.find('span[class*="sr-only"]').each((__: number, s: any) => {
        if (ratingValue !== undefined) return;
        if (!/^imdb rating$/i.test(normalizeText($(s).text()))) return;
        const badgeText = normalizeText($(s).parent().text())
          .replace(/imdb rating/i, "")
          .replace(/^imdb\s*/i, "")
          .trim();
        const m = badgeText.match(/^([\d.]+)$/);
        if (m) {
          const n = Number(m[1]);
          if (Number.isFinite(n) && n > 0 && n <= 10) ratingValue = n;
        }
      });
      const ratingMatch = ratingValue !== undefined ? [null, String(ratingValue)] : null;
      const yearMatch = title.match(/\((\d{4})\)/);
      const isSeries =
        link.startsWith("/tv-series/") || link.startsWith("/tv-shows/");

      const imdbPoster = image.match(/\/posters\/(tt\d{7,8})\//i);

      posts.push({
        title,
        link,
        image: absoluteUrl(image, baseUrl),
        id: link.split("/").filter(Boolean).pop() || link,
        type: isSeries ? "series" : "movie",
        ...(yearMatch ? { year: Number(yearMatch[1]) } : {}),
        ...(ratingMatch ? { rating: Number(ratingMatch[1]) } : {}),
        ...(imdbPoster ? { ids: { imdb: imdbPoster[1] } } : {}),
      });
    },
  );

  return posts;
}

export const getPosts = async ({
  filter,
  page,
  signal,
  providerContext,
}: PostsArgs): Promise<Post[]> => {
  try {
    const baseUrl = await resolveBaseUrl(providerContext);
    const url = buildListingUrl(baseUrl, filter, page);
    const response = await getWithWAF(url, providerContext, {}, signal);
    return parseCards(String(response.data ?? ""), baseUrl, providerContext.cheerio);
  } catch (error) {
    throwProviderError(PROVIDER_NAME, "posts", error);
  }
};

export const getSearchPosts = async ({
  searchQuery,
  page,
  signal,
  providerContext,
}: SearchArgs): Promise<Post[]> => {
  const query = (searchQuery || "").trim();
  if (!query) return [];

  try {
    const baseUrl = await resolveBaseUrl(providerContext);
    const currentPage = normalizePage(page);
    const url = `${trimBaseUrl(baseUrl)}/search?q=${encodeURIComponent(query)}${
      currentPage > 1 ? `&page=${currentPage}` : ""
    }`;
    const response = await getWithWAF(url, providerContext, {}, signal);
    return parseCards(String(response.data ?? ""), baseUrl, providerContext.cheerio);
  } catch (error) {
    throwProviderError(PROVIDER_NAME, "search posts", error);
  }
};
