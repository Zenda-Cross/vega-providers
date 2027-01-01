import { Post, Stream } from "../../providers/types";
import { createNuvioProviderContext, isWafError } from "./context";
import { resolvePlayableItems } from "./episodeMatcher";
import { resolveMediaMeta } from "./metadata";
import { deduplicateNuvioStreams, toNuvioStream } from "./streamMapper";
import { matchPosts } from "./titleMatcher";
import { NuvioAdapterConfig, NuvioMediaType, NuvioStream, ResolvedMediaMeta } from "./types";

function buildDefaultSearchQueries(media: ResolvedMediaMeta, includeYear = false): string[] {
  const queries: string[] = [];
  const primary = includeYear && media.year ? `${media.title} ${media.year}` : media.title;
  queries.push(primary);
  if (includeYear && media.year) {
    queries.push(media.title);
  }
  if (media.originalTitle && media.originalTitle.toLowerCase() !== media.title.toLowerCase()) {
    queries.push(media.originalTitle);
  }
  return [...new Set(queries.filter(Boolean))];
}

function validateMeta(metaTitle: string | undefined, metaImdbId: string | undefined, media: ResolvedMediaMeta): boolean {
  if (media.imdbId && metaImdbId && metaImdbId.toLowerCase() !== media.imdbId.toLowerCase()) {
    return false;
  }
  if (!metaTitle) return true;
  return true;
}

async function runWithConcurrency<T, R>(
  items: T[],
  limit: number,
  worker: (item: T) => Promise<R>,
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let index = 0;

  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (index < items.length) {
      const current = index++;
      results[current] = await worker(items[current]);
    }
  });

  await Promise.all(runners);
  return results;
}

export function createNuvioProvider(config: NuvioAdapterConfig) {
  const { id, name, vega, options, bundledUrls } = config;
  const maxMatches = options?.maxMatches ?? 3;
  const searchPages = options?.searchPages ?? 1;
  const streamConcurrency = options?.streamConcurrency ?? 2;

  return async function getStreams(
    tmdbId: string | number,
    mediaType: NuvioMediaType,
    season?: number | null,
    episode?: number | null,
  ): Promise<NuvioStream[]> {
    const context = createNuvioProviderContext(bundledUrls);
    const controller = typeof AbortController !== "undefined" ? new AbortController() : undefined;
    const signal = controller?.signal;
    const timeoutId =
      controller && options?.timeoutMs
        ? setTimeout(() => controller.abort(), options.timeoutMs)
        : undefined;

    try {
      const normalizedType: NuvioMediaType = mediaType === "tv" ? "tv" : "movie";
      const seasonNum = season == null ? undefined : Number(season);
      const episodeNum = episode == null ? undefined : Number(episode);

      const media = await resolveMediaMeta(tmdbId, normalizedType, context);
      if (!media) return [];

      let candidatePosts: Post[] = [];
      if (options?.directMetaLinks) {
        candidatePosts = options.directMetaLinks(media);
      } else {
        const queries = options?.buildSearchQueries
          ? options.buildSearchQueries(media, seasonNum)
          : buildDefaultSearchQueries(media, options?.includeYearInSearch);

        for (const query of queries) {
          for (let page = 1; page <= searchPages; page++) {
            try {
              const found = await vega.getSearchPosts({
                searchQuery: query,
                page,
                providerValue: id,
                signal,
                providerContext: context,
              });
              if (Array.isArray(found) && found.length > 0) {
                candidatePosts.push(...found);
              }
            } catch (err) {
              if (isWafError(err)) return [];
            }
          }
          if (matchPosts(candidatePosts, media, maxMatches).length > 0) {
            break;
          }
        }
      }

      const matches = options?.directMetaLinks
        ? candidatePosts.map((post) => ({ post, score: 200, reasons: ["direct"] }))
        : matchPosts(candidatePosts, media, maxMatches);

      const collected: NuvioStream[] = [];

      for (const match of matches) {
        let meta;
        try {
          meta = await vega.getMeta({
            link: match.post.link,
            provider: id,
            providerContext: context,
            signal,
          });
        } catch (err) {
          if (isWafError(err)) continue;
          continue;
        }

        if (!meta || !validateMeta(meta.title, meta.imdbId, media)) continue;

        const playableItems = await resolvePlayableItems({
          vega,
          meta,
          mediaType: normalizedType,
          season: seasonNum,
          episode: episodeNum,
          context,
          signal,
          options,
        });

        if (playableItems.length === 0) continue;

        const batches = await runWithConcurrency(playableItems, streamConcurrency, async (item) => {
          try {
            const streams: Stream[] = await vega.getStream({
              link: item.link,
              type: item.type,
              signal,
              providerContext: context,
              isDownload: false,
            });
            return (Array.isArray(streams) ? streams : [])
              .map((s) => toNuvioStream(s, name, item.title))
              .filter((s): s is NuvioStream => s !== null);
          } catch (err) {
            if (isWafError(err)) return [];
            return [];
          }
        });

        for (const batch of batches) {
          collected.push(...batch);
        }

        if (collected.length > 0 && normalizedType === "movie") {
          break;
        }
      }

      return deduplicateNuvioStreams(collected);
    } catch (err) {
      if (isWafError(err)) return [];
      return [];
    } finally {
      if (timeoutId) clearTimeout(timeoutId);
    }
  };
}
