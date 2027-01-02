import { Stream, TextTracks } from "../types";

const WE_API = "https://api.wecollege.net";
const VIDY_API_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:154.0) Gecko/20100101 Firefox/154.0",
  Accept: "*/*",
  "Accept-Language": "en-US,en;q=0.9",
  "Sec-GPC": "1",
  "Sec-Fetch-Dest": "empty",
  "Sec-Fetch-Mode": "cors",
  "Sec-Fetch-Site": "cross-site",
  Priority: "u=0",
  Referer: "https://www.vidy.st/",
  Origin: "https://www.vidy.st",
};

const VIDY_PLAY_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:154.0) Gecko/20100101 Firefox/154.0",
  Referer: "https://vidy.st/",
  Origin: "https://vidy.st",
};

const K_TABLE = [
  1116352408, 1899447441, 3049323471, 3921009573, 961987163, 1508970993,
  2453635748, 2870763221, 3624381080, 310598401, 607225278, 1426881987,
  1925078388, 2162078206, 2614888103, 3248222580,
];
const MAGIC_PREFIX = [109, 118, 109, 49]; // "mvm1"

const isEvenTri = (e: number) => (e * (e + 1) & 1) === 0;
const isOddTri = (e: number) => (e * (e + 1) & 1) === 1;

function mix32(e: number): number {
  e >>>= 0;
  e ^= e >>> 16;
  e = Math.imul(e, 2246822507) >>> 0;
  e ^= e >>> 13;
  e = Math.imul(e, 3266489909) >>> 0;
  return (e ^= e >>> 16) >>> 0;
}

function rotl32(e: number, t: number): number {
  e >>>= 0;
  t &= 31;
  return t === 0 ? e >>> 0 : ((e << t) | (e >>> (32 - t))) >>> 0;
}

function base64UrlToBytes(payload: string): Uint8Array {
  const b64 = payload
    .replace(/-/g, "+")
    .replace(/_/g, "/")
    .padEnd(4 * Math.ceil(payload.length / 4), "=");
  if (typeof atob === "function") {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  return new Uint8Array(Buffer.from(b64, "base64"));
}

function decryptVidyPayload(payload: string, seed: string, mediaId: number): any {
  const buf = base64UrlToBytes(payload);
  let S: number[];
  let acc: number;

  if (isOddTri(seed.length)) {
    S = Array(256);
    for (let i = 0; i < 256; i++) S[i] = i;
    let a = 0;
    for (let i = 0; i < 256; i++) {
      a = (a + S[i] + seed.charCodeAt(i % seed.length)) & 255;
      const tmp = S[i];
      S[i] = S[a];
      S[a] = tmp;
    }
    let h = 1732584193;
    for (let i = 0; i < seed.length; i++) {
      h = rotl32((h ^ Math.imul(seed.charCodeAt(i), K_TABLE[i & 15])) >>> 0, 5);
    }
    acc = mix32(h);
  } else {
    S = Array(61);
    let h = 2166136261;
    for (let i = 0; i < seed.length; i++) {
      h = Math.imul(h ^ seed.charCodeAt(i), 16777619) >>> 0;
    }
    let x = mix32(mix32(h) ^ mix32((mediaId >>> 0) ^ 2654435769)) >>> 0;
    for (let i = 0; i < 8; i++) {
      if (isEvenTri(i)) {
        const k = x % 61;
        x = rotl32((x + 2654435769) >>> 0, 7 + (i & 7));
        S[k] = (x ^ mix32(x)) >>> 0;
        x = mix32((x + k) >>> 0);
      } else {
        S[i] = K_TABLE[i & 15];
      }
    }
    acc = mix32(2779096485 ^ x) >>> 0;
  }

  const key = new Uint8Array(buf.length);
  for (let i = 0, n = 0; i < buf.length; ) {
    const d = acc % 61;
    const r = 0 - Number(d in S);
    const iv = S[d] >>> 0;
    const rhs = (iv ^ (Math.imul(2654435769, n + 1) >>> 0)) >>> 0;
    const w = ((acc ^ rhs) >>> 0) | ((acc & rhs & r) >>> 0);
    acc = mix32(
      (((rotl32((w + acc) >>> 0, d & 31) ^
        rotl32(acc, Math.imul(d, 7) & 31)) >>>
        0) +
        2654435769) >>>
        0
    );
    S[d] = acc >>> 0;
    n++;
    key[i++] = acc & 255;
    if (i < buf.length) key[i++] = (acc >>> 8) & 255;
    if (i < buf.length) key[i++] = (acc >>> 16) & 255;
    if (i < buf.length) key[i++] = (acc >>> 24) & 255;
  }

  for (let i = 0; i < buf.length; i++) buf[i] ^= key[i];
  for (let i = 0; i < MAGIC_PREFIX.length; i++) {
    if (buf[i] !== MAGIC_PREFIX[i]) {
      throw new Error("Vidy decrypt failed: bad seed");
    }
  }

  const jsonStr = decodeUtf8(buf.subarray(MAGIC_PREFIX.length));
  return JSON.parse(jsonStr);
}

function decodeUtf8(bytes: Uint8Array): string {
  if (typeof TextDecoder !== "undefined") {
    return new TextDecoder("utf-8").decode(bytes);
  }
  if (typeof Buffer !== "undefined") {
    return Buffer.from(bytes).toString("utf8");
  }
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return decodeURIComponent(escape(binary));
}

function parseQuality(label?: string): "360" | "480" | "720" | "1080" | "2160" {
  const match = String(label || "").match(/(2160|1080|720|480|360)/);
  if (match) return match[1] as "360" | "480" | "720" | "1080" | "2160";
  return "1080";
}

const VIDY_CITIES: Array<{ id: string; tag?: string }> = [
  { id: "miami" },
  { id: "nashville" },
  { id: "chicago" },
  { id: "detroit" },
  { id: "vegas" },
  { id: "reno" },
  { id: "seattle" },
  { id: "phoenix" },
  { id: "portland" },
  { id: "austin" },
  { id: "munich", tag: "German" },
  { id: "berlin", tag: "German" },
  { id: "paris", tag: "French" },
  { id: "delhi", tag: "Hindi" },
  { id: "cancun", tag: "Spanish" },
];

const SEED_CACHE_PREFIX = "1flex:vidy:seed:";
const memSeedCache = new Map<string, { seed: string; expiresAt: number }>();
const inFlightSeeds = new Map<string, Promise<string | undefined>>();

async function getVidySeed(
  tmdbId: string,
  axios: any,
  kvStore?: any,
  signal?: AbortSignal
): Promise<string | undefined> {
  const now = Date.now();
  const mem = memSeedCache.get(tmdbId);
  if (mem && mem.expiresAt > now) {
    return mem.seed;
  }

  try {
    if (kvStore && typeof kvStore.get === "function") {
      const stored = await kvStore.get(`${SEED_CACHE_PREFIX}${tmdbId}`);
      if (stored && stored.seed && stored.expiresAt > now) {
        memSeedCache.set(tmdbId, stored);
        return stored.seed;
      }
    }
  } catch {}

  const pending = inFlightSeeds.get(tmdbId);
  if (pending) return pending;

  const promise = axios
    .get(`${WE_API}/seed?mediaId=${tmdbId}`, {
      signal,
      timeout: 4000,
      headers: VIDY_API_HEADERS,
      validateStatus: () => true,
    })
    .then(async (res: any) => {
      if (res?.status !== 200 || !res.data?.seed) return undefined;
      const ttlMs = Number(res.data?.ttlMs) || 30000;
      const record = {
        seed: String(res.data.seed),
        expiresAt: Date.now() + Math.max(Math.min(ttlMs, 120000) - 5000, 10000),
      };
      memSeedCache.set(tmdbId, record);
      try {
        if (kvStore && typeof kvStore.set === "function") {
          await kvStore.set(`${SEED_CACHE_PREFIX}${tmdbId}`, record);
        }
      } catch {}
      return record.seed;
    })
    .catch(() => undefined)
    .finally(() => {
      inFlightSeeds.delete(tmdbId);
    });

  inFlightSeeds.set(tmdbId, promise);
  return promise;
}

function cap(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export async function extractVidyStreams({
  tmdbId,
  season,
  episode,
  isMovie,
  title,
  year,
  imdbId,
  dbBase,
  axios,
  kvStore,
  signal,
}: {
  tmdbId: string;
  season?: number;
  episode?: number;
  isMovie: boolean;
  title?: string;
  year?: string;
  imdbId?: string;
  dbBase: string;
  axios: any;
  kvStore?: any;
  signal?: AbortSignal;
}): Promise<{ streams: Stream[]; subtitles: TextTracks }> {
  const mediaIdNum = Number(tmdbId);
  if (!Number.isFinite(mediaIdNum)) return { streams: [], subtitles: [] };

  try {
    const metaPromise =
      title && year && imdbId
        ? Promise.resolve({ title, year, imdbId })
        : axios
            .get(
              `${dbBase}/${isMovie ? "movie" : "tv"}/${tmdbId}?append_to_response=external_ids`,
              {
                signal,
                timeout: 2500,
                headers: {
                  Referer: "https://www.1flow.st/",
                  Origin: "https://www.1flow.st",
                },
              }
            )
            .then((res: any) => {
              const d = res.data || {};
              const date = d.release_date || d.first_air_date || "";
              return {
                title: title || d.title || d.name || d.original_title || "",
                year: year || (date ? String(date).slice(0, 4) : ""),
                imdbId: imdbId || d.imdb_id || d.external_ids?.imdb_id || "",
              };
            })
            .catch(() => ({
              title: title || "",
              year: year || "",
              imdbId: imdbId || "",
            }));

    const seedPromise = getVidySeed(tmdbId, axios, kvStore, signal);

    const [meta, seed] = await Promise.all([metaPromise, seedPromise]);
    if (!seed) return { streams: [], subtitles: [] };

    const params = {
      title: meta.title || "",
      mediaType: isMovie ? "movie" : "tv",
      year: meta.year || "",
      episodeId: Number(episode || 1),
      seasonId: Number(season || 1),
      tmdbId: mediaIdNum,
      imdbId: meta.imdbId || "",
      seed,
    };

    const cityResults = await Promise.all(
      VIDY_CITIES.map(async (cityInfo) => {
        try {
          const res = await axios.get(`${WE_API}/${cityInfo.id}/sources`, {
            params,
            headers: VIDY_API_HEADERS,
            signal,
            timeout: 4500,
            validateStatus: () => true,
          });
          if (res.status !== 200 || typeof res.data !== "string") return null;
          const decoded = decryptVidyPayload(res.data, seed, mediaIdNum);
          return { city: cityInfo.id, tag: cityInfo.tag, decoded };
        } catch {
          return null;
        }
      })
    );

    const streams: Stream[] = [];
    const subtitles: TextTracks = [];
    const seenUrls = new Set<string>();
    const seenSubUris = new Set<string>();

    for (const item of cityResults) {
      if (!item?.decoded) continue;
      const sources = Array.isArray(item.decoded.sources)
        ? item.decoded.sources
        : [];
      for (const src of sources) {
        if (!src?.url || seenUrls.has(src.url)) continue;
        seenUrls.add(src.url);
        const tagLabel = item.tag ? ` - ${item.tag}` : "";
        const qLabel = src.quality ? ` (${src.quality})` : "";
        const isMp4 =
          src.url.includes(".mp4") ||
          src.url.includes("/mp4/") ||
          src.url.includes(".mkv");
        const isMpd = src.url.includes(".mpd");
        streams.push({
          server: `1Flex - ${cap(item.city)}${tagLabel}${qLabel}`,
          link: src.url,
          type: isMpd ? "mpd" : isMp4 ? "mp4" : "m3u8",
          quality: parseQuality(src.quality),
          headers: VIDY_PLAY_HEADERS,
        });
      }

      if (Array.isArray(item.decoded.subtitles)) {
        for (const sub of item.decoded.subtitles) {
          const uri = sub?.url || sub?.file;
          if (!uri || seenSubUris.has(uri) || uri.includes("api.playhq.net/sub")) {
            continue;
          }
          seenSubUris.add(uri);
          const isSrt = /\.srt(\?|$)/i.test(uri);
          subtitles.push({
            title: sub.lang || sub.label || "Unknown",
            language: sub.lang || sub.label || "en",
            type: isSrt ? "application/x-subrip" : "text/vtt",
            uri,
          });
        }
      }
    }

    return { streams, subtitles };
  } catch {
    return { streams: [], subtitles: [] };
  }
}
