const B64_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

function utf8ToBytes(str: string): Uint8Array {
  const bytes: number[] = [];
  for (let i = 0; i < str.length; i++) {
    let code = str.charCodeAt(i);
    if (code < 0x80) {
      bytes.push(code);
    } else if (code < 0x800) {
      bytes.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
    } else if (code >= 0xd800 && code <= 0xdbff && i + 1 < str.length) {
      const next = str.charCodeAt(++i);
      code = 0x10000 + (((code & 0x3ff) << 10) | (next & 0x3ff));
      bytes.push(
        0xf0 | (code >> 18),
        0x80 | ((code >> 12) & 0x3f),
        0x80 | ((code >> 6) & 0x3f),
        0x80 | (code & 0x3f),
      );
    } else {
      bytes.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
    }
  }
  return new Uint8Array(bytes);
}

function bytesToUtf8(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; ) {
    const b = bytes[i++];
    if (b < 0x80) {
      out += String.fromCharCode(b);
    } else if ((b & 0xe0) === 0xc0) {
      out += String.fromCharCode(((b & 0x1f) << 6) | (bytes[i++] & 0x3f));
    } else if ((b & 0xf0) === 0xe0) {
      out += String.fromCharCode(
        ((b & 0x0f) << 12) | ((bytes[i++] & 0x3f) << 6) | (bytes[i++] & 0x3f),
      );
    } else {
      const code =
        ((b & 0x07) << 18) |
        ((bytes[i++] & 0x3f) << 12) |
        ((bytes[i++] & 0x3f) << 6) |
        (bytes[i++] & 0x3f);
      const cp = code - 0x10000;
      out += String.fromCharCode(0xd800 | (cp >> 10), 0xdc00 | (cp & 0x3ff));
    }
  }
  return out;
}

function base64ToBytes(input: string): Uint8Array {
  const clean = input.replace(/-/g, "+").replace(/_/g, "/").replace(/[^A-Za-z0-9+/=]/g, "");
  const padded = clean.replace(/=+$/, "");
  const bytes: number[] = [];
  for (let i = 0; i < padded.length; i += 4) {
    const a = B64_CHARS.indexOf(padded[i]);
    const b = B64_CHARS.indexOf(padded[i + 1]);
    const c = i + 2 < padded.length ? B64_CHARS.indexOf(padded[i + 2]) : -1;
    const d = i + 3 < padded.length ? B64_CHARS.indexOf(padded[i + 3]) : -1;
    bytes.push((a << 2) | (b >> 4));
    if (c >= 0) bytes.push(((b & 0x0f) << 4) | (c >> 2));
    if (d >= 0) bytes.push(((c & 0x03) << 6) | d);
  }
  return new Uint8Array(bytes);
}

function bytesToBase64(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i];
    const hasB = i + 1 < bytes.length;
    const hasC = i + 2 < bytes.length;
    const b = hasB ? bytes[i + 1] : 0;
    const c = hasC ? bytes[i + 2] : 0;
    out += B64_CHARS[a >> 2];
    out += B64_CHARS[((a & 0x03) << 4) | (b >> 4)];
    out += hasB ? B64_CHARS[((b & 0x0f) << 2) | (c >> 6)] : "=";
    out += hasC ? B64_CHARS[c & 0x3f] : "=";
  }
  return out;
}

class MiniBuffer extends Uint8Array {
  static from(input: string | ArrayBuffer | ArrayLike<number>, encoding = "utf8"): MiniBuffer {
    if (typeof input === "string") {
      const enc = encoding.toLowerCase();
      if (enc === "base64" || enc === "base64url") return new MiniBuffer(base64ToBytes(input));
      if (enc === "hex") {
        const clean = input.replace(/[^0-9a-f]/gi, "");
        const out = new MiniBuffer(Math.floor(clean.length / 2));
        for (let i = 0; i < out.length; i++) {
          out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
        }
        return out;
      }
      return new MiniBuffer(utf8ToBytes(input));
    }
    if (input instanceof ArrayBuffer) return new MiniBuffer(new Uint8Array(input));
    return new MiniBuffer(Uint8Array.from(input));
  }

  static isBuffer(val: unknown): val is MiniBuffer {
    return val instanceof MiniBuffer;
  }

  toString(encoding = "utf8"): string {
    const enc = encoding.toLowerCase();
    if (enc === "base64") return bytesToBase64(this);
    if (enc === "base64url") {
      return bytesToBase64(this).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    }
    if (enc === "hex") {
      return Array.from(this, (b) => b.toString(16).padStart(2, "0")).join("");
    }
    return bytesToUtf8(this);
  }
}

export function installBufferShim() {
  const g = globalThis as typeof globalThis & { Buffer?: unknown };
  if (typeof g.Buffer === "undefined") {
    g.Buffer = MiniBuffer;
  }
}
