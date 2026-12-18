import { EpisodeLink, ProviderContext } from "../types";
import { getBaseUrl } from "../getBaseUrl";
import { toValidEpisode, toValidSeason } from "../tracking";

export const DEFAULT_BASE_URL = "https://animesalt.in";

export const DEFAULT_USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

export function getUserAgent(providerContext: ProviderContext): string {
  return (
    providerContext.commonHeaders?.["User-Agent"] ||
    providerContext.commonHeaders?.["user-agent"] ||
    DEFAULT_USER_AGENT
  );
}

export async function resolveAnimeSaltBaseUrl(): Promise<string> {
  try {
    const resolved = await getBaseUrl("animesalt");
    if (resolved && /^https?:\/\//i.test(resolved.trim())) {
      return resolved.trim().replace(/\/+$/, "");
    }
  } catch {}
  return DEFAULT_BASE_URL;
}

export function buildHtmlHeaders(
  baseUrl: string,
  providerContext: ProviderContext,
): Record<string, string> {
  return {
    "User-Agent": getUserAgent(providerContext),
    Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "en-US,en;q=0.9",
    Referer: `${baseUrl.replace(/\/+$/, "")}/`,
  };
}

export function buildJsonHeaders(
  baseUrl: string,
  providerContext: ProviderContext,
): Record<string, string> {
  return {
    "User-Agent": getUserAgent(providerContext),
    Accept: "application/json, text/plain, */*",
    "Accept-Language": "en-US,en;q=0.9",
    Referer: `${baseUrl.replace(/\/+$/, "")}/`,
  };
}

export function getOrigin(url: string, fallback = DEFAULT_BASE_URL): string {
  const match = String(url || "").match(/^(https?:\/\/[^/?#]+)/i);
  return match ? match[1] : fallback.replace(/\/+$/, "");
}

export function resolveAbsoluteUrl(href: string, baseUrl: string): string {
  const raw = String(href || "").trim();
  if (!raw) return "";
  if (/^https?:\/\//i.test(raw)) return raw;
  if (raw.startsWith("//")) return `https:${raw}`;
  const origin = getOrigin(baseUrl);
  return raw.startsWith("/") ? `${origin}${raw}` : `${origin}/${raw}`;
}

export function unwrapImageUrl(img: string, baseUrl: string): string {
  const raw = String(img || "").trim();
  if (!raw) return "";
  if (raw.includes("/_next/image")) {
    const match = raw.match(/[?&]url=([^&]+)/);
    if (match?.[1]) {
      try {
        const decoded = decodeURIComponent(match[1]);
        if (/^https?:\/\//i.test(decoded)) return decoded;
      } catch {}
    }
  }
  return resolveAbsoluteUrl(raw, baseUrl);
}

export function decodeNextFlightText(html: string): string {
  if (!html) return "";
  const parts: string[] = [];
  const re = /self\.__next_f\.push\(\[1,"([\s\S]*?)"\]\)/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(html))) {
    try {
      parts.push(JSON.parse(`"${match[1]}"`));
    } catch {
      parts.push(match[1]);
    }
  }
  return parts.join("\n");
}

export function extractJsonArrayAfter(
  text: string,
  openBracketIdx: number,
): any[] | null {
  if (openBracketIdx < 0 || text[openBracketIdx] !== "[") return null;
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = openBracketIdx; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === "\\") {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
    } else if (ch === "[") {
      depth++;
    } else if (ch === "]") {
      depth--;
      if (depth === 0) {
        try {
          const parsed = JSON.parse(text.slice(openBracketIdx, i + 1));
          return Array.isArray(parsed) ? parsed : null;
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}

export function extractRscEpisodes(
  flightText: string,
  animeId: string,
  origin: string,
): EpisodeLink[] {
  if (!flightText || !animeId) return [];
  const idToken = `"animeId":${animeId}`;
  let searchFrom = flightText.indexOf(idToken);
  if (searchFrom < 0) searchFrom = 0;

  const episodesKey = '"episodes":[';
  let epIdx = flightText.indexOf(episodesKey, searchFrom);
  if (epIdx < 0 && searchFrom > 0) {
    epIdx = flightText.indexOf(episodesKey);
  }
  if (epIdx < 0) return [];

  const rawList = extractJsonArrayAfter(
    flightText,
    epIdx + '"episodes":'.length,
  );
  if (!rawList?.length) return [];

  const byNumber = new Map<number, EpisodeLink>();
  for (const item of rawList) {
    const num = Number(item?.number);
    const epNumber = toValidEpisode(num);
    if (!Number.isFinite(num) || num <= 0) continue;
    if (byNumber.has(num)) continue;
    const seasonNumber = toValidSeason(item?.season);

    const epTitle = typeof item?.title === "string" ? item.title.trim() : "";
    const image =
      typeof item?.image === "string" && item.image.trim()
        ? unwrapImageUrl(item.image.trim(), origin)
        : undefined;
    const description =
      typeof item?.overview === "string" && item.overview.trim()
        ? item.overview.trim()
        : undefined;

    byNumber.set(num, {
      ...(seasonNumber !== undefined ? { seasonNumber } : {}),
      ...(epNumber !== undefined ? { episodeNumber: epNumber } : {}),
      title: epTitle ? `Episode ${num} - ${epTitle}` : `Episode ${num}`,
      link: `${origin}/episode/${animeId}x${num}`,
      ...(image ? { image } : {}),
      ...(description ? { description } : {}),
    });
  }

  return Array.from(byNumber.entries())
    .sort((a, b) => a[0] - b[0])
    .map((entry) => entry[1]);
}

export function extractSeriesEpisodesFromHtml(
  html: string,
  $: any,
  pageUrl: string,
): EpisodeLink[] {
  const origin = getOrigin(pageUrl);
  const idMatch = pageUrl.match(/\/(?:series|episode)\/(\d+)/i);
  const animeId = idMatch?.[1] || "";

  if (animeId) {
    const flightText = decodeNextFlightText(html);
    const rscEpisodes = extractRscEpisodes(flightText, animeId, origin);
    if (rscEpisodes.length > 0) {
      return rscEpisodes;
    }
  }

  const byNumber = new Map<number, EpisodeLink>();
  $("a[href*='/episode/']").each((_: number, el: any) => {
    const href = $(el).attr("href") || "";
    const match = href.match(/\/episode\/(\d+)x(\d+)/i);
    if (!match) return;
    if (animeId && match[1] !== animeId) return;
    const epNum = parseInt(match[2], 10);
    if (!Number.isFinite(epNum) || epNum <= 0 || byNumber.has(epNum)) return;
    byNumber.set(epNum, {
      episodeNumber: epNum,
      title: `Episode ${epNum}`,
      link: resolveAbsoluteUrl(href, origin),
    });
  });

  return Array.from(byNumber.entries())
    .sort((a, b) => a[0] - b[0])
    .map((entry) => entry[1]);
}
