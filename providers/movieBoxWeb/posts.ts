import { Post, PostPreview, ProviderContext } from "../types";
import { absoluteUrl, getProviderBaseUrl, parseNuxtData, posterUrl } from "./utils";

type SubjectPreview = {
  detailPath?: string;
  title?: string;
  coverUrl?: string;
  hasResource?: boolean;
  preview?: PostPreview;
};

type SubjectListResponse = {
  code?: number;
  message?: string;
  data?: {
    subjectList?: Array<{
      detailPath?: string;
      title?: string;
      cover?: { url?: string };
      hasResource?: boolean;
      trailer?: { videoAddress?: { url?: string } };
    }>;
  };
};

const pageSize = 18;
const requestHeaders = {
  Accept: "application/json",
  "x-client-info": JSON.stringify({ timezone: "Asia/Colombo" }),
  "x-source": "",
};

function trailerPreview(trailer: unknown): PostPreview | undefined {
  const url = (trailer as { videoAddress?: { url?: unknown } } | null)
    ?.videoAddress?.url;
  if (typeof url !== "string" || !/^https?:\/\//i.test(url)) return;
  try {
    const parsed = new URL(url);
    if (!parsed.username && !parsed.password) return { url, type: "video" };
  } catch {
    // Some titles have incomplete trailer metadata.
  }
}

function collectSubjectPreviews(value: unknown): Map<string, SubjectPreview> {
  const subjects = new Map<string, SubjectPreview>();
  const visited = new Set<object>();

  function visit(current: unknown): void {
    if (!current || typeof current !== "object" || visited.has(current)) return;
    visited.add(current);

    if ("detailPath" in current && typeof current.detailPath === "string") {
      const cover = "cover" in current ? current.cover : undefined;
      subjects.set(current.detailPath, {
        preview: trailerPreview("trailer" in current ? current.trailer : undefined),
        title:
          "title" in current && typeof current.title === "string"
            ? current.title
            : undefined,
        coverUrl:
          cover &&
          typeof cover === "object" &&
          "url" in cover &&
          typeof cover.url === "string"
            ? cover.url
            : undefined,
        hasResource:
          "hasResource" in current && typeof current.hasResource === "boolean"
            ? current.hasResource
            : undefined,
      });
    }
    Object.values(current).forEach(visit);
  }

  visit(value);
  return subjects;
}

const DETAIL_PREFIXES = ["/moviesDetail/", "/movies/", "/detail/"];

function extractDetailPath(href: string): string | undefined {
  for (const prefix of DETAIL_PREFIXES) {
    if (href.startsWith(prefix)) {
      const slug = href.slice(prefix.length).split(/[?#]/)[0].replace(/\/+$/, "");
      if (slug) return slug;
    }
  }
  return undefined;
}

async function fetchPosts(
  path: string,
  signal: AbortSignal,
  providerContext: ProviderContext,
): Promise<Post[]> {
  const baseUrl = await getProviderBaseUrl();
  const { data: html } = await providerContext.axios.get<string>(
    absoluteUrl(baseUrl, path),
    { headers: { ...providerContext.commonHeaders, Accept: "text/html" }, signal, responseType: "text" },
  );
  const $ = providerContext.cheerio.load(html);
  const subjects = collectSubjectPreviews(
    parseNuxtData(html, providerContext.cheerio),
  );
  const posts: Post[] = [];
  const seen = new Set<string>();

  const cardSelector = DETAIL_PREFIXES.map((prefix) => `a[href^="${prefix}"]`).join(", ");
  $(cardSelector).each((_, element) => {
    const card = $(element);
    const href = card.attr("href") || "";
    const slug = extractDetailPath(href);
    if (!slug || seen.has(slug)) return;
    const subject = subjects.get(slug);
    if (path === "/upcoming" && subject?.hasResource !== true) return;
    if (subject?.hasResource === false) return;

    const image = card.find("img").first();
    const title =
      subject?.title?.trim() ||
      card.find("h2, h3").first().attr("title")?.trim() ||
      image.attr("alt")?.trim() ||
      card.find("h2, h3").first().text().trim() ||
      card
        .attr("title")
        ?.replace(/^go to /i, "")
        .replace(/ detail page$/i, "")
        .trim() ||
      "";
    if (!title) return;

    seen.add(slug);
    posts.push({
      title,
      link: `/moviesDetail/${slug}`,
      image:
        posterUrl(image.attr("data-src") || subject?.coverUrl || image.attr("src")),
      ...(subject?.preview && { preview: subject.preview }),
    });
  });
  return posts.length > 0 ? posts : mapSubjects([...subjects.values()]);
}

function mapSubjects(subjects: SubjectPreview[]): Post[] {
  return subjects
    .filter(
      (subject) =>
        Boolean(subject.detailPath && subject.title) &&
        subject.hasResource !== false,
    )
    .map((subject) => ({
      title: subject.title || "",
      link: `/moviesDetail/${subject.detailPath}`,
      image: posterUrl(subject.coverUrl),
      ...(subject.preview && { preview: subject.preview }),
    }));
}

async function fetchCatalogPage(
  filter: string,
  page: number,
  signal: AbortSignal,
): Promise<Post[]> {
  const baseUrl = await getProviderBaseUrl();
  const params = new URLSearchParams({
    page: String(Math.max(1, page)),
    perPage: String(pageSize),
  });
  if (filter === "/newWeb/movie") {
    params.set("tabId", "ONEROOM_MOVIE");
  }

  const response = await fetch(
    absoluteUrl(
      baseUrl,
      `/wefeed-h5api-bff/subject/trending?${params.toString()}`,
    ),
    { headers: requestHeaders, signal },
  );
  if (!response.ok) throw new Error(`MovieBox Web returned ${response.status}`);

  const payload = (await response.json()) as SubjectListResponse;
  if (payload.code !== 0) {
    throw new Error(payload.message || "MovieBox Web catalog request failed");
  }
  return mapSubjects(
    (payload.data?.subjectList || []).map((subject) => ({
      detailPath: subject.detailPath,
      title: subject.title,
      coverUrl: subject.cover?.url,
      hasResource: subject.hasResource,
      preview: trailerPreview(subject.trailer),
    })),
  );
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
  const path = filter || "/";
  if (["/", "/newWeb/movie", "/newWeb/tv-series"].includes(path)) {
    return fetchCatalogPage(path, page, signal);
  }
  if (page > 1) return [];
  return fetchPosts(path, signal, providerContext);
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
  if (page > 1 || !searchQuery.trim()) return [];
  return fetchPosts(
    `/web/searchResult?keyword=${encodeURIComponent(searchQuery.trim())}`,
    signal,
    providerContext,
  );
};
