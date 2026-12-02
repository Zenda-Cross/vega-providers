import type { Post, ProviderContext } from "../types";
import { throwProviderError } from "../providerErrors";
import { getPage } from "./request";

const homeUrl = "https://missav.live/dm265/en";
const catalogPaths = new Map([
  ["new", "/dm539/en/new"],
  ["release", "/dm635/en/release"],
  ["today-hot", "/dm301/en/today-hot"],
  ["weekly-hot", "/dm170/en/weekly-hot"],
  ["monthly-hot", "/dm273/en/monthly-hot"],
  ["english-subtitle", "/dm24/en/english-subtitle"],
]);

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
  const { cheerio } = providerContext;
  const { data } = await getPage(url, providerContext, signal);
  const $ = cheerio.load(data || "");
  const posts = new Map<string, Post>();

  $("div.aspect-w-16.aspect-h-9").each((_, element) => {
    const card = $(element);
    const link = card.find("a[href]").first().attr("href");
    const thumbnail = card.find("img[data-src], img[src]").first();
    const image = thumbnail.attr("data-src") || thumbnail.attr("src");
    const title = thumbnail.attr("alt")?.trim();
    if (
      !link?.startsWith("https://missav.live/") ||
      !image?.startsWith("https://") ||
      !title
    ) {
      return;
    }

    const preview = card.find("video.preview").attr("data-src");
    const isUncensored = /uncensored/i.test(`${link} ${title} ${card.text()}`);
    posts.set(link, {
      title,
      link,
      image,
      aspectRatio: 16 / 9,
      ...(isUncensored ? { tag: "Uncensored" } : {}),
      ...(preview?.startsWith("https://")
        ? { preview: { url: preview, type: "video" } }
        : {}),
    });
  });

  return [...posts.values()];
}

export const getPosts = async ({
  filter = "featured",
  page = 1,
  signal,
  providerContext,
}: PostRequest): Promise<Post[]> => {
  try {
    if (!filter || filter === "featured") {
      return page > 1 ? [] : await fetchPosts(homeUrl, signal, providerContext);
    }
    const path = catalogPaths.get(filter);
    if (!path) return [];
    const pageQuery = page > 1 ? `?page=${page}` : "";
    return await fetchPosts(
      `https://missav.live${path}${pageQuery}`,
      signal,
      providerContext,
    );
  } catch (err) {
    throwProviderError("MissAV", "posts", err);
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
    const url = `${homeUrl}/search/${encodeURIComponent(trimmed)}${page > 1 ? `?page=${page}` : ""}`;
    return await fetchPosts(url, signal, providerContext);
  } catch (err) {
    throwProviderError("MissAV", "search posts", err);
  }
};
