import { ProviderContext, Stream } from "../types";

const VIDROCK_ORIGIN = "https://vidrock.to";
const VIDROCK_API = `${VIDROCK_ORIGIN}/api`;
const VIDROCK_KEY_HEX =
  "7f3e9c2a8b5d1f4e6a9c3b7d2e5f8a1c4b6d9e2f5a8c1b4d7e9f2a5c8b1d4e7f";

const AES_S = [
  0x63, 0x7c, 0x77, 0x7b, 0xf2, 0x6b, 0x6f, 0xc5, 0x30, 0x01, 0x67, 0x2b, 0xfe, 0xd7, 0xab, 0x76,
  0xca, 0x82, 0xc9, 0x7d, 0xfa, 0x59, 0x47, 0xf0, 0xad, 0xd4, 0xa2, 0xaf, 0x9c, 0xa4, 0x72, 0xc0,
  0xb7, 0xfd, 0x93, 0x26, 0x36, 0x3f, 0xf7, 0xcc, 0x34, 0xa5, 0xe5, 0xf1, 0x71, 0xd8, 0x31, 0x15,
  0x04, 0xc7, 0x23, 0xc3, 0x18, 0x96, 0x05, 0x9a, 0x07, 0x12, 0x80, 0xe2, 0xeb, 0x27, 0xb2, 0x75,
  0x09, 0x83, 0x2c, 0x1a, 0x1b, 0x6e, 0x5a, 0xa0, 0x52, 0x3b, 0xd6, 0xb3, 0x29, 0xe3, 0x2f, 0x84,
  0x53, 0xd1, 0x00, 0xed, 0x20, 0xfc, 0xb1, 0x5b, 0x6a, 0xcb, 0xbe, 0x39, 0x4a, 0x4c, 0x58, 0xcf,
  0xd0, 0xef, 0xaa, 0xfb, 0x43, 0x4d, 0x33, 0x85, 0x45, 0xf9, 0x02, 0x7f, 0x50, 0x3c, 0x9f, 0xa8,
  0x51, 0xa3, 0x40, 0x8f, 0x92, 0x9d, 0x38, 0xf5, 0xbc, 0xb6, 0xda, 0x21, 0x10, 0xff, 0xf3, 0xd2,
  0xcd, 0x0c, 0x13, 0xec, 0x5f, 0x97, 0x44, 0x17, 0xc4, 0xa7, 0x7e, 0x3d, 0x64, 0x5d, 0x19, 0x73,
  0x60, 0x81, 0x4f, 0xdc, 0x22, 0x2a, 0x90, 0x88, 0x46, 0xee, 0xb8, 0x14, 0xde, 0x5e, 0x0b, 0xdb,
  0xe0, 0x32, 0x3a, 0x0a, 0x49, 0x06, 0x24, 0x5c, 0xc2, 0xd3, 0xac, 0x62, 0x91, 0x95, 0xe4, 0x79,
  0xe7, 0xc8, 0x37, 0x6d, 0x8d, 0xd5, 0x4e, 0xa9, 0x6c, 0x56, 0xf4, 0xea, 0x65, 0x7a, 0xae, 0x08,
  0xba, 0x78, 0x25, 0x2e, 0x1c, 0xa6, 0xb4, 0xc6, 0xe8, 0xdd, 0x74, 0x1f, 0x4b, 0xbd, 0x8b, 0x8a,
  0x70, 0x3e, 0xb5, 0x66, 0x48, 0x03, 0xf6, 0x0e, 0x61, 0x35, 0x57, 0xb9, 0x86, 0xc1, 0x1d, 0x9e,
  0xe1, 0xf8, 0x98, 0x11, 0x69, 0xd9, 0x8e, 0x94, 0x9b, 0x1e, 0x87, 0xe9, 0xce, 0x55, 0x28, 0xdf,
  0x8c, 0xa1, 0x89, 0x0d, 0xbf, 0xe6, 0x42, 0x68, 0x41, 0x99, 0x2d, 0x0f, 0xb0, 0x54, 0xbb, 0x16,
];

const AES_RCON = [0x01, 0x02, 0x04, 0x08, 0x10, 0x20, 0x40, 0x80, 0x1b, 0x36];
const B64_ALPHABET =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

function hexToBytes(hex: string): Uint8Array {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function base64UrlToBytes(input: string): Uint8Array {
  const clean = input.replace(/-/g, "+").replace(/_/g, "/");
  const mod = clean.length % 4;
  if (mod === 1) throw new Error("Invalid base64url length");
  const padded = mod === 0 ? clean : clean + "=".repeat(4 - mod);
  const bytes: number[] = [];
  let acc = 0;
  let bits = 0;
  for (let i = 0; i < padded.length; i++) {
    const ch = padded[i];
    if (ch === "=") break;
    const val = B64_ALPHABET.indexOf(ch);
    if (val < 0) throw new Error("Invalid base64url character");
    acc = (acc << 6) | val;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((acc >>> bits) & 0xff);
    }
  }
  return new Uint8Array(bytes);
}

function xtime(x: number): number {
  return ((x << 1) ^ (x & 0x80 ? 0x1b : 0)) & 0xff;
}

function expandKey256(key: Uint8Array): Uint8Array {
  const w = new Uint8Array(240);
  w.set(key.subarray(0, 32), 0);
  let rconIdx = 0;
  for (let i = 8; i < 60; i++) {
    let t0 = w[(i - 1) * 4];
    let t1 = w[(i - 1) * 4 + 1];
    let t2 = w[(i - 1) * 4 + 2];
    let t3 = w[(i - 1) * 4 + 3];
    if (i % 8 === 0) {
      const tmp = t0;
      t0 = AES_S[t1] ^ AES_RCON[rconIdx++];
      t1 = AES_S[t2];
      t2 = AES_S[t3];
      t3 = AES_S[tmp];
    } else if (i % 8 === 4) {
      t0 = AES_S[t0];
      t1 = AES_S[t1];
      t2 = AES_S[t2];
      t3 = AES_S[t3];
    }
    const base = (i - 8) * 4;
    w[i * 4] = w[base] ^ t0;
    w[i * 4 + 1] = w[base + 1] ^ t1;
    w[i * 4 + 2] = w[base + 2] ^ t2;
    w[i * 4 + 3] = w[base + 3] ^ t3;
  }
  return w;
}

function encryptAesBlock(block: Uint8Array, rk: Uint8Array): Uint8Array {
  const s = new Uint8Array(16);
  for (let i = 0; i < 16; i++) s[i] = block[i] ^ rk[i];
  for (let r = 1; r <= 14; r++) {
    for (let i = 0; i < 16; i++) s[i] = AES_S[s[i]];
    let tmp = s[1];
    s[1] = s[5]; s[5] = s[9]; s[9] = s[13]; s[13] = tmp;
    tmp = s[2];
    s[2] = s[10]; s[10] = tmp;
    tmp = s[6];
    s[6] = s[14]; s[14] = tmp;
    tmp = s[15];
    s[15] = s[11]; s[11] = s[7]; s[7] = s[3]; s[3] = tmp;
    if (r < 14) {
      for (let c = 0; c < 4; c++) {
        const idx = c * 4;
        const a0 = s[idx], a1 = s[idx + 1], a2 = s[idx + 2], a3 = s[idx + 3];
        const t = a0 ^ a1 ^ a2 ^ a3;
        s[idx] = a0 ^ t ^ xtime(a0 ^ a1);
        s[idx + 1] = a1 ^ t ^ xtime(a1 ^ a2);
        s[idx + 2] = a2 ^ t ^ xtime(a2 ^ a3);
        s[idx + 3] = a3 ^ t ^ xtime(a3 ^ a0);
      }
    }
    const off = r * 16;
    for (let i = 0; i < 16; i++) s[i] ^= rk[off + i];
  }
  return s;
}

const EXPANDED_KEY = expandKey256(hexToBytes(VIDROCK_KEY_HEX));

export function decryptVidrockUrl(b64u: string): string {
  const raw = base64UrlToBytes(b64u);
  if (raw.length < 28) throw new Error("VidRock ciphertext too short");
  const iv = raw.subarray(0, 12);
  const ct = raw.subarray(12, raw.length - 16);
  const out = new Uint8Array(ct.length);
  const counter = new Uint8Array(16);
  counter.set(iv, 0);
  // AES-GCM encrypts payload with CTR starting at J0 + 1 (counter = 2 for 96-bit IV).
  let ctr = 2;
  for (let offset = 0; offset < ct.length; offset += 16) {
    counter[12] = (ctr >>> 24) & 0xff;
    counter[13] = (ctr >>> 16) & 0xff;
    counter[14] = (ctr >>> 8) & 0xff;
    counter[15] = ctr & 0xff;
    const ks = encryptAesBlock(counter, EXPANDED_KEY);
    const end = Math.min(16, ct.length - offset);
    for (let i = 0; i < end; i++) out[offset + i] = ct[offset + i] ^ ks[i];
    ctr++;
  }
  let url = "";
  for (let i = 0; i < out.length; i++) {
    const ch = out[i];
    if (ch < 0x21 || ch > 0x7e) throw new Error("Invalid decrypted VidRock URL");
    url += String.fromCharCode(ch);
  }
  if (!/^https?:\/\//i.test(url)) throw new Error("Invalid VidRock URL scheme");
  return url;
}

function resolveRelativeUrl(base: string, rel: string): string {
  if (/^https?:\/\//i.test(rel)) return rel;
  if (rel.startsWith("//")) {
    const proto = base.match(/^(https?:)/i)?.[1] || "https:";
    return `${proto}${rel}`;
  }
  try {
    return new URL(rel, base).toString();
  } catch {
    const origin = base.match(/^(https?:\/\/[^/]+)/i)?.[1] || "";
    if (rel.startsWith("/")) return `${origin}${rel}`;
    const clean = base.split(/[?#]/)[0];
    const dir = clean.slice(0, clean.lastIndexOf("/") + 1);
    return `${dir}${rel.startsWith("./") ? rel.slice(2) : rel}`;
  }
}

async function isPlayable(
  stream: Stream,
  axios: any,
  signal?: AbortSignal
): Promise<boolean> {
  try {
    if (stream.type === "m3u8") {
      const res = await axios.get(stream.link, {
        headers: stream.headers,
        timeout: 3500,
        signal,
        validateStatus: () => true,
        responseType: "text",
      });
      if (!res || res.status < 200 || res.status >= 400) return false;
      const body = typeof res.data === "string" ? res.data : "";
      if (!body.includes("#EXTM3U")) return false;
      const nextLine = body
        .split(/\r?\n/)
        .map((l) => l.trim())
        .find((l) => l.length > 0 && !l.startsWith("#"));
      if (!nextLine) return false;
      const isMaster = body.includes("#EXT-X-STREAM-INF");
      const res2 = await axios.get(resolveRelativeUrl(stream.link, nextLine), {
        headers: isMaster
          ? stream.headers
          : { ...(stream.headers || {}), Range: "bytes=0-1023" },
        timeout: 3500,
        signal,
        validateStatus: () => true,
        responseType: isMaster ? "text" : "arraybuffer",
      });
      if (!res2 || res2.status < 200 || res2.status >= 400) return false;
      if (isMaster) {
        const sub = typeof res2.data === "string" ? res2.data : "";
        if (!sub.includes("#EXTM3U")) return false;
      }
      return true;
    }
    const res = await axios.get(stream.link, {
      headers: { ...(stream.headers || {}), Range: "bytes=0-4095" },
      timeout: 3500,
      signal,
      validateStatus: () => true,
      responseType: "arraybuffer",
    });
    if (!res || res.status < 200 || res.status >= 400) return false;
    const ct = String(res.headers?.["content-type"] || "").toLowerCase();
    return !ct.includes("text/html") && !ct.includes("application/json");
  } catch {
    return false;
  }
}

export async function extractVidrockStreams({
  tmdbId,
  season = 1,
  episode = 1,
  isMovie,
  providerContext,
  signal,
  labelPrefix = "VidRock",
  skipProbe = false,
}: {
  tmdbId: string;
  season?: number;
  episode?: number;
  isMovie: boolean;
  providerContext: ProviderContext;
  signal?: AbortSignal;
  labelPrefix?: string;
  skipProbe?: boolean;
}): Promise<Stream[]> {
  if (!tmdbId) return [];
  const { axios, commonHeaders } = providerContext;
  const endpoint = isMovie
    ? `${VIDROCK_API}/movie/${tmdbId}`
    : `${VIDROCK_API}/tv/${tmdbId}/${season}/${episode}`;
  const referer = isMovie
    ? `${VIDROCK_ORIGIN}/movie/${tmdbId}`
    : `${VIDROCK_ORIGIN}/tv/${tmdbId}/${season}/${episode}`;

  const headers = {
    "User-Agent":
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    Accept: "application/json, text/plain, */*",
    Origin: VIDROCK_ORIGIN,
    Referer: referer,
    ...(commonHeaders || {}),
  };

  const streamHeaders = {
    Origin: VIDROCK_ORIGIN,
    Referer: `${VIDROCK_ORIGIN}/`,
    "User-Agent": headers["User-Agent"],
  };

  try {
    const res = await axios.get(endpoint, {
      headers,
      timeout: 5000,
      signal,
      validateStatus: () => true,
    });
    if (!res || res.status !== 200 || !res.data || typeof res.data !== "object") {
      return [];
    }

    const candidates: Stream[] = [];
    for (const [name, entry] of Object.entries<any>(res.data)) {
      if (!entry || typeof entry !== "object" || !entry.url) continue;
      let link: string;
      try {
        link = decryptVidrockUrl(String(entry.url));
      } catch {
        continue;
      }
      const rawType = String(entry.type || "").toLowerCase();
      const type =
        rawType === "mp4" || /\.(mp4|mkv)(\?|$)/i.test(link)
          ? "mp4"
          : rawType === "dash" || /\.mpd(\?|$)/i.test(link)
          ? "dash"
          : "m3u8";
      const lang =
        entry.language && String(entry.language).toLowerCase() !== "english"
          ? ` (${entry.language})`
          : "";
      candidates.push({
        server: `${labelPrefix} - ${name}${lang}`,
        link,
        type,
        quality: "1080",
        headers: streamHeaders,
      });
    }

    if (skipProbe || candidates.length === 0) return candidates;
    const checks = await Promise.all(
      candidates.map((s) => isPlayable(s, axios, signal))
    );
    return candidates.filter((_, i) => checks[i]);
  } catch {
    return [];
  }
}
