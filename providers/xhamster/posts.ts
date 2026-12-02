import type { Post, ProviderContext } from "../types";
import { throwProviderError } from "../providerErrors";

export const BASE_URL = "https://xhamster.com";

export const REQUEST_HEADERS: Record<string, string> = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  Accept:
    "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
  "Accept-Language": "en-US,en;q=0.9",
  Referer: `${BASE_URL}/`,
};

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
  const { data } = await axios.get<string>(url, {
    headers: REQUEST_HEADERS,
    signal,
  });
  const $ = cheerio.load(data || "");
  const posts = new Map<string, Post>();

  $(".video-thumb").each((_, element) => {
    const card = $(element);
    const anchor = card
      .find("a.video-thumb__image-container, a[href*='/videos/']")
      .first();
    const rawHref = anchor.attr("href") || "";
    if (!rawHref) return;

    const link = rawHref.startsWith("http")
      ? rawHref
      : new URL(rawHref, BASE_URL).href;
    if (posts.has(link)) return;

    const img = card.find("img").first();
    const image = img.attr("src") || img.attr("data-src") || "";
    const title = (
      card.find(".video-thumb-info__name, a[title]").first().text() ||
      img.attr("alt") ||
      ""
    ).trim();

    if (!title || !image.startsWith("http")) return;

    const preview =
      card.find("video").attr("src") ||
      anchor.attr("data-previewvideo") ||
      card.attr("data-previewvideo") ||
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
  filter = "",
  page = 1,
  signal,
  providerContext,
}: PostRequest): Promise<Post[]> => {
  try {
    const cleanFilter = filter ? (filter.startsWith("/") ? filter : `/${filter}`) : "";
    const url = `${BASE_URL}${cleanFilter}${page > 1 ? `?page=${page}` : ""}`;
    return await fetchPosts(url, signal, providerContext);
  } catch (err) {
    throwProviderError("xHamster", "posts", err);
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
    const url = `${BASE_URL}/search/${encodeURIComponent(trimmed)}${page > 1 ? `?page=${page}` : ""}`;
    return await fetchPosts(url, signal, providerContext);
  } catch (err) {
    throwProviderError("xHamster", "search posts", err);
  }
};
