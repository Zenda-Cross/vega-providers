import { DownloadOption, Stream } from "./types";

export interface HlsParsedVariant {
  quality: string;
  url: string;
  bandwidth: number;
  audioGroup?: string;
}

interface HlsAudioTrack {
  name: string;
  language?: string;
  uri?: string;
  isDefault: boolean;
  isAutoSelect: boolean;
  order: number;
}

const HTTP_URL_RE = /^https?:\/\/[^\s/]+(?:[/?#]|$)/i;

const GENERIC_AUDIO_NAME_RE = /^(?:stream|audio|track)[_\s-]*\d+$/i;

const LANGUAGE_NAMES: Record<string, string> = {
  hi: "Hindi",
  hin: "Hindi",
  ta: "Tamil",
  tam: "Tamil",
  te: "Telugu",
  tel: "Telugu",
  ml: "Malayalam",
  mal: "Malayalam",
  kn: "Kannada",
  kan: "Kannada",
  bn: "Bengali",
  ben: "Bengali",
  mr: "Marathi",
  mar: "Marathi",
  pa: "Punjabi",
  pan: "Punjabi",
  gu: "Gujarati",
  guj: "Gujarati",
  en: "English",
  eng: "English",
  ja: "Japanese",
  jpn: "Japanese",
  ko: "Korean",
  kor: "Korean",
  zh: "Chinese",
  zho: "Chinese",
  es: "Spanish",
  spa: "Spanish",
  fr: "French",
  fra: "French",
  de: "German",
  deu: "German",
  it: "Italian",
  ita: "Italian",
  pt: "Portuguese",
  por: "Portuguese",
  ru: "Russian",
  rus: "Russian",
  ar: "Arabic",
  ara: "Arabic",
  tr: "Turkish",
  tur: "Turkish",
  id: "Indonesian",
  ind: "Indonesian",
  th: "Thai",
  tha: "Thai",
  vi: "Vietnamese",
  vie: "Vietnamese",
};

const formatAudioName = (name?: string, language?: string): string => {
  if (name && !GENERIC_AUDIO_NAME_RE.test(name)) {
    return name;
  }
  if (language) {
    const key = language.toLowerCase().split(/[-_]/)[0];
    return LANGUAGE_NAMES[key] || language.toUpperCase();
  }
  return name || "Audio";
};

const hlsAttribute = (line: string, name: string): string | undefined => {
  const match = line.match(
    new RegExp(`(?:[:,]|^)\\s*${name}=("([^"]*)"|[^,]*)`),
  );
  const raw = match ? (match[2] ?? match[1]) : undefined;
  const trimmed = raw?.trim();
  return trimmed ? trimmed : undefined;
};

const resolvePlaylistUrl = (target: string, baseUrl: string): string => {
  try {
    return new URL(target, baseUrl).href;
  } catch {
    return /^https?:\/\//i.test(target)
      ? target
      : baseUrl.substring(0, baseUrl.lastIndexOf("/") + 1) + target;
  }
};

const isSupportedKeyLine = (line: string): boolean => {
  const method = (hlsAttribute(line, "METHOD") || "").toUpperCase();
  if (method && method !== "NONE" && method !== "AES-128") {
    return false;
  }
  const keyFormat = (hlsAttribute(line, "KEYFORMAT") || "identity").toLowerCase();
  return keyFormat === "identity";
};

const heightFromQuality = (quality: string): number => {
  const m = quality.match(/(\d+)/);
  return m ? parseInt(m[1], 10) : 0;
};

const makeSlug = (value: string): string =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "option";

export function parseHlsDownloadOptions(
  content: string,
  manifestUrl: string,
): { downloadOptions: DownloadOption[]; variants: HlsParsedVariant[] } {
  if (!content || typeof content !== "string" || !HTTP_URL_RE.test(manifestUrl)) {
    return { downloadOptions: [], variants: [] };
  }

  const lines = content.split(/\r?\n/).map((line) => line.trim());
  const hasStreamInf = lines.some((line) => line.startsWith("#EXT-X-STREAM-INF:"));
  if (!hasStreamInf) {
    return { downloadOptions: [], variants: [] };
  }

  for (const line of lines) {
    if (
      (line.startsWith("#EXT-X-SESSION-KEY:") || line.startsWith("#EXT-X-KEY:")) &&
      !isSupportedKeyLine(line)
    ) {
      return { downloadOptions: [], variants: [] };
    }
  }

  const audioByGroup = new Map<string, HlsAudioTrack[]>();
  let audioOrder = 0;

  for (const line of lines) {
    if (!line.startsWith("#EXT-X-MEDIA:")) continue;
    if ((hlsAttribute(line, "TYPE") || "").toUpperCase() !== "AUDIO") continue;
    const groupId = hlsAttribute(line, "GROUP-ID");
    if (!groupId) continue;

    const rawUri = hlsAttribute(line, "URI");
    const language = hlsAttribute(line, "LANGUAGE");
    const name = formatAudioName(hlsAttribute(line, "NAME"), language);
    const uri = rawUri ? resolvePlaylistUrl(rawUri, manifestUrl) : undefined;
    if (uri && !HTTP_URL_RE.test(uri)) continue;

    const list = audioByGroup.get(groupId) || [];
    list.push({
      name,
      language,
      uri,
      isDefault: (hlsAttribute(line, "DEFAULT") || "").toUpperCase() === "YES",
      isAutoSelect:
        (hlsAttribute(line, "AUTOSELECT") || "").toUpperCase() === "YES",
      order: audioOrder++,
    });
    audioByGroup.set(groupId, list);
  }

  for (const list of audioByGroup.values()) {
    list.sort((a, b) => {
      if (a.isDefault !== b.isDefault) return a.isDefault ? -1 : 1;
      if (a.isAutoSelect !== b.isAutoSelect) return a.isAutoSelect ? -1 : 1;
      return a.order - b.order;
    });
  }

  const variants: HlsParsedVariant[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line.startsWith("#EXT-X-STREAM-INF:")) continue;
    const resMatch = line.match(/RESOLUTION=\d+x(\d+)/i);
    const bwMatch = line.match(/(?:^|[:,])\s*BANDWIDTH=(\d+)/i);
    const bandwidth = bwMatch ? parseInt(bwMatch[1], 10) : 0;
    const attrName = hlsAttribute(line, "NAME");
    const quality = resMatch
      ? `${resMatch[1]}p`
      : attrName && /^\d{3,4}p?$/i.test(attrName)
        ? attrName.toLowerCase().endsWith("p")
          ? attrName.toLowerCase()
          : `${attrName}p`
        : "Auto";
    const audioGroup = hlsAttribute(line, "AUDIO");

    let nextUrl = "";
    for (let j = i + 1; j < lines.length; j++) {
      if (lines[j] && !lines[j].startsWith("#")) {
        nextUrl = lines[j];
        break;
      }
    }
    if (!nextUrl) continue;
    const resolved = resolvePlaylistUrl(nextUrl, manifestUrl);
    if (!HTTP_URL_RE.test(resolved)) continue;

    variants.push({ quality, url: resolved, bandwidth, audioGroup });
  }

  variants.sort((a, b) => {
    const hDiff = heightFromQuality(b.quality) - heightFromQuality(a.quality);
    if (hDiff !== 0) return hDiff;
    return b.bandwidth - a.bandwidth;
  });

  const downloadOptions: DownloadOption[] = [];
  const usedIds = new Set<string>();
  const seenPairs = new Set<string>();

  const makeId = (base: string): string => {
    const slug = makeSlug(base);
    let candidate = slug;
    let suffix = 2;
    while (usedIds.has(candidate)) {
      candidate = `${slug}-${suffix++}`;
    }
    usedIds.add(candidate);
    return candidate;
  };

  for (const variant of variants) {
    const audioTracks = variant.audioGroup
      ? audioByGroup.get(variant.audioGroup) || []
      : [];

    if (audioTracks.length > 0) {
      for (const track of audioTracks) {
        const pairKey = `${variant.quality.toLowerCase()}|${track.name.toLowerCase()}`;
        if (seenPairs.has(pairKey)) continue;
        seenPairs.add(pairKey);

        downloadOptions.push({
          id: makeId(`${variant.quality}-${track.language || track.name}`),
          quality: variant.quality,
          audio: track.name,
          link: variant.url,
          type: "m3u8",
          ...(track.uri ? { audioLink: track.uri } : {}),
        });
      }
    } else {
      const pairKey = `${variant.quality.toLowerCase()}|`;
      if (seenPairs.has(pairKey)) continue;
      seenPairs.add(pairKey);

      downloadOptions.push({
        id: makeId(variant.quality),
        quality: variant.quality,
        link: variant.url,
        type: "m3u8",
      });
    }
  }

  return { downloadOptions, variants };
}

export async function attachHlsDownloadOptions(
  streams: Stream[],
  axios: any,
  signal?: AbortSignal,
  options?: {
    concurrency?: number;
    timeoutMs?: number;
    preloaded?: Map<string, string>;
  },
): Promise<Stream[]> {
  if (!Array.isArray(streams) || streams.length === 0 || !axios?.get) {
    return streams;
  }

  const concurrency = Math.max(1, options?.concurrency ?? 4);
  const timeoutMs = options?.timeoutMs ?? 4500;
  const preloaded = options?.preloaded;
  const cache = new Map<string, Promise<string>>();

  const eligible = streams.filter(
    (s) =>
      s &&
      s.type === "m3u8" &&
      !s.drm &&
      !s.downloadOptions?.length &&
      HTTP_URL_RE.test(s.link),
  );
  if (eligible.length === 0) return streams;

  const fetchManifest = (stream: Stream): Promise<string> => {
    if (preloaded?.has(stream.link)) {
      return Promise.resolve(preloaded.get(stream.link) || "");
    }
    const headerKey = stream.headers ? JSON.stringify(stream.headers) : "";
    const cacheKey = `${stream.link}|${headerKey}`;
    const existing = cache.get(cacheKey);
    if (existing) return existing;

    const promise = (async () => {
      if (signal?.aborted) return "";
      try {
        const res = await axios.get(stream.link, {
          headers: stream.headers,
          signal,
          timeout: timeoutMs,
          responseType: "text",
          validateStatus: (status: number) => status >= 200 && status < 300,
        });
        return typeof res?.data === "string" ? res.data : "";
      } catch {
        return "";
      }
    })();

    cache.set(cacheKey, promise);
    return promise;
  };

  let cursor = 0;
  const worker = async () => {
    while (cursor < eligible.length && !signal?.aborted) {
      const stream = eligible[cursor++];
      const text = await fetchManifest(stream);
      if (!text) continue;
      const { downloadOptions } = parseHlsDownloadOptions(text, stream.link);
      if (downloadOptions.length > 1) {
        stream.downloadOptions = downloadOptions;
      }
    }
  };

  const workers: Promise<void>[] = [];
  for (let i = 0; i < Math.min(concurrency, eligible.length); i++) {
    workers.push(worker());
  }
  await Promise.all(workers);

  return streams;
}
