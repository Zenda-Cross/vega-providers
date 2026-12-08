import { ProviderContext } from "../types";

const PLAY_V2_VERSION = 1;
const SIGN_VERSION = "1";
const SESSION_PATH = "/wefeed-h5api-bff/play/crypto/session";
const PLAY_V2_PATH = "/wefeed-h5api-bff/subject/play/v2";

function utf8Encode(str: string): Uint8Array {
  if (typeof TextEncoder !== "undefined") return new TextEncoder().encode(str);
  const s = unescape(encodeURIComponent(str));
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

function utf8Decode(bytes: Uint8Array): string {
  if (typeof TextDecoder !== "undefined") {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  }
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return decodeURIComponent(escape(bin));
}

const B64U_CHARS =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

function b64uEncode(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const b1 = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const b2 = i + 2 < bytes.length ? bytes[i + 2] : 0;
    out += B64U_CHARS[b0 >> 2];
    out += B64U_CHARS[((b0 & 3) << 4) | (b1 >> 4)];
    if (i + 1 < bytes.length) out += B64U_CHARS[((b1 & 15) << 2) | (b2 >> 6)];
    if (i + 2 < bytes.length) out += B64U_CHARS[b2 & 63];
  }
  return out;
}

function b64uDecode(str: string): Uint8Array {
  const clean = str.replace(/=+$/, "");
  const out = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let acc = 0;
  let bits = 0;
  let idx = 0;
  for (let i = 0; i < clean.length; i++) {
    const v = B64U_CHARS.indexOf(clean[i]);
    if (v === -1) continue;
    acc = (acc << 6) | v;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out[idx++] = (acc >> bits) & 255;
    }
  }
  return out.subarray(0, idx);
}

function concatBytes(...parts: Uint8Array[]): Uint8Array {
  let total = 0;
  for (const p of parts) total += p.length;
  const out = new Uint8Array(total);
  let offset = 0;
  for (const p of parts) {
    out.set(p, offset);
    offset += p.length;
  }
  return out;
}

function u32be(n: number): Uint8Array {
  const b = new Uint8Array(4);
  new DataView(b.buffer).setUint32(0, n >>> 0, false);
  return b;
}

function lenPrefixed(s: string): Uint8Array {
  const b = utf8Encode(s);
  return concatBytes(u32be(b.length), b);
}

function getWebCrypto(): Crypto | undefined {
  return typeof globalThis !== "undefined" &&
    globalThis !== null &&
    typeof (globalThis as any).crypto === "object" &&
    (globalThis as any).crypto !== null
    ? ((globalThis as any).crypto as Crypto)
    : undefined;
}

function randomBytes(n: number): Uint8Array {
  const out = new Uint8Array(n);
  const c = getWebCrypto();
  if (c && typeof c.getRandomValues === "function") {
    c.getRandomValues(out);
    return out;
  }
  for (let i = 0; i < n; i++) out[i] = Math.floor(Math.random() * 256);
  return out;
}

// --- Pure JS SHA-256 / HMAC / HKDF (fallback when crypto.subtle is absent) ---
const SHA_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function sha256Bytes(msg: Uint8Array): Uint8Array {
  const len = msg.length;
  const paddedLen = Math.ceil((len + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(msg);
  padded[len] = 0x80;
  const dv = new DataView(padded.buffer);
  dv.setUint32(paddedLen - 4, (len * 8) >>> 0, false);
  dv.setUint32(paddedLen - 8, Math.floor((len * 8) / 0x100000000), false);

  let h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a;
  let h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19;
  const w = new Uint32Array(64);
  const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));

  for (let off = 0; off < paddedLen; off += 64) {
    for (let i = 0; i < 16; i++) w[i] = dv.getUint32(off + i * 4, false);
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
    }
    let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const t1 = (h + S1 + ch + SHA_K[i] + w[i]) | 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + maj) | 0;
      h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
    }
    h0 = (h0 + a) | 0; h1 = (h1 + b) | 0; h2 = (h2 + c) | 0; h3 = (h3 + d) | 0;
    h4 = (h4 + e) | 0; h5 = (h5 + f) | 0; h6 = (h6 + g) | 0; h7 = (h7 + h) | 0;
  }
  const out = new Uint8Array(32);
  const odv = new DataView(out.buffer);
  [h0, h1, h2, h3, h4, h5, h6, h7].forEach((v, i) => odv.setUint32(i * 4, v >>> 0, false));
  return out;
}

function hmacSha256(key: Uint8Array, data: Uint8Array): Uint8Array {
  const k = key.length > 64 ? sha256Bytes(key) : key;
  const ipad = new Uint8Array(64).fill(0x36);
  const opad = new Uint8Array(64).fill(0x5c);
  for (let i = 0; i < k.length; i++) {
    ipad[i] ^= k[i];
    opad[i] ^= k[i];
  }
  return sha256Bytes(concatBytes(opad, sha256Bytes(concatBytes(ipad, data))));
}

function hkdfSha256(ikm: Uint8Array, salt: Uint8Array, info: Uint8Array, len = 32): Uint8Array {
  const prk = hmacSha256(salt.length ? salt : new Uint8Array(32), ikm);
  const okm = new Uint8Array(len);
  let prev = new Uint8Array(0);
  let off = 0;
  for (let c = 1; off < len; c++) {
    prev = hmacSha256(prk, concatBytes(prev, info, new Uint8Array([c])));
    const take = Math.min(32, len - off);
    okm.set(prev.subarray(0, take), off);
    off += take;
  }
  return okm;
}

// --- Pure JS AES-256-GCM fallback ---
const AES_SBOX = new Uint8Array([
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

function expandAes256Key(key: Uint8Array): Uint32Array {
  const rk = new Uint32Array(60);
  const dv = new DataView(key.buffer, key.byteOffset, 32);
  for (let i = 0; i < 8; i++) rk[i] = dv.getUint32(i * 4, false);
  const rcon = [0, 1, 2, 4, 8, 16, 32, 64];
  for (let i = 8; i < 60; i++) {
    let t = rk[i - 1];
    if (i % 8 === 0) {
      t = ((AES_SBOX[(t >>> 16) & 255] << 24) |
        (AES_SBOX[(t >>> 8) & 255] << 16) |
        (AES_SBOX[t & 255] << 8) |
        AES_SBOX[(t >>> 24) & 255]) ^ (rcon[i / 8] << 24);
    } else if (i % 8 === 4) {
      t = (AES_SBOX[(t >>> 24) & 255] << 24) |
        (AES_SBOX[(t >>> 16) & 255] << 16) |
        (AES_SBOX[(t >>> 8) & 255] << 8) |
        AES_SBOX[t & 255];
    }
    rk[i] = (rk[i - 8] ^ t) >>> 0;
  }
  return rk;
}

function aes256EncryptBlock(rk: Uint32Array, inp: Uint8Array): Uint8Array {
  const s = new Uint8Array(inp);
  const addRk = (round: number) => {
    for (let c = 0; c < 4; c++) {
      const w = rk[round * 4 + c];
      s[c * 4] ^= (w >>> 24) & 255;
      s[c * 4 + 1] ^= (w >>> 16) & 255;
      s[c * 4 + 2] ^= (w >>> 8) & 255;
      s[c * 4 + 3] ^= w & 255;
    }
  };
  const xtime = (x: number) => ((x << 1) ^ (x & 0x80 ? 0x1b : 0)) & 255;
  addRk(0);
  for (let r = 1; r <= 14; r++) {
    for (let i = 0; i < 16; i++) s[i] = AES_SBOX[s[i]];
    let t = s[1]; s[1] = s[5]; s[5] = s[9]; s[9] = s[13]; s[13] = t;
    t = s[2]; s[2] = s[10]; s[10] = t; t = s[6]; s[6] = s[14]; s[14] = t;
    t = s[15]; s[15] = s[11]; s[11] = s[7]; s[7] = s[3]; s[3] = t;
    if (r < 14) {
      for (let c = 0; c < 4; c++) {
        const i = c * 4;
        const a0 = s[i], a1 = s[i + 1], a2 = s[i + 2], a3 = s[i + 3];
        const xr = a0 ^ a1 ^ a2 ^ a3;
        s[i] = a0 ^ xr ^ xtime(a0 ^ a1);
        s[i + 1] = a1 ^ xr ^ xtime(a1 ^ a2);
        s[i + 2] = a2 ^ xr ^ xtime(a2 ^ a3);
        s[i + 3] = a3 ^ xr ^ xtime(a3 ^ a0);
      }
    }
    addRk(r);
  }
  return s;
}

function ghashMul(x: Uint8Array, h: Uint8Array): Uint8Array {
  const z = new Uint8Array(16);
  const v = new Uint8Array(h);
  for (let i = 0; i < 128; i++) {
    if ((x[i >> 3] >>> (7 - (i & 7))) & 1) {
      for (let j = 0; j < 16; j++) z[j] ^= v[j];
    }
    const lsb = v[15] & 1;
    for (let j = 15; j > 0; j--) v[j] = (v[j] >>> 1) | ((v[j - 1] & 1) << 7);
    v[0] >>>= 1;
    if (lsb) v[0] ^= 0xe1;
  }
  return z;
}

function ghash(h: Uint8Array, aad: Uint8Array, ct: Uint8Array): Uint8Array {
  let y = new Uint8Array(16);
  const feed = (buf: Uint8Array) => {
    for (let off = 0; off < buf.length; off += 16) {
      const blk = new Uint8Array(16);
      blk.set(buf.subarray(off, Math.min(off + 16, buf.length)));
      for (let j = 0; j < 16; j++) y[j] ^= blk[j];
      y = ghashMul(y, h);
    }
  };
  feed(aad);
  feed(ct);
  const lenBlk = new Uint8Array(16);
  const dv = new DataView(lenBlk.buffer);
  dv.setUint32(4, (aad.length * 8) >>> 0, false);
  dv.setUint32(12, (ct.length * 8) >>> 0, false);
  for (let j = 0; j < 16; j++) y[j] ^= lenBlk[j];
  return ghashMul(y, h);
}

function aes256GcmDecryptJs(
  key: Uint8Array,
  iv: Uint8Array,
  aad: Uint8Array,
  ctWithTag: Uint8Array,
): Uint8Array {
  const rk = expandAes256Key(key);
  const H = aes256EncryptBlock(rk, new Uint8Array(16));
  const ct = ctWithTag.subarray(0, ctWithTag.length - 16);
  const tag = ctWithTag.subarray(ctWithTag.length - 16);

  const j0 = new Uint8Array(16);
  j0.set(iv.subarray(0, 12), 0);
  j0[15] = 1;

  const expectedTag = ghash(H, aad, ct);
  const ej0 = aes256EncryptBlock(rk, j0);
  let diff = 0;
  for (let i = 0; i < 16; i++) diff |= (expectedTag[i] ^ ej0[i]) ^ tag[i];
  if (diff !== 0) throw new Error("AUTHENTICATION_FAILED");

  const plain = new Uint8Array(ct.length);
  const ctr = new Uint8Array(j0);
  const dv = new DataView(ctr.buffer);
  for (let off = 0, c = 2; off < ct.length; off += 16, c++) {
    dv.setUint32(12, c >>> 0, false);
    const ks = aes256EncryptBlock(rk, ctr);
    const take = Math.min(16, ct.length - off);
    for (let i = 0; i < take; i++) plain[off + i] = ct[off + i] ^ ks[i];
  }
  return plain;
}

// --- Pure JS P-256 ECDH fallback (BigInt without 'n' literals for esbuild ES2015) ---
const BI = BigInt;
const P256_P = BI("0xffffffff00000001000000000000000000000000ffffffffffffffffffffffff");
const P256_N = BI("0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551");
const P256_GX = BI("0x6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296");
const P256_GY = BI("0x4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5");
const ZERO = BI(0), ONE = BI(1), TWO = BI(2), THREE = BI(3), FOUR = BI(4), EIGHT = BI(8);

function modP(a: bigint): bigint {
  const r = a % P256_P;
  return r < ZERO ? r + P256_P : r;
}

function modInv(a: bigint): bigint {
  let lm = ONE, hm = ZERO, low = modP(a), high = P256_P;
  while (low > ONE) {
    const r = high / low;
    const nm = hm - lm * r;
    const nw = high - low * r;
    hm = lm; lm = nm; high = low; low = nw;
  }
  return modP(lm);
}

type JacPt = [bigint, bigint, bigint];

function jacDouble([x, y, z]: JacPt): JacPt {
  if (y === ZERO || z === ZERO) return [ONE, ONE, ZERO];
  const s = modP(FOUR * x * y * y);
  const m = modP(THREE * (x - z * z) * (x + z * z));
  const nx = modP(m * m - TWO * s);
  const ny = modP(m * (s - nx) - EIGHT * y * y * y * y);
  const nz = modP(TWO * y * z);
  return [nx, ny, nz];
}

function jacAdd(p1: JacPt, p2: JacPt): JacPt {
  if (p1[2] === ZERO) return p2;
  if (p2[2] === ZERO) return p1;
  const z1z1 = modP(p1[2] * p1[2]);
  const z2z2 = modP(p2[2] * p2[2]);
  const u1 = modP(p1[0] * z2z2);
  const u2 = modP(p2[0] * z1z1);
  const s1 = modP(p1[1] * p2[2] * z2z2);
  const s2 = modP(p2[1] * p1[2] * z1z1);
  if (u1 === u2) return s1 === s2 ? jacDouble(p1) : [ONE, ONE, ZERO];
  const h = modP(u2 - u1);
  const i = modP(FOUR * h * h);
  const j = modP(h * i);
  const r = modP(TWO * (s2 - s1));
  const v = modP(u1 * i);
  const nx = modP(r * r - j - TWO * v);
  const ny = modP(r * (v - nx) - TWO * s1 * j);
  const nz = modP(h * modP((p1[2] + p2[2]) * (p1[2] + p2[2]) - z1z1 - z2z2));
  return [nx, ny, nz];
}

function jacMul(k: bigint, pt: JacPt): JacPt {
  let acc: JacPt = [ONE, ONE, ZERO];
  let cur: JacPt = pt;
  let s = k;
  while (s > ZERO) {
    if ((s & ONE) === ONE) acc = jacAdd(acc, cur);
    cur = jacDouble(cur);
    s >>= ONE;
  }
  return acc;
}

function bytesToBigInt(b: Uint8Array): bigint {
  let hex = "0x";
  for (let i = 0; i < b.length; i++) hex += b[i].toString(16).padStart(2, "0");
  return BI(hex);
}

function bigIntToBytes32(n: bigint): Uint8Array {
  const hex = n.toString(16).padStart(64, "0");
  const out = new Uint8Array(32);
  for (let i = 0; i < 32; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}

// --- Session & Play V2 client ---
type PlayCryptoSession = {
  kid: string;
  site: string;
  expiresAt: number;
  serverTimeOffsetMs: number;
  aesKeyBytes?: Uint8Array;
  signKeyBytes?: Uint8Array;
  subtleAesKey?: CryptoKey;
  subtleSignKey?: CryptoKey;
};

const sessionCache = new Map<string, PlayCryptoSession>();
const pendingNegotiations = new Map<string, Promise<PlayCryptoSession | null>>();

let subtleVerified: boolean | null = null;

async function canUseSubtle(): Promise<boolean> {
  if (subtleVerified !== null) return subtleVerified;
  const subtle = getWebCrypto()?.subtle;
  if (!subtle) {
    subtleVerified = false;
    return false;
  }
  try {
    const hkdf = await subtle.importKey("raw", new Uint8Array(32), "HKDF", false, ["deriveKey"]);
    await subtle.deriveKey(
      { name: "HKDF", hash: "SHA-256", salt: new Uint8Array(32), info: new Uint8Array(4) },
      hkdf,
      { name: "AES-GCM", length: 256 },
      false,
      ["decrypt"],
    );
    subtleVerified = true;
  } catch {
    subtleVerified = false;
  }
  return subtleVerified;
}

async function negotiateSession(
  baseUrl: string,
  headers: Record<string, string>,
  providerContext?: ProviderContext,
  signal?: AbortSignal,
): Promise<PlayCryptoSession | null> {
  const useSubtle = await canUseSubtle();
  const subtle = useSubtle ? getWebCrypto()?.subtle ?? null : null;

  let clientPubB64u: string;
  let subtlePrivateKey: CryptoKey | null = null;
  let jsPrivKey: bigint = ZERO;

  if (subtle) {
    const kp = await subtle.generateKey(
      { name: "ECDH", namedCurve: "P-256" },
      false,
      ["deriveBits"],
    );
    subtlePrivateKey = kp.privateKey;
    const rawPub = await subtle.exportKey("raw", kp.publicKey);
    clientPubB64u = b64uEncode(new Uint8Array(rawPub));
  } else {
    jsPrivKey = (bytesToBigInt(randomBytes(32)) % (P256_N - ONE)) + ONE;
    const [jx, jy, jz] = jacMul(jsPrivKey, [P256_GX, P256_GY, ONE]);
    const zi = modInv(jz);
    const zi2 = modP(zi * zi);
    const ax = modP(jx * zi2);
    const ay = modP(jy * zi2 * zi);
    const rawPub = concatBytes(new Uint8Array([4]), bigIntToBytes32(ax), bigIntToBytes32(ay));
    clientPubB64u = b64uEncode(rawPub);
  }

  const sessionUrl = `${baseUrl.replace(/\/$/, "")}${SESSION_PATH}`;
  const reqBody = { v: PLAY_V2_VERSION, client_public_key: clientPubB64u };
  const reqHeaders = {
    ...headers,
    Accept: "application/json",
    "Content-Type": "application/json",
  };

  let data: any;
  if (providerContext?.axios) {
    const res = await providerContext.axios.post(sessionUrl, reqBody, {
      headers: reqHeaders,
      signal,
      timeout: 12000,
      validateStatus: () => true,
    });
    if (res.status < 200 || res.status >= 300) return null;
    data = res.data;
  } else {
    const res = await fetch(sessionUrl, {
      method: "POST",
      headers: reqHeaders,
      body: JSON.stringify(reqBody),
      signal,
    });
    if (!res.ok) return null;
    data = await res.json();
  }

  if (data?.code !== 0 || data?.crypto?.status !== "ok") return null;
  const cr = data.crypto;
  const salt = b64uDecode(cr.salt);
  const serverPubBytes = b64uDecode(cr.server_public_key);
  const aesInfo = utf8Encode(JSON.stringify(["wefeed-play", PLAY_V2_VERSION, cr.kid, cr.site]));
  const signInfo = utf8Encode(JSON.stringify(["wefeed-play-sign", PLAY_V2_VERSION, cr.kid, cr.site]));
  const serverTime = Number(cr.server_time ?? data.server_time);
  const expiresAt = Number(cr.expires_at);
  const serverTimeOffsetMs = serverTime * 1000 - Date.now();

  if (subtle && subtlePrivateKey) {
    const srvKey = await subtle.importKey(
      "raw",
      serverPubBytes.buffer.slice(serverPubBytes.byteOffset, serverPubBytes.byteOffset + serverPubBytes.byteLength) as ArrayBuffer,
      { name: "ECDH", namedCurve: "P-256" },
      false,
      [],
    );
    const sharedBits = await subtle.deriveBits(
      { name: "ECDH", public: srvKey },
      subtlePrivateKey,
      256,
    );
    const hkdfKey = await subtle.importKey("raw", sharedBits, "HKDF", false, ["deriveKey"]);
    const saltBuf = salt.buffer.slice(salt.byteOffset, salt.byteOffset + salt.byteLength) as ArrayBuffer;
    const subtleAesKey = await subtle.deriveKey(
      { name: "HKDF", hash: "SHA-256", salt: saltBuf, info: aesInfo as BufferSource },
      hkdfKey,
      { name: "AES-GCM", length: 256 },
      false,
      ["decrypt"],
    );
    const subtleSignKey = await subtle.deriveKey(
      { name: "HKDF", hash: "SHA-256", salt: saltBuf, info: signInfo as BufferSource },
      hkdfKey,
      { name: "HMAC", hash: "SHA-256", length: 256 },
      false,
      ["sign"],
    );
    return {
      kid: cr.kid,
      site: cr.site,
      expiresAt,
      serverTimeOffsetMs,
      subtleAesKey,
      subtleSignKey,
    };
  }

  const sx = bytesToBigInt(serverPubBytes.subarray(1, 33));
  const sy = bytesToBigInt(serverPubBytes.subarray(33, 65));
  const [rx, , rz] = jacMul(jsPrivKey, [sx, sy, ONE]);
  const rzi = modInv(rz);
  const sharedBytes = bigIntToBytes32(modP(rx * rzi * rzi));
  return {
    kid: cr.kid,
    site: cr.site,
    expiresAt,
    serverTimeOffsetMs,
    aesKeyBytes: hkdfSha256(sharedBytes, salt, aesInfo, 32),
    signKeyBytes: hkdfSha256(sharedBytes, salt, signInfo, 32),
  };
}

async function getSession(
  baseUrl: string,
  headers: Record<string, string>,
  providerContext?: ProviderContext,
  signal?: AbortSignal,
): Promise<PlayCryptoSession | null> {
  const existing = sessionCache.get(baseUrl);
  if (existing && existing.expiresAt * 1000 > Date.now() + existing.serverTimeOffsetMs + 10000) {
    return existing;
  }
  let pending = pendingNegotiations.get(baseUrl);
  if (!pending) {
    pending = negotiateSession(baseUrl, headers, providerContext, signal)
      .then((sess) => {
        if (sess) sessionCache.set(baseUrl, sess);
        return sess;
      })
      .finally(() => {
        pendingNegotiations.delete(baseUrl);
      });
    pendingNegotiations.set(baseUrl, pending);
  }
  return pending;
}

function buildSignPayload(
  entries: Array<[string, string]>,
  kid: string,
  requestId: string,
  timestamp: string,
): Uint8Array {
  const sorted = [...entries].sort(([a], [b]) =>
    a < b ? -1 : a > b ? 1 : 0,
  );
  const parts: Uint8Array[] = [
    utf8Encode("wefeed-play-sign-v1"),
    u32be(sorted.length),
  ];
  for (const [k, v] of sorted) {
    parts.push(lenPrefixed(k), lenPrefixed(v));
  }
  parts.push(
    lenPrefixed(kid),
    lenPrefixed(requestId),
    lenPrefixed(SIGN_VERSION),
    lenPrefixed(timestamp),
  );
  return concatBytes(...parts);
}

function parseQueryEntries(query: string): Array<[string, string]> {
  if (!query) return [];
  const entries: Array<[string, string]> = [];
  for (const part of query.split("&")) {
    if (!part) continue;
    const eq = part.indexOf("=");
    const k = decodeURIComponent((eq < 0 ? part : part.slice(0, eq)).replace(/\+/g, " "));
    const v = decodeURIComponent((eq < 0 ? "" : part.slice(eq + 1)).replace(/\+/g, " "));
    entries.push([k, v]);
  }
  return entries;
}

const RETRY_REASONS = new Set([
  "KEY_MISSING",
  "KEY_EXPIRED_OR_NOT_FOUND",
  "IP_MISMATCH",
]);

// The website player sends this header with every Play V2 request and the
// API answers 406 without it. Report only what this runtime really exposes;
// anything it cannot read is marked "u" (unsupported), as the site does.
const FINGERPRINT_HEADER = "X-Play-Fingerprint";
const FINGERPRINT_PAGE_ID = "ssr-movieboxId";

function buildPlayFingerprint(pageUrl: string): string {
  const nav: any = typeof navigator !== "undefined" ? navigator : undefined;
  const d: Record<string, unknown> = {};
  const e: Record<string, string> = {};
  const read = (key: string, get: () => unknown) => {
    try {
      const value = get();
      if (value === undefined || value === null || value === "") e[key] = "u";
      else d[key] = value;
    } catch {
      e[key] = "e";
    }
  };
  read("c", () => undefined); // canvas hash: not collected
  read("g", () => undefined); // WebGL renderer: not collected
  read("h", () => nav?.hardwareConcurrency);
  read("m", () => nav?.deviceMemory);
  read("s", () =>
    typeof screen !== "undefined" ? [screen.width, screen.height] : undefined,
  );
  read("t", () => Intl.DateTimeFormat().resolvedOptions().timeZone);
  read("l", () =>
    nav?.languages?.length
      ? Array.from(nav.languages as string[]).slice(0, 3)
      : nav?.language
        ? [nav.language]
        : undefined,
  );
  read("a", () => undefined); // UA client hints: not collected
  read("p", () => nav?.platform);
  read("w", () => nav?.webdriver);
  const payload: Record<string, unknown> = { v: 1, d };
  if (Object.keys(e).length) payload.e = e;
  payload.url = pageUrl;
  payload.pId = FINGERPRINT_PAGE_ID;
  return b64uEncode(utf8Encode(JSON.stringify(payload)));
}

export async function fetchPlayV2(
  apiBase: string,
  params: URLSearchParams,
  headers: Record<string, string>,
  providerContext?: ProviderContext,
  signal?: AbortSignal,
): Promise<{ status: number; data: any }> {
  const baseQuery = params.toString();
  const entries = parseQueryEntries(baseQuery);
  if (!entries.some(([k]) => k === "streamSignType")) {
    entries.push(["streamSignType", "1"]);
  }
  const queryString = entries
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
    .join("&");
  const playUrl = `${apiBase.replace(/\/$/, "")}${PLAY_V2_PATH}?${queryString}`;

  for (let attempt = 0; attempt < 2; attempt++) {
    const session = await getSession(apiBase, headers, providerContext, signal);
    if (!session) return { status: 500, data: null };

    const requestId = b64uEncode(randomBytes(16));
    const timestamp = String(
      Math.floor((Date.now() + session.serverTimeOffsetMs) / 1000),
    );
    const signPayload = buildSignPayload(entries, session.kid, requestId, timestamp);

    let signature: string;
    const subtle = getWebCrypto()?.subtle;
    if (session.subtleSignKey && subtleVerified && subtle) {
      const sigBuf = await subtle.sign(
        "HMAC",
        session.subtleSignKey,
        signPayload as BufferSource,
      );
      signature = b64uEncode(new Uint8Array(sigBuf));
    } else if (session.signKeyBytes) {
      signature = b64uEncode(hmacSha256(session.signKeyBytes, signPayload));
    } else {
      return { status: 500, data: null };
    }

    const reqHeaders = {
      ...headers,
      [FINGERPRINT_HEADER]:
        headers[FINGERPRINT_HEADER] ||
        buildPlayFingerprint(headers.Referer || apiBase),
      "X-Play-Key-Id": session.kid,
      "X-Play-Request-Id": requestId,
      "X-Play-Sign-Version": SIGN_VERSION,
      "X-Play-Timestamp": timestamp,
      "X-Play-Signature": signature,
    };

    let status: number;
    let body: any;
    if (providerContext?.axios) {
      const res = await providerContext.axios.get(playUrl, {
        headers: reqHeaders,
        signal,
        timeout: 15000,
        validateStatus: () => true,
      });
      status = res.status;
      body = res.data;
    } else {
      const res = await fetch(playUrl, { headers: reqHeaders, signal });
      status = res.status;
      body = await res.json().catch(() => null);
    }

    if (
      attempt === 0 &&
      RETRY_REASONS.has(body?.reason || body?.message || "")
    ) {
      sessionCache.delete(apiBase);
      continue;
    }

    if (status < 200 || status >= 300 || body?.code !== 0) {
      return { status, data: body };
    }

    const enc = body.data;
    if (enc?.iv && enc?.ciphertext) {
      const iv = b64uDecode(enc.iv);
      const ct = b64uDecode(enc.ciphertext);
      const aad = utf8Encode(
        JSON.stringify([PLAY_V2_VERSION, session.kid, session.site, requestId]),
      );

      let plain: Uint8Array;
      const decSubtle = getWebCrypto()?.subtle;
      if (session.subtleAesKey && subtleVerified && decSubtle) {
        const decBuf = await decSubtle.decrypt(
          {
            name: "AES-GCM",
            iv: iv as BufferSource,
            additionalData: aad as BufferSource,
            tagLength: 128,
          },
          session.subtleAesKey,
          ct as BufferSource,
        );
        plain = new Uint8Array(decBuf);
      } else if (session.aesKeyBytes) {
        plain = aes256GcmDecryptJs(session.aesKeyBytes, iv, aad, ct);
      } else {
        return { status: 500, data: null };
      }

      return {
        status,
        data: { ...body, data: JSON.parse(utf8Decode(plain)) },
      };
    }

    return { status, data: body };
  }

  return { status: 500, data: null };
}
