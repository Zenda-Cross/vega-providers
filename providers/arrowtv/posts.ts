import { Post, ProviderContext } from "../types";
import { throwProviderError } from "../providerErrors";
import {
  PROVIDER_NAME,
  TmdbItem,
  getWithWAF,
  parseTmdbItems,
  resolveBaseUrl,
  tmdbImage,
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

function fallbackType(filter: string): "movie" | "tv" {
  return /^\/(tv|anime|kdrama)/.test(filter || "") ? "tv" : "movie";
}

function toPost(item: TmdbItem): Post {
  return {
    title: item.title,
    link: item.mediaType === "tv" ? `/tv/${item.id}` : `/movie/${item.id}`,
    image: tmdbImage(item.posterPath),
    id: String(item.id),
    type: item.mediaType === "tv" ? "series" : "movie",
    ...(item.year ? { year: item.year } : {}),
    ...(item.rating ? { rating: item.rating } : {}),
    ...(item.overview ? { description: item.overview } : {}),
    background: tmdbImage(item.backdropPath, "w780") || undefined,
  };
}

export const getPosts = async ({
  filter,
  page,
  signal,
  providerContext,
}: PostsArgs): Promise<Post[]> => {
  try {
    // The site ignores ?page= on listing routes (SSR first load only),
    // so only page 1 has content — avoid returning duplicates forever.
    if (normalizePage(page) > 1) return [];

    const baseUrl = await resolveBaseUrl(providerContext);
    const path = (filter || "").trim() || "/";
    const url = `${trimBaseUrl(baseUrl)}${path.startsWith("/") ? path : `/${path}`}`;
    const response = await getWithWAF(url, providerContext, {}, signal);
    const items = parseTmdbItems(String(response.data ?? ""), fallbackType(path));
    return items.map(toPost);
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
    const url = `${trimBaseUrl(baseUrl)}/api/search?q=${encodeURIComponent(query)}&page=${normalizePage(page)}`;
    const response = await getWithWAF(url, providerContext, {}, signal);
    const payload =
      typeof response.data === "string" ? response.data : JSON.stringify(response.data);
    const items = parseTmdbItems(payload, "movie");
    return items.map(toPost);
  } catch (error) {
    throwProviderError(PROVIDER_NAME, "search posts", error);
  }
};
