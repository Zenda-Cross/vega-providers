import { EpisodeLink, Info, Link, Post, ProviderContext, Stream } from "../../providers/types";

export type NuvioMediaType = "movie" | "tv";

export interface NuvioSubtitle {
  id: string;
  url: string;
  lang: string;
  language: string;
  name?: string;
}

export interface NuvioStream {
  name: string;
  title: string;
  url: string;
  quality?: string;
  size?: string;
  language?: string;
  provider?: string;
  type?: string;
  format?: string;
  headers?: Record<string, string>;
  subtitles?: NuvioSubtitle[];
}

export interface ResolvedMediaMeta {
  tmdbId: string;
  imdbId?: string;
  title: string;
  originalTitle?: string;
  altTitles: string[];
  year?: number;
  mediaType: NuvioMediaType;
}

export interface VegaProviderModule {
  getSearchPosts: (args: {
    searchQuery: string;
    page: number;
    providerValue: string;
    signal?: AbortSignal;
    providerContext: ProviderContext;
  }) => Promise<Post[]>;
  getMeta: (args: {
    link: string;
    provider: string;
    providerContext: ProviderContext;
    signal?: AbortSignal;
  }) => Promise<Info>;
  getEpisodeLinks?: (args: {
    url: string;
    providerContext: ProviderContext;
    signal?: AbortSignal;
  }) => Promise<EpisodeLink[]>;
  getStream: (args: {
    link: string;
    type: string;
    signal?: AbortSignal;
    providerContext: ProviderContext;
    isDownload?: boolean;
  }) => Promise<Stream[]>;
}

export interface NuvioProviderOptions {
  maxMatches?: number;
  maxStreamLinks?: number;
  searchPages?: number;
  includeYearInSearch?: boolean;
  streamConcurrency?: number;
  timeoutMs?: number;
  directMetaLinks?: (media: ResolvedMediaMeta) => Post[];
  buildSearchQueries?: (media: ResolvedMediaMeta, season?: number) => string[];
  matchEpisode?: (item: { title: string; seasonNumber?: number; episodeNumber?: number }, season: number, episode: number) => boolean;
}

export interface NuvioAdapterConfig {
  id: string;
  name: string;
  vega: VegaProviderModule;
  options?: NuvioProviderOptions;
  bundledUrls?: Record<string, { url: string }>;
}

export interface PlayableItem {
  title: string;
  link: string;
  type: "movie" | "series";
  groupTitle?: string;
}

export interface ScoredPost {
  post: Post;
  score: number;
  reasons: string[];
}

export type DirectLinkItem = NonNullable<Link["directLinks"]>[number];
