import { ProviderContext } from "../types";

/**
 * The bridge is per-user: users run the CNCVerse Bridge app (or a self-hosted
 * server) and paste its addon URL. There is deliberately no shared default.
 */
export const SETUP_FILTER = "other|__setup__";
/** Tapping this entry opens the CNCVerse page so the user can copy their addon link. */
export const SETUP_HELP_FILTER = "other|__setup_help__";

export const HELP_URL = "https://cncverse.dpdns.org/";

export const SETUP_HINT =
  "CNCVerse: set your bridge manifest URL in Provider Manager > CNCVerse > settings " +
  "(CNCVerse Bridge app > Server tab, the URL ends in /manifest.json) and make sure the bridge is running.";

/**
 * Runs inside the CNCVerse page. The site builds the profile manifest URL in
 * `currentManifestUrl` and its install button points at the `stremio://` form;
 * this rewrites that button to hand the https URL back to Vega instead, so the
 * user never has to copy and paste it.
 */
const SETUP_SCRIPT = `(function () {
  if (window.__vegaCncSetup) return;
  window.__vegaCncSetup = true;

  function send(url) {
    if (!url || !window.ReactNativeWebView) return;
    try {
      window.ReactNativeWebView.postMessage(JSON.stringify({
        __waf: true,
        data: JSON.stringify({ cncverseManifest: url })
      }));
    } catch (e) {}
  }

  function manifestUrl() {
    var url = "";
    try { url = window.currentManifestUrl || ""; } catch (e) {}
    if (!url) {
      var btn = document.getElementById("install-btn");
      if (btn && btn.href) url = String(btn.href);
    }
    if (!url) {
      var pid = "";
      try { pid = window.pid || ""; } catch (e) {}
      if (pid) url = location.protocol + "//" + location.host + "/u/" + encodeURIComponent(pid) + "/manifest.json";
    }
    url = String(url || "").replace(/^stremio:\\/\\//i, "https://");
    if (!url || /\\s/.test(url) || url.indexOf("<") !== -1) return "";
    if (!/\\/manifest\\.json$/i.test(url)) return "";
    return url;
  }

  var sent = false;
  function saveAndSend() {
    var url = manifestUrl();
    if (!url) return;
    if (typeof window.markProfileUsed === "function") {
      try { window.markProfileUsed(); } catch (e) {}
    }
    function go() {
      if (sent) return;
      sent = true;
      send(url);
    }
    // The site's own button saves the Dev's Choice selection before handing the
    // link out; do the same, but never wait forever on that request.
    if (typeof window.withSavedSelection === "function") {
      try { window.withSavedSelection(go); } catch (e) { go(); }
      setTimeout(go, 4000);
    } else {
      go();
    }
  }

  // The welcome sheet opens on first visit and covers the install button.
  // Dismiss it as a guest (same as its own close button) so the button is
  // reachable; never touch a sign-in sheet the user opened themselves.
  function dismissWelcome() {
    try {
      if (window.authMode !== "welcome") return;
      var modal = document.getElementById("auth-modal");
      if (!modal || !modal.classList.contains("open")) return;
      if (typeof window.continueAsGuest === "function") window.continueAsGuest();
      else if (typeof window.closeAuthModal === "function") window.closeAuthModal(true);
    } catch (e) {}
  }

  // Bring "Save to Vega" into view once the sheet is out of the way.
  var revealed = false;
  function reveal() {
    if (revealed) return;
    var btn = document.getElementById("install-btn");
    if (!btn) return;
    try {
      var modal = document.getElementById("auth-modal");
      if (modal && modal.classList.contains("open")) return;
      var vh = window.innerHeight || 0;
      var rect = btn.getBoundingClientRect();
      if (vh && rect.top >= 0 && rect.bottom <= vh) {
        revealed = true;
        return;
      }
      btn.scrollIntoView({ block: "center", behavior: "smooth" });
      revealed = true;
    } catch (e) {}
  }

  function patch() {
    dismissWelcome();
    var btn = document.getElementById("install-btn");
    if (btn) {
      if (btn.getAttribute("data-vega-save") !== "1") {
        btn.setAttribute("data-vega-save", "1");
        btn.onclick = function (ev) {
          if (ev && ev.preventDefault) ev.preventDefault();
          if (ev && ev.stopPropagation) ev.stopPropagation();
          saveAndSend();
          return false;
        };
      }
      var label = document.getElementById("install-btn-text");
      if (label && label.textContent !== "Save to Vega") label.textContent = "Save to Vega";
    }
    // Profile cards on the hub use this helper; make them save too.
    if (typeof window.installProfileStremio === "function" && !window.installProfileStremio.__vegaSave) {
      window.installProfileStremio = function (profileId) {
        if (typeof window.markProfileUsed === "function") {
          try { window.markProfileUsed(profileId); } catch (e) {}
        }
        send(location.protocol + "//" + location.host + "/u/" + encodeURIComponent(profileId) + "/manifest.json");
      };
      window.installProfileStremio.__vegaSave = true;
    }
    reveal();
  }

  patch();
  setInterval(patch, 500);
})(); true;`;

/** Pulls the manifest URL out of whatever shape openWebView returns. */
function readSetupUrl(result: any): string {
  let payload: any = result?.data;
  for (let depth = 0; depth < 5; depth++) {
    if (typeof payload === "string") {
      try {
        payload = JSON.parse(payload);
      } catch {
        return "";
      }
    }
    if (!payload || typeof payload !== "object") return "";
    const candidate = payload.cncverseManifest;
    if (typeof candidate === "string") {
      const url = candidate.trim();
      return /^https?:\/\/[^\s<>]+\/manifest\.json$/i.test(url) ? url : "";
    }
    payload = payload.data;
  }
  return "";
}

/**
 * Opens the CNCVerse page and waits for the user to tap "Save to Vega" there.
 * The manifest URL is stored in settings automatically; returns "" when the
 * dialog was cancelled or the page could not be opened.
 */
export async function openSetupPage(providerContext: ProviderContext): Promise<string> {
  const openWebView = providerContext?.openWebView;
  if (typeof openWebView !== "function") return "";
  try {
    const result = await openWebView(HELP_URL, {
      title: "Configure the settings",
      description: "Click Save to Vega to add.",
      force: true,
      injectedJavaScript: SETUP_SCRIPT,
    });
    const url = readSetupUrl(result);
    if (!url) return "";
    await providerContext.kvStore?.set("cncverse_bridgeUrl", url);
    return url;
  } catch {
    // Cancelled or blocked: callers fall back to the settings hint.
    return "";
  }
}

/**
 * Accepts whatever the bridge app shows the user — a full addon URL such as
 * `http://192.168.1.5:8080/manifest.json`, a `stremio://` install link, a
 * manifest URL with a trailing slash or query — and returns the base URL the
 * rest of the provider appends paths to. Returns "" when it is not a URL.
 */
export function normalizeBridge(value: unknown): string {
  let base = String(value || "").trim();
  if (!base) return "";
  base = base.replace(/^stremio:\/\//i, "https://");
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(base)) base = `https://${base}`;
  base = base
    .split("#")[0]
    .split("?")[0]
    .replace(/\/+$/, "")
    .replace(/\/manifest\.json$/i, "")
    .replace(/\/+$/, "");
  if (/\s/.test(base)) return "";
  return /^https?:\/\/[^/]+(\/.*)?$/i.test(base) ? base : "";
}

/** The bridge base URL saved in settings, or "" until the user sets one. */
export async function getBridge(providerContext: ProviderContext): Promise<string> {
  let custom: unknown = "";
  try {
    custom = await providerContext.kvStore?.get<string>("cncverse_bridgeUrl");
  } catch {
    custom = "";
  }
  return normalizeBridge(custom);
}

/** Reads one saved setting, falling back when unset or unavailable. */
export async function readSetting<T>(providerContext: ProviderContext, key: string, fallback: T): Promise<T> {
  try {
    const value = await providerContext.kvStore?.get<T>(key);
    return value === undefined || value === null ? fallback : value;
  } catch {
    return fallback;
  }
}

/** Catalog refs the user chose to hide (empty = show every catalog). */
export async function hiddenCatalogs(providerContext: ProviderContext): Promise<string[]> {
  const value = await readSetting<string[]>(providerContext, "cncverse_hideCatalogs", []);
  return Array.isArray(value) ? value.filter(item => typeof item === "string" && item) : [];
}

/** Blank-title lookups cost one /meta request each, so they can be disabled. */
export async function lookupTitlesEnabled(providerContext: ProviderContext): Promise<boolean> {
  return (await readSetting<boolean>(providerContext, "cncverse_lookupTitles", true)) !== false;
}

export const RESOLUTIONS = ["2160", "1080", "720", "480", "360"];

/** Null means "do not filter" (the user cleared every option). */
export async function allowedResolutions(providerContext: ProviderContext): Promise<string[] | null> {
  const value = await readSetting<string[]>(providerContext, "cncverse_resolutions", RESOLUTIONS);
  if (!Array.isArray(value)) return null;
  const list = value.filter(item => typeof item === "string" && item);
  return list.length ? list : null;
}

/**
 * Vega passes a single opaque string between posts -> meta -> stream, so the
 * Stremio media type is carried alongside the addon id: `other|cnc:...`.
 */
export function makeRef(type: string, id: string): string {
  return `${type}|${id}`;
}

export function parseRef(link: string): { type: string; id: string } {
  const value = String(link || "").trim();
  const index = value.indexOf("|");
  if (index === -1) return { type: "other", id: value };
  return { type: value.slice(0, index), id: value.slice(index + 1) };
}

function decodeUtf8(bytes: Uint8Array): string {
  let out = "";
  let i = 0;
  while (i < bytes.length) {
    const b = bytes[i++];
    let cp = b;
    if (b >= 0xf0 && i + 2 < bytes.length) {
      cp = ((b & 0x07) << 18) | ((bytes[i++] & 0x3f) << 12) | ((bytes[i++] & 0x3f) << 6) | (bytes[i++] & 0x3f);
    } else if (b >= 0xe0 && i + 1 < bytes.length) {
      cp = ((b & 0x0f) << 12) | ((bytes[i++] & 0x3f) << 6) | (bytes[i++] & 0x3f);
    } else if (b >= 0xc0 && i < bytes.length) {
      cp = ((b & 0x1f) << 6) | (bytes[i++] & 0x3f);
    }
    if (cp > 0xffff) {
      cp -= 0x10000;
      out += String.fromCharCode(0xd800 + (cp >> 10), 0xdc00 + (cp & 0x3ff));
    } else {
      out += String.fromCharCode(cp);
    }
  }
  return out;
}

function toObject(data: unknown): any {
  if (typeof data === "string") return JSON.parse(data);
  if (data && typeof data === "object") {
    if (ArrayBuffer.isView(data)) {
      const view = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
      return JSON.parse(decodeUtf8(view));
    }
    if (typeof ArrayBuffer !== "undefined" && data instanceof ArrayBuffer) {
      return JSON.parse(decodeUtf8(new Uint8Array(data)));
    }
    return data;
  }
  throw new Error("CNCVerse: unexpected response body");
}

/** GET a bridge JSON endpoint with a hard timeout. */
export async function getJson(
  providerContext: ProviderContext,
  path: string,
  signal?: AbortSignal,
  timeout = 60000,
): Promise<any> {
  const base = await getBridge(providerContext);
  if (!base) throw new Error(SETUP_HINT);
  try {
    const response = await providerContext.axios.get(base + path, {
      headers: { ...providerContext.commonHeaders, Accept: "application/json" },
      signal,
      timeout,
    });
    return toObject(response?.data);
  } catch (error: any) {
    if (error?.name === "CanceledError" || error?.name === "AbortError" || error?.code === "ERR_CANCELED") {
      throw error;
    }
    // A pasted manifest URL that is wrong or offline should say so.
    throw new Error(`CNCVerse: cannot reach ${base} (${error?.message || "request failed"})`);
  }
}

/** Runs `fn` over `items` with at most `limit` in flight; failures become null. */
export async function mapLimit<T, R>(
  items: T[],
  limit: number,
  fn: (item: T, index: number) => Promise<R>,
): Promise<(R | null)[]> {
  const results: (R | null)[] = new Array(items.length).fill(null);
  let next = 0;
  const workers = new Array(Math.min(limit, items.length)).fill(0).map(async () => {
    while (next < items.length) {
      const index = next++;
      try {
        results[index] = await fn(items[index], index);
      } catch {
        results[index] = null;
      }
    }
  });
  await Promise.all(workers);
  return results;
}

/** Strips emoji/unicode decorations CloudStream plugins put in stream names. */
export function cleanLabel(value: string): string {
  return String(value || "")
    .replace(/[^\x20-\x7E]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** True for "", "⠀" (braille blank) and other invisible placeholders. */
export function isBlankTitle(value: unknown): boolean {
  const text = String(value || "");
  return !text.replace(/[\s\u200b-\u200f\u2800-\u28ff\ufe0f]/g, "").length;
}

export function parseQuality(name?: string, filename?: string): string | undefined {
  const haystack = `${name || ""} ${filename || ""}`;
  if (/\b(2160p|4k|uhd)\b/i.test(haystack)) return "2160";
  if (/\b1080p\b/i.test(haystack)) return "1080";
  if (/\b720p\b/i.test(haystack)) return "720";
  if (/\b480p\b/i.test(haystack)) return "480";
  if (/\b360p\b/i.test(haystack)) return "360";
  return undefined;
}

export function detectStreamType(url: string, filename?: string): string {
  const path = String(url || "").split("?")[0].toLowerCase();
  const file = String(filename || "").toLowerCase();
  if (path.endsWith(".m3u8") || file.includes(".m3u8")) return "m3u8";
  if (path.endsWith(".mpd")) return "mpd";
  if (path.endsWith(".mkv") || file.endsWith(".mkv")) return "mkv";
  if (path.endsWith(".mp4") || file.endsWith(".mp4")) return "mp4";
  return "mp4";
}

/** Turns "🎬FourKHDHub ❄️ 4K • CNCVerse Bridge" into "FourKHDHub". */
export function serverName(name?: string): string {
  const head = cleanLabel(String(name || "").split("•")[0]);
  const quality = head.match(/\b(2160p|4k|uhd|1080p|720p|480p|360p|auto)\b/i);
  const server = (quality && quality.index ? head.slice(0, quality.index) : head).trim();
  return server || "CNCVerse";
}

export interface StreamHints {
  filename?: string;
  videoSize?: number;
  headers?: Record<string, string>;
}

/**
 * `behaviorHints` arrives either as a JSON object or as a Kotlin/Java
 * `toString()` of a map (`{'filename': 'x', 'videoSize': 123}`), so both
 * shapes are read here.
 */
export function readHints(raw: unknown): StreamHints {
  const hints: StreamHints = {};
  if (!raw) return hints;
  if (typeof raw === "object") {
    const obj = raw as any;
    if (typeof obj.filename === "string") hints.filename = obj.filename;
    if (typeof obj.videoSize === "number") hints.videoSize = obj.videoSize;
    const request = obj.proxyHeaders?.request;
    const headers = request?.headers && typeof request.headers === "object" ? request.headers : request;
    if (headers && typeof headers === "object") {
      const out: Record<string, string> = {};
      for (const key of Object.keys(headers)) {
        const value = headers[key];
        if (typeof value === "string" && key && !/[\r\n]/.test(key + value)) out[key] = value;
      }
      if (Object.keys(out).length) hints.headers = out;
    }
    return hints;
  }
  const text = String(raw);
  const filename = text.match(/'filename'\s*:\s*'((?:[^'\\]|\\.)*)'/);
  if (filename) hints.filename = filename[1].replace(/\\'/g, "'");
  const size = text.match(/'videoSize'\s*:\s*(\d+)/);
  if (size) hints.videoSize = Number(size[1]);
  const start = text.indexOf("proxyHeaders");
  if (start !== -1) {
    const out: Record<string, string> = {};
    const pairs = /'([^']+)'\s*:\s*'((?:[^'\\]|\\.)*)'/g;
    pairs.lastIndex = start;
    let match: RegExpExecArray | null;
    while ((match = pairs.exec(text))) {
      const key = match[1];
      const value = match[2].replace(/\\'/g, "'");
      if (/^(request|response|headers|proxyHeaders)$/i.test(key)) continue;
      if (!key || /[\r\n]/.test(key + value)) continue;
      out[key] = value;
    }
    if (Object.keys(out).length) hints.headers = out;
  }
  return hints;
}

/** Reads a list that may be an array, a JSON array string or a Kotlin list string. */
export function readList(raw: unknown): string[] {
  if (!raw) return [];
  if (Array.isArray(raw)) {
    return raw.map(item => (typeof item === "string" ? item : item?.name || "")).filter(Boolean);
  }
  const text = String(raw);
  if (text.trim().startsWith("[")) {
    try {
      const parsed = JSON.parse(text);
      if (Array.isArray(parsed)) {
        return parsed.map(item => (typeof item === "string" ? item : item?.name || "")).filter(Boolean);
      }
    } catch {
      // Kotlin toString() below
    }
  }
  const out: string[] = [];
  const quoted = /'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)"/g;
  let match: RegExpExecArray | null;
  while ((match = quoted.exec(text))) {
    const value = (match[1] ?? match[2] ?? "").replace(/\\(['"\\])/g, "$1");
    if (value) out.push(value);
  }
  return out;
}

/** Cast names from `cast` (the full list) or `app_extras.cast`. */
export function readCast(meta: any): string[] {
  const names: string[] = readList(meta?.cast);
  if (!names.length) {
    const extras = meta?.app_extras;
    if (extras && typeof extras === "object") {
      for (const item of Array.isArray(extras.cast) ? extras.cast : []) {
        const name = typeof item === "string" ? item : item?.name;
        if (name) names.push(String(name));
      }
    } else if (typeof extras === "string") {
      const namePattern = /'name'\s*:\s*'((?:[^'\\]|\\.)*)'/g;
      let match: RegExpExecArray | null;
      while ((match = namePattern.exec(extras))) names.push(match[1].replace(/\\'/g, "'"));
    }
  }
  const unique: string[] = [];
  for (const name of names) {
    const clean = name.trim();
    if (clean && unique.indexOf(clean) === -1) unique.push(clean);
  }
  return unique.slice(0, 20);
}

/** Pulls an IMDb id out of metahub/logo/thumbnail URLs. */
export function findImdbId(meta: any, videos: any[]): string {
  const parts: string[] = [];
  for (const key of ["logo", "poster", "background", "id"]) if (typeof meta?.[key] === "string") parts.push(meta[key]);
  for (const video of videos) if (typeof video?.thumbnail === "string") parts.push(video.thumbnail);
  const match = parts.join(" ").match(/tt\d{7,10}/);
  return match ? match[0] : "";
}

export interface TitleEntry {
  n: string;
  p: string;
  t: number;
}

const TITLES_KEY = "cncverse_titles";
const TITLES_MAX = 800;

export async function readTitles(providerContext: ProviderContext): Promise<Record<string, TitleEntry>> {
  try {
    const stored = await providerContext.kvStore?.get<Record<string, TitleEntry>>(TITLES_KEY);
    return stored && typeof stored === "object" ? stored : {};
  } catch {
    return {};
  }
}

export async function rememberTitles(
  providerContext: ProviderContext,
  entries: { id: string; title: string; poster?: string }[],
): Promise<void> {
  const fresh = entries.filter(entry => entry.id && entry.title);
  if (!fresh.length) return;
  try {
    const map = await readTitles(providerContext);
    const now = Date.now();
    let changed = false;
    for (const entry of fresh) {
      const old = map[entry.id];
      if (old && old.n === entry.title && (!entry.poster || old.p === entry.poster)) continue;
      map[entry.id] = { n: entry.title, p: entry.poster || old?.p || "", t: now };
      changed = true;
    }
    if (!changed) return;
    const ids = Object.keys(map);
    if (ids.length > TITLES_MAX) {
      ids.sort((a, b) => (map[b]?.t || 0) - (map[a]?.t || 0));
      for (const id of ids.slice(TITLES_MAX)) delete map[id];
    }
    await providerContext.kvStore?.set(TITLES_KEY, map);
  } catch {
    // A cache miss only costs a title lookup later.
  }
}

export async function titleFor(providerContext: ProviderContext, id: string): Promise<TitleEntry | undefined> {
  const map = await readTitles(providerContext);
  return map[id];
}

export interface BridgeCatalog {
  type: string;
  id: string;
  name: string;
}

const MANIFEST_KEY = "cncverse_manifest";
const MANIFEST_TTL = 3 * 60 * 60 * 1000;

/**
 * Catalog list from the addon manifest, cached in kvStore. Throws when the
 * manifest cannot be read, so callers can tell "bridge down" from "no catalogs".
 */
export async function bridgeCatalogs(
  providerContext: ProviderContext,
  signal?: AbortSignal,
  timeout = 30000,
): Promise<BridgeCatalog[]> {
  try {
    const cached = await providerContext.kvStore?.get<{ t: number; list: BridgeCatalog[] }>(MANIFEST_KEY);
    if (cached?.list?.length && Date.now() - (cached.t || 0) < MANIFEST_TTL) return cached.list;
  } catch {
    // fall through to the network
  }
  const manifest = await getJson(providerContext, "/manifest.json", signal, timeout);
  const list: BridgeCatalog[] = (Array.isArray(manifest?.catalogs) ? manifest.catalogs : [])
    .filter((item: any) => item && typeof item.id === "string" && typeof item.type === "string")
    .map((item: any) => ({ type: item.type, id: item.id, name: String(item.name || item.id) }));
  if (!list.length) throw new Error("CNCVerse: the bridge answered but exposes no catalogs");
  try {
    await providerContext.kvStore?.set(MANIFEST_KEY, { t: Date.now(), list });
  } catch {
    // cache is optional
  }
  return list;
}

/** "VegaMovies (other)" -> "VegaMovies". */
export function catalogTitle(name: string): string {
  return String(name || "").replace(/\s*\((other|tv|movie|series)\)\s*$/i, "").trim();
}
