import { Post, ProviderContext } from "../types";
import {
  DEFAULT_KAA_BASE_URL,
  KAA_HEADERS,
  formatPoster,
  resolveKaaBaseUrl,
  setCachedKaaOrigin,
} from "./baseUrl";

function mapAnimePosts(list: any[], baseUrl: string): Post[] {
  if (!Array.isArray(list)) return [];
  return list.map((item: any) => ({
    title: item.title_en || item.title || "",
    link: `${baseUrl}/${item.slug}`,
    image: formatPoster(item.poster, baseUrl),
  }));
}

async function postSearch(
  axios: any,
  baseUrl: string,
  query: string,
  page: number,
  signal?: AbortSignal,
) {
  return axios.post(
    `${baseUrl}/api/fsearch`,
    { page, query },
    {
      headers: {
        ...KAA_HEADERS,
        "Content-Type": "application/json",
        Origin: baseUrl,
        Referer: `${baseUrl}/search?q=${encodeURIComponent(query)}`,
      },
      signal,
    },
  );
}

export const getPosts = async function ({
  filter,
  page = 1,
  signal,
  providerContext,
}: {
  filter: string;
  page?: number;
  providerValue?: string;
  signal?: AbortSignal;
  providerContext: ProviderContext;
}): Promise<Post[]> {
  const { axios } = providerContext;
  const baseUrl = await resolveKaaBaseUrl(axios, signal);
  let url = `${baseUrl}${filter}`;

  if (filter.includes("/api/show/trending")) {
    url = `${baseUrl}/api/show/trending?page=${page}`;
  } else if (filter.includes("/api/show/popular")) {
    url = `${baseUrl}/api/show/popular?page=${page}`;
  } else if (filter.includes("/api/show/recent")) {
    const typeMatch = filter.match(/type=([a-z]+)/);
    const type = typeMatch ? typeMatch[1] : "all";
    url = `${baseUrl}/api/show/recent?type=${type}&page=${page}`;
  } else if (filter.startsWith("/api/anime")) {
    url = `${baseUrl}/api/anime?page=${page}`;
  } else {
    const encoded = btoa(JSON.stringify({ genres: [filter] }));
    url = `${baseUrl}/api/anime?page=${page}&filters=${encoded}`;
  }

  const res = await axios.get(url, { headers: KAA_HEADERS, signal });
  return mapAnimePosts(res.data?.result || [], baseUrl);
};

export const getSearchPosts = async function ({
  searchQuery,
  page = 1,
  signal,
  providerContext,
}: {
  searchQuery: string;
  page?: number;
  providerValue?: string;
  signal?: AbortSignal;
  providerContext: ProviderContext;
}): Promise<Post[]> {
  const query = (searchQuery || "").trim();
  if (!query) return [];

  const { axios } = providerContext;
  let activeBaseUrl = await resolveKaaBaseUrl(axios, signal);

  try {
    const res = await postSearch(axios, activeBaseUrl, query, page, signal);
    return mapAnimePosts(res.data?.result || [], activeBaseUrl);
  } catch (err: any) {
    const status = err?.response?.status;
    if (status && status !== 404 && status !== 405 && (status < 300 || status >= 400)) {
      throw err;
    }

    const refreshed = await resolveKaaBaseUrl(axios, signal, true);
    const fallbackUrl =
      refreshed && refreshed !== activeBaseUrl
        ? refreshed
        : activeBaseUrl !== DEFAULT_KAA_BASE_URL
          ? DEFAULT_KAA_BASE_URL
          : "";
    if (!fallbackUrl) throw err;

    activeBaseUrl = fallbackUrl;
    const retryRes = await postSearch(axios, activeBaseUrl, query, page, signal);
    setCachedKaaOrigin(activeBaseUrl);
    return mapAnimePosts(retryRes.data?.result || [], activeBaseUrl);
  }
};
