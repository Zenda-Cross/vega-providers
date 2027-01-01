import { Stream } from "../../providers/types";
import { NuvioStream, NuvioSubtitle } from "./types";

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

export function toNuvioStream(
  stream: Stream,
  providerName: string,
  sourceLabel?: string,
): NuvioStream | null {
  if (!stream?.link || !/^https?:\/\//i.test(stream.link)) return null;
  if (stream.drm) return null;

  const quality = formatQuality(stream.quality, `${stream.server || ""} ${sourceLabel || ""}`);
  const titleParts = [
    stream.server || providerName,
    quality,
    stream.tag || undefined,
    ...(Array.isArray(stream.tags) ? stream.tags : []),
  ].filter(Boolean);

  const uniqueTitleParts = [...new Set(titleParts)];
  const headers = cleanHeaders(stream.headers);
  const subtitles = mapSubtitles(stream.subtitles);

  return {
    name: providerName,
    title: uniqueTitleParts.join(" • ") || providerName,
    url: stream.link,
    ...(quality ? { quality } : {}),
    ...(stream.type ? { format: stream.type } : {}),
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
