import { ProviderContext, SkipInterval, Stream, TextTracks } from "../types";

const DEFAULT_USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const MEGAPLAY_KEY = "i?LMTAx0Q6,:}50U";
const MEGAPLAY_IV = "W0;27ToaUpl_P%'c";

const B64_CHARS =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

function decodeBase64ToBytes(input: string): Uint8Array {
  const clean = String(input || "")
    .replace(/-/g, "+")
    .replace(/_/g, "/")
    .replace(/=+$/, "")
    .replace(/[^A-Za-z0-9+/]/g, "");
  const out = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let acc = 0;
  let bits = 0;
  let idx = 0;
  for (let i = 0; i < clean.length; i++) {
    const val = B64_CHARS.indexOf(clean[i]);
    if (val < 0) continue;
    acc = (acc << 6) | val;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out[idx++] = (acc >> bits) & 0xff;
    }
  }
  return out.subarray(0, idx);
}

function decodeUtf8Bytes(bytes: Uint8Array): string {
  if (typeof TextDecoder !== "undefined") {
    return new TextDecoder("utf-8").decode(bytes);
  }
  let out = "";
  let i = 0;
  while (i < bytes.length) {
    const b0 = bytes[i++];
    if (b0 < 0x80) {
      out += String.fromCharCode(b0);
    } else if ((b0 & 0xe0) === 0xc0 && i < bytes.length) {
      const b1 = bytes[i++];
      out += String.fromCharCode(((b0 & 0x1f) << 6) | (b1 & 0x3f));
    } else if ((b0 & 0xf0) === 0xe0 && i + 1 < bytes.length) {
      const b1 = bytes[i++];
      const b2 = bytes[i++];
      out += String.fromCharCode(
        ((b0 & 0x0f) << 12) | ((b1 & 0x3f) << 6) | (b2 & 0x3f),
      );
    } else if ((b0 & 0xf8) === 0xf0 && i + 2 < bytes.length) {
      const b1 = bytes[i++];
      const b2 = bytes[i++];
      const b3 = bytes[i++];
      const cp =
        (((b0 & 0x07) << 18) |
          ((b1 & 0x3f) << 12) |
          ((b2 & 0x3f) << 6) |
          (b3 & 0x3f)) -
        0x10000;
      out += String.fromCharCode(0xd800 + (cp >> 10), 0xdc00 + (cp & 0x3ff));
    }
  }
  return out;
}

const AES_SBOX = [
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
const AES_INV_SBOX = new Uint8Array(256);
for (let i = 0; i < 256; i++) AES_INV_SBOX[AES_SBOX[i]] = i;

const AES_RCON = [0x00, 0x01, 0x02, 0x04, 0x08, 0x10, 0x20, 0x40, 0x80, 0x1b, 0x36];

function aesKeyExpansion(keyBytes: Uint8Array): Uint32Array {
  const w = new Uint32Array(60);
  for (let i = 0; i < 8; i++) {
    w[i] =
      (keyBytes[4 * i] << 24) |
      (keyBytes[4 * i + 1] << 16) |
      (keyBytes[4 * i + 2] << 8) |
      keyBytes[4 * i + 3];
  }
  for (let i = 8; i < 60; i++) {
    let temp = w[i - 1];
    if (i % 8 === 0) {
      temp = (temp << 8) | (temp >>> 24);
      temp =
        (AES_SBOX[(temp >>> 24) & 0xff] << 24) |
        (AES_SBOX[(temp >>> 16) & 0xff] << 16) |
        (AES_SBOX[(temp >>> 8) & 0xff] << 8) |
        AES_SBOX[temp & 0xff];
      temp ^= AES_RCON[i / 8] << 24;
    } else if (i % 8 === 4) {
      temp =
        (AES_SBOX[(temp >>> 24) & 0xff] << 24) |
        (AES_SBOX[(temp >>> 16) & 0xff] << 16) |
        (AES_SBOX[(temp >>> 8) & 0xff] << 8) |
        AES_SBOX[temp & 0xff];
    }
    w[i] = w[i - 8] ^ temp;
  }
  return w;
}

function aesMul(a: number, b: number): number {
  let p = 0;
  for (let i = 0; i < 8; i++) {
    if (b & 1) p ^= a;
    const hi = a & 0x80;
    a = (a << 1) & 0xff;
    if (hi) a ^= 0x1b;
    b >>= 1;
  }
  return p;
}

function aesInvMixColumns(s: Uint8Array): void {
  for (let c = 0; c < 4; c++) {
    const i = c * 4;
    const a = s[i];
    const b = s[i + 1];
    const d = s[i + 2];
    const e = s[i + 3];
    s[i] = aesMul(0x0e, a) ^ aesMul(0x0b, b) ^ aesMul(0x0d, d) ^ aesMul(0x09, e);
    s[i + 1] = aesMul(0x09, a) ^ aesMul(0x0e, b) ^ aesMul(0x0b, d) ^ aesMul(0x0d, e);
    s[i + 2] = aesMul(0x0d, a) ^ aesMul(0x09, b) ^ aesMul(0x0e, d) ^ aesMul(0x0b, e);
    s[i + 3] = aesMul(0x0b, a) ^ aesMul(0x0d, b) ^ aesMul(0x09, d) ^ aesMul(0x0e, e);
  }
}

function aesDecryptBlock(block: Uint8Array, w: Uint32Array): Uint8Array {
  const state = new Uint8Array(block);
  const addRoundKey = (round: number) => {
    for (let c = 0; c < 4; c++) {
      const rk = w[round * 4 + c];
      state[c * 4] ^= (rk >>> 24) & 0xff;
      state[c * 4 + 1] ^= (rk >>> 16) & 0xff;
      state[c * 4 + 2] ^= (rk >>> 8) & 0xff;
      state[c * 4 + 3] ^= rk & 0xff;
    }
  };
  const invShiftRows = () => {
    let t = state[13];
    state[13] = state[9];
    state[9] = state[5];
    state[5] = state[1];
    state[1] = t;
    t = state[2];
    state[2] = state[10];
    state[10] = t;
    t = state[6];
    state[6] = state[14];
    state[14] = t;
    t = state[3];
    state[3] = state[7];
    state[7] = state[11];
    state[11] = state[15];
    state[15] = t;
  };

  addRoundKey(14);
  for (let round = 13; round >= 1; round--) {
    invShiftRows();
    for (let i = 0; i < 16; i++) state[i] = AES_INV_SBOX[state[i]];
    addRoundKey(round);
    aesInvMixColumns(state);
  }
  invShiftRows();
  for (let i = 0; i < 16; i++) state[i] = AES_INV_SBOX[state[i]];
  addRoundKey(0);
  return state;
}

function aesDecryptCbc(
  cipherBytes: Uint8Array,
  keyBytes: Uint8Array,
  ivBytes: Uint8Array,
): Uint8Array {
  const w = aesKeyExpansion(keyBytes);
  const out = new Uint8Array(cipherBytes.length);
  let prev = ivBytes;
  for (let offset = 0; offset < cipherBytes.length; offset += 16) {
    const block = cipherBytes.subarray(offset, offset + 16);
    const decrypted = aesDecryptBlock(block, w);
    for (let i = 0; i < 16; i++) {
      out[offset + i] = decrypted[i] ^ prev[i];
    }
    prev = block;
  }
  const pad = out[out.length - 1];
  if (pad > 0 && pad <= 16) {
    return out.subarray(0, out.length - pad);
  }
  return out;
}

export async function decryptMegaPlay(encStr: string): Promise<string> {
  if (!encStr || typeof encStr !== "string") return "";

  const keyBytes = new Uint8Array(32);
  const ivBytes = new Uint8Array(16);
  for (let i = 0; i < MEGAPLAY_KEY.length; i++) {
    keyBytes[i] = MEGAPLAY_KEY.charCodeAt(i);
  }
  for (let i = 0; i < MEGAPLAY_IV.length; i++) {
    ivBytes[i] = MEGAPLAY_IV.charCodeAt(i);
  }

  const cipherBytes = decodeBase64ToBytes(encStr);
  if (cipherBytes.length === 0 || cipherBytes.length % 16 !== 0) return "";

  const subtle =
    typeof globalThis !== "undefined" && globalThis !== null
      ? (globalThis as any).crypto?.subtle
      : undefined;
  if (subtle) {
    try {
      const cryptoKey = await subtle.importKey(
        "raw",
        keyBytes,
        { name: "AES-CBC" },
        false,
        ["decrypt"],
      );
      const decryptedBuffer = await subtle.decrypt(
        { name: "AES-CBC", iv: ivBytes },
        cryptoKey,
        cipherBytes,
      );
      return decodeUtf8Bytes(new Uint8Array(decryptedBuffer));
    } catch {
      // Fallback to pure JS below
    }
  }

  return decodeUtf8Bytes(aesDecryptCbc(cipherBytes, keyBytes, ivBytes));
}

function getOrigin(url: string): string {
  const match = String(url || "").match(/^(https?:\/\/[^/?#]+)/i);
  return match ? match[1] : "https://megaplay.buzz";
}

function inferLang(label: string): string {
  const l = label.toLowerCase();
  if (l.includes("english")) return "en";
  if (l.includes("hindi")) return "hi";
  if (l.includes("spanish")) return "es";
  if (l.includes("french")) return "fr";
  if (l.includes("german")) return "de";
  if (l.includes("italian")) return "it";
  if (l.includes("portuguese")) return "pt";
  if (l.includes("arabic")) return "ar";
  if (l.includes("russian")) return "ru";
  if (l.includes("japanese")) return "ja";
  if (l.includes("korean")) return "ko";
  if (l.includes("chinese")) return "zh";
  if (l.includes("indonesian")) return "id";
  if (l.includes("malay")) return "ms";
  if (l.includes("thai")) return "th";
  if (l.includes("vietnamese")) return "vi";
  return "und";
}

function extractStreamUrl(raw: any): string {
  if (!raw) return "";
  if (typeof raw === "string" && raw.startsWith("http")) return raw;
  if (typeof raw?.file === "string" && raw.file.startsWith("http")) return raw.file;
  if (typeof raw?.sources === "string" && raw.sources.startsWith("http")) {
    return raw.sources;
  }
  if (typeof raw?.sources?.file === "string" && raw.sources.file.startsWith("http")) {
    return raw.sources.file;
  }
  if (Array.isArray(raw?.sources) && raw.sources.length > 0) {
    const first = raw.sources[0];
    if (typeof first === "string" && first.startsWith("http")) return first;
    if (typeof first?.file === "string" && first.file.startsWith("http")) {
      return first.file;
    }
  }
  return "";
}

function mapSkipIntervals(data: any): SkipInterval[] | undefined {
  const intervals: SkipInterval[] = [];
  const push = (title: string, range: any) => {
    const from = Number(range?.start);
    const to = Number(range?.end);
    if (Number.isFinite(from) && Number.isFinite(to) && to > from) {
      intervals.push({ title, from, to });
    }
  };
  push("Intro", data?.intro);
  push("Outro", data?.outro);
  return intervals.length > 0 ? intervals : undefined;
}

function mapSubtitles(tracks: any[] | undefined): TextTracks | undefined {
  if (!Array.isArray(tracks) || tracks.length === 0) return undefined;
  const subs: TextTracks = [];
  const seen = new Set<string>();
  for (const t of tracks) {
    const file = typeof t?.file === "string" ? t.file.trim() : "";
    if (!file || !/^https?:\/\//i.test(file) || seen.has(file)) continue;
    const kind = String(t?.kind || "").toLowerCase();
    if (kind === "thumbnails" || file.toLowerCase().includes("thumbnails.vtt")) {
      continue;
    }
    const label = String(t?.label || "").trim();
    if (!label && kind !== "captions" && kind !== "subtitles") continue;
    seen.add(file);
    const lower = file.toLowerCase();
    const type: TextTracks[number]["type"] = lower.includes(".vtt")
      ? "text/vtt"
      : lower.includes(".ass") || lower.includes(".ssa")
        ? ("text/x-ssa" as TextTracks[number]["type"])
        : "application/x-subrip";
    subs.push({
      title: label || "Subtitle",
      language: inferLang(label),
      type,
      uri: file,
    });
  }
  return subs.length > 0 ? subs : undefined;
}

export async function megaPlayExtractor(
  embedUrl: string,
  options: {
    providerContext: ProviderContext;
    signal?: AbortSignal;
    referer?: string;
    serverName?: string;
  },
): Promise<Stream[]> {
  const { providerContext, signal, referer, serverName = "MegaPlay" } = options;
  const { axios } = providerContext;
  const origin = getOrigin(embedUrl);
  const userAgent =
    providerContext.commonHeaders?.["User-Agent"] ||
    providerContext.commonHeaders?.["user-agent"] ||
    DEFAULT_USER_AGENT;

  const pageRes = await axios.get(embedUrl, {
    headers: {
      "User-Agent": userAgent,
      Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      Referer: referer || `${origin}/`,
    },
    signal,
    timeout: 10000,
    validateStatus: () => true,
  });

  if (pageRes.status < 200 || pageRes.status >= 300 || typeof pageRes.data !== "string") {
    return [];
  }

  const dataIdMatch = pageRes.data.match(/data-id=["']?([^"'\s>]+)["']?/i);
  const dataId = dataIdMatch?.[1]?.trim();
  if (!dataId) return [];

  const srcRes = await axios.get(
    `${origin}/stream/getSources?id=${encodeURIComponent(dataId)}`,
    {
      headers: {
        "User-Agent": userAgent,
        Accept: "application/json",
        "X-Requested-With": "XMLHttpRequest",
        Referer: embedUrl,
        Origin: origin,
      },
      signal,
      timeout: 10000,
      validateStatus: () => true,
    },
  );

  if (srcRes.status < 200 || srcRes.status >= 300) return [];
  const data =
    typeof srcRes.data === "string"
      ? (() => {
          try {
            return JSON.parse(srcRes.data);
          } catch {
            return null;
          }
        })()
      : srcRes.data;
  if (!data) return [];

  let masterUrl = "";
  if (typeof data.enc === "string" && data.enc.trim()) {
    const decrypted = await decryptMegaPlay(data.enc.trim());
    if (decrypted) {
      try {
        masterUrl = extractStreamUrl(JSON.parse(decrypted));
      } catch {
        if (decrypted.startsWith("http")) masterUrl = decrypted.trim();
      }
    }
  }
  if (!masterUrl) {
    masterUrl = extractStreamUrl(data);
  }
  if (!masterUrl || !/^https?:\/\//i.test(masterUrl)) return [];

  const streamHeaders = {
    Referer: `${origin}/`,
    Origin: origin,
    "User-Agent": userAgent,
  };
  const subtitles = mapSubtitles(data.tracks);
  const skip = mapSkipIntervals(data);

  return [
    {
      server: serverName,
      link: masterUrl,
      type: "m3u8",
      headers: streamHeaders,
      ...(subtitles ? { subtitles } : {}),
      ...(skip ? { skip } : {}),
    },
  ];
}
