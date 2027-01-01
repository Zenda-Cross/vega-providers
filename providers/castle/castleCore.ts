import { ProviderContext } from "../types";
import { getBaseUrl } from "../getBaseUrl";

/* ================================================================== */
/* Constants                                                          */
/* ================================================================== */
const DEFAULT_API = "https://api.hlowb.com";
const CHANNEL     = "IndiaA";
const CLIENT_TYPE = "1";
const LANG        = "en-US";
const MODE        = "1";
const PACKAGE     = "com.external.castle";
const APP_MARKET  = "GuanWang";
const APK_SIGN    = "ED0955EB04E67A1D9F3305B95454FED485261475";
const ANDROID_VER = "13";
const LOCATION_ID = "1001";
const UA          = "okhttp/4.9.0";
const SUFFIX      = "T!BgJB";
const VERSION     = "2.1.1";
const REPORT_KEY  = "hecQmcWkufMbEsBf";
const GUID_KEY    = "castle_guid";
const DEVICE_KEY  = "castle_device_id";

export const SERIES_TYPES = new Set(["1", "3", "5"]);
export const QUALITY_NAME: Record<string, string> = { "3": "1080p", "2": "720p", "1": "480p" };
export const QUALITY_NUM:  Record<string, number> = { "3": 1080,   "2": 720,   "1": 480 };
export const RESOLUTIONS = ["3", "2", "1"];

async function getApiBase(): Promise<string> {
  try {
    const url = await getBaseUrl("castle");
    return url || DEFAULT_API;
  } catch {
    return DEFAULT_API;
  }
}

/* ================================================================== */
/* Pure JS AES-128-CBC Decryption (Zero dependencies / Sandbox safe)   */
/* ================================================================== */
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

function aes128KeyExpansion(keyBytes: Uint8Array): Uint32Array {
  const w = new Uint32Array(44);
  for (let i = 0; i < 4; i++) {
    w[i] = (keyBytes[4 * i] << 24) | (keyBytes[4 * i + 1] << 16) | (keyBytes[4 * i + 2] << 8) | keyBytes[4 * i + 3];
  }
  for (let i = 4; i < 44; i++) {
    let temp = w[i - 1];
    if (i % 4 === 0) {
      temp = (temp << 8) | (temp >>> 24);
      temp =
        (AES_SBOX[(temp >>> 24) & 0xff] << 24) |
        (AES_SBOX[(temp >>> 16) & 0xff] << 16) |
        (AES_SBOX[(temp >>> 8) & 0xff] << 8) |
        AES_SBOX[temp & 0xff];
      temp ^= AES_RCON[i / 4] << 24;
    }
    w[i] = w[i - 4] ^ temp;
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

// Cache finite-field products once instead of recomputing them for every
// byte of the large catalog response (especially costly in QuickJS).
const AES_MUL9 = Uint8Array.from({ length: 256 }, (_, n) => aesMul(0x09, n));
const AES_MUL11 = Uint8Array.from({ length: 256 }, (_, n) => aesMul(0x0b, n));
const AES_MUL13 = Uint8Array.from({ length: 256 }, (_, n) => aesMul(0x0d, n));
const AES_MUL14 = Uint8Array.from({ length: 256 }, (_, n) => aesMul(0x0e, n));

function inverseMixWord(word: number): number {
  const a = word >>> 24, b = (word >>> 16) & 255;
  const c = (word >>> 8) & 255, d = word & 255;
  return ((AES_MUL14[a] ^ AES_MUL11[b] ^ AES_MUL13[c] ^ AES_MUL9[d]) << 24)
    | ((AES_MUL9[a] ^ AES_MUL14[b] ^ AES_MUL11[c] ^ AES_MUL13[d]) << 16)
    | ((AES_MUL13[a] ^ AES_MUL9[b] ^ AES_MUL14[c] ^ AES_MUL11[d]) << 8)
    | (AES_MUL11[a] ^ AES_MUL13[b] ^ AES_MUL9[c] ^ AES_MUL14[d]);
}

const AES_T0 = new Int32Array(256);
const AES_T1 = new Int32Array(256);
const AES_T2 = new Int32Array(256);
const AES_T3 = new Int32Array(256);
for (let i = 0; i < 256; i++) {
  const b = AES_INV_SBOX[i];
  const word = (AES_MUL14[b] << 24) | (AES_MUL9[b] << 16) | (AES_MUL13[b] << 8) | AES_MUL11[b];
  AES_T0[i] = word;
  AES_T1[i] = (word >>> 8) | (word << 24);
  AES_T2[i] = (word >>> 16) | (word << 16);
  AES_T3[i] = (word >>> 24) | (word << 8);
}

function aesDecryptBlock128(block: Uint8Array, w: Uint32Array): Uint8Array {
  let t0 = ((block[0] << 24) | (block[1] << 16) | (block[2] << 8) | block[3]) ^ w[40];
  let t1 = ((block[4] << 24) | (block[5] << 16) | (block[6] << 8) | block[7]) ^ w[41];
  let t2 = ((block[8] << 24) | (block[9] << 16) | (block[10] << 8) | block[11]) ^ w[42];
  let t3 = ((block[12] << 24) | (block[13] << 16) | (block[14] << 8) | block[15]) ^ w[43];
  for (let r = 9; r > 0; r--) {
    const a = AES_T0[t0 >>> 24] ^ AES_T1[(t3 >>> 16) & 255] ^ AES_T2[(t2 >>> 8) & 255] ^ AES_T3[t1 & 255] ^ w[r * 4];
    const b = AES_T0[t1 >>> 24] ^ AES_T1[(t0 >>> 16) & 255] ^ AES_T2[(t3 >>> 8) & 255] ^ AES_T3[t2 & 255] ^ w[r * 4 + 1];
    const c = AES_T0[t2 >>> 24] ^ AES_T1[(t1 >>> 16) & 255] ^ AES_T2[(t0 >>> 8) & 255] ^ AES_T3[t3 & 255] ^ w[r * 4 + 2];
    const d = AES_T0[t3 >>> 24] ^ AES_T1[(t2 >>> 16) & 255] ^ AES_T2[(t1 >>> 8) & 255] ^ AES_T3[t0 & 255] ^ w[r * 4 + 3];
    t0 = a; t1 = b; t2 = c; t3 = d;
  }
  const words = [t0, t1, t2, t3];
  const out = new Uint8Array(16);
  for (let c = 0; c < 4; c++) {
    out[c * 4] = AES_INV_SBOX[words[c] >>> 24] ^ (w[c] >>> 24);
    out[c * 4 + 1] = AES_INV_SBOX[(words[(c + 3) % 4] >>> 16) & 255] ^ (w[c] >>> 16);
    out[c * 4 + 2] = AES_INV_SBOX[(words[(c + 2) % 4] >>> 8) & 255] ^ (w[c] >>> 8);
    out[c * 4 + 3] = AES_INV_SBOX[words[(c + 1) % 4] & 255] ^ w[c];
  }
  return out;
}

function aes128CbcDecrypt(cipherBytes: Uint8Array, keyBytes: Uint8Array, ivBytes: Uint8Array): Uint8Array {
  const w = aes128KeyExpansion(keyBytes);
  for (let i = 4; i < 40; i++) w[i] = inverseMixWord(w[i]);
  const out = new Uint8Array(cipherBytes.length);
  let prev = ivBytes;
  for (let offset = 0; offset < cipherBytes.length; offset += 16) {
    const block = cipherBytes.subarray(offset, offset + 16);
    const decrypted = aesDecryptBlock128(block, w);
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

function bytesToBase64(bytes: Uint8Array): string {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const b1 = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const b2 = i + 2 < bytes.length ? bytes[i + 2] : 0;
    out += alphabet[b0 >>> 2];
    out += alphabet[((b0 & 3) << 4) | (b1 >>> 4)];
    out += i + 1 < bytes.length ? alphabet[((b1 & 15) << 2) | (b2 >>> 6)] : "=";
    out += i + 2 < bytes.length ? alphabet[b2 & 63] : "=";
  }
  return out;
}

function aesEncryptBlock128(block: Uint8Array, w: Uint32Array): Uint8Array {
  let s = new Uint8Array(16);
  for (let c = 0; c < 4; c++) {
    const rk = w[c];
    for (let r = 0; r < 4; r++) {
      s[c * 4 + r] = block[c * 4 + r] ^ ((rk >>> (24 - r * 8)) & 255);
    }
  }
  for (let round = 1; round <= 10; round++) {
    for (let i = 0; i < 16; i++) s[i] = AES_SBOX[s[i]];
    const shifted = new Uint8Array(16);
    for (let c = 0; c < 4; c++) {
      for (let r = 0; r < 4; r++) {
        shifted[c * 4 + r] = s[((c + r) % 4) * 4 + r];
      }
    }
    s = shifted;
    if (round < 10) {
      for (let c = 0; c < 4; c++) {
        const a0 = s[c * 4], a1 = s[c * 4 + 1], a2 = s[c * 4 + 2], a3 = s[c * 4 + 3];
        s[c * 4]     = aesMul(a0, 2) ^ aesMul(a1, 3) ^ a2 ^ a3;
        s[c * 4 + 1] = a0 ^ aesMul(a1, 2) ^ aesMul(a2, 3) ^ a3;
        s[c * 4 + 2] = a0 ^ a1 ^ aesMul(a2, 2) ^ aesMul(a3, 3);
        s[c * 4 + 3] = aesMul(a0, 3) ^ a1 ^ a2 ^ aesMul(a3, 2);
      }
    }
    for (let c = 0; c < 4; c++) {
      const rk = w[round * 4 + c];
      for (let r = 0; r < 4; r++) {
        s[c * 4 + r] ^= (rk >>> (24 - r * 8)) & 255;
      }
    }
  }
  return s;
}

function aes128CbcEncrypt(plainBytes: Uint8Array, keyBytes: Uint8Array, ivBytes: Uint8Array): Uint8Array {
  const pad = 16 - (plainBytes.length % 16);
  const padded = new Uint8Array(plainBytes.length + pad);
  padded.set(plainBytes);
  padded.fill(pad, plainBytes.length);
  const w = aes128KeyExpansion(keyBytes);
  const out = new Uint8Array(padded.length);
  let prev = ivBytes;
  for (let offset = 0; offset < padded.length; offset += 16) {
    const block = new Uint8Array(16);
    for (let i = 0; i < 16; i++) block[i] = padded[offset + i] ^ prev[i];
    const enc = aesEncryptBlock128(block, w);
    out.set(enc, offset);
    prev = enc;
  }
  return out;
}

/* Minimal MD5 so the device ID matches the app's UUID.nameUUIDFromBytes(androidId). */
const MD5_K = new Int32Array([
  0xd76aa478, 0xe8c7b756, 0x242070db, 0xc1bdceee, 0xf57c0faf, 0x4787c62a, 0xa8304613, 0xfd469501,
  0x698098d8, 0x8b44f7af, 0xffff5bb1, 0x895cd7be, 0x6b901122, 0xfd987193, 0xa679438e, 0x49b40821,
  0xf61e2562, 0xc040b340, 0x265e5a51, 0xe9b6c7aa, 0xd62f105d, 0x02441453, 0xd8a1e681, 0xe7d3fbc8,
  0x21e1cde6, 0xc33707d6, 0xf4d50d87, 0x455a14ed, 0xa9e3e905, 0xfcefa3f8, 0x676f02d9, 0x8d2a4c8a,
  0xfffa3942, 0x8771f681, 0x6d9d6122, 0xfde5380c, 0xa4beea44, 0x4bdecfa9, 0xf6bb4b60, 0xbebfbc70,
  0x289b7ec6, 0xeaa127fa, 0xd4ef3085, 0x04881d05, 0xd9d4d039, 0xe6db99e5, 0x1fa27cf8, 0xc4ac5665,
  0xf4292244, 0x432aff97, 0xab9423a7, 0xfc93a039, 0x655b59c3, 0x8f0ccc92, 0xffeff47d, 0x85845dd1,
  0x6fa87e4f, 0xfe2ce6e0, 0xa3014314, 0x4e0811a1, 0xf7537e82, 0xbd3af235, 0x2ad7d2bb, 0xeb86d391,
]);
const MD5_S = [
  7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22,
  5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
  4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23,
  6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21,
];

function md5Bytes(input: Uint8Array): Uint8Array {
  const len = input.length;
  const paddedLen = (((len + 8) >>> 6) + 1) << 6;
  const msg = new Uint8Array(paddedLen);
  msg.set(input);
  msg[len] = 0x80;
  const bitLen = len * 8;
  msg[paddedLen - 8] = bitLen & 255;
  msg[paddedLen - 7] = (bitLen >>> 8) & 255;
  msg[paddedLen - 6] = (bitLen >>> 16) & 255;
  msg[paddedLen - 5] = (bitLen >>> 24) & 255;
  let a0 = 0x67452301, b0 = 0xefcdab89 | 0, c0 = 0x98badcfe | 0, d0 = 0x10325476;
  const M = new Int32Array(16);
  for (let off = 0; off < paddedLen; off += 64) {
    for (let i = 0; i < 16; i++) {
      M[i] = msg[off + i * 4] | (msg[off + i * 4 + 1] << 8) | (msg[off + i * 4 + 2] << 16) | (msg[off + i * 4 + 3] << 24);
    }
    let A = a0, B = b0, C = c0, D = d0;
    for (let i = 0; i < 64; i++) {
      let F: number, g: number;
      if (i < 16) { F = (B & C) | (~B & D); g = i; }
      else if (i < 32) { F = (D & B) | (~D & C); g = (5 * i + 1) % 16; }
      else if (i < 48) { F = B ^ C ^ D; g = (3 * i + 5) % 16; }
      else { F = C ^ (B | ~D); g = (7 * i) % 16; }
      const sum = (F + A + MD5_K[i] + M[g]) | 0;
      A = D; D = C; C = B;
      B = (B + ((sum << MD5_S[i]) | (sum >>> (32 - MD5_S[i])))) | 0;
    }
    a0 = (a0 + A) | 0; b0 = (b0 + B) | 0; c0 = (c0 + C) | 0; d0 = (d0 + D) | 0;
  }
  const out = new Uint8Array(16);
  const words = [a0, b0, c0, d0];
  for (let i = 0; i < 4; i++) {
    out[i * 4] = words[i] & 255;
    out[i * 4 + 1] = (words[i] >>> 8) & 255;
    out[i * 4 + 2] = (words[i] >>> 16) & 255;
    out[i * 4 + 3] = (words[i] >>> 24) & 255;
  }
  return out;
}

function uuidV3(seed: string): string {
  const h = md5Bytes(utf8ToBytes(seed));
  h[6] = (h[6] & 0x0f) | 0x30;
  h[8] = (h[8] & 0x3f) | 0x80;
  let hex = "";
  for (let i = 0; i < h.length; i++) hex += (h[i] + 0x100).toString(16).slice(1);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function randomHex(length: number): string {
  let out = "";
  for (let i = 0; i < length; i++) out += Math.floor(Math.random() * 16).toString(16);
  return out;
}

function base64ToBytes(b64: string): Uint8Array {
  const clean = b64.replace(/\s/g, "").replace(/=+$/, "");
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  if (clean.length % 4 === 1 || /[^A-Za-z0-9+/]/.test(clean)) {
    throw new Error("CastleTV: invalid base64 response");
  }
  const bytes = new Uint8Array(Math.floor(clean.length * 6 / 8));
  let value = 0, bits = 0, offset = 0;
  for (let i = 0; i < clean.length; i++) {
    value = (value << 6) | alphabet.indexOf(clean[i]);
    bits += 6;
    if (bits >= 8) { bits -= 8; bytes[offset++] = (value >>> bits) & 255; }
  }
  return bytes;
}

function utf8ToBytes(str: string): Uint8Array {
  if (typeof TextEncoder !== "undefined") {
    return new TextEncoder().encode(str);
  }
  if (typeof Buffer !== "undefined") {
    return new Uint8Array(Buffer.from(str, "utf8"));
  }
  const escaped = unescape(encodeURIComponent(str));
  const bytes = new Uint8Array(escaped.length);
  for (let i = 0; i < escaped.length; i++) {
    bytes[i] = escaped.charCodeAt(i);
  }
  return bytes;
}

function bytesToUtf8(bytes: Uint8Array): string {
  // QuickJS's TextDecoder shim concatenates one byte at a time. Avoid that
  // quadratic path for both the encrypted HTTP body and decrypted catalog.
  const chunks: string[] = [];
  for (let offset = 0; offset < bytes.length; offset += 8192) {
    chunks.push(String.fromCharCode.apply(null, Array.from(bytes.subarray(offset, offset + 8192))));
  }
  return decodeURIComponent(escape(chunks.join("")));
}

function decodeResponseBody(body: any): any {
  if (body instanceof ArrayBuffer) return bytesToUtf8(new Uint8Array(body));
  if (ArrayBuffer.isView(body)) {
    return bytesToUtf8(new Uint8Array(body.buffer, body.byteOffset, body.byteLength));
  }
  return body;
}

/** AES-128 key = decode_b64(securityKey) + "T!BgJB", padded/truncated to 16 bytes. */
export function deriveKey(securityKeyB64: string): Uint8Array {
  const decBytes = base64ToBytes(securityKeyB64);
  const suffixBytes = utf8ToBytes(SUFFIX);
  const key = new Uint8Array(16);
  let idx = 0;
  for (let i = 0; i < decBytes.length && idx < 16; i++) {
    key[idx++] = decBytes[i];
  }
  for (let i = 0; i < suffixBytes.length && idx < 16; i++) {
    key[idx++] = suffixBytes[i];
  }
  return key;
}

/** Decrypt an AES-128-CBC / PKCS7 base64 payload. Returns the UTF-8 plaintext. */
export function decryptCBC(cipherB64: string, key: Uint8Array): string {
  const cipherBytes = base64ToBytes(cipherB64);
  const plainBytes = aes128CbcDecrypt(cipherBytes, key, key);
  const text = bytesToUtf8(plainBytes);
  if (!text) {
    throw new Error("CastleTV: AES decrypt produced empty output");
  }
  return text;
}

/** Encrypt an AES-128-CBC / PKCS7 UTF-8 payload to base64. */
export function encryptCBC(plainText: string, key: Uint8Array): string {
  const plainBytes = utf8ToBytes(plainText);
  return bytesToBase64(aes128CbcEncrypt(plainBytes, key, key));
}

/** Wraps 16+ digit IDs in quotes so JSON.parse doesn’t lose precision. */
export function castleSafeParse(text: string): any {
  const cleaned = String(text).replace(
    /"([A-Za-z0-9_]*Id|id)"\s*:\s*(-?\d+)/g,
    '"$1":"$2"'
  );
  return JSON.parse(cleaned);
}

/* ================================================================== */
/* Security key cache                                                 */
/* ================================================================== */
let cachedKey: Uint8Array | null = null;
let cachedKeyAt = 0;
const KEY_TTL = 5 * 60 * 1000;

async function getSecurityKey(ctx: ProviderContext): Promise<Uint8Array> {
  const now = Date.now();
  if (cachedKey && now - cachedKeyAt < KEY_TTL) return cachedKey;

  const base = await getApiBase();
  const url = `${base}/v0.1/system/getSecurityKey/1?channel=${CHANNEL}&clientType=${CLIENT_TYPE}&lang=${LANG}`;
  const res = await ctx.axios.get(url, { headers: { "User-Agent": UA }, responseType: "arraybuffer" });
  const responseBody = decodeResponseBody(res.data);
  const data = typeof responseBody === "string" ? JSON.parse(responseBody) : responseBody;
  if (!data || data.code !== 200 || !data.data) {
    throw new Error("CastleTV: failed to fetch security key");
  }
  cachedKey   = deriveKey(data.data);
  cachedKeyAt = now;
  return cachedKey;
}

/* ================================================================== */
/* Device registration (share-init ainit) + request auth headers      */
/* ================================================================== */
let cachedGuid: string | null = null;
let cachedDeviceId: string | null = null;

async function kvGet(ctx: ProviderContext, key: string): Promise<any> {
  try {
    const store = (ctx as any).kvStore;
    return store ? await store.get(key) : undefined;
  } catch {
    return undefined;
  }
}

async function kvSet(ctx: ProviderContext, key: string, value: unknown): Promise<void> {
  try {
    const store = (ctx as any).kvStore;
    if (store) await store.set(key, value);
  } catch { /* ignore storage errors */ }
}

async function getDeviceId(ctx: ProviderContext): Promise<string> {
  if (cachedDeviceId) return cachedDeviceId;
  let id = await kvGet(ctx, DEVICE_KEY);
  if (typeof id !== "string" || !id) {
    // The app derives a v3 UUID from the device's Android ID; use a stable random seed.
    id = uuidV3(randomHex(16));
    await kvSet(ctx, DEVICE_KEY, id);
  }
  cachedDeviceId = id;
  return id;
}

async function getGuid(ctx: ProviderContext, signal?: AbortSignal): Promise<string> {
  if (cachedGuid) return cachedGuid;
  const stored = await kvGet(ctx, GUID_KEY);
  if (typeof stored === "string" && stored) {
    cachedGuid = stored;
    return stored;
  }

  const key = await getSecurityKey(ctx);
  const base = await getApiBase();
  const reportKey = utf8ToBytes(REPORT_KEY);
  const report = JSON.stringify({ buildTime: String(Date.now()) });
  const val = encryptCBC(report, reportKey);
  const res = await ctx.axios.post(
    `${base}/share-init/v1.8.7/init/ainit?clientType=1`,
    JSON.stringify({ val }),
    {
      headers: { "User-Agent": UA, "Content-Type": "application/json; charset=utf-8" },
      responseType: "arraybuffer",
      ...(signal ? { signal } : {}),
    },
  );
  const env = await unwrap(res.data, key);
  const guid = env?.data?.guid;
  if (!guid) throw new Error("CastleTV: device registration failed");
  cachedGuid = String(guid);
  await kvSet(ctx, GUID_KEY, cachedGuid);
  return cachedGuid;
}

async function getAuthHeaders(ctx: ProviderContext, signal?: AbortSignal): Promise<Record<string, string>> {
  const guid = await getGuid(ctx, signal);
  const deviceId = await getDeviceId(ctx);
  return {
    version: VERSION,
    clientType: CLIENT_TYPE,
    deviceId,
    guid,
    channel: CHANNEL,
    timestamp: String(Date.now()),
    nonce: randomHex(32),
  };
}

/* ================================================================== */
/* HTTP + envelope unwrapping                                         */
/* ================================================================== */
function extractCipher(body: any): string {
  try {
    const j = typeof body === "string" ? JSON.parse(body) : body;
    if (j && typeof j.data === "string") return j.data;
  } catch { /* raw body */ }
  return String(body).trim();
}

async function unwrap(body: any, key: Uint8Array): Promise<any> {
  body = decodeResponseBody(body);
  try {
    const j = typeof body === "string" ? JSON.parse(body) : body;
    if (j && typeof j === "object" && j.data && typeof j.data === "object") return j;
  } catch { /* ignore */ }

  const cipher = extractCipher(body);
  try {
    const d = JSON.parse(cipher);
    if (d && typeof d === "object") return d;
  } catch { /* ignore */ }

  const plain = decryptCBC(cipher, key);
  return castleSafeParse(plain);
}

export async function fetchDecrypted(url: string, ctx: ProviderContext, signal?: AbortSignal): Promise<any> {
  const key = await getSecurityKey(ctx);
  const res = await ctx.axios.get(url, {
    headers: { "User-Agent": UA },
    responseType: "arraybuffer",
    ...(signal ? { signal } : {}),
  });
  return unwrap(res.data, key);
}

export async function postDecrypted(
  url: string,
  body: any,
  ctx: ProviderContext,
  signal?: AbortSignal,
  extraHeaders: Record<string, string> = {},
): Promise<any> {
  const key = await getSecurityKey(ctx);
  const res = await ctx.axios.post(url, body, {
    headers: { "User-Agent": UA, "Content-Type": "application/json; charset=utf-8", ...extraHeaders },
    responseType: "arraybuffer",
    ...(signal ? { signal } : {}),
  });
  return unwrap(res.data, key);
}

/* ================================================================== */
/* Envelope helpers                                                   */
/* ================================================================== */
export function pickDetails(env: any): any {
  const outer = env?.data;
  if (!outer || typeof outer !== "object") return {};
  const inner = outer.data;
  if (inner && typeof inner === "object" &&
      (inner.title || inner.episodes || inner.seasons || inner.id)) {
    return inner;
  }
  return outer;
}

export function pickRows(env: any): any[] {
  const d = env?.data;
  if (!d) return [];
  if (Array.isArray(d.rows)) return d.rows;
  if (Array.isArray(d.data?.rows)) return d.data.rows;
  return [];
}

/* ================================================================== */
/* API wrappers                                                       */
/* ================================================================== */
export async function apiHome(page: number, ctx: ProviderContext, signal?: AbortSignal) {
  const base = await getApiBase();
  const url = `${base}/film-api/v0.1/category/home?channel=${CHANNEL}&clientType=${CLIENT_TYPE}&clientType=${CLIENT_TYPE}&lang=${LANG}&locationId=${LOCATION_ID}&mode=${MODE}&packageName=${PACKAGE}&page=${page}&size=30`;
  return fetchDecrypted(url, ctx, signal);
}

export async function apiSearch(query: string, page: number, ctx: ProviderContext, signal?: AbortSignal) {
  const base = await getApiBase();
  const url = `${base}/film-api/v1.1.0/movie/searchByKeyword?channel=${CHANNEL}&clientType=${CLIENT_TYPE}&clientType=${CLIENT_TYPE}&keyword=${encodeURIComponent(query)}&lang=${LANG}&mode=${MODE}&packageName=${PACKAGE}&page=${page}&size=30`;
  return fetchDecrypted(url, ctx, signal);
}

export async function apiMovieDetails(movieId: string | number, ctx: ProviderContext, signal?: AbortSignal) {
  const base = await getApiBase();
  const url = `${base}/film-api/v1.9.9/movie?channel=${CHANNEL}&clientType=${CLIENT_TYPE}&clientType=${CLIENT_TYPE}&lang=${LANG}&movieId=${encodeURIComponent(String(movieId))}&packageName=${PACKAGE}`;
  return fetchDecrypted(url, ctx, signal);
}

export async function apiVideoUrl(
  movieId: string | number,
  episodeId: string | number,
  resolution: string,
  languageId: string | number | null,
  ctx: ProviderContext,
  signal?: AbortSignal,
) {
  const base = await getApiBase();
  const url = `${base}/film-api/v2.0.7/movie/getVideo2?clientType=${CLIENT_TYPE}&packageName=${PACKAGE}&channel=${CHANNEL}&lang=${LANG}`;
  const body: any = {
    mode: MODE,
    appMarket: APP_MARKET,
    clientType: CLIENT_TYPE,
    woolUser: "false",
    apkSignKey: APK_SIGN,
    androidVersion: ANDROID_VER,
    movieId: String(movieId),
    episodeId: String(episodeId),
    isNewUser: "true",
    resolution: String(resolution),
    useVipCdn: "false",
    networkType: "wifi",
    secure: "0",
    packageName: PACKAGE,
  };
  if (languageId != null && languageId !== "") body.languageId = String(languageId);
  const headers = await getAuthHeaders(ctx, signal);
  return postDecrypted(url, body, ctx, signal, headers);
}

/* ================================================================== */
/* URL scheme                                                         */
/* ================================================================== */
export function mediaLink(id: string | number) {
  return `castle://media/${encodeURIComponent(String(id))}`;
}

export function seasonLink(movieId: string | number) {
  return `castle://season/${encodeURIComponent(String(movieId))}`;
}

export function playLink(movieId: string | number, episodeId: string | number) {
  return `castle://play/${encodeURIComponent(String(movieId))}_${encodeURIComponent(String(episodeId))}`;
}

export function parseMediaLink(link: string): string {
  const raw = String(link || "").trim();
  if (raw.startsWith("castle://media/")) return decodeURIComponent(raw.substring("castle://media/".length));
  const tail = raw.substring(raw.lastIndexOf("/") + 1);
  return tail || raw;
}

export function parseSeasonLink(link: string): string {
  const raw = String(link || "").trim();
  if (raw.startsWith("castle://season/")) return decodeURIComponent(raw.substring("castle://season/".length));
  return raw;
}

export function parsePlayLink(link: string): { movieId: string; episodeId: string } {
  const raw = String(link || "").trim();
  let payload = raw;
  if (raw.startsWith("castle://play/")) payload = decodeURIComponent(raw.substring("castle://play/".length));
  const idx = payload.indexOf("_");
  if (idx === -1) return { movieId: payload, episodeId: "" };
  return { movieId: payload.substring(0, idx), episodeId: payload.substring(idx + 1) };
}
