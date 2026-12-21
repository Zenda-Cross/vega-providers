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
  const cleanFilter = (filter || "").trim().replace(/\/+$/, "");
  const path = cleanFilter || "/movies";
  const currentPage = normalizePage(page);
  return currentPage > 1
    ? `${trimBaseUrl(baseUrl)}${path}/page/${currentPage}`
    : `${trimBaseUrl(baseUrl)}${path}/`;
}

function parseCards(
  html: string,
  baseUrl: string,
  cheerio: ProviderContext["cheerio"],
): Post[] {
  const $ = cheerio.load(html);
  const posts: Post[] = [];
  const seen = new Set<string>();

  $(".boxed.film").each((_, element) => {
    const card = $(element);
    const anchor = card.find(".cont_display a[href]").first();
    const href = cleanUrl(anchor.attr("href"));
    if (!href) return;

    let postUrl: URL;
    try {
      postUrl = new URL(href, `${trimBaseUrl(baseUrl)}/`);
    } catch {
      return;
    }
    if (!postUrl.pathname.endsWith(".html")) return;

    const link = `${postUrl.pathname}${postUrl.search}${postUrl.hash}`;
    if (seen.has(link)) return;
    seen.add(link);

    const imageElement = card.find("img").first();
    const title =
      normalizeText(card.find("p").first().text()) ||
      normalizeText(anchor.attr("title")) ||
      normalizeText(imageElement.attr("alt"));

    const yearMatch = title.match(/\((\d{4})\)/);
    const isSeries = /\bseason\s*\d+\b|\bS\d{1,2}\s*\(/i.test(title);

    posts.push({
      title,
      link,
      image: absoluteUrl(
        imageElement.attr("src") || imageElement.attr("data-src"),
        baseUrl,
      ),
      id: postUrl.pathname.split("/").pop() || link,
      type: isSeries ? "series" : "movie",
      ...(yearMatch ? { year: Number(yearMatch[1]) } : {}),
    });
  });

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
    const url =
      currentPage > 1
        ? `${trimBaseUrl(baseUrl)}/search_movies/page/${currentPage}?s=${encodeURIComponent(query)}`
        : `${trimBaseUrl(baseUrl)}/search_movies?s=${encodeURIComponent(query)}`;
    const response = await getWithWAF(url, providerContext, {}, signal);
    return parseCards(
      String(response.data ?? ""),
      baseUrl,
      providerContext.cheerio,
    );
  } catch (error) {
    throwProviderError(PROVIDER_NAME, "search posts", error);
  }
};
