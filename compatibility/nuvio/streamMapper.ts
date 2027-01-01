import { Stream } from "../../providers/types";
import { NuvioStream, NuvioSubtitle } from "./types";

const SIZE_REGEX = /\b(\d+(?:\.\d+)?)\s*(TB|GB|MB)\b/i;

const LANGUAGE_PATTERNS: Array<[RegExp, string]> = [
  [/\bmulti[\s.-]?audio\b|\bmulti\b/i, "Multi"],
  [/\bdual[\s.-]?audio\b|\bdual\b/i, "Dual Audio"],
  [/\bhindi\b|\bhin\b/i, "Hindi"],
  [/\benglish\b|\beng\b/i, "English"],
  [/\btamil\b|\btam\b/i, "Tamil"],
  [/\btelugu\b|\btel\b/i, "Telugu"],
  [/\bmalayalam\b|\bmal\b/i, "Malayalam"],
  [/\bkannada\b|\bkan\b/i, "Kannada"],
  [/\bbengali\b|\bbng\b/i, "Bengali"],
  [/\bmarathi\b|\bmar\b/i, "Marathi"],
  [/\bpunjabi\b|\bpan\b/i, "Punjabi"],
  [/\bjapanese\b|\bjpn\b/i, "Japanese"],
  [/\bkorean\b|\bkor\b/i, "Korean"],
  [/\bchinese\b|\bmandarin\b|\bchi\b/i, "Chinese"],
  [/\bspanish\b|\blatino\b|\bspa\b/i, "Spanish"],
  [/\bfrench\b|\bfre\b|\bfra\b/i, "French"],
  [/\bgerman\b|\bger\b|\bdeu\b/i, "German"],
  [/\bitalian\b|\bita\b/i, "Italian"],
  [/\brussian\b|\brus\b/i, "Russian"],
  [/\besub\b|\beng\s*sub\b|\bsubbed\b|\bsub\b/i, "Sub"],
  [/\bdubbed\b|\bdub\b/i, "Dub"],
];

const BADGE_TAG_PATTERNS: Array<[RegExp, string]> = [
  [/\bdolby\s*vision\b|\bdovi\b|\bdv\b/i, "DV"],
  [/\bhdr10\+/i, "HDR10+"],
  [/\bhdr10\b/i, "HDR10"],
  [/\bhdr\b/i, "HDR"],
  [/\bremux\b/i, "REMUX"],
  [/\bblu[\s.-]?ray\b|\bbdrip\b|\bbrrip\b/i, "BluRay"],
  [/\bweb[\s.-]?dl\b/i, "WEB-DL"],
  [/\bweb[\s.-]?rip\b/i, "WEBRip"],
  [/\bhd[\s.-]?rip\b/i, "HDRip"],
  [/\bhd[\s.-]?tc\b|\bhdtc\b/i, "HDTC"],
  [/\bhdc[\s.-]?am\b|\bcamrip\b|\bcam\b/i, "CAM"],
  [/\bhevc\b|\bh\.?265\b|\bx265\b/i, "HEVC"],
  [/\bx264\b|\bh\.?264\b|\bavc\b/i, "x264"],
  [/\bav1\b/i, "AV1"],
  [/\b10[\s.-]?bit\b/i, "10bit"],
  [/\bimax\b/i, "IMAX"],
  [/\buncut\b|\bextended\b|\bdirector'?s\s*cut\b/i, "Extended"],
  [/\bdolby\s*atmos\b|\batmos\b/i, "Atmos"],
  [/\btruehd\b/i, "TrueHD"],
  [/\bdts[\s.-]?hd\b/i, "DTS-HD"],
  [/\bdts\b/i, "DTS"],
  [/\bdd\s*\+|\bddp\b|\be[\s.-]?ac3\b/i, "DD+"],
  [/\bdd\b|\bac3\b/i, "AC3"],
  [/\bflac\b/i, "FLAC"],
  [/\baac\b/i, "AAC"],
  [/\b7\.1\b/, "7.1"],
  [/\b5\.1\b/, "5.1"],
  [/\b2\.0\b/, "2.0"],
  [/\b60\s*fps\b/i, "60fps"],
];

function formatQuality(raw?: string, fallbackText?: string): string | undefined {
  const source = `${raw || ""} ${fallbackText || ""}`;
  if (/\b(?:2160p|4k|uhd)\b/i.test(source)) return "2160p";
  if (/\b1440p\b/i.test(source)) return "1440p";
  if (/\b1080p\b/i.test(source)) return "1080p";
  if (/\b720p\b/i.test(source)) return "720p";
  if (/\b480p\b/i.test(source)) return "480p";
  if (/\b360p\b/i.test(source)) return "360p";
  const cleaned = String(raw || "").trim();
  if (!cleaned) return undefined;
  return /^\d{3,4}$/.test(cleaned) ? `${cleaned}p` : cleaned;
}

function extractSize(text: string): string | undefined {
  const match = text.match(SIZE_REGEX);
  if (!match) return undefined;
  return `${match[1]} ${match[2].toUpperCase()}`;
}

function extractLanguages(text: string): string | undefined {
  const found: string[] = [];
  for (const [pattern, label] of LANGUAGE_PATTERNS) {
    if (pattern.test(text) && !found.includes(label)) {
      found.push(label);
    }
  }
  if (found.length === 0) return undefined;
  return found.slice(0, 3).join(", ");
}

function extractBadgeTags(text: string): string[] {
  const found: string[] = [];
  for (const [pattern, label] of BADGE_TAG_PATTERNS) {
    if (!pattern.test(text)) continue;
    if (label === "HDR" && (found.includes("HDR10+") || found.includes("HDR10"))) continue;
    if (label === "HDR10" && found.includes("HDR10+")) continue;
    if (label === "DTS" && found.includes("DTS-HD")) continue;
    if (!found.includes(label)) found.push(label);
  }
  return found;
}

function normalizeStreamType(raw?: string, url?: string): string | undefined {
  const cleaned = String(raw || "").trim().toLowerCase();
  if (cleaned === "m3u8" || cleaned === "hls") return "m3u8";
  if (cleaned === "mpd" || cleaned === "dash") return "mpd";
  if (cleaned === "mkv" || cleaned === "mp4" || cleaned === "webm") return cleaned;
  if (url) {
    if (/\.m3u8(?:\?|$)/i.test(url)) return "m3u8";
    if (/\.mpd(?:\?|$)/i.test(url)) return "mpd";
    if (/\.mkv(?:\?|$)/i.test(url)) return "mkv";
    if (/\.mp4(?:\?|$)/i.test(url)) return "mp4";
  }
  return cleaned || undefined;
}

function mapSubtitles(subtitles?: Stream["subtitles"]): NuvioSubtitle[] | undefined {
  if (!Array.isArray(subtitles) || subtitles.length === 0) return undefined;
  const mapped: NuvioSubtitle[] = [];
  subtitles.forEach((sub, idx) => {
    if (!sub?.uri) return;
    const language = sub.language || "und";
    mapped.push({
      id: `${language}-${idx}`,
      url: sub.uri,
      lang: language,
      language,
      name: sub.title || language || `Subtitle ${idx + 1}`,
    });
  });
  return mapped.length > 0 ? mapped : undefined;
}

function cleanHeaders(headers?: unknown): Record<string, string> | undefined {
  if (!headers || typeof headers !== "object") return undefined;
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(headers as Record<string, unknown>)) {
    if (value === undefined || value === null || value === "") continue;
    out[key] = String(value);
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function dedupeStrings(values: Array<string | undefined>): string[] {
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

function extractFilenameFromUrl(url: string): string {
  try {
    const clean = url.split("?")[0].split("#")[0];
    const last = clean.slice(clean.lastIndexOf("/") + 1);
    if (!last || !/\.(?:mkv|mp4|avi|webm)$/i.test(last)) return "";
    return decodeURIComponent(last);
  } catch {
    return "";
  }
}

export function toNuvioStream(
  stream: Stream,
  providerName: string,
  sourceLabel?: string,
): NuvioStream | null {
  if (!stream?.link || !/^https?:\/\//i.test(stream.link)) return null;
  if (stream.drm) return null;

  const extraTags = Array.isArray(stream.tags) ? stream.tags.filter(Boolean) : [];
  const urlFilename = extractFilenameFromUrl(stream.link);
  const combinedText = [stream.server, stream.tag, ...extraTags, sourceLabel]
    .filter(Boolean)
    .join(" ");
  const badgeSourceText = [combinedText, urlFilename].filter(Boolean).join(" ");

  const quality = formatQuality(stream.quality, badgeSourceText);
  const size = extractSize(combinedText);
  const language = extractLanguages(badgeSourceText);
  const badgeTags = extractBadgeTags(badgeSourceText);
  const streamType = normalizeStreamType(stream.type, stream.link);

  const primaryLabel = String(stream.server || providerName).trim();
  const displayParts = dedupeStrings([
    primaryLabel,
    quality === "2160p" && !/\b(?:4k|2160p|uhd)\b/i.test(primaryLabel) ? "4K" : undefined,
    stream.tag || undefined,
    ...extraTags,
    ...badgeTags,
  ]);
  const displayName = displayParts.join(" • ") || providerName;

  const headers = cleanHeaders(stream.headers);
  const subtitles = mapSubtitles(stream.subtitles);

  return {
    name: displayName,
    title: displayName,
    url: stream.link,
    provider: providerName,
    ...(quality ? { quality } : {}),
    ...(size ? { size } : {}),
    ...(language ? { language } : {}),
    ...(streamType ? { type: streamType, format: streamType } : {}),
    ...(headers ? { headers } : {}),
    ...(subtitles ? { subtitles } : {}),
  };
}

export function deduplicateNuvioStreams(streams: NuvioStream[]): NuvioStream[] {
  const seen = new Set<string>();
  const out: NuvioStream[] = [];
  for (const stream of streams) {
    const key = stream.url.trim();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(stream);
  }
  return out;
}
