import { EpisodeLink, Info, Link, ProviderContext } from "../../providers/types";
import {
  extractConfidentEpisode,
  extractConfidentSeason,
  toValidEpisode,
  toValidSeason,
} from "../../providers/tracking";
import { NuvioMediaType, NuvioProviderOptions, PlayableItem, VegaProviderModule } from "./types";

function getSeasonFromLink(link: Link): number | undefined {
  return toValidSeason(link.seasonNumber) ?? extractConfidentSeason(link.title);
}

function isSeasonRangeMatch(title: string, season: number): boolean {
  const range = title.match(/\b(?:seasons?|s)\s*:?\s*(\d{1,2})\s*(?:[-–]|to)\s*(?:seasons?|s)?\s*(\d{1,2})\b/i);
  if (!range) return false;
  const start = Number(range[1]);
  const end = Number(range[2]);
  return season >= start && season <= end;
}

function isEpisodeMatch(
  item: { title: string; seasonNumber?: number; episodeNumber?: number },
  groupSeason: number | undefined,
  season: number,
  episode: number,
  customMatcher?: NuvioProviderOptions["matchEpisode"],
): boolean {
  if (customMatcher) {
    return customMatcher(item, season, episode);
  }

  const structuredSeason = toValidSeason(item.seasonNumber);
  const structuredEpisode = toValidEpisode(item.episodeNumber);

  if (structuredEpisode !== undefined) {
    const resolvedSeason = structuredSeason ?? groupSeason;
    if (resolvedSeason !== undefined) {
      return resolvedSeason === season && structuredEpisode === episode;
    }
    return structuredEpisode === episode;
  }

  const parsed = extractConfidentEpisode(item.title, groupSeason);
  if (parsed.episodeNumber !== undefined) {
    const resolvedSeason = parsed.seasonNumber ?? groupSeason;
    if (resolvedSeason !== undefined) {
      return resolvedSeason === season && parsed.episodeNumber === episode;
    }
    return parsed.episodeNumber === episode;
  }

  return false;
}

function rankGroupForSeason(link: Link, season: number): number {
  const groupSeason = getSeasonFromLink(link);
  if (groupSeason === season) return 3;
  if (groupSeason === undefined && isSeasonRangeMatch(link.title, season)) return 2;
  if (groupSeason === undefined) return 1;
  return 0;
}

export async function resolvePlayableItems({
  vega,
  meta,
  mediaType,
  season,
  episode,
  context,
  signal,
  options,
}: {
  vega: VegaProviderModule;
  meta: Info;
  mediaType: NuvioMediaType;
  season?: number;
  episode?: number;
  context: ProviderContext;
  signal?: AbortSignal;
  options?: NuvioProviderOptions;
}): Promise<PlayableItem[]> {
  const links = Array.isArray(meta.linkList) ? meta.linkList : [];
  if (links.length === 0) return [];

  if (mediaType === "movie") {
    const items: PlayableItem[] = [];
    for (const group of links) {
      for (const dl of group.directLinks || []) {
        if (!dl?.link) continue;
        items.push({
          title: dl.title || group.title || meta.title,
          link: dl.link,
          type: "movie",
          groupTitle: group.title,
        });
      }
    }
    return items.slice(0, options?.maxStreamLinks ?? 8);
  }

  if (!season || !episode) return [];

  const matched: PlayableItem[] = [];
  const candidateGroups = links
    .map((link) => ({ link, rank: rankGroupForSeason(link, season) }))
    .filter((entry) => entry.rank > 0)
    .sort((a, b) => b.rank - a.rank);

  for (const { link: group } of candidateGroups) {
    const groupSeason = getSeasonFromLink(group);

    if (Array.isArray(group.directLinks) && group.directLinks.length > 0) {
      for (const dl of group.directLinks) {
        if (!dl?.link) continue;
        if (isEpisodeMatch(dl, groupSeason, season, episode, options?.matchEpisode)) {
          matched.push({
            title: dl.title || group.title,
            link: dl.link,
            type: "series",
            groupTitle: group.title,
          });
        }
      }
      continue;
    }

    if (group.episodesLink && vega.getEpisodeLinks) {
      let episodeItems: EpisodeLink[] = [];
      try {
        episodeItems = await vega.getEpisodeLinks({
          url: group.episodesLink,
          providerContext: context,
          signal,
        });
      } catch {
        continue;
      }

      for (const ep of episodeItems || []) {
        if (!ep?.link) continue;
        if (isEpisodeMatch(ep, groupSeason, season, episode, options?.matchEpisode)) {
          matched.push({
            title: ep.title || group.title,
            link: ep.link,
            type: "series",
            groupTitle: group.title,
          });
        }
      }
    }
  }

  return matched.slice(0, options?.maxStreamLinks ?? 8);
}
