import type { Post, ProviderContext } from "../types";
import { throwProviderError } from "../providerErrors";
import { BASE_URL, getWithRetry } from "./request";

type PostRequest = {
  filter?: string;
  page?: number;
  signal?: AbortSignal;
  providerContext: ProviderContext;
};

type SearchRequest = {
  searchQuery: string;
  page?: number;
  signal?: AbortSignal;
  providerContext: ProviderContext;
};

async function fetchPosts(
  url: string,
  signal: AbortSignal | undefined,
  providerContext: ProviderContext,
): Promise<Post[]> {
  const { axios, cheerio } = providerContext;
  const { data } = await getWithRetry<string>(url, axios, signal);
  const $ = cheerio.load(data || "");
  const posts = new Map<string, Post>();

  $("li.pcVideoListItem, .videoBox").each((_, element) => {
    const card = $(element);
    const anchor = card.find('a[href*="view_video.php"]').first();
    const rawHref = anchor.attr("href") || "";
    if (!rawHref) return;

    const link = rawHref.startsWith("http")
      ? rawHref
      : new URL(rawHref, BASE_URL).href;
    if (posts.has(link)) return;

    const img = card.find("img").first();
    const image =
      img.attr("data-src") ||
      img.attr("data-thumb_url") ||
      img.attr("src") ||
      "";
    const title = (
      card.find(".title a").text() ||
      anchor.attr("title") ||
      img.attr("alt") ||
      ""
    ).trim();

    if (!title || !image.startsWith("http")) return;

    const preview =
      img.attr("data-mediabook") ||
      card.attr("data-mediabook") ||
      card.find("[data-mediabook]").attr("data-mediabook") ||
      "";

    posts.set(link, {
      title,
      link,
      image,
      aspectRatio: 16 / 9,
      ...(preview.startsWith("http")
        ? { preview: { url: preview, type: "video" } }
        : {}),
    });
  });

  return [...posts.values()];
}

export const getPosts = async ({
  filter = "/video?o=tr",
  page = 1,
  signal,
  providerContext,
}: PostRequest): Promise<Post[]> => {
  try {
    const path = filter ? (filter.startsWith("/") ? filter : `/${filter}`) : "/";
    const urlObj = new URL(path, BASE_URL);
    if (page > 1) {
      urlObj.searchParams.set("page", String(page));
    }
    return await fetchPosts(urlObj.href, signal, providerContext);
  } catch (err) {
    throwProviderError("Pornhub", "posts", err);
  }
};

export const getSearchPosts = async ({
  searchQuery,
  page = 1,
  signal,
  providerContext,
}: SearchRequest): Promise<Post[]> => {
  try {
    const trimmed = (searchQuery || "").trim();
    if (!trimmed) return [];
    const urlObj = new URL("/video/search", BASE_URL);
    urlObj.searchParams.set("search", trimmed);
    if (page > 1) {
      urlObj.searchParams.set("page", String(page));
    }
    return await fetchPosts(urlObj.href, signal, providerContext);
  } catch (err) {
    throwProviderError("Pornhub", "search posts", err);
  }
};
