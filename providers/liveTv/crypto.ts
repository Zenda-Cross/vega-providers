// Pure-JS UTF-8, Base64/Base64Url, and AES-256-CBC helpers compatible with Node, Hermes, and QuickJS-NG.

const B64_ALPHA = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
const B64_REV = new Int16Array(128).fill(-1);
for (let i = 0; i < B64_ALPHA.length; i++) B64_REV[B64_ALPHA.charCodeAt(i)] = i;

export function decodeUtf8(bytes: Uint8Array): string {
  if (typeof TextDecoder === "function") {
    return new TextDecoder("utf-8").decode(bytes);
  }
  const CHUNK = 512;
  const chunks: string[] = [];
  const buf = new Array<number>(CHUNK);
  let len = 0;
  let i = 0;
  while (i < bytes.length) {
    const b = bytes[i++];
    let cp = b;
    if (b >= 0xf0 && i + 2 < bytes.length) {
      cp =
        ((b & 0x07) << 18) |
        ((bytes[i++] & 0x3f) << 12) |
        ((bytes[i++] & 0x3f) << 6) |
        (bytes[i++] & 0x3f);
    } else if (b >= 0xe0 && i + 1 < bytes.length) {
      cp = ((b & 0x0f) << 12) | ((bytes[i++] & 0x3f) << 6) | (bytes[i++] & 0x3f);
    } else if (b >= 0xc0 && i < bytes.length) {
      cp = ((b & 0x1f) << 6) | (bytes[i++] & 0x3f);
    }
    if (cp > 0xffff) {
      cp -= 0x10000;
      buf[len++] = 0xd800 + (cp >> 10);
      if (len === CHUNK) {
        chunks.push(String.fromCharCode.apply(null, buf));
        len = 0;
      }
      buf[len++] = 0xdc00 + (cp & 0x3ff);
    } else {
      buf[len++] = cp;
    }
    if (len === CHUNK) {
      chunks.push(String.fromCharCode.apply(null, buf));
      len = 0;
    }
  }
  if (len > 0) {
    chunks.push(String.fromCharCode.apply(null, buf.slice(0, len)));
  }
  return chunks.join("");
}

export function encodeUtf8(text: string): Uint8Array {
  const bytes: number[] = [];
  for (let i = 0; i < text.length; i++) {
    let cp = text.charCodeAt(i);
    if (cp >= 0xd800 && cp <= 0xdbff && i + 1 < text.length) {
      const next = text.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        cp = 0x10000 + ((cp - 0xd800) << 10) + (next - 0xdc00);
        i++;
      }
    }
    if (cp < 0x80) {
      bytes.push(cp);
    } else if (cp < 0x800) {
      bytes.push(0xc0 | (cp >> 6), 0x80 | (cp & 0x3f));
    } else if (cp < 0x10000) {
      bytes.push(0xe0 | (cp >> 12), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
    } else {
      bytes.push(
        0xf0 | (cp >> 18),
        0x80 | ((cp >> 12) & 0x3f),
        0x80 | ((cp >> 6) & 0x3f),
        0x80 | (cp & 0x3f),
      );
    }
  }
  return new Uint8Array(bytes);
}

export function decodeResponseText(data: unknown): string {
  if (typeof data === "string") return data;
  if (!data) return "";
  if (ArrayBuffer.isView(data)) {
    return decodeUtf8(new Uint8Array(data.buffer, data.byteOffset, data.byteLength));
  }
  if (typeof ArrayBuffer !== "undefined" && data instanceof ArrayBuffer) {
    return decodeUtf8(new Uint8Array(data));
  }
  return String(data);
}

export function base64Decode(input: string): Uint8Array {
  const clean = input.replace(/[\r\n\s=]/g, "").replace(/-/g, "+").replace(/_/g, "/");
  const out = new Uint8Array((clean.length * 3) >> 2);
  let p = 0;
  for (let i = 0; i < clean.length; i += 4) {
    const c0 = B64_REV[clean.charCodeAt(i)] ?? 0;
    const c1 = B64_REV[clean.charCodeAt(i + 1)] ?? 0;
    const c2 = i + 2 < clean.length ? (B64_REV[clean.charCodeAt(i + 2)] ?? -1) : -1;
    const c3 = i + 3 < clean.length ? (B64_REV[clean.charCodeAt(i + 3)] ?? -1) : -1;
    out[p++] = (c0 << 2) | (c1 >> 4);
    if (c2 >= 0) out[p++] = ((c1 & 0x0f) << 4) | (c2 >> 2);
    if (c3 >= 0) out[p++] = ((c2 & 0x03) << 6) | c3;
  }
  return p === out.length ? out : out.subarray(0, p);
}

export function base64UrlEncode(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const b1 = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const b2 = i + 2 < bytes.length ? bytes[i + 2] : 0;
    out += B64_ALPHA[b0 >> 2];
    out += B64_ALPHA[((b0 & 3) << 4) | (b1 >> 4)];
    if (i + 1 < bytes.length) out += B64_ALPHA[((b1 & 15) << 2) | (b2 >> 6)];
    if (i + 2 < bytes.length) out += B64_ALPHA[b2 & 63];
  }
  return out.replace(/\+/g, "-").replace(/\//g, "_");
}

export function bytesToHex(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, "0");
  }
  return out;
}

export function hexToBytes(hex: string): Uint8Array {
  const out = new Uint8Array(hex.length >> 1);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

export function normalizeDrmHex(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.replace(/-/g, "").trim();
  if (!trimmed || /^null$/i.test(trimmed)) return null;
  if (/^[0-9a-f]{32}$/i.test(trimmed)) return trimmed.toLowerCase();
  try {
    const hex = bytesToHex(base64Decode(value));
    return /^[0-9a-f]{32}$/i.test(hex) ? hex.toLowerCase() : null;
  } catch {
    return null;
  }
}

// Standard AES S-box and inverse S-box for pure-JS AES-CBC decryption.
const SBOX = new Uint8Array([
  0x63,0x7c,0x77,0x7b,0xf2,0x6b,0x6f,0xc5,0x30,0x01,0x67,0x2b,0xfe,0xd7,0xab,0x76,
  0xca,0x82,0xc9,0x7d,0xfa,0x59,0x47,0xf0,0xad,0xd4,0xa2,0xaf,0x9c,0xa4,0x72,0xc0,
  0xb7,0xfd,0x93,0x26,0x36,0x3f,0xf7,0xcc,0x34,0xa5,0xe5,0xf1,0x71,0xd8,0x31,0x15,
  0x04,0xc7,0x23,0xc3,0x18,0x96,0x05,0x9a,0x07,0x12,0x80,0xe2,0xeb,0x27,0xb2,0x75,
  0x09,0x83,0x2c,0x1a,0x1b,0x6e,0x5a,0xa0,0x52,0x3b,0xd6,0xb3,0x29,0xe3,0x2f,0x84,
  0x53,0xd1,0x00,0xed,0x20,0xfc,0xb1,0x5b,0x6a,0xcb,0xbe,0x39,0x4a,0x4c,0x58,0xcf,
  0xd0,0xef,0xaa,0xfb,0x43,0x4d,0x33,0x85,0x45,0xf9,0x02,0x7f,0x50,0x3c,0x9f,0xa8,
  0x51,0xa3,0x40,0x8f,0x92,0x9d,0x38,0xf5,0xbc,0xb6,0xda,0x21,0x10,0xff,0xf3,0xd2,
  0xcd,0x0c,0x13,0xec,0x5f,0x97,0x44,0x17,0xc4,0xa7,0x7e,0x3d,0x64,0x5d,0x19,0x73,
  0x60,0x81,0x4f,0xdc,0x22,0x2a,0x90,0x88,0x46,0xee,0xb8,0x14,0xde,0x5e,0x0b,0xdb,
  0xe0,0x32,0x3a,0x0a,0x49,0x06,0x24,0x5c,0xc2,0xd3,0xac,0x62,0x91,0x95,0xe4,0x79,
  0xe7,0xc8,0x37,0x6d,0x8d,0xd5,0x4e,0xa9,0x6c,0x56,0xf4,0xea,0x65,0x7a,0xae,0x08,
  0xba,0x78,0x25,0x2e,0x1c,0xa6,0xb4,0xc6,0xe8,0xdd,0x74,0x1f,0x4b,0xbd,0x8b,0x8a,
  0x70,0x3e,0xb5,0x66,0x48,0x03,0xf6,0x0e,0x61,0x35,0x57,0xb9,0x86,0xc1,0x1d,0x9e,
  0xe1,0xf8,0x98,0x11,0x69,0xd9,0x8e,0x94,0x9b,0x1e,0x87,0xe9,0xce,0x55,0x28,0xdf,
  0x8c,0xa1,0x89,0x0d,0xbf,0xe6,0x42,0x68,0x41,0x99,0x2d,0x0f,0xb0,0x54,0xbb,0x16,
]);

const INV_SBOX = new Uint8Array(256);
for (let i = 0; i < 256; i++) INV_SBOX[SBOX[i]] = i;

const RCON = [0x01, 0x02, 0x04, 0x08, 0x10, 0x20, 0x40, 0x80, 0x1b, 0x36];

// Precomputed GF(2^8) multiplication tables for fast pure-JS AES-CBC InvMixColumns.
const MUL_09 = new Uint8Array(256);
const MUL_0B = new Uint8Array(256);
const MUL_0D = new Uint8Array(256);
const MUL_0E = new Uint8Array(256);

function mulSlow(a: number, b: number): number {
  let res = 0;
  let aa = a;
  let bb = b;
  while (bb) {
    if (bb & 1) res ^= aa;
    aa = ((aa << 1) ^ (aa & 0x80 ? 0x1b : 0)) & 0xff;
    bb >>= 1;
  }
  return res;
}

for (let i = 0; i < 256; i++) {
  MUL_09[i] = mulSlow(i, 0x09);
  MUL_0B[i] = mulSlow(i, 0x0b);
  MUL_0D[i] = mulSlow(i, 0x0d);
  MUL_0E[i] = mulSlow(i, 0x0e);
}

function expandAesKey(key: Uint8Array): { rk: Uint8Array; nr: number } {
  const nk = key.length >> 2;
  const nr = nk + 6;
  const rk = new Uint8Array(16 * (nr + 1));
  rk.set(key);
  let i = nk;
  const temp = new Uint8Array(4);
  while (i < 4 * (nr + 1)) {
    temp[0] = rk[(i - 1) * 4];
    temp[1] = rk[(i - 1) * 4 + 1];
    temp[2] = rk[(i - 1) * 4 + 2];
    temp[3] = rk[(i - 1) * 4 + 3];
    if (i % nk === 0) {
      const t = temp[0];
      temp[0] = SBOX[temp[1]] ^ RCON[i / nk - 1];
      temp[1] = SBOX[temp[2]];
      temp[2] = SBOX[temp[3]];
      temp[3] = SBOX[t];
    } else if (nk > 6 && i % nk === 4) {
      temp[0] = SBOX[temp[0]];
      temp[1] = SBOX[temp[1]];
      temp[2] = SBOX[temp[2]];
      temp[3] = SBOX[temp[3]];
    }
    for (let j = 0; j < 4; j++) {
      rk[i * 4 + j] = rk[(i - nk) * 4 + j] ^ temp[j];
    }
    i++;
  }
  return { rk, nr };
}

export function aesCbcDecrypt(ciphertext: Uint8Array, key: Uint8Array, iv: Uint8Array): Uint8Array {
  if (ciphertext.length === 0 || ciphertext.length % 16 !== 0) {
    throw new Error("Invalid AES-CBC ciphertext length");
  }
  const { rk, nr } = expandAesKey(key);
  const out = new Uint8Array(ciphertext.length);
  const s = new Uint8Array(16);
  const nrOff = nr * 16;

  let prev0 = iv[0], prev1 = iv[1], prev2 = iv[2], prev3 = iv[3];
  let prev4 = iv[4], prev5 = iv[5], prev6 = iv[6], prev7 = iv[7];
  let prev8 = iv[8], prev9 = iv[9], prev10 = iv[10], prev11 = iv[11];
  let prev12 = iv[12], prev13 = iv[13], prev14 = iv[14], prev15 = iv[15];

  for (let offset = 0; offset < ciphertext.length; offset += 16) {
    const c0 = ciphertext[offset], c1 = ciphertext[offset + 1], c2 = ciphertext[offset + 2], c3 = ciphertext[offset + 3];
    const c4 = ciphertext[offset + 4], c5 = ciphertext[offset + 5], c6 = ciphertext[offset + 6], c7 = ciphertext[offset + 7];
    const c8 = ciphertext[offset + 8], c9 = ciphertext[offset + 9], c10 = ciphertext[offset + 10], c11 = ciphertext[offset + 11];
    const c12 = ciphertext[offset + 12], c13 = ciphertext[offset + 13], c14 = ciphertext[offset + 14], c15 = ciphertext[offset + 15];

    s[0] = c0 ^ rk[nrOff]; s[1] = c1 ^ rk[nrOff + 1]; s[2] = c2 ^ rk[nrOff + 2]; s[3] = c3 ^ rk[nrOff + 3];
    s[4] = c4 ^ rk[nrOff + 4]; s[5] = c5 ^ rk[nrOff + 5]; s[6] = c6 ^ rk[nrOff + 6]; s[7] = c7 ^ rk[nrOff + 7];
    s[8] = c8 ^ rk[nrOff + 8]; s[9] = c9 ^ rk[nrOff + 9]; s[10] = c10 ^ rk[nrOff + 10]; s[11] = c11 ^ rk[nrOff + 11];
    s[12] = c12 ^ rk[nrOff + 12]; s[13] = c13 ^ rk[nrOff + 13]; s[14] = c14 ^ rk[nrOff + 14]; s[15] = c15 ^ rk[nrOff + 15];

    for (let round = nr - 1; round >= 1; round--) {
      let t = s[13]; s[13] = s[9]; s[9] = s[5]; s[5] = s[1]; s[1] = t;
      t = s[2]; s[2] = s[10]; s[10] = t;
      t = s[6]; s[6] = s[14]; s[14] = t;
      t = s[3]; s[3] = s[7]; s[7] = s[11]; s[11] = s[15]; s[15] = t;

      const rOff = round * 16;
      for (let i = 0; i < 16; i += 4) {
        const a0 = INV_SBOX[s[i]] ^ rk[rOff + i];
        const a1 = INV_SBOX[s[i + 1]] ^ rk[rOff + i + 1];
        const a2 = INV_SBOX[s[i + 2]] ^ rk[rOff + i + 2];
        const a3 = INV_SBOX[s[i + 3]] ^ rk[rOff + i + 3];
        s[i] = MUL_0E[a0] ^ MUL_0B[a1] ^ MUL_0D[a2] ^ MUL_09[a3];
        s[i + 1] = MUL_09[a0] ^ MUL_0E[a1] ^ MUL_0B[a2] ^ MUL_0D[a3];
        s[i + 2] = MUL_0D[a0] ^ MUL_09[a1] ^ MUL_0E[a2] ^ MUL_0B[a3];
        s[i + 3] = MUL_0B[a0] ^ MUL_0D[a1] ^ MUL_09[a2] ^ MUL_0E[a3];
      }
    }

    let t = s[13]; s[13] = s[9]; s[9] = s[5]; s[5] = s[1]; s[1] = t;
    t = s[2]; s[2] = s[10]; s[10] = t;
    t = s[6]; s[6] = s[14]; s[14] = t;
    t = s[3]; s[3] = s[7]; s[7] = s[11]; s[11] = s[15]; s[15] = t;

    out[offset] = (INV_SBOX[s[0]] ^ rk[0]) ^ prev0;
    out[offset + 1] = (INV_SBOX[s[1]] ^ rk[1]) ^ prev1;
    out[offset + 2] = (INV_SBOX[s[2]] ^ rk[2]) ^ prev2;
    out[offset + 3] = (INV_SBOX[s[3]] ^ rk[3]) ^ prev3;
    out[offset + 4] = (INV_SBOX[s[4]] ^ rk[4]) ^ prev4;
    out[offset + 5] = (INV_SBOX[s[5]] ^ rk[5]) ^ prev5;
    out[offset + 6] = (INV_SBOX[s[6]] ^ rk[6]) ^ prev6;
    out[offset + 7] = (INV_SBOX[s[7]] ^ rk[7]) ^ prev7;
    out[offset + 8] = (INV_SBOX[s[8]] ^ rk[8]) ^ prev8;
    out[offset + 9] = (INV_SBOX[s[9]] ^ rk[9]) ^ prev9;
    out[offset + 10] = (INV_SBOX[s[10]] ^ rk[10]) ^ prev10;
    out[offset + 11] = (INV_SBOX[s[11]] ^ rk[11]) ^ prev11;
    out[offset + 12] = (INV_SBOX[s[12]] ^ rk[12]) ^ prev12;
    out[offset + 13] = (INV_SBOX[s[13]] ^ rk[13]) ^ prev13;
    out[offset + 14] = (INV_SBOX[s[14]] ^ rk[14]) ^ prev14;
    out[offset + 15] = (INV_SBOX[s[15]] ^ rk[15]) ^ prev15;

    prev0 = c0; prev1 = c1; prev2 = c2; prev3 = c3;
    prev4 = c4; prev5 = c5; prev6 = c6; prev7 = c7;
    prev8 = c8; prev9 = c9; prev10 = c10; prev11 = c11;
    prev12 = c12; prev13 = c13; prev14 = c14; prev15 = c15;
  }

  const pad = out[out.length - 1];
  if (pad < 1 || pad > 16) throw new Error("Invalid PKCS7 padding");
  for (let i = out.length - pad; i < out.length; i++) {
    if (out[i] !== pad) throw new Error("Invalid PKCS7 padding");
  }
  return out.subarray(0, out.length - pad);
}

/**
 * Decrypts Cricify/LIVETV self-contained playlist payloads (plain M3U, hex-rotated
 * AES-128-CBC, or base64 AES-256-CBC with embedded IV at [10..34] and key at [len-54..len-10]).
 */
export function decryptPlaylistPayload(content: string): string {
  const trimmed = content.trim();
  if (
    trimmed.startsWith("#EXTM3U") ||
    trimmed.startsWith("#EXTINF") ||
    trimmed.startsWith("#DATE") ||
    trimmed.startsWith("#KODIPROP") ||
    trimmed.length < 79
  ) {
    return content;
  }

  const prefix = trimmed.slice(0, 3);
  const suffix = trimmed.slice(trimmed.length - 3);
  const shift = parseInt(trimmed[3], 16);
  if (
    prefix.split("").reverse().join("") === suffix &&
    !Number.isNaN(shift) &&
    shift >= 0 &&
    shift <= 15
  ) {
    const hexStr = trimmed.slice(4, trimmed.length - 3);
    if (hexStr.length >= 64 && hexStr.length % 2 === 0 && /^[0-9a-fA-F]+$/.test(hexStr)) {
      try {
        const rotated =
          shift === 0 ? hexStr : hexStr.slice(shift) + hexStr.slice(0, shift);
        const raw = hexToBytes(rotated);
        const key = raw.subarray(0, 16);
        const iv = raw.subarray(16, 32);
        const decrypted = decodeUtf8(aesCbcDecrypt(raw, key, iv));
        const extIndex = decrypted.indexOf("#EXT");
        return extIndex >= 0 ? decrypted.slice(extIndex) : decrypted;
      } catch {
        // Fall through to base64 format below.
      }
    }
  }

  try {
    const part1 = trimmed.slice(0, 10);
    const ivB64 = trimmed.slice(10, 34);
    const part2 = trimmed.slice(34, trimmed.length - 54);
    const keyB64 = trimmed.slice(trimmed.length - 54, trimmed.length - 10);
    const part3 = trimmed.slice(trimmed.length - 10);
    const iv = base64Decode(ivB64);
    const key = base64Decode(keyB64);
    const ct = base64Decode(part1 + part2 + part3);
    return decodeUtf8(aesCbcDecrypt(ct, key, iv));
  } catch {
    return content;
  }
}
