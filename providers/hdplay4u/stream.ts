import { Stream, ProviderContext } from "../types";
import { getBaseUrl } from "../getBaseUrl";
import { attachHlsDownloadOptions } from "../hlsDownloadOptions";
import { throwProviderError } from "../providerErrors";

const providerName = "HDPlay4u";
const fallbackBaseUrl = "https://hdplay4u.net";
const SEAL_KEY_SUFFIX =
  "f7329be5140bfa12d1865b74cb5b39a310bf83344e86a977dce89065d549f926";
const MAX_NONCE = 1000000;
const NONCE_YIELD_MS = 8;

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

function rotateRight(value: number, bits: number): number {
  return (value >>> bits) | (value << (32 - bits));
}

function yieldToEventLoop(): Promise<void> {
  if (typeof setTimeout === "function") {
    return new Promise((resolve) => setTimeout(resolve, 0));
  }
  return Promise.resolve();
}

function sha256Words(input: Uint8Array): Uint32Array {
  const bitLength = input.length * 8;
  const paddedLength = Math.ceil((input.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLength);
  padded.set(input);
  padded[input.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLength - 8, Math.floor(bitLength / 0x100000000));
  view.setUint32(paddedLength - 4, bitLength >>> 0);

  const hash = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c,
    0x1f83d9ab, 0x5be0cd19,
  ]);
  const words = new Uint32Array(64);
  for (let offset = 0; offset < paddedLength; offset += 64) {
    for (let i = 0; i < 16; i++) words[i] = view.getUint32(offset + i * 4);
    for (let i = 16; i < 64; i++) {
      const x = words[i - 15];
      const y = words[i - 2];
      words[i] =
        (words[i - 16] +
          (rotateRight(x, 7) ^ rotateRight(x, 18) ^ (x >>> 3)) +
          words[i - 7] +
          (rotateRight(y, 17) ^ rotateRight(y, 19) ^ (y >>> 10))) |
        0;
    }
    let a = hash[0];
    let b = hash[1];
    let c = hash[2];
    let d = hash[3];
    let e = hash[4];
    let f = hash[5];
    let g = hash[6];
    let h = hash[7];
    for (let i = 0; i < 64; i++) {
      const t1 =
        (h +
          (rotateRight(e, 6) ^ rotateRight(e, 11) ^ rotateRight(e, 25)) +
          ((e & f) ^ (~e & g)) +
          SHA256_K[i] +
          words[i]) |
        0;
      const t2 =
        ((rotateRight(a, 2) ^ rotateRight(a, 13) ^ rotateRight(a, 22)) +
          ((a & b) ^ (a & c) ^ (b & c))) |
        0;
      h = g;
      g = f;
      f = e;
      e = (d + t1) | 0;
      d = c;
      c = b;
      b = a;
      a = (t1 + t2) | 0;
    }
    hash[0] = (hash[0] + a) | 0;
    hash[1] = (hash[1] + b) | 0;
    hash[2] = (hash[2] + c) | 0;
    hash[3] = (hash[3] + d) | 0;
    hash[4] = (hash[4] + e) | 0;
    hash[5] = (hash[5] + f) | 0;
    hash[6] = (hash[6] + g) | 0;
    hash[7] = (hash[7] + h) | 0;
  }
  return hash;
}

function utf8Encode(value: string): Uint8Array {
  const bytes: number[] = [];
  for (let i = 0; i < value.length; i++) {
    let code = value.charCodeAt(i);
    if (code < 0x80) {
      bytes.push(code);
    } else if (code < 0x800) {
      bytes.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
    } else if (code >= 0xd800 && code <= 0xdbff && i + 1 < value.length) {
      const next = value.charCodeAt(++i);
      const cp = 0x10000 + ((code - 0xd800) << 10) + (next - 0xdc00);
      bytes.push(
        0xf0 | (cp >> 18),
        0x80 | ((cp >> 12) & 0x3f),
        0x80 | ((cp >> 6) & 0x3f),
        0x80 | (cp & 0x3f)
      );
    } else {
      bytes.push(
        0xe0 | (code >> 12),
        0x80 | ((code >> 6) & 0x3f),
        0x80 | (code & 0x3f)
      );
    }
  }
  return new Uint8Array(bytes);
}

function utf8Decode(bytes: Uint8Array): string {
  let output = "";
  for (let i = 0; i < bytes.length; ) {
    const first = bytes[i++];
    let code: number;
    if (first < 0x80) {
      code = first;
    } else if (first < 0xe0) {
      code = ((first & 0x1f) << 6) | (bytes[i++] & 0x3f);
    } else if (first < 0xf0) {
      code =
        ((first & 0x0f) << 12) |
        ((bytes[i++] & 0x3f) << 6) |
        (bytes[i++] & 0x3f);
    } else {
      code =
        ((first & 0x07) << 18) |
        ((bytes[i++] & 0x3f) << 12) |
        ((bytes[i++] & 0x3f) << 6) |
        (bytes[i++] & 0x3f);
    }
    if (code > 0xffff) {
      code -= 0x10000;
      output += String.fromCharCode(
        0xd800 + (code >> 10),
        0xdc00 + (code & 0x3ff)
      );
    } else {
      output += String.fromCharCode(code);
    }
  }
  return output;
}

function parseHexWords(hex: string): Uint32Array | null {
  if (!/^[0-9a-fA-F]{64}$/.test(hex)) return null;
  const words = new Uint32Array(8);
  for (let i = 0; i < 8; i++) {
    words[i] = parseInt(hex.slice(i * 8, i * 8 + 8), 16) >>> 0;
  }
  return words;
}

async function findNonce(
  s: string,
  c: string,
  m: number,
  signal?: AbortSignal
): Promise<number | null> {
  if (signal?.aborted) return null;
  const target = parseHexWords(c);
  if (!target) return null;
  const requestedMax = Math.floor(Number(m) || 0);
  const max = Math.min(Math.max(0, requestedMax), MAX_NONCE);
  const prefix = utf8Encode(s);
  let lastYield = Date.now();

  if (prefix.length + 16 > 55) {
    // Fall back to the allocating path for unusually long salts.
    for (let nonce = 0; nonce <= max; nonce++) {
      if (
        (nonce & 31) === 31 &&
        Date.now() - lastYield >= NONCE_YIELD_MS
      ) {
        await yieldToEventLoop();
        lastYield = Date.now();
        if (signal?.aborted) return null;
      }
      const input = new Uint8Array(prefix.length + 16);
      input.set(prefix);
      const nonceText = String(nonce);
      for (let i = 0; i < nonceText.length; i++) {
        input[prefix.length + i] = nonceText.charCodeAt(i);
      }
      const hash = sha256Words(
        input.subarray(0, prefix.length + nonceText.length)
      );
      let matches = true;
      for (let i = 0; i < 8; i++) {
        if (hash[i] !== target[i]) {
          matches = false;
          break;
        }
      }
      if (matches) return nonce;
    }
    return null;
  }

  const padded = new Uint8Array(64);
  const view = new DataView(padded.buffer);
  const words = new Uint32Array(64);
  const hash = new Uint32Array(8);
  for (let nonce = 0; nonce <= max; nonce++) {
    if (
      (nonce & 31) === 31 &&
      Date.now() - lastYield >= NONCE_YIELD_MS
    ) {
      await yieldToEventLoop();
      lastYield = Date.now();
      if (signal?.aborted) return null;
    }
    const nonceText = String(nonce);
    const inputLength = prefix.length + nonceText.length;
    padded.fill(0);
    padded.set(prefix);
    for (let i = 0; i < nonceText.length; i++) {
      padded[prefix.length + i] = nonceText.charCodeAt(i);
    }
    padded[inputLength] = 0x80;
    view.setUint32(56, 0);
    view.setUint32(60, inputLength * 8);

    for (let i = 0; i < 16; i++) words[i] = view.getUint32(i * 4);
    for (let i = 16; i < 64; i++) {
      const x = words[i - 15];
      const y = words[i - 2];
      words[i] =
        (words[i - 16] +
          (rotateRight(x, 7) ^ rotateRight(x, 18) ^ (x >>> 3)) +
          words[i - 7] +
          (rotateRight(y, 17) ^ rotateRight(y, 19) ^ (y >>> 10))) |
        0;
    }
    let a = 0x6a09e667;
    let b = 0xbb67ae85;
    let c2 = 0x3c6ef372;
    let d = 0xa54ff53a;
    let e = 0x510e527f;
    let f = 0x9b05688c;
    let g = 0x1f83d9ab;
    let h = 0x5be0cd19;
    for (let i = 0; i < 64; i++) {
      const t1 =
        (h +
          (rotateRight(e, 6) ^ rotateRight(e, 11) ^ rotateRight(e, 25)) +
          ((e & f) ^ (~e & g)) +
          SHA256_K[i] +
          words[i]) |
        0;
      const t2 =
        ((rotateRight(a, 2) ^ rotateRight(a, 13) ^ rotateRight(a, 22)) +
          ((a & b) ^ (a & c2) ^ (b & c2))) |
        0;
      h = g;
      g = f;
      f = e;
      e = (d + t1) | 0;
      d = c2;
      c2 = b;
      b = a;
      a = (t1 + t2) | 0;
    }
    hash[0] = (0x6a09e667 + a) | 0;
    hash[1] = (0xbb67ae85 + b) | 0;
    hash[2] = (0x3c6ef372 + c2) | 0;
    hash[3] = (0xa54ff53a + d) | 0;
    hash[4] = (0x510e527f + e) | 0;
    hash[5] = (0x9b05688c + f) | 0;
    hash[6] = (0x1f83d9ab + g) | 0;
    hash[7] = (0x5be0cd19 + h) | 0;
    let matches = true;
    for (let i = 0; i < 8; i++) {
      if (hash[i] !== target[i]) {
        matches = false;
        break;
      }
    }
    if (matches) return nonce;
  }
  return null;
}

const B64_ALPHABET =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

function base64UrlDecode(input: string): Uint8Array | null {
  let text = String(input)
    .replace(/-/g, "+")
    .replace(/_/g, "/")
    .replace(/[^A-Za-z0-9+/=]/g, "")
    .replace(/=+$/, "");
  if (!text) return null;
  while (text.length % 4) text += "=";
  const padding = text.endsWith("==") ? 2 : text.endsWith("=") ? 1 : 0;
  const output = new Uint8Array((text.length / 4) * 3 - padding);
  let outputIndex = 0;
  for (let i = 0; i < text.length; i += 4) {
    const c0 = B64_ALPHABET.indexOf(text[i]);
    const c1 = B64_ALPHABET.indexOf(text[i + 1]);
    const c2 = text[i + 2] === "=" ? 0 : B64_ALPHABET.indexOf(text[i + 2]);
    const c3 = text[i + 3] === "=" ? 0 : B64_ALPHABET.indexOf(text[i + 3]);
    if (c0 < 0 || c1 < 0 || c2 < 0 || c3 < 0) return null;
    const chunk = (c0 << 18) | (c1 << 12) | (c2 << 6) | c3;
    if (outputIndex < output.length) output[outputIndex++] = (chunk >> 16) & 255;
    if (outputIndex < output.length) output[outputIndex++] = (chunk >> 8) & 255;
    if (outputIndex < output.length) output[outputIndex++] = chunk & 255;
  }
  return output;
}

function wordsToBytes(words: Uint32Array): Uint8Array {
  const bytes = new Uint8Array(words.length * 4);
  for (let i = 0; i < words.length; i++) {
    bytes[i * 4] = (words[i] >>> 24) & 255;
    bytes[i * 4 + 1] = (words[i] >>> 16) & 255;
    bytes[i * 4 + 2] = (words[i] >>> 8) & 255;
    bytes[i * 4 + 3] = words[i] & 255;
  }
  return bytes;
}

async function decryptSealedPayload(
  k: any,
  signal?: AbortSignal
): Promise<any | null> {
  if (
    !k ||
    k.v !== 2 ||
    typeof k.s !== "string" ||
    typeof k.c !== "string" ||
    typeof k.b !== "string"
  ) {
    return null;
  }
  const nonce = await findNonce(k.s, k.c, Number(k.m), signal);
  if (nonce === null || signal?.aborted) return null;
  const key = wordsToBytes(
    sha256Words(utf8Encode(k.s + ":" + nonce + ":" + SEAL_KEY_SUFFIX))
  );
  const ciphertext = base64UrlDecode(k.b);
  if (!ciphertext) return null;
  const plaintext = new Uint8Array(ciphertext.length);
  const blockInput = new Uint8Array(36);
  blockInput.set(key, 0);
  for (let offset = 0, block = 0; offset < ciphertext.length; offset += 32, block++) {
    if ((block & 255) === 255 && signal?.aborted) return null;
    blockInput[32] = (block >>> 24) & 255;
    blockInput[33] = (block >>> 16) & 255;
    blockInput[34] = (block >>> 8) & 255;
    blockInput[35] = block & 255;
    const keystream = sha256Words(blockInput);
    for (let i = 0; i < 32 && offset + i < ciphertext.length; i++) {
      const byte = (keystream[i >>> 2] >>> (24 - (i % 4) * 8)) & 255;
      plaintext[offset + i] = ciphertext[offset + i] ^ byte;
    }
  }
  try {
    return JSON.parse(utf8Decode(plaintext));
  } catch {
    return null;
  }
}

function extractPlayObject(html: string): any | null {
  const marker = "window.__PA_PLAY__";
  let searchFrom = 0;
  while (searchFrom < html.length) {
    const markerIndex = html.indexOf(marker, searchFrom);
    if (markerIndex < 0) return null;
    searchFrom = markerIndex + marker.length;
    let index = searchFrom;
    while (index < html.length && /\s/.test(html[index])) index++;
    if (html[index] === "=") index++;
    while (index < html.length && /\s/.test(html[index])) index++;
    if (html[index] !== "{") continue;

    let depth = 0;
    let inString = false;
    let escaped = false;
    let quote = "";
    for (let i = index; i < html.length; i++) {
      const char = html[i];
      if (inString) {
        if (escaped) escaped = false;
        else if (char === "\\") escaped = true;
        else if (char === quote) inString = false;
        continue;
      }
      if (char === '"' || char === "'") {
        inString = true;
        quote = char;
      } else if (char === "{") {
        depth++;
      } else if (char === "}") {
        depth--;
        if (depth === 0) {
          try {
            return JSON.parse(html.slice(index, i + 1));
          } catch {
            break;
          }
        }
      }
    }
  }
  return null;
}

function extractStreamUrls(decoded: any): string[] {
  if (!Array.isArray(decoded)) return [];
  const streams: { index: number; url: string }[] = [];
  let itemVideo = "";
  for (const entry of decoded) {
    if (!Array.isArray(entry) || entry.length < 2) continue;
    const path = entry[0];
    const value = entry[1];
    if (!Array.isArray(path) || typeof value !== "string" || path[0] !== "p") {
      continue;
    }
    if (path[1] === "streams" && path[3] === "m3u8_url") {
      const index = Number(path[2]);
      if (value && Number.isFinite(index)) streams.push({ index, url: value });
    } else if (path[1] === "item" && path[2] === "video_url" && !itemVideo) {
      itemVideo = value;
    }
  }
  streams.sort((a, b) => a.index - b.index);
  const urls = streams
    .map((stream) => stream.url)
    .filter((url) => /^https?:\/\//i.test(url));
  if (!urls.length && /^https?:\/\//i.test(itemVideo)) urls.push(itemVideo);
  return Array.from(new Set(urls));
}

function extractDirectUrls(html: string): string[] {
  const normalized = html
    .replace(/\\u0026|&amp;/gi, "&")
    .replace(/\\\//g, "/");
  const candidates = normalized.match(/\bhttps?:\/\/[^"'<>\\\s]+/gi) || [];
  const links = new Set<string>();
  for (const candidate of candidates) {
    try {
      const url = new URL(candidate);
      if (/\.m3u8$/i.test(url.pathname)) links.add(url.href);
    } catch {
      continue;
    }
  }
  return Array.from(links);
}

export const getStream = async function ({
  link,
  signal,
  isDownload,
  providerContext,
}: {
  link: string;
  type?: string;
  signal?: AbortSignal;
  providerContext: ProviderContext;
  isDownload?: boolean;
}): Promise<Stream[]> {
  try {
    if (signal?.aborted) return [];

    const pageUrl = /^https?:\/\//i.test(link)
      ? new URL(link)
      : new URL(
          link,
          (await getBaseUrl("hdplay4u").catch(() => "")) || fallbackBaseUrl
        );
    if (!/^https?:$/.test(pageUrl.protocol) || signal?.aborted) return [];

    const { axios, commonHeaders } = providerContext;
    const response = await axios.get(pageUrl.href, {
      headers: commonHeaders,
      signal,
    });
    if (typeof response.data !== "string" || signal?.aborted) return [];

    const html = response.data;
    const headers = { ...(commonHeaders || {}), Referer: `${pageUrl.origin}/` };
    const urls: string[] = [];

    const play = extractPlayObject(html);
    if (play && play.k) {
      const decoded = await decryptSealedPayload(play.k, signal);
      if (signal?.aborted) return [];
      for (const url of extractStreamUrls(decoded)) urls.push(url);
    }
    if (!urls.length) {
      for (const url of extractDirectUrls(html)) urls.push(url);
    }

    const uniqueUrls = Array.from(new Set(urls));
    const streams: Stream[] = uniqueUrls.map((url, index) => ({
      server: index === 0 ? providerName : `${providerName} ${index + 1}`,
      link: url,
      type: "m3u8",
      headers,
    }));

    return isDownload
      ? attachHlsDownloadOptions(streams, axios, signal)
      : streams;
  } catch (error) {
    if (signal?.aborted) return [];
    throwProviderError(providerName, "getStream", error);
  }
};
