import { throwProviderError } from "../providerErrors";
import { ProviderContext, Stream } from "../types";
import {
  apiMovieDetails,
  apiVideoUrl,
  parsePlayLink,
  pickDetails,
  RESOLUTIONS,
  QUALITY_NAME,
  QUALITY_NUM,
} from "./castleCore";

export async function getStream({
  link,
  type,
  signal,
  providerContext,
}: {
  link: string;
  type: string;
  signal: AbortSignal;
  providerContext: ProviderContext;
}): Promise<Stream[]> {
  try {
    const { movieId, episodeId } = parsePlayLink(link);
    if (!movieId) return [];

    const env      = await apiMovieDetails(movieId, providerContext, signal);
    const details  = pickDetails(env);
    const episodes: any[] = Array.isArray(details.episodes) ? details.episodes : [];
    if (!episodes.length) return [];

    const episode = episodeId
      ? episodes.find((item) => String(item?.id) === episodeId)
      : episodes[0];
    if (!episode?.id) throw new Error("The selected episode is unavailable.");

    const epId   = String(episode.id);
    const title  = details.title || "Castle TV";
    const tracks: any[] = Array.isArray(episode.tracks) ? episode.tracks : [];
    const perLang = tracks.some((t) => t && t.existIndividualVideo === true);

    const streams: Stream[] = [];
    const seen = new Set<string>();

    let lastError: unknown;
    let blocked: Error | undefined;

    async function tryOne(langId: string | null, langName: string, res: string) {
      if (blocked || signal?.aborted) return;
      try {
        const envV = await apiVideoUrl(movieId, epId, res, langId, providerContext, signal);
        const v    = envV?.data?.data ?? envV?.data ?? {};
        if (v.inBlacklist === true || v.versionTooLow === true) {
          blocked = new Error(v.inBlacklist
            ? "Castle TV blocked this playback request."
            : "Castle TV requires a newer client version.");
          return;
        }
        if (v.permissionDenied === true) {
          lastError = new Error("Castle TV denied access to this video.");
          return;
        }
        const url = v.videoUrl;
        if (!url) return;
        if (seen.has(url)) return;
        seen.add(url);

        const parts = [title];
        if (langName) parts.push(langName);
        if (QUALITY_NAME[res]) parts.push(QUALITY_NAME[res]);
        if (v.isPreview === true || /preview/i.test(url)) parts.push("preview");

        streams.push({
          server:  parts.join(" - "),
          link:    url,
          type:    /\.m3u8(\?|#|$)/i.test(url) ? "m3u8" : "mp4",
          quality: String(QUALITY_NUM[res] || res || "720"),
        });
      } catch (error) {
        lastError = error;
      }
    }

    if (!perLang) {
      const langName =
        tracks
          .map((t) => t && (t.languageName || t.abbreviate))
          .filter(Boolean)
          .join(", ") || "Default";
      for (const res of RESOLUTIONS) await tryOne(null, langName, res);
    } else {
      for (const t of tracks) {
        if (!t || t.languageId == null) continue;
        const lname = t.languageName || t.abbreviate || "Unknown";
        for (const res of RESOLUTIONS) await tryOne(String(t.languageId), lname, res);
      }
    }

    if (!streams.length && !signal?.aborted) {
      if (blocked) throw blocked;
      if (lastError) throw lastError;
    }
    return streams;
  } catch (err) {
    throwProviderError("Castle TV", "getStream", err);
  }
}
