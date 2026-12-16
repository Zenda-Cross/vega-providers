import { ProviderContext, Stream, StreamDrm } from "../types";
import { ParsedSource } from "./m3u";
import {
  decodeLinkRef,
  resolveClearKeyDrm,
  resolveSourceVariants,
} from "./sources";

function detectType(variant: ParsedSource, drm?: StreamDrm): string {
  if (variant.manifestType === "mpd" || /\.mpd(?:[?/#]|$)/i.test(variant.url)) return "mpd";
  if (variant.manifestType === "hls" || /\.m3u8(?:[?/#]|$)/i.test(variant.url)) return "m3u8";
  if (variant.manifestType === "mp4" || /\.mp4(?:[?/#]|$)/i.test(variant.url)) return "mp4";
  return drm ? "mpd" : "m3u8";
}

function rankStream(stream: Stream, isDownload: boolean): number {
  const secure = /^https:/i.test(stream.link) ? 0 : 2;
  if (isDownload) {
    const file = stream.type === "mp4" || stream.type === "mkv" ? 0 : 1;
    return file * 10 + secure;
  }
  const kind = stream.type === "m3u8" ? 0 : stream.type === "mpd" ? 1 : 2;
  return kind * 10 + secure;
}

export async function getStream({
  link,
  providerContext,
  signal,
  isDownload,
}: {
  link: string;
  type?: string;
  signal?: AbortSignal;
  providerContext: ProviderContext;
  isDownload?: boolean;
}): Promise<Stream[]> {
  const ref = decodeLinkRef(link);
  const { sourceLabel, variants } = await resolveSourceVariants(ref, providerContext, signal);
  if (!variants.length) {
    throw new Error("Live TV: no playable source found for this channel");
  }

  const download = Boolean(isDownload);
  const streams: Stream[] = [];
  const seen = new Set<string>();
  let drmFailed = false;
  let skippedForDownload = false;

  for (const variant of variants) {
    let drm: StreamDrm | undefined;
    try {
      drm = await resolveClearKeyDrm(variant, providerContext, signal);
    } catch {
      drmFailed = true;
      continue;
    }

    if (download && drm) {
      skippedForDownload = true;
      continue;
    }

    const type = detectType(variant, drm);
    const fingerprint = JSON.stringify([
      variant.url,
      Object.entries(variant.headers || {}).sort(),
      drm || null,
    ]);
    if (seen.has(fingerprint)) continue;
    seen.add(fingerprint);

    const serverLabel = drm
      ? `${sourceLabel} • ${type.toUpperCase()} (ClearKey)`
      : `${sourceLabel} • ${type.toUpperCase()}`;

    streams.push({
      server: serverLabel,
      link: variant.url,
      type,
      tag: "LIVE",
      ...(Object.keys(variant.headers || {}).length ? { headers: variant.headers } : {}),
      ...(drm ? { drm } : {}),
    });
  }

  if (!streams.length) {
    if (download && skippedForDownload) return [];
    if (drmFailed) throw new Error("Live TV: failed to resolve DRM keys for this channel");
    throw new Error("Live TV: no playable source found for this channel");
  }

  return streams
    .map((stream, index) => ({ stream, index }))
    .sort((a, b) => rankStream(a.stream, download) - rankStream(b.stream, download) || a.index - b.index)
    .map(entry => entry.stream);
}
