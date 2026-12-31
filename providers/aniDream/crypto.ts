import { ProviderContext } from "../types";

export interface SealedPayload {
  v: number;
  epk: string;
  iv: string;
  ct: string;
}

const STREAM_INFO_BYTES = encodeUtf8("anidream-stream-v1");
const ZERO_SALT_32 = new Uint8Array(32);

const B64_ALPHABET =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
const B64_REV = new Int16Array(128).fill(-1);
for (let i = 0; i < B64_ALPHABET.length; i++) {
  B64_REV[B64_ALPHABET.charCodeAt(i)] = i;
}

export function encodeUtf8(str: string): Uint8Array {
  const bytes: number[] = [];
  for (let i = 0; i < str.length; i++) {
    let cp = str.charCodeAt(i);
    if (cp < 0x80) {
      bytes.push(cp);
    } else if (cp < 0x800) {
      bytes.push(0xc0 | (cp >> 6), 0x80 | (cp & 0x3f));
    } else if (cp >= 0xd800 && cp <= 0xdbff && i + 1 < str.length) {
      const next = str.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        cp = 0x10000 + ((cp - 0xd800) << 10) + (next - 0xdc00);
        i++;
        bytes.push(
          0xf0 | (cp >> 18),
          0x80 | ((cp >> 12) & 0x3f),
          0x80 | ((cp >> 6) & 0x3f),
          0x80 | (cp & 0x3f),
        );
      } else {
        bytes.push(0xef, 0xbf, 0xbd);
      }
    } else if (cp >= 0xd800 && cp <= 0xdfff) {
      bytes.push(0xef, 0xbf, 0xbd);
    } else {
      bytes.push(0xe0 | (cp >> 12), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
    }
  }
  return new Uint8Array(bytes);
}

export function decodeUtf8(bytes: Uint8Array): string {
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
    } else {
      out += "\ufffd";
    }
  }
  return out;
}

export function base64UrlEncode(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const hasB1 = i + 1 < bytes.length;
    const hasB2 = i + 2 < bytes.length;
    const b1 = hasB1 ? bytes[i + 1] : 0;
    const b2 = hasB2 ? bytes[i + 2] : 0;
    const triple = (b0 << 16) | (b1 << 8) | b2;
    out += B64_ALPHABET[(triple >> 18) & 0x3f];
    out += B64_ALPHABET[(triple >> 12) & 0x3f];
    if (hasB1) out += B64_ALPHABET[(triple >> 6) & 0x3f];
    if (hasB2) out += B64_ALPHABET[triple & 0x3f];
  }
  return out.replace(/\+/g, "-").replace(/\//g, "_");
}

export function base64UrlDecode(input: string): Uint8Array {
  const clean = input.replace(/-/g, "+").replace(/_/g, "/").replace(/=+$/, "");
  const out = new Uint8Array((clean.length * 3) >> 2);
  let outIdx = 0;
  for (let i = 0; i < clean.length; i += 4) {
    const c0 = B64_REV[clean.charCodeAt(i)] ?? 0;
    const c1 = B64_REV[clean.charCodeAt(i + 1)] ?? 0;
    const hasC2 = i + 2 < clean.length;
    const hasC3 = i + 3 < clean.length;
    const c2 = hasC2 ? (B64_REV[clean.charCodeAt(i + 2)] ?? 0) : 0;
    const c3 = hasC3 ? (B64_REV[clean.charCodeAt(i + 3)] ?? 0) : 0;
    const triple = (c0 << 18) | (c1 << 12) | (c2 << 6) | c3;
    out[outIdx++] = (triple >> 16) & 0xff;
    if (hasC2) out[outIdx++] = (triple >> 8) & 0xff;
    if (hasC3) out[outIdx++] = triple & 0xff;
  }
  return out;
}

// ============================================================================
// SHA-256 / HMAC-SHA-256 / HKDF-SHA-256
// ============================================================================

const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1,
  0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
  0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786,
  0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147,
  0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
  0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b,
  0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a,
  0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
  0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function rotr32(x: number, n: number): number {
  return (x >>> n) | (x << (32 - n));
}

export function sha256(data: Uint8Array): Uint8Array {
  const len = data.length;
  const bitLenHi = Math.floor((len * 8) / 0x100000000);
  const bitLenLo = (len * 8) >>> 0;
  const padLen = ((len + 9 + 63) & ~63);
  const padded = new Uint8Array(padLen);
  padded.set(data, 0);
  padded[len] = 0x80;
  padded[padLen - 8] = (bitLenHi >>> 24) & 0xff;
  padded[padLen - 7] = (bitLenHi >>> 16) & 0xff;
  padded[padLen - 6] = (bitLenHi >>> 8) & 0xff;
  padded[padLen - 5] = bitLenHi & 0xff;
  padded[padLen - 4] = (bitLenLo >>> 24) & 0xff;
  padded[padLen - 3] = (bitLenLo >>> 16) & 0xff;
  padded[padLen - 2] = (bitLenLo >>> 8) & 0xff;
  padded[padLen - 1] = bitLenLo & 0xff;

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const w = new Uint32Array(64);
  for (let off = 0; off < padLen; off += 64) {
    for (let i = 0; i < 16; i++) {
      const p = off + i * 4;
      w[i] =
        ((padded[p] << 24) |
          (padded[p + 1] << 16) |
          (padded[p + 2] << 8) |
          padded[p + 3]) >>>
        0;
    }
    for (let i = 16; i < 64; i++) {
      const w15 = w[i - 15];
      const w2 = w[i - 2];
      const s0 = (rotr32(w15, 7) ^ rotr32(w15, 18) ^ (w15 >>> 3)) >>> 0;
      const s1 = (rotr32(w2, 17) ^ rotr32(w2, 19) ^ (w2 >>> 10)) >>> 0;
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;

    for (let i = 0; i < 64; i++) {
      const S1 = (rotr32(e, 6) ^ rotr32(e, 11) ^ rotr32(e, 25)) >>> 0;
      const ch = ((e & f) ^ (~e & g)) >>> 0;
      const temp1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const S0 = (rotr32(a, 2) ^ rotr32(a, 13) ^ rotr32(a, 22)) >>> 0;
      const maj = ((a & b) ^ (a & c) ^ (b & c)) >>> 0;
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  const out = new Uint8Array(32);
  const hs = [h0, h1, h2, h3, h4, h5, h6, h7];
  for (let i = 0; i < 8; i++) {
    out[i * 4] = (hs[i] >>> 24) & 0xff;
    out[i * 4 + 1] = (hs[i] >>> 16) & 0xff;
    out[i * 4 + 2] = (hs[i] >>> 8) & 0xff;
    out[i * 4 + 3] = hs[i] & 0xff;
  }
  return out;
}

export function hmacSha256(key: Uint8Array, data: Uint8Array): Uint8Array {
  const k = key.length > 64 ? sha256(key) : key;
  const ipad = new Uint8Array(64 + data.length);
  const opad = new Uint8Array(64 + 32);
  for (let i = 0; i < 64; i++) {
    const kb = i < k.length ? k[i] : 0;
    ipad[i] = kb ^ 0x36;
    opad[i] = kb ^ 0x5c;
  }
  ipad.set(data, 64);
  opad.set(sha256(ipad), 64);
  return sha256(opad);
}

export function hkdfSha256(
  ikm: Uint8Array,
  salt: Uint8Array,
  info: Uint8Array,
): Uint8Array {
  const prk = hmacSha256(salt, ikm);
  const input = new Uint8Array(info.length + 1);
  input.set(info, 0);
  input[info.length] = 1;
  return hmacSha256(prk, input);
}

// ============================================================================
// AES-256-GCM (Forward AES-256 + GHASH in GF(2^128))
// ============================================================================

const AES_SBOX = new Uint8Array([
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
]);

const AES_RCON = [0x01, 0x02, 0x04, 0x08, 0x10, 0x20, 0x40];

function xtime(b: number): number {
  return ((b << 1) ^ (b & 0x80 ? 0x1b : 0)) & 0xff;
}

function expandAes256Key(key: Uint8Array): Uint8Array {
  const rk = new Uint8Array(240);
  rk.set(key.subarray(0, 32), 0);
  const temp = new Uint8Array(4);
  let rconIdx = 0;
  let bytesGenerated = 32;

  while (bytesGenerated < 240) {
    for (let i = 0; i < 4; i++) {
      temp[i] = rk[bytesGenerated - 4 + i];
    }
    if (bytesGenerated % 32 === 0) {
      const t = temp[0];
      temp[0] = AES_SBOX[temp[1]] ^ AES_RCON[rconIdx++];
      temp[1] = AES_SBOX[temp[2]];
      temp[2] = AES_SBOX[temp[3]];
      temp[3] = AES_SBOX[t];
    } else if (bytesGenerated % 32 === 16) {
      temp[0] = AES_SBOX[temp[0]];
      temp[1] = AES_SBOX[temp[1]];
      temp[2] = AES_SBOX[temp[2]];
      temp[3] = AES_SBOX[temp[3]];
    }
    for (let i = 0; i < 4; i++) {
      rk[bytesGenerated] = rk[bytesGenerated - 32] ^ temp[i];
      bytesGenerated++;
    }
  }
  return rk;
}

function aes256EncryptBlock(input: Uint8Array, rk: Uint8Array, out: Uint8Array): void {
  const s = new Uint8Array(16);
  for (let i = 0; i < 16; i++) s[i] = input[i] ^ rk[i];

  for (let round = 1; round <= 14; round++) {
    for (let i = 0; i < 16; i++) s[i] = AES_SBOX[s[i]];

    // ShiftRows (column-major: row r at indices r, r+4, r+8, r+12)
    let tmp = s[1];
    s[1] = s[5];
    s[5] = s[9];
    s[9] = s[13];
    s[13] = tmp;

    tmp = s[2];
    s[2] = s[10];
    s[10] = tmp;
    tmp = s[6];
    s[6] = s[14];
    s[14] = tmp;

    tmp = s[15];
    s[15] = s[11];
    s[11] = s[7];
    s[7] = s[3];
    s[3] = tmp;

    if (round < 14) {
      for (let c = 0; c < 16; c += 4) {
        const a0 = s[c];
        const a1 = s[c + 1];
        const a2 = s[c + 2];
        const a3 = s[c + 3];
        const t = a0 ^ a1 ^ a2 ^ a3;
        s[c] = a0 ^ t ^ xtime(a0 ^ a1);
        s[c + 1] = a1 ^ t ^ xtime(a1 ^ a2);
        s[c + 2] = a2 ^ t ^ xtime(a2 ^ a3);
        s[c + 3] = a3 ^ t ^ xtime(a3 ^ a0);
      }
    }

    const rOff = round * 16;
    for (let i = 0; i < 16; i++) s[i] ^= rk[rOff + i];
  }

  out.set(s, 0);
}

function gf128Mul(x: Uint8Array, y: Uint8Array): Uint8Array {
  const z = new Uint8Array(16);
  const v = new Uint8Array(y);
  for (let i = 0; i < 16; i++) {
    const xb = x[i];
    for (let bit = 7; bit >= 0; bit--) {
      if ((xb >>> bit) & 1) {
        for (let k = 0; k < 16; k++) z[k] ^= v[k];
      }
      const lsb = v[15] & 1;
      for (let k = 15; k > 0; k--) {
        v[k] = ((v[k] >>> 1) | ((v[k - 1] & 1) << 7)) & 0xff;
      }
      v[0] >>>= 1;
      if (lsb) v[0] ^= 0xe1;
    }
  }
  return z;
}

function ghash(h: Uint8Array, aad: Uint8Array, ct: Uint8Array): Uint8Array {
  let y = new Uint8Array(16);
  const feed = (buf: Uint8Array) => {
    for (let off = 0; off < buf.length; off += 16) {
      const len = Math.min(16, buf.length - off);
      for (let i = 0; i < len; i++) y[i] ^= buf[off + i];
      y = gf128Mul(y, h);
    }
  };

  feed(aad);
  feed(ct);

  const lenBlock = new Uint8Array(16);
  const aadBitsHi = Math.floor((aad.length * 8) / 0x100000000);
  const aadBitsLo = (aad.length * 8) >>> 0;
  const ctBitsHi = Math.floor((ct.length * 8) / 0x100000000);
  const ctBitsLo = (ct.length * 8) >>> 0;
  lenBlock[0] = (aadBitsHi >>> 24) & 0xff;
  lenBlock[1] = (aadBitsHi >>> 16) & 0xff;
  lenBlock[2] = (aadBitsHi >>> 8) & 0xff;
  lenBlock[3] = aadBitsHi & 0xff;
  lenBlock[4] = (aadBitsLo >>> 24) & 0xff;
  lenBlock[5] = (aadBitsLo >>> 16) & 0xff;
  lenBlock[6] = (aadBitsLo >>> 8) & 0xff;
  lenBlock[7] = aadBitsLo & 0xff;
  lenBlock[8] = (ctBitsHi >>> 24) & 0xff;
  lenBlock[9] = (ctBitsHi >>> 16) & 0xff;
  lenBlock[10] = (ctBitsHi >>> 8) & 0xff;
  lenBlock[11] = ctBitsHi & 0xff;
  lenBlock[12] = (ctBitsLo >>> 24) & 0xff;
  lenBlock[13] = (ctBitsLo >>> 16) & 0xff;
  lenBlock[14] = (ctBitsLo >>> 8) & 0xff;
  lenBlock[15] = ctBitsLo & 0xff;

  feed(lenBlock);
  return y;
}

function inc32(counter: Uint8Array): void {
  for (let i = 15; i >= 12; i--) {
    counter[i] = (counter[i] + 1) & 0xff;
    if (counter[i] !== 0) break;
  }
}

export function aes256GcmDecrypt(
  key32: Uint8Array,
  iv: Uint8Array,
  ctWithTag: Uint8Array,
  aad: Uint8Array,
): Uint8Array {
  if (key32.length !== 32) throw new Error("AES-256-GCM requires a 32-byte key");
  if (ctWithTag.length < 16) throw new Error("AES-GCM ciphertext too short");

  const rk = expandAes256Key(key32);
  const h = new Uint8Array(16);
  aes256EncryptBlock(new Uint8Array(16), rk, h);

  let j0: Uint8Array;
  if (iv.length === 12) {
    j0 = new Uint8Array(16);
    j0.set(iv, 0);
    j0[15] = 1;
  } else {
    j0 = ghash(h, new Uint8Array(0), iv);
  }

  const ctLen = ctWithTag.length - 16;
  const ct = ctWithTag.subarray(0, ctLen);
  const tag = ctWithTag.subarray(ctLen);

  const s = ghash(h, aad, ct);
  const expectedTag = new Uint8Array(16);
  aes256EncryptBlock(j0, rk, expectedTag);
  let diff = 0;
  for (let i = 0; i < 16; i++) {
    diff |= (expectedTag[i] ^ s[i]) ^ tag[i];
  }
  if (diff !== 0) {
    throw new Error("AES-GCM authentication tag mismatch");
  }

  const counter = new Uint8Array(j0);
  const keystream = new Uint8Array(16);
  const out = new Uint8Array(ctLen);
  for (let off = 0; off < ctLen; off += 16) {
    inc32(counter);
    aes256EncryptBlock(counter, rk, keystream);
    const len = Math.min(16, ctLen - off);
    for (let i = 0; i < len; i++) {
      out[off + i] = ct[off + i] ^ keystream[i];
    }
  }
  return out;
}

// ============================================================================
// ECDH NIST P-256 (16-bit limb arithmetic, ES2015 compatible)
// ============================================================================

type FieldElem = Int32Array; // 16 limbs of 16 bits, little-endian

// p = 2^256 - 2^224 + 2^192 + 2^96 - 1
const P_LIMBS = new Int32Array([
  0xffff, 0xffff, 0xffff, 0xffff, 0xffff, 0xffff, 0x0000, 0x0000,
  0x0000, 0x0000, 0x0000, 0x0000, 0x0001, 0x0000, 0xffff, 0xffff,
]);

// Curve parameter b
const P256_B = new Int32Array([
  0x604b, 0x27d2, 0x3c3e, 0x3bce, 0xb0f6, 0xcc53, 0x06b0, 0x651d,
  0x86bc, 0x7698, 0xbd55, 0xb3eb, 0x93e7, 0xaa3a, 0x35d8, 0x5ac6,
]);

// Base point G = (Gx, Gy)
const P256_GX = new Int32Array([
  0xc296, 0xd898, 0x3945, 0xf4a1, 0x33a0, 0x2deb, 0x7d81, 0x7703,
  0x40f2, 0x63a4, 0xe6e5, 0xf8bc, 0x4247, 0xe12c, 0xd1f2, 0x6b17,
]);

const P256_GY = new Int32Array([
  0x51f5, 0x37bf, 0x4068, 0xcbb6, 0x5ece, 0x6b31, 0x3357, 0x2bce,
  0x9e16, 0x7c0f, 0xeb4a, 0x8ee7, 0x7f9b, 0xfe1a, 0x42e2, 0x4fe3,
]);

// Order n in big-endian bytes (used for private key validation)
const P256_N_BYTES = new Uint8Array([
  0xff, 0xff, 0xff, 0xff, 0x00, 0x00, 0x00, 0x00,
  0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff,
  0xbc, 0xe6, 0xfa, 0xad, 0xa7, 0x17, 0x9e, 0x84,
  0xf3, 0xb9, 0xca, 0xc2, 0xfc, 0x63, 0x25, 0x51,
]);

function feZero(): FieldElem {
  return new Int32Array(16);
}

function feOne(): FieldElem {
  const r = new Int32Array(16);
  r[0] = 1;
  return r;
}

function feClone(a: FieldElem): FieldElem {
  return new Int32Array(a);
}

function feIsZero(a: FieldElem): boolean {
  let acc = 0;
  for (let i = 0; i < 16; i++) acc |= a[i];
  return acc === 0;
}

function feEqual(a: FieldElem, b: FieldElem): boolean {
  let diff = 0;
  for (let i = 0; i < 16; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

function feGteP(a: FieldElem): boolean {
  for (let i = 15; i >= 0; i--) {
    if (a[i] > P_LIMBS[i]) return true;
    if (a[i] < P_LIMBS[i]) return false;
  }
  return true;
}

function feReduceFinal(t: Float64Array | Int32Array): FieldElem {
  for (let pass = 0; pass < 2; pass++) {
    let carry = 0;
    for (let i = 0; i < 16; i++) {
      const v = t[i] + carry;
      const limb = v & 0xffff;
      carry = (v - limb) / 65536;
      t[i] = limb;
    }
    if (carry !== 0) {
      t[0] += carry;
      t[6] -= carry;
      t[12] -= carry;
      t[14] += carry;
    }
  }

  // Normalize again in case folding caused borrow
  let carry = 0;
  for (let i = 0; i < 16; i++) {
    const v = t[i] + carry;
    const limb = v & 0xffff;
    carry = (v - limb) / 65536;
    t[i] = limb;
  }

  const out = new Int32Array(16);
  for (let i = 0; i < 16; i++) out[i] = t[i];

  while (carry < 0) {
    let c = 0;
    for (let i = 0; i < 16; i++) {
      const s = out[i] + P_LIMBS[i] + c;
      out[i] = s & 0xffff;
      c = s >> 16;
    }
    carry += c;
  }
  while (carry > 0 || feGteP(out)) {
    let b = 0;
    for (let i = 0; i < 16; i++) {
      const d = out[i] - P_LIMBS[i] - b;
      if (d < 0) {
        out[i] = d + 65536;
        b = 1;
      } else {
        out[i] = d;
        b = 0;
      }
    }
    carry -= b;
  }

  return out;
}

function feAdd(a: FieldElem, b: FieldElem): FieldElem {
  const out = new Int32Array(16);
  let carry = 0;
  for (let i = 0; i < 16; i++) {
    const s = a[i] + b[i] + carry;
    out[i] = s & 0xffff;
    carry = s >> 16;
  }
  if (carry > 0 || feGteP(out)) {
    let borrow = 0;
    for (let i = 0; i < 16; i++) {
      const d = out[i] - P_LIMBS[i] - borrow;
      if (d < 0) {
        out[i] = d + 65536;
        borrow = 1;
      } else {
        out[i] = d;
        borrow = 0;
      }
    }
  }
  return out;
}

function feSub(a: FieldElem, b: FieldElem): FieldElem {
  const out = new Int32Array(16);
  let borrow = 0;
  for (let i = 0; i < 16; i++) {
    const d = a[i] - b[i] - borrow;
    if (d < 0) {
      out[i] = d + 65536;
      borrow = 1;
    } else {
      out[i] = d;
      borrow = 0;
    }
  }
  if (borrow) {
    let carry = 0;
    for (let i = 0; i < 16; i++) {
      const s = out[i] + P_LIMBS[i] + carry;
      out[i] = s & 0xffff;
      carry = s >> 16;
    }
  }
  return out;
}

function feMul(a: FieldElem, b: FieldElem): FieldElem {
  const t = new Float64Array(32);
  for (let i = 0; i < 16; i++) {
    const ai = a[i];
    if (ai === 0) continue;
    for (let j = 0; j < 16; j++) {
      t[i + j] += ai * b[j];
    }
  }

  for (let i = 31; i >= 16; i--) {
    const w = t[i];
    if (w !== 0) {
      t[i] = 0;
      const j = i - 16;
      t[j] += w;
      t[j + 6] -= w;
      t[j + 12] -= w;
      t[j + 14] += w;
    }
  }

  return feReduceFinal(t);
}

function feSqr(a: FieldElem): FieldElem {
  return feMul(a, a);
}

function feInv(a: FieldElem): FieldElem {
  // Compute a^(p - 2) mod p
  const exp = new Int32Array(P_LIMBS);
  exp[0] -= 2; // P_LIMBS[0] is 0xffff, so no borrow
  let res = feOne();
  let base = feClone(a);
  for (let i = 0; i < 16; i++) {
    const limb = exp[i];
    for (let bit = 0; bit < 16; bit++) {
      if ((limb >> bit) & 1) {
        res = feMul(res, base);
      }
      base = feSqr(base);
    }
  }
  return res;
}

function feFromBytesBE(bytes: Uint8Array): FieldElem {
  const out = new Int32Array(16);
  for (let i = 0; i < 16; i++) {
    const bIdx = 31 - i * 2;
    out[i] = bytes[bIdx] | (bytes[bIdx - 1] << 8);
  }
  return out;
}

function feToBytesBE(a: FieldElem): Uint8Array {
  const out = new Uint8Array(32);
  for (let i = 0; i < 16; i++) {
    const bIdx = 31 - i * 2;
    out[bIdx] = a[i] & 0xff;
    out[bIdx - 1] = (a[i] >>> 8) & 0xff;
  }
  return out;
}

interface JacPoint {
  X: FieldElem;
  Y: FieldElem;
  Z: FieldElem;
}

function pointInfinity(): JacPoint {
  return { X: feOne(), Y: feOne(), Z: feZero() };
}

function pointDouble(p: JacPoint): JacPoint {
  if (feIsZero(p.Z) || feIsZero(p.Y)) return pointInfinity();

  // Standard Jacobian doubling for a = -3
  const z2 = feSqr(p.Z);
  const delta = feSqr(p.Y);
  const gamma = feMul(p.X, delta);
  const beta = feMul(feSub(p.X, z2), feAdd(p.X, z2));
  const m = feAdd(feAdd(beta, beta), beta); // 3 * (X - Z^2)(X + Z^2)

  const s = feAdd(gamma, gamma);
  const s4 = feAdd(s, s); // 4 * X * Y^2
  const m2 = feSqr(m);
  const x3 = feSub(m2, feAdd(s4, s4));

  const delta2 = feSqr(delta);
  const delta8 = feAdd(
    feAdd(feAdd(delta2, delta2), feAdd(delta2, delta2)),
    feAdd(feAdd(delta2, delta2), feAdd(delta2, delta2)),
  );
  const y3 = feSub(feMul(m, feSub(s4, x3)), delta8);
  const z3 = feMul(feAdd(p.Y, p.Y), p.Z);

  return { X: x3, Y: y3, Z: z3 };
}

function pointAdd(p: JacPoint, q: JacPoint): JacPoint {
  if (feIsZero(p.Z)) return q;
  if (feIsZero(q.Z)) return p;

  const z1z1 = feSqr(p.Z);
  const z2z2 = feSqr(q.Z);
  const u1 = feMul(p.X, z2z2);
  const u2 = feMul(q.X, z1z1);
  const s1 = feMul(p.Y, feMul(q.Z, z2z2));
  const s2 = feMul(q.Y, feMul(p.Z, z1z1));

  if (feEqual(u1, u2)) {
    if (feEqual(s1, s2)) return pointDouble(p);
    return pointInfinity();
  }

  const h = feSub(u2, u1);
  const i = feSqr(feAdd(h, h)); // 4 * h^2
  const j = feMul(h, i);
  const r = feAdd(feSub(s2, s1), feSub(s2, s1)); // 2 * (s2 - s1)
  const v = feMul(u1, i);

  const x3 = feSub(feSub(feSqr(r), j), feAdd(v, v));
  const s1j = feMul(s1, j);
  const y3 = feSub(feMul(r, feSub(v, x3)), feAdd(s1j, s1j));
  const z3 = feMul(feSub(feSub(feSqr(feAdd(p.Z, q.Z)), z1z1), z2z2), h);

  return { X: x3, Y: y3, Z: z3 };
}

function scalarMult(kBytes: Uint8Array, base: JacPoint): JacPoint {
  let acc = pointInfinity();
  for (let byteIdx = 0; byteIdx < 32; byteIdx++) {
    const b = kBytes[byteIdx];
    for (let bit = 7; bit >= 0; bit--) {
      acc = pointDouble(acc);
      if ((b >> bit) & 1) {
        acc = pointAdd(acc, base);
      }
    }
  }
  return acc;
}

function toAffine(p: JacPoint): { x: FieldElem; y: FieldElem } {
  if (feIsZero(p.Z)) throw new Error("ECDH point at infinity");
  const zInv = feInv(p.Z);
  const zInv2 = feSqr(zInv);
  const zInv3 = feMul(zInv2, zInv);
  return {
    x: feMul(p.X, zInv2),
    y: feMul(p.Y, zInv3),
  };
}

function validateAndParseUncompressedP256(bytes: Uint8Array): JacPoint {
  if (bytes.length !== 65 || bytes[0] !== 0x04) {
    throw new Error("Invalid P-256 uncompressed public key");
  }
  const x = feFromBytesBE(bytes.subarray(1, 33));
  const y = feFromBytesBE(bytes.subarray(33, 65));
  if (feGteP(x) || feGteP(y)) {
    throw new Error("P-256 public key coordinate out of field");
  }
  // Verify y^2 = x^3 - 3x + b (mod p)
  const lhs = feSqr(y);
  const x3 = feMul(feSqr(x), x);
  const threeX = feAdd(feAdd(x, x), x);
  const rhs = feAdd(feSub(x3, threeX), P256_B);
  if (!feEqual(lhs, rhs)) {
    throw new Error("P-256 public key is not on curve");
  }
  return { X: x, Y: y, Z: feOne() };
}

function isValidPrivateScalar(bytes: Uint8Array): boolean {
  let nonZero = false;
  for (let i = 0; i < 32; i++) {
    if (bytes[i] !== 0) {
      nonZero = true;
      break;
    }
  }
  if (!nonZero) return false;
  for (let i = 0; i < 32; i++) {
    if (bytes[i] < P256_N_BYTES[i]) return true;
    if (bytes[i] > P256_N_BYTES[i]) return false;
  }
  return false;
}

async function getRandom32Bytes(providerContext: ProviderContext): Promise<Uint8Array> {
  const ctxCrypto = (providerContext as any)?.Crypto;
  if (ctxCrypto && typeof ctxCrypto.getRandomBytesAsync === "function") {
    const res = await ctxCrypto.getRandomBytesAsync(32);
    if (res instanceof Uint8Array && res.length === 32) return res;
    if (Array.isArray(res) && res.length === 32) return new Uint8Array(res);
  }
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    const buf = new Uint8Array(32);
    crypto.getRandomValues(buf);
    return buf;
  }
  // Fallback for isolated test VMs without Crypto injection
  const buf = new Uint8Array(32);
  let seed = Date.now() ^ 0x9e3779b9;
  for (let i = 0; i < 32; i++) {
    seed = (seed * 1664525 + 1013904223 + Math.floor(Math.random() * 65536)) >>> 0;
    buf[i] = (seed >>> ((i % 4) * 8)) & 0xff;
  }
  return buf;
}

export interface EphemeralEcdhSession {
  publicKey: string;
  open: <T = any>(sealed: SealedPayload, aadText: string) => T;
}

export async function createEphemeralEcdhSession(
  providerContext: ProviderContext,
): Promise<EphemeralEcdhSession> {
  let privKey = await getRandom32Bytes(providerContext);
  if (!isValidPrivateScalar(privKey)) {
    privKey = new Uint8Array(privKey);
    privKey[0] &= 0x7f;
    privKey[31] |= 0x01;
  }

  const baseG: JacPoint = { X: P256_GX, Y: P256_GY, Z: feOne() };
  const pubAff = toAffine(scalarMult(privKey, baseG));
  const rawPub = new Uint8Array(65);
  rawPub[0] = 0x04;
  rawPub.set(feToBytesBE(pubAff.x), 1);
  rawPub.set(feToBytesBE(pubAff.y), 33);

  return {
    publicKey: base64UrlEncode(rawPub),
    open<T = any>(sealed: SealedPayload, aadText: string): T {
      if (!sealed || sealed.v !== 1) {
        throw new Error(`Unsupported sealed playback version: ${sealed?.v}`);
      }
      const peerPoint = validateAndParseUncompressedP256(
        base64UrlDecode(sealed.epk),
      );
      const sharedAff = toAffine(scalarMult(privKey, peerPoint));
      const sharedSecret = feToBytesBE(sharedAff.x);
      const aesKey = hkdfSha256(sharedSecret, ZERO_SALT_32, STREAM_INFO_BYTES);
      const pt = aes256GcmDecrypt(
        aesKey,
        base64UrlDecode(sealed.iv),
        base64UrlDecode(sealed.ct),
        encodeUtf8(aadText),
      );
      return JSON.parse(decodeUtf8(pt)) as T;
    },
  };
}
