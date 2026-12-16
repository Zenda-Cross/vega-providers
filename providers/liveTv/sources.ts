import { ProviderContext, StreamDrm } from "../types";
import {
  base64Decode,
  base64UrlEncode,
  decodeResponseText,
  decryptPlaylistPayload,
  encodeUtf8,
  normalizeDrmHex,
} from "./crypto";
import {
  ParsedSource,
  parseInlineClearKeys,
  parseJwkClearKeys,
  parseM3U,
  scanLargeM3U,
} from "./m3u";

export const FALLBACK_LOGO =
  "https://cdn.jsdelivr.net/gh/Zenda-Cross/vega-providers@main/assets/liveTv.png";

const DEFAULT_UA =
  "Mozilla/5.0 (Windows NT 10.0; rv:78.0) Gecko/20100101 Firefox/78.0";

const URLS = {
  jtv: "https://sxcce.dpdns.org/jtv.m3u",
  clown: "https://sxcce.dpdns.org/playlist.m3u",
  playbox: "https://playlist-storage.pages.dev/PLAYLIST/playboxtv.m3u",
  freelivesports: "https://playlist-storage.pages.dev/PLAYLIST/freelivesports.m3u",
  dangal: "https://playlist-storage.pages.dev/PLAYLIST/DangalPlay.m3u",
  freetv: "https://playlist-storage.pages.dev/PLAYLIST/freetv.m3u",
  distro: "https://playlist-storage.pages.dev/PLAYLIST/DistroTV.m3u",
  sony: "https://raw.githubusercontent.com/doctor-8trange/zyphora/refs/heads/main/data/sony.m3u",
  fancode: "https://raw.githubusercontent.com/Jitendra-unatti/fancode/refs/heads/main/data/fancode.m3u",
  tvgarden: (cc: string) =>
    `https://raw.githubusercontent.com/famelack/famelack-data/refs/heads/main/tv/countries/${cc}.json`,
  iptvCat: (cat: string) => `https://iptv-org.github.io/iptv/categories/${cat}.m3u`,
  iptvCountry: (cc: string) => `https://iptv-org.github.io/iptv/countries/${cc}.m3u`,
  plutoBoot:
    "https://boot.pluto.tv/v4/start?appName=web&appVersion=9.22.0&deviceVersion=142.0.0&deviceModel=web&deviceMake=firefox&clientID=11111111-4444-4111-8111-111111111111&clientModelNumber=1.0.0",
};

export interface ChannelLinkRef {
  src: string;
  id: string;
  t: string;
  g: string;
  i: string;
  u?: string;
  urls?: string[];
  h?: Record<string, string>;
  mt?: "hls" | "mpd" | "mp4";
  lt?: string;
  lk?: string;
}

export interface ChannelEntry {
  key: string;
  title: string;
  group: string;
  logo: string;
  sourceLabel: string;
  linkRef: ChannelLinkRef;
  variants: ParsedSource[];
}

const LINK_PREFIX = "livetv://v1/";
const memCache = new Map<string, { at: number; value: unknown }>();
const CACHE_TTL_MS = 120_000;

export function encodeLinkRef(ref: ChannelLinkRef): string {
  return LINK_PREFIX + base64UrlEncode(encodeUtf8(JSON.stringify(ref)));
}

export function decodeLinkRef(link: string): ChannelLinkRef {
  if (!link.startsWith(LINK_PREFIX)) {
    throw new Error("Live TV: invalid channel link");
  }
  const json = decodeResponseText(base64Decode(link.slice(LINK_PREFIX.length)));
  const parsed = JSON.parse(json) as ChannelLinkRef;
  if (!parsed || typeof parsed.t !== "string" || typeof parsed.src !== "string") {
    throw new Error("Live TV: malformed channel link");
  }
  return parsed;
}

export function channelImage(
  image: string,
  layout: "card" | "poster" | "backdrop" = "card",
  countryFallback?: string,
): string {
  const trimmed = (image || "").trim();
  const raw =
    /^https?:\/\//i.test(trimmed)
      ? trimmed
      : countryFallback
        ? `https://flagcdn.com/w320/${countryFallback === "uk" ? "gb" : countryFallback}.png`
        : FALLBACK_LOGO;

  if (raw === FALLBACK_LOGO) return FALLBACK_LOGO;
  const size =
    layout === "poster"
      ? "&w=300&h=450&fit=contain"
      : layout === "backdrop"
        ? "&w=1280&h=720&fit=contain"
        : "&w=400&h=300&fit=contain";
  return "https://wsrv.nl/?url=" + encodeURIComponent(raw) + size + "&bg=grey&cbg=grey";
}

function normalizeTitle(title: string): string {
  return title.toLowerCase().replace(/\s+/g, " ").trim();
}

function getCached<T>(key: string): T | undefined {
  const hit = memCache.get(key);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.value as T;
  return undefined;
}

function setCached<T>(key: string, value: T): T {
  memCache.set(key, { at: Date.now(), value });
  return value;
}

async function fetchText(
  url: string,
  providerContext: ProviderContext,
  signal?: AbortSignal,
  timeout = 15000,
): Promise<string> {
  const ua = providerContext?.commonHeaders?.["User-Agent"] || DEFAULT_UA;
  const res = await providerContext.axios.get(url, {
    signal,
    timeout,
    responseType: "text",
    headers: {
      "User-Agent": ua,
      Accept: "*/*",
      "Cache-Control": "no-cache",
    },
  });
  return decodeResponseText(res.data);
}

async function fetchJson<T>(
  url: string,
  providerContext: ProviderContext,
  signal?: AbortSignal,
  headers?: Record<string, string>,
  timeout = 15000,
): Promise<T> {
  const ua = providerContext?.commonHeaders?.["User-Agent"] || DEFAULT_UA;
  const res = await providerContext.axios.get(url, {
    signal,
    timeout,
    responseType: "arraybuffer",
    headers: {
      "User-Agent": ua,
      Accept: "application/json",
      ...headers,
    },
  });
  const text = decodeResponseText(res.data);
  return (typeof res.data === "object" && !ArrayBuffer.isView(res.data) && !(res.data instanceof ArrayBuffer)
    ? res.data
    : JSON.parse(text)) as T;
}

function mergeParsedSources(
  src: string,
  sourceLabel: string,
  items: ParsedSource[],
  countryFallback?: string,
): ChannelEntry[] {
  const map = new Map<string, ChannelEntry>();
  for (const item of items) {
    const norm = normalizeTitle(item.title);
    if (!norm) continue;
    const key = `${src}:${norm}`;
    const existing = map.get(key);
    if (existing) {
      existing.variants.push(item);
      if (!existing.logo && item.logo) {
        existing.logo = item.logo;
        existing.linkRef.i = item.logo;
      }
      continue;
    }
    const logo = item.logo || (countryFallback
      ? `https://flagcdn.com/w320/${countryFallback === "uk" ? "gb" : countryFallback}.png`
      : "");
    const linkRef: ChannelLinkRef = {
      src,
      id: item.id,
      t: item.title,
      g: item.group,
      i: logo,
      u: item.url,
      ...(Object.keys(item.headers).length ? { h: item.headers } : {}),
      ...(item.manifestType ? { mt: item.manifestType } : {}),
      ...(item.licenseType ? { lt: item.licenseType } : {}),
      ...(item.licenseKey ? { lk: item.licenseKey } : {}),
    };
    map.set(key, {
      key,
      title: item.title,
      group: item.group,
      logo,
      sourceLabel,
      linkRef,
      variants: [item],
    });
  }
  return Array.from(map.values());
}

async function loadM3USource(
  src: string,
  sourceLabel: string,
  url: string,
  providerContext: ProviderContext,
  signal?: AbortSignal,
  decrypt = false,
): Promise<ChannelEntry[]> {
  const cacheKey = `m3u:${src}`;
  const cached = getCached<ChannelEntry[]>(cacheKey);
  if (cached) return cached;

  const raw = await fetchText(url, providerContext, signal, 20000);
  const text = decrypt ? decryptPlaylistPayload(raw) : raw;
  const parsed = parseM3U(text);
  return setCached(cacheKey, mergeParsedSources(src, sourceLabel, parsed));
}

interface TvGardenChannel {
  nanoid?: string;
  name?: string;
  sources?: {
    streams?: string[];
  };
  languages?: string[];
}

async function loadTvGarden(
  cc: string,
  providerContext: ProviderContext,
  signal?: AbortSignal,
): Promise<ChannelEntry[]> {
  const code = cc.toLowerCase();
  const src = `tvgarden:${code}`;
  const cacheKey = `m3u:${src}`;
  const cached = getCached<ChannelEntry[]>(cacheKey);
  if (cached) return cached;

  const list = await fetchJson<TvGardenChannel[]>(
    URLS.tvgarden(code),
    providerContext,
    signal,
  );
  if (!Array.isArray(list)) return [];
  const flag = `https://flagcdn.com/w320/${code === "uk" ? "gb" : code}.png`;
  const sourceLabel = `TVGarden (${code.toUpperCase()})`;
  const entries: ChannelEntry[] = [];

  for (const ch of list) {
    const title = (ch.name || "").trim();
    const streams = Array.isArray(ch.sources?.streams)
      ? ch.sources!.streams.filter(u => typeof u === "string" && /^https?:\/\//i.test(u))
      : [];
    if (!title || !streams.length) continue;
    const id = `${ch.nanoid || ""}:${normalizeTitle(title)}`;
    const group = `TVGarden ${code.toUpperCase()}`;
    const variants: ParsedSource[] = streams.map(u => ({
      id,
      title,
      logo: flag,
      group,
      url: u,
      headers: {},
    }));
    entries.push({
      key: `${src}:${normalizeTitle(title)}`,
      title,
      group,
      logo: flag,
      sourceLabel,
      linkRef: {
        src,
        id,
        t: title,
        g: group,
        i: flag,
        u: streams[0],
        urls: streams.slice(0, 4),
      },
      variants,
    });
  }
  return setCached(cacheKey, entries);
}

interface PlutoBoot {
  sessionToken: string;
  servers: {
    channels: string;
    stitcher: string;
    stitcherDash?: string;
  };
}

interface PlutoChannel {
  id: string;
  name: string;
  category?: string;
  images?: { url?: string }[];
  stitched?: {
    path?: string;
    type?: string;
  };
}

async function loadPluto(
  providerContext: ProviderContext,
  signal?: AbortSignal,
): Promise<ChannelEntry[]> {
  const boot = await fetchJson<PlutoBoot>(URLS.plutoBoot, providerContext, signal);
  const channelsBase = boot?.servers?.channels;
  const stitcher = boot?.servers?.stitcher;
  if (!channelsBase || !stitcher || !boot.sessionToken) return [];

  const res = await fetchJson<{ data?: PlutoChannel[] }>(
    `${channelsBase}/v2/guide/channels?sort=number:asc`,
    providerContext,
    signal,
    { Authorization: `Bearer ${boot.sessionToken}` },
  );
  const rows = Array.isArray(res?.data) ? res.data : [];
  const authHeaders = { Authorization: `Bearer ${boot.sessionToken}` };
  const entries: ChannelEntry[] = [];

  for (const ch of rows) {
    const title = (ch.name || "").trim();
    const path = ch.stitched?.path;
    if (!title || !path) continue;
    const isDash = ch.stitched?.type === "dash" || ch.stitched?.type === "mpd";
    const baseStitch = isDash && boot.servers.stitcherDash ? boot.servers.stitcherDash : stitcher;
    const url = `${baseStitch}/v2${path}`;
    const logo = ch.images?.[0]?.url || "";
    const group = (ch.category || "").trim() || "Pluto TV";
    const id = `${ch.id}:${normalizeTitle(title)}`;
    entries.push({
      key: `pluto:${normalizeTitle(title)}`,
      title,
      group,
      logo,
      sourceLabel: "Pluto TV",
      linkRef: {
        src: "pluto",
        id,
        t: title,
        g: group,
        i: logo,
        u: url,
        h: authHeaders,
        mt: isDash ? "mpd" : "hls",
      },
      variants: [
        {
          id,
          title,
          logo,
          group,
          url,
          headers: authHeaders,
          manifestType: isDash ? "mpd" : "hls",
        },
      ],
    });
  }
  return entries;
}

async function loadClown(
  region: string,
  providerContext: ProviderContext,
  signal?: AbortSignal,
  query?: string,
  limit = 400,
): Promise<ChannelEntry[]> {
  let raw = getCached<string>("raw:clown");
  if (!raw) {
    raw = await fetchText(URLS.clown, providerContext, signal, 25000);
    // Keep only in-memory (never kvStore) because the playlist is ~3.8 MB.
    setCached("raw:clown", raw);
  }
  const parsed = scanLargeM3U(raw, { region, query, limit });
  return mergeParsedSources("clown", "Clown IPTV", parsed);
}

async function loadSportsAggregate(
  providerContext: ProviderContext,
  signal?: AbortSignal,
): Promise<ChannelEntry[]> {
  const results = await Promise.allSettled([
    loadM3USource("sony", "Sony Sports", URLS.sony, providerContext, signal, false),
    loadM3USource("fancode", "FanCode", URLS.fancode, providerContext, signal, false),
    loadM3USource("freelivesports", "FreeLiveSports", URLS.freelivesports, providerContext, signal, true),
    loadM3USource("jtv", "Jio TV+", URLS.jtv, providerContext, signal, false).then(list =>
      list.filter(c => /sport|cricket|football|tennis/i.test(c.group + " " + c.title)),
    ),
    loadM3USource("iptvorg:cat:sports", "IPTV-Org Sports", URLS.iptvCat("sports"), providerContext, signal, false),
  ]);

  const out: ChannelEntry[] = [];
  for (const r of results) {
    if (r.status === "fulfilled") out.push(...r.value);
  }
  return out;
}

export async function fetchChannelsForFilter(
  filter: string,
  providerContext: ProviderContext,
  signal?: AbortSignal,
): Promise<ChannelEntry[]> {
  if (filter === "sports:all") {
    return loadSportsAggregate(providerContext, signal);
  }
  if (filter.startsWith("jtv:")) {
    const group = filter.slice(4);
    const list = await loadM3USource("jtv", "Jio TV+", URLS.jtv, providerContext, signal, false);
    return group === "all" ? list : list.filter(c => c.group === group);
  }
  if (filter === "playbox:all") {
    return loadM3USource("playbox", "PlayBox TV", URLS.playbox, providerContext, signal, true);
  }
  if (filter === "freetv:all") {
    return loadM3USource("freetv", "FreeTV India", URLS.freetv, providerContext, signal, true);
  }
  if (filter === "dangal:all") {
    return loadM3USource("dangal", "DangalPlay", URLS.dangal, providerContext, signal, true);
  }
  if (filter === "distro:all") {
    return loadM3USource("distro", "DistroTV", URLS.distro, providerContext, signal, true);
  }
  if (filter === "freelivesports:all") {
    return loadM3USource("freelivesports", "FreeLiveSports", URLS.freelivesports, providerContext, signal, true);
  }
  if (filter.startsWith("clown:")) {
    const region = filter.slice(6) || "IN";
    return loadClown(region, providerContext, signal, undefined, region === "ALL" ? 500 : 1200);
  }
  if (filter.startsWith("tvgarden:")) {
    const cc = filter.slice(9) || "in";
    return loadTvGarden(cc, providerContext, signal);
  }
  if (filter.startsWith("iptvorg:cat:")) {
    const cat = filter.slice(12);
    return loadM3USource(filter, `IPTV-Org (${cat})`, URLS.iptvCat(cat), providerContext, signal, false);
  }
  if (filter.startsWith("iptvorg:country:")) {
    const cc = filter.slice(16);
    return loadM3USource(filter, `IPTV-Org (${cc.toUpperCase()})`, URLS.iptvCountry(cc), providerContext, signal, false);
  }
  if (filter === "pluto:all") {
    const rows = await loadPluto(providerContext, signal);
    if (!rows.length) {
      throw new Error("Pluto TV returned no channels in your current region.");
    }
    return rows;
  }
  return loadM3USource("jtv", "Jio TV+", URLS.jtv, providerContext, signal, false);
}

export async function searchAllSources(
  query: string,
  providerContext: ProviderContext,
  signal?: AbortSignal,
): Promise<ChannelEntry[]> {
  const needle = query.trim().toLowerCase();
  if (!needle) return [];

  const tasks: Promise<ChannelEntry[]>[] = [
    loadM3USource("sony", "Sony Sports", URLS.sony, providerContext, signal, false),
    loadM3USource("fancode", "FanCode", URLS.fancode, providerContext, signal, false),
    loadM3USource("jtv", "Jio TV+", URLS.jtv, providerContext, signal, false),
    loadM3USource("playbox", "PlayBox TV", URLS.playbox, providerContext, signal, true),
    loadM3USource("freelivesports", "FreeLiveSports", URLS.freelivesports, providerContext, signal, true),
    loadM3USource("dangal", "DangalPlay", URLS.dangal, providerContext, signal, true),
    loadM3USource("freetv", "FreeTV India", URLS.freetv, providerContext, signal, true),
    loadTvGarden("in", providerContext, signal),
    loadTvGarden("us", providerContext, signal),
    loadTvGarden("uk", providerContext, signal),
    loadM3USource("iptvorg:country:in", "IPTV-Org (IN)", URLS.iptvCountry("in"), providerContext, signal, false),
    loadM3USource("iptvorg:cat:sports", "IPTV-Org (Sports)", URLS.iptvCat("sports"), providerContext, signal, false),
    loadM3USource("iptvorg:cat:news", "IPTV-Org (News)", URLS.iptvCat("news"), providerContext, signal, false),
    loadClown("ALL", providerContext, signal, needle, 60),
  ];

  const settled = await Promise.allSettled(tasks);
  const matches: ChannelEntry[] = [];
  const seen = new Set<string>();

  for (const res of settled) {
    if (res.status !== "fulfilled") continue;
    for (const item of res.value) {
      if (!item.title.toLowerCase().includes(needle) && !item.group.toLowerCase().includes(needle)) {
        continue;
      }
      const dedupKey = `${item.sourceLabel}:${normalizeTitle(item.title)}`;
      if (seen.has(dedupKey)) continue;
      seen.add(dedupKey);
      matches.push(item);
    }
  }

  return matches.sort((a, b) => {
    const aStarts = a.title.toLowerCase().startsWith(needle) ? 0 : 1;
    const bStarts = b.title.toLowerCase().startsWith(needle) ? 0 : 1;
    return aStarts - bStarts;
  });
}

export async function resolveSourceVariants(
  ref: ChannelLinkRef,
  providerContext: ProviderContext,
  signal?: AbortSignal,
): Promise<{ sourceLabel: string; variants: ParsedSource[] }> {
  const fallbackVariant: ParsedSource[] = ref.u
    ? [
        {
          id: ref.id,
          title: ref.t,
          logo: ref.i,
          group: ref.g,
          url: ref.u,
          headers: ref.h || {},
          manifestType: ref.mt,
          licenseType: ref.lt,
          licenseKey: ref.lk,
        },
      ]
    : [];

  if (ref.src === "clown") {
    return { sourceLabel: "Clown IPTV", variants: fallbackVariant };
  }

  if (ref.src.startsWith("tvgarden:") && ref.urls?.length) {
    const code = ref.src.slice(9).toUpperCase();
    return {
      sourceLabel: `TVGarden (${code})`,
      variants: ref.urls.map(u => ({
        id: ref.id,
        title: ref.t,
        logo: ref.i,
        group: ref.g,
        url: u,
        headers: {},
      })),
    };
  }

  try {
    const list = await fetchChannelsForFilter(
      ref.src === "jtv"
        ? "jtv:all"
        : ref.src === "playbox" ||
            ref.src === "freetv" ||
            ref.src === "dangal" ||
            ref.src === "distro" ||
            ref.src === "freelivesports" ||
            ref.src === "pluto"
          ? `${ref.src}:all`
          : ref.src === "sony" || ref.src === "fancode"
            ? "sports:all"
            : ref.src,
      providerContext,
      signal,
    );
    const norm = normalizeTitle(ref.t);
    const match = list.find(c => c.linkRef.id === ref.id) || list.find(c => normalizeTitle(c.title) === norm);
    if (match && match.variants.length) {
      return { sourceLabel: match.sourceLabel, variants: match.variants };
    }
  } catch {
    // Fall back to the encoded stream variant below.
  }

  return { sourceLabel: ref.g || "Live TV", variants: fallbackVariant };
}

export async function resolveClearKeyDrm(
  variant: ParsedSource,
  providerContext: ProviderContext,
  signal?: AbortSignal,
): Promise<StreamDrm | undefined> {
  if (!variant.licenseType && !variant.licenseKey) return undefined;
  const kind = (variant.licenseType || "").toLowerCase();
  if (!["clearkey", "org.w3.clearkey"].includes(kind)) {
    throw new Error("Live TV: unsupported DRM type");
  }
  const rawKey = (variant.licenseKey || "").trim();
  if (!rawKey) throw new Error("Live TV: missing ClearKey configuration");

  if (/^https?:\/\//i.test(rawKey)) {
    const payload = await fetchJson<unknown>(rawKey, providerContext, signal, variant.headers, 10000);
    const jwkKeys = parseJwkClearKeys(payload);
    if (jwkKeys) return { type: "clearkey", clearKeys: jwkKeys };
    if (payload && typeof payload === "object") {
      const obj = payload as { clearKeys?: Record<string, unknown>; keyId?: unknown; key?: unknown };
      if (obj.clearKeys && typeof obj.clearKeys === "object") {
        const mapped: Record<string, string> = {};
        for (const [k, v] of Object.entries(obj.clearKeys)) {
          const nk = normalizeDrmHex(k);
          const nv = normalizeDrmHex(v);
          if (nk && nv) mapped[nk] = nv;
        }
        if (Object.keys(mapped).length) return { type: "clearkey", clearKeys: mapped };
      }
      const nk = normalizeDrmHex(obj.keyId);
      const nv = normalizeDrmHex(obj.key);
      if (nk && nv) return { type: "clearkey", clearKeys: { [nk]: nv } };
    }
    throw new Error("Live TV: invalid ClearKey license response");
  }

  const inline = parseInlineClearKeys(rawKey);
  if (!inline) throw new Error("Live TV: invalid inline ClearKey configuration");
  return { type: "clearkey", clearKeys: inline };
}
