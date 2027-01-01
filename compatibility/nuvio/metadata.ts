import { ProviderContext } from "../../providers/types";
import { NuvioMediaType, ResolvedMediaMeta } from "./types";

const DEFAULT_TMDB_API_KEY = "cfe422613b250f702980a3bbf9e90716";
const TMDB_BASES = [
  "https://api.tmdb.org/3",
  "https://api.themoviedb.org/3",
];
const CINEMETA_BASE = "https://v3-cinemeta.strem.io/meta";

function getTmdbApiKey(): string {
  const injected = (globalThis as { TMDB_API_KEY?: unknown }).TMDB_API_KEY;
  return typeof injected === "string" && injected.trim() ? injected.trim() : DEFAULT_TMDB_API_KEY;
}

const metaCache = new Map<string, ResolvedMediaMeta>();

function parseYear(value: unknown): number | undefined {
  if (typeof value === "number" && value >= 1888 && value <= 2100) return value;
  const match = String(value || "").match(/\b(18\d{2}|19\d{2}|20\d{2})\b/);
  return match ? Number(match[1]) : undefined;
}

function uniqueTitles(values: Array<string | undefined>): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const val of values) {
    const clean = String(val || "").trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
  }
  return out;
}

export async function resolveMediaMeta(
  id: string | number,
  mediaType: NuvioMediaType,
  context: ProviderContext,
): Promise<ResolvedMediaMeta | null> {
  const rawId = String(id || "").trim();
  if (!rawId) return null;

  const normalizedType: NuvioMediaType = mediaType === "tv" ? "tv" : "movie";
  const cacheKey = `${normalizedType}:${rawId}`;
  const cached = metaCache.get(cacheKey);
  if (cached) return cached;

  const imdbInput = rawId.match(/^tt\d+$/i)?.[0];
  let imdbId: string | undefined = imdbInput;
  let tmdbId = imdbInput ? "" : rawId.replace(/^tmdb:/i, "");
  let title = "";
  let originalTitle: string | undefined;
  let year: number | undefined;
  const altTitles: string[] = [];

  if (tmdbId && /^\d+$/.test(tmdbId)) {
    for (const base of TMDB_BASES) {
      try {
        const res = await context.axios.get(
          `${base}/${normalizedType}/${tmdbId}?api_key=${getTmdbApiKey()}&append_to_response=external_ids,alternative_titles`,
          { timeout: 8000 },
        );
        const data = res.data || {};
        title = data.title || data.name || "";
        originalTitle = data.original_title || data.original_name || undefined;
        year = parseYear(data.release_date || data.first_air_date);
        const extImdb = data.external_ids?.imdb_id;
        if (typeof extImdb === "string" && /^tt\d+$/i.test(extImdb)) {
          imdbId = extImdb;
        }
        const altList = data.alternative_titles?.titles || data.alternative_titles?.results || [];
        if (Array.isArray(altList)) {
          for (const item of altList) {
            if (item?.title && typeof item.title === "string") {
              altTitles.push(item.title);
            }
          }
        }
        if (title) break;
      } catch {
        // Try next TMDB mirror, then fall through to Cinemeta
      }
    }
  }

  if (imdbId && (!title || !year)) {
    try {
      const stremioType = normalizedType === "tv" ? "series" : "movie";
      const res = await context.axios.get(`${CINEMETA_BASE}/${stremioType}/${imdbId}.json`, {
        timeout: 6000,
      });
      const meta = res.data?.meta;
      if (meta) {
        title = title || meta.name || "";
        year = year ?? parseYear(meta.year || meta.releaseInfo);
        if (!tmdbId && meta.moviedb_id) {
          tmdbId = String(meta.moviedb_id);
        }
      }
    } catch {
      // Ignore Cinemeta failure
    }
  }

  if (!title) return null;

  const resolved: ResolvedMediaMeta = {
    tmdbId: tmdbId || rawId,
    imdbId,
    title,
    originalTitle,
    altTitles: uniqueTitles([title, originalTitle, ...altTitles]).slice(0, 10),
    year,
    mediaType: normalizedType,
  };
  metaCache.set(cacheKey, resolved);
  return resolved;
}
