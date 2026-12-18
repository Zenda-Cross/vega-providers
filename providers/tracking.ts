import { EpisodeLink, Link } from "./types";

const NON_SINGLE_SEASON_RE =
  /\b(?:seasons?|s)\s*:?\s*\d{1,3}\s*(?:[-–&/,]|\band\b|\bto\b)\s*(?:seasons?\s*:?\s*|s)?\d{1,3}\b|\b(?:all|complete)\s+seasons?\b/i;

const NON_SINGLE_EPISODE_RE =
  /\b(?:batch|zip|complete\s+(?:series|season|pack)|season\s+pack|all\s+episodes?|full\s+(?:series|season|movie))\b|(?:^|[^a-z0-9])s\d{1,2}\s*e\d{1,4}\s*(?:[-–&+,]|\band\b|\bto\b)\s*(?:e\s*)?\d{1,4}\b|(?:^|[^a-z0-9])(?:episodes?|ep\.?|e)\s*[:.#-]?\s*\d{1,4}\s*(?:[-–&+,]|\band\b|\bto\b)\s*(?:episodes?|ep\.?|e)?\s*\d{1,4}\b|^\s*\d{1,4}\s*(?:[-–&+,]|\bto\b)\s*\d{1,4}(?:\s|$|[.:_-])/i;

const FRACTIONAL_EPISODE_RE =
  /(?:^|[^a-z0-9])(?:s\d{1,2}\s*e|episodes?\s*[:.#-]?|ep\.?\s*[:.#-]?|e\s*[:.#-]?)\s*\d{1,4}\.\d{1,2}\b|^\s*\d{1,4}\.\d{1,2}(?:\s|$|[.:_-])/i;

const COMMON_RESOLUTIONS = new Set([360, 480, 720, 1080, 1440, 2160]);

function parseStrictInt(value: unknown): number | undefined {
  if (typeof value === "number") {
    return Number.isSafeInteger(value) ? value : undefined;
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!/^\d+$/.test(trimmed)) return undefined;
    const parsed = Number(trimmed);
    return Number.isSafeInteger(parsed) ? parsed : undefined;
  }
  return undefined;
}

export function toValidSeason(value: unknown): number | undefined {
  const n = parseStrictInt(value);
  return n !== undefined && n >= 0 && n <= 999 ? n : undefined;
}

export function toValidEpisode(value: unknown): number | undefined {
  const n = parseStrictInt(value);
  return n !== undefined && n >= 1 && n <= 9999 ? n : undefined;
}

/** Extracts a single unambiguous season number from a heading or title. */
export function extractConfidentSeason(text: string): number | undefined {
  if (!text || typeof text !== "string") return undefined;
  const normalized = text.replace(/\s+/g, " ").trim();
  if (!normalized || NON_SINGLE_SEASON_RE.test(normalized)) {
    return undefined;
  }

  const matches = [
    ...normalized.matchAll(/\bseason\s*[:.#-]?\s*0*(\d{1,2})\b/gi),
    ...normalized.matchAll(/\b0*(\d{1,2})(?:st|nd|rd|th)\s+season\b/gi),
    ...normalized.matchAll(/(?:^|[^a-z0-9])s0*(\d{1,2})(?=\s*(?:e0*\d|\b|[•|[\]()_-]))/gi),
    ...normalized.matchAll(/\b0*(\d{1,2})x0*\d{1,4}\b/gi),
  ]
    .map((m) => toValidSeason(m[1]))
    .filter((n): n is number => n !== undefined && n <= 99);

  const unique = [...new Set(matches)];
  return unique.length === 1 ? unique[0] : undefined;
}

/** Extracts confident season/episode numbers for a single episode label. */
export function extractConfidentEpisode(
  text: string,
  fallbackSeason?: number,
): { seasonNumber?: number; episodeNumber?: number } {
  const baseSeason = toValidSeason(fallbackSeason);
  if (!text || typeof text !== "string") {
    return baseSeason !== undefined ? { seasonNumber: baseSeason } : {};
  }

  const normalized = text.replace(/\s+/g, " ").trim();
  if (
    !normalized ||
    NON_SINGLE_EPISODE_RE.test(normalized) ||
    FRACTIONAL_EPISODE_RE.test(normalized)
  ) {
    return {};
  }

  const explicitSeason = extractConfidentSeason(normalized);
  if (
    explicitSeason !== undefined &&
    baseSeason !== undefined &&
    explicitSeason !== baseSeason
  ) {
    return {};
  }

  const seasonMatches = [
    ...normalized.matchAll(/\bseason\s*[:.#-]?\s*0*(\d{1,2})\b/gi),
    ...normalized.matchAll(/(?:^|[^a-z0-9])s0*(\d{1,2})(?=\s*e0*\d)/gi),
  ]
    .map((m) => toValidSeason(m[1]))
    .filter((n): n is number => n !== undefined);
  if (
    baseSeason !== undefined &&
    seasonMatches.some((s) => s !== baseSeason)
  ) {
    return {};
  }

  const explicitEpisodeMatches = [
    ...normalized.matchAll(/(?:^|[^a-z0-9])s\d{1,2}\s*e0*(\d{1,4})\b/gi),
    ...normalized.matchAll(/\b\d{1,2}x0*(\d{1,4})\b/gi),
    ...normalized.matchAll(/\bepisodes?\s*[:.#-]?\s*0*(\d{1,4})\b/gi),
    ...normalized.matchAll(/\bep\.?\s*[:.#-]?\s*0*(\d{1,4})\b/gi),
    ...normalized.matchAll(/(?:^|[^a-z0-9])e0*(\d{1,4})(?=\b|[._\s-]|$)/gi),
  ]
    .map((m) => toValidEpisode(m[1]))
    .filter((n): n is number => n !== undefined);

  let candidates = [...new Set(explicitEpisodeMatches)];

  if (candidates.length === 0) {
    const leadingMatch = normalized.match(/^\s*0*(\d{1,4})\s*(?:[.:-]\s+|$)/);
    const bare = leadingMatch ? toValidEpisode(leadingMatch[1]) : undefined;
    if (
      bare !== undefined &&
      !(bare >= 1900 && bare <= 2100) &&
      !COMMON_RESOLUTIONS.has(bare)
    ) {
      candidates = [bare];
    }
  }

  const resolvedSeason = explicitSeason ?? baseSeason;
  if (candidates.length !== 1) {
    return resolvedSeason !== undefined ? { seasonNumber: resolvedSeason } : {};
  }

  return {
    ...(resolvedSeason !== undefined ? { seasonNumber: resolvedSeason } : {}),
    episodeNumber: candidates[0],
  };
}

export function withEpisodeTracking<T extends EpisodeLink>(
  item: T,
  seasonNumber?: unknown,
  episodeNumber?: unknown,
): T {
  const season = toValidSeason(item.seasonNumber) ?? toValidSeason(seasonNumber);
  const episode = toValidEpisode(item.episodeNumber) ?? toValidEpisode(episodeNumber);
  if (season === undefined && episode === undefined) {
    return item;
  }
  return {
    ...item,
    ...(season !== undefined ? { seasonNumber: season } : {}),
    ...(episode !== undefined ? { episodeNumber: episode } : {}),
  };
}

export function annotateEpisodeLinks<T extends EpisodeLink>(
  episodes: T[],
  fallbackSeason?: number,
): T[] {
  return episodes.map((item) => {
    const parsed = extractConfidentEpisode(item.title, fallbackSeason);
    return withEpisodeTracking(item, parsed.seasonNumber, parsed.episodeNumber);
  });
}

export function annotateLinkList(
  links: Link[],
  options?: { fallbackSeason?: number; isMovie?: boolean },
): Link[] {
  if (options?.isMovie) return links;
  const baseSeason = toValidSeason(options?.fallbackSeason);

  return links.map((link) => {
    const linkSeason =
      toValidSeason(link.seasonNumber) ??
      extractConfidentSeason(link.title) ??
      baseSeason;

    const updatedDirectLinks = Array.isArray(link.directLinks)
      ? link.directLinks.map((dl) => {
          if (dl.type === "movie") return dl;
          const parsed = extractConfidentEpisode(dl.title, linkSeason);
          return withEpisodeTracking(dl, parsed.seasonNumber, parsed.episodeNumber);
        })
      : undefined;

    return {
      ...link,
      ...(linkSeason !== undefined ? { seasonNumber: linkSeason } : {}),
      ...(updatedDirectLinks ? { directLinks: updatedDirectLinks } : {}),
    };
  });
}
