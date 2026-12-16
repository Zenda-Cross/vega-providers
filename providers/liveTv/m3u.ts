import { normalizeDrmHex } from "./crypto";

export interface ParsedSource {
  id: string;
  title: string;
  logo: string;
  group: string;
  url: string;
  headers: Record<string, string>;
  manifestType?: "hls" | "mpd" | "mp4";
  licenseType?: string;
  licenseKey?: string;
}

const HEADER_ALIASES: Record<string, string> = {
  cookie: "Cookie",
  origin: "Origin",
  referer: "Referer",
  referrer: "Referer",
  "user-agent": "User-Agent",
};

export function setHeader(headers: Record<string, string>, name: string, value: string): void {
  const trimmedName = name.trim();
  const trimmedValue = value.trim();
  if (!trimmedName || !trimmedValue || /[\r\n]/.test(trimmedName + trimmedValue)) return;
  const canonical = HEADER_ALIASES[trimmedName.toLowerCase()] || trimmedName;
  const existing = Object.keys(headers).find(k => k.toLowerCase() === canonical.toLowerCase());
  if (existing) delete headers[existing];
  headers[canonical] = trimmedValue;
}

function safeDecodeParam(value: string): string {
  try {
    return decodeURIComponent(value.replace(/\+/g, " "));
  } catch {
    return value;
  }
}

export function splitUrlAndPipeHeaders(
  rawUrl: string,
  headers: Record<string, string>,
): string {
  const pipe = rawUrl.indexOf("|");
  const url = (pipe < 0 ? rawUrl : rawUrl.slice(0, pipe)).trim();
  if (pipe >= 0) {
    const query = rawUrl.slice(pipe + 1);
    for (const pair of query.split("&")) {
      if (!pair) continue;
      const eq = pair.indexOf("=");
      if (eq <= 0) continue;
      const key = safeDecodeParam(pair.slice(0, eq));
      const val = safeDecodeParam(pair.slice(eq + 1));
      setHeader(headers, key, val);
    }
  }

  // Forward Jio __hdnea__ media token as Cookie for relative DASH segments.
  const signed = url.match(/^https?:\/\/([^/?#]+)[^?#]*\?([^#]*)/i);
  if (signed && /(?:^|\.)cdn\.jio\.com$/i.test(signed[1])) {
    for (const pair of signed[2].split("&")) {
      const eq = pair.indexOf("=");
      if (eq > 0 && pair.slice(0, eq) === "__hdnea__") {
        const token = safeDecodeParam(pair.slice(eq + 1));
        if (token) {
          const cookieKey = Object.keys(headers).find(k => k.toLowerCase() === "cookie");
          const current = cookieKey ? headers[cookieKey] : "";
          if (!/(?:^|;\s*)__hdnea__=/.test(current)) {
            setHeader(headers, "Cookie", (current ? current + "; " : "") + "__hdnea__=" + token);
          }
        }
        break;
      }
    }
  }
  return url;
}

function parseExtInf(line: string): { id: string; title: string; logo: string; group: string } | null {
  const attrs: Record<string, string> = {};
  const attrRe = /([\w-]+)="([^"]*)"/g;
  let match: RegExpExecArray | null;
  while ((match = attrRe.exec(line))) {
    attrs[match[1]] = match[2];
  }

  let quoted = false;
  let comma = -1;
  for (let i = 0; i < line.length; i++) {
    if (line[i] === '"') quoted = !quoted;
    else if (line[i] === "," && !quoted) {
      comma = i;
      break;
    }
  }
  const title = (comma >= 0 ? line.slice(comma + 1).trim() : "") || (attrs["tvg-name"] || "").trim();
  if (!title) return null;

  const group = (attrs["group-title"] || "").trim() || "Other";
  const rawId = (attrs["tvg-id"] || "").trim();
  const norm = title.toLowerCase().replace(/\s+/g, " ").trim();
  return {
    id: `${rawId}:${norm}`,
    title,
    logo: (attrs["tvg-logo"] || "").trim(),
    group,
  };
}

export function parseM3U(text: string): ParsedSource[] {
  const cleaned = text.replace(/^\uFEFF/, "");
  const out: ParsedSource[] = [];
  let current: ParsedSource | undefined;
  let pendingHeaders: Record<string, string> = {};
  let pendingManifestType: "hls" | "mpd" | "mp4" | undefined;
  let pendingLicenseType: string | undefined;
  let pendingLicenseKey: string | undefined;

  const resetPending = () => {
    pendingHeaders = {};
    pendingManifestType = undefined;
    pendingLicenseType = undefined;
    pendingLicenseKey = undefined;
  };

  let start = 0;
  while (start <= cleaned.length) {
    let end = cleaned.indexOf("\n", start);
    if (end < 0) end = cleaned.length;
    const rawLine = cleaned.slice(start, end);
    start = end + 1;

    const line = rawLine.trim();
    if (!line) continue;

    if (line.startsWith("#EXTINF:")) {
      const info = parseExtInf(line);
      if (!info) {
        current = undefined;
        resetPending();
        continue;
      }
      current = {
        ...info,
        url: "",
        headers: { ...pendingHeaders },
        ...(pendingManifestType ? { manifestType: pendingManifestType } : {}),
        ...(pendingLicenseType ? { licenseType: pendingLicenseType } : {}),
        ...(pendingLicenseKey ? { licenseKey: pendingLicenseKey } : {}),
      };
      resetPending();
    } else if (line.startsWith("#KODIPROP:")) {
      const val = line.slice(10);
      const eq = val.indexOf("=");
      if (eq > 0) {
        const prop = val.slice(0, eq).trim();
        const value = val.slice(eq + 1).trim();
        const target = current;
        if (prop === "inputstream.adaptive.manifest_type") {
          if (value === "mpd" || value === "hls" || value === "mp4") {
            if (target) target.manifestType = value;
            else pendingManifestType = value;
          }
        } else if (prop === "inputstream.adaptive.license_type") {
          if (target) target.licenseType = value;
          else pendingLicenseType = value;
        } else if (prop === "inputstream.adaptive.license_key") {
          if (target) target.licenseKey = value;
          else pendingLicenseKey = value;
        }
      }
    } else if (line.startsWith("#EXTHTTP:")) {
      try {
        const parsed = JSON.parse(line.slice(9));
        if (parsed && typeof parsed === "object") {
          const targetHeaders = current ? current.headers : pendingHeaders;
          for (const [k, v] of Object.entries(parsed)) {
            if (typeof v === "string") setHeader(targetHeaders, k, v);
          }
        }
      } catch {
        // Ignore malformed optional header directives.
      }
    } else if (line.startsWith("#EXTVLCOPT:")) {
      const val = line.slice(11);
      const eq = val.indexOf("=");
      if (eq > 0) {
        const key = val.slice(0, eq).trim();
        const content = val.slice(eq + 1).trim();
        const targetHeaders = current ? current.headers : pendingHeaders;
        if (key === "http-extra-headers") {
          for (const part of content.split(/\\r\\n|\\n/)) {
            const colon = part.indexOf(":");
            if (colon > 0) setHeader(targetHeaders, part.slice(0, colon), part.slice(colon + 1));
          }
        } else if (key === "http-user-agent" || key === "http-referrer" || key === "http-cookie") {
          setHeader(targetHeaders, key.slice(5), content);
        }
      }
    } else if (current && /^https?:\/\//i.test(line)) {
      current.url = splitUrlAndPipeHeaders(line, current.headers);
      out.push(current);
      current = undefined;
      resetPending();
    } else if (!line.startsWith("#")) {
      resetPending();
    }
  }
  return out;
}

export function extractPrefixRegion(title: string): string {
  const match = title.match(/^([A-Z0-9&+.-]{2,8})\s*[|:\-]\s*/);
  return match ? match[1] : "OTHER";
}

/**
 * Scans large playlists (e.g. Clown IPTV 28k+ channels) with minimal allocations,
 * filtering out NSFW entries and keeping only matching region/query entries.
 */
export function scanLargeM3U(
  text: string,
  options: { region?: string; query?: string; limit?: number },
): ParsedSource[] {
  const region = options.region ? options.region.toUpperCase() : "";
  const query = options.query ? options.query.trim().toLowerCase() : "";
  const limit = options.limit ?? 500;
  const out: ParsedSource[] = [];

  let pos = 0;
  while (pos < text.length && out.length < limit) {
    const extIdx = text.indexOf("#EXTINF:", pos);
    if (extIdx < 0) break;
    const nl1 = text.indexOf("\n", extIdx);
    if (nl1 < 0) break;
    const extLine = text.slice(extIdx, nl1).trim();

    let nextStart = nl1 + 1;
    let urlLine = "";
    // Scan up to 6 lines after #EXTINF for the stream URL.
    for (let step = 0; step < 6 && nextStart < text.length; step++) {
      const lineStart = nextStart;
      let nl2 = text.indexOf("\n", lineStart);
      if (nl2 < 0) nl2 = text.length;
      const candidate = text.slice(lineStart, nl2).trim();
      nextStart = nl2 + 1;
      if (!candidate) continue;
      if (candidate.startsWith("#EXTINF:")) {
        nextStart = lineStart;
        break;
      }
      if (/^https?:\/\//i.test(candidate)) {
        urlLine = candidate;
        break;
      }
    }
    pos = nextStart;
    if (!urlLine) continue;

    const comma = extLine.lastIndexOf(",");
    const title = comma >= 0 ? extLine.slice(comma + 1).trim() : "";
    if (!title) continue;

    const prefix = extractPrefixRegion(title);
    if (prefix === "XXX" || /\b(xxx|porn|adult|18\+)\b/i.test(title)) continue;
    if (region && region !== "ALL" && prefix !== region) continue;
    if (query && !title.toLowerCase().includes(query)) continue;

    const logoMatch = extLine.match(/tvg-logo="([^"]*)"/);
    const headers: Record<string, string> = {};
    const url = splitUrlAndPipeHeaders(urlLine, headers);
    out.push({
      id: `:${title.toLowerCase().replace(/\s+/g, " ").trim()}`,
      title,
      logo: logoMatch ? logoMatch[1].trim() : "",
      group: prefix === "OTHER" ? "Global" : prefix,
      url,
      headers,
    });
  }
  return out;
}

export function parseInlineClearKeys(raw: string): Record<string, string> | undefined {
  const clearKeys: Record<string, string> = {};
  for (const pair of raw.split(",")) {
    const colon = pair.indexOf(":");
    if (colon <= 0) continue;
    const kid = normalizeDrmHex(pair.slice(0, colon));
    const key = normalizeDrmHex(pair.slice(colon + 1));
    if (!kid || !key) return undefined;
    clearKeys[kid] = key;
  }
  return Object.keys(clearKeys).length ? clearKeys : undefined;
}

export function parseJwkClearKeys(payload: unknown): Record<string, string> | undefined {
  const keys = (payload as { keys?: unknown[] } | null)?.keys;
  if (!Array.isArray(keys)) return undefined;
  const clearKeys: Record<string, string> = {};
  for (const item of keys) {
    if (!item || typeof item !== "object") continue;
    const entry = item as { kid?: unknown; k?: unknown };
    const kid = normalizeDrmHex(entry.kid);
    const key = normalizeDrmHex(entry.k);
    if (kid && key) clearKeys[kid] = key;
  }
  return Object.keys(clearKeys).length ? clearKeys : undefined;
}
