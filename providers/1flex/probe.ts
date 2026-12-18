import { Stream } from "../types";

const PROBE_TIMEOUT_MS = 3500;
const DIRECT_VIDEO_EXT_RE = /\.(mp4|mkv|webm|mov|avi)(\?|$)/i;
const RANGE_HEADERS = { Range: "bytes=0-4095" };
const SEG_RANGE_HEADERS = { Range: "bytes=0-1023" };

function resolveUrl(base: string, rel: string): string {
  if (/^https?:\/\//i.test(rel)) return rel;
  if (rel.startsWith("//")) {
    const protoMatch = base.match(/^(https?:)/i);
    return `${protoMatch ? protoMatch[1] : "https:"}${rel}`;
  }
  try {
    return new URL(rel, base).toString();
  } catch {
    const originMatch = base.match(/^(https?:\/\/[^/]+)/i);
    const origin = originMatch ? originMatch[1] : "";
    if (rel.startsWith("/")) return `${origin}${rel}`;
    const cleanBase = base.split(/[?#]/)[0];
    const dir = cleanBase.slice(0, cleanBase.lastIndexOf("/") + 1);
    const cleanRel = rel.startsWith("./") ? rel.slice(2) : rel;
    return `${dir}${cleanRel}`;
  }
}

function isBinaryLike(raw: unknown): boolean {
  if (!raw || typeof raw !== "object") return false;
  if (typeof ArrayBuffer !== "undefined") {
    if (raw instanceof ArrayBuffer) return true;
    if (typeof ArrayBuffer.isView === "function" && ArrayBuffer.isView(raw)) {
      return true;
    }
  }
  return Array.isArray(raw);
}

function parseJsonSafe(raw: unknown): Record<string, any> | null {
  if (raw && typeof raw === "object") {
    return isBinaryLike(raw) ? null : (raw as Record<string, any>);
  }
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed.startsWith("{")) return null;
  try {
    const parsed = JSON.parse(trimmed);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? parsed
      : null;
  } catch {
    return null;
  }
}

function inferStreamType(url: string, fallback: string): string {
  if (/\.m3u8(\?|$)/i.test(url)) return "m3u8";
  if (/\.mpd(\?|$)/i.test(url)) return "mpd";
  if (DIRECT_VIDEO_EXT_RE.test(url)) return "mp4";
  return fallback;
}

function isOkStatus(status: number): boolean {
  return status >= 200 && status < 400;
}

async function probeSingleStream(
  stream: Stream,
  axios: any,
  signal?: AbortSignal,
  depth: number = 0
): Promise<Stream | null> {
  if (!stream?.link) return null;

  const isDirectCandidate =
    stream.type === "mp4" || DIRECT_VIDEO_EXT_RE.test(stream.link);
  const reqHeaders = isDirectCandidate
    ? { ...(stream.headers || {}), ...RANGE_HEADERS }
    : { ...(stream.headers || {}) };

  try {
    const res = await axios.get(stream.link, {
      headers: reqHeaders,
      timeout: PROBE_TIMEOUT_MS,
      signal,
      validateStatus: () => true,
      ...(isDirectCandidate ? {} : { responseType: "text" }),
    });

    if (!res || !isOkStatus(res.status)) {
      return null;
    }

    const contentType = String(res.headers?.["content-type"] || "").toLowerCase();
    const json =
      contentType.includes("json") ||
      (typeof res.data === "object" && res.data !== null) ||
      (typeof res.data === "string" && res.data.trimStart().startsWith("{"))
        ? parseJsonSafe(res.data)
        : null;

    if (json) {
      const unwrappedUrl = typeof json.url === "string" ? json.url.trim() : "";
      if (depth < 1 && /^https?:\/\//i.test(unwrappedUrl)) {
        return probeSingleStream(
          {
            ...stream,
            link: unwrappedUrl,
            type: inferStreamType(unwrappedUrl, stream.type),
          },
          axios,
          signal,
          depth + 1
        );
      }
      return null;
    }

    const body = typeof res.data === "string" ? res.data : "";
    const looksPlaylist = body.includes("#EXTM3U");

    if (body.includes("<MPD")) {
      return { ...stream, type: "mpd" };
    }

    if (stream.type === "m3u8" || looksPlaylist) {
      if (!looksPlaylist) return null;
      const lines = body
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter((line) => line.length > 0 && !line.startsWith("#"));
      if (lines.length === 0) return null;

      const isMaster = body.includes("#EXT-X-STREAM-INF");
      const nextUrl = resolveUrl(stream.link, lines[0]);
      const step2Headers = isMaster
        ? { ...(stream.headers || {}) }
        : { ...(stream.headers || {}), ...SEG_RANGE_HEADERS };

      const res2 = await axios.get(nextUrl, {
        headers: step2Headers,
        timeout: PROBE_TIMEOUT_MS,
        signal,
        validateStatus: () => true,
        responseType: isMaster ? "text" : "arraybuffer",
      });

      if (!res2 || !isOkStatus(res2.status)) {
        return null;
      }

      if (isMaster) {
        const subBody = typeof res2.data === "string" ? res2.data : "";
        if (!subBody.includes("#EXTM3U")) return null;
      }

      return { ...stream, type: "m3u8" };
    }

    if (contentType.includes("text/html") || body.trimStart().startsWith("<")) {
      return null;
    }

    return stream;
  } catch {
    return null;
  }
}

export async function verifyStreams(
  streams: Stream[],
  axios: any,
  signal?: AbortSignal
): Promise<Stream[]> {
  if (!streams.length) return [];

  const deduped: Stream[] = [];
  const seen = new Set<string>();
  for (const s of streams) {
    if (!s?.link || seen.has(s.link)) continue;
    seen.add(s.link);
    deduped.push(s);
  }

  const verified = await Promise.all(
    deduped.map((s) => probeSingleStream(s, axios, signal))
  );
  return verified.filter((s): s is Stream => s !== null);
}
