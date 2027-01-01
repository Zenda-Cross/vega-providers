import * as cheerio from "cheerio";
import { headers as commonHeaders } from "../../providers/headers";
import { ProviderContext, ProviderKvStore } from "../../providers/types";
import { createAxiosShim } from "./axiosShim";

export class WafRequiredError extends Error {
  code = "WAF_REQUIRED";
  url: string;

  constructor(url: string) {
    super(`WAF verification required for ${url}`);
    this.name = "WafRequiredError";
    this.url = url;
  }
}

export function createMemoryKvStore(): ProviderKvStore {
  const store = new Map<string, unknown>();
  return {
    get: async <T = unknown>(key: string) => store.get(key) as T | undefined,
    set: async (key: string, value: unknown) => {
      store.set(key, value);
    },
    delete: async (key: string) => store.delete(key),
    keys: async () => [...store.keys()],
    clear: async () => {
      store.clear();
    },
  };
}

export function seedBaseUrlCache(bundledUrls?: Record<string, { url: string }>) {
  if (!bundledUrls) return;
  const target = globalThis as typeof globalThis & {
    __vegaProviderBaseUrlCache__?: {
      data?: Record<string, { url: string }>;
      expiresAt: number;
    };
  };
  if (!target.__vegaProviderBaseUrlCache__?.data) {
    target.__vegaProviderBaseUrlCache__ = {
      data: bundledUrls,
      expiresAt: Date.now() + 60 * 60 * 1000,
    };
  }
}

export function createNuvioProviderContext(
  bundledUrls?: Record<string, { url: string }>,
): ProviderContext {
  seedBaseUrlCache(bundledUrls);
  const axios = createAxiosShim();
  const kvStore = createMemoryKvStore();

  return {
    axios,
    cheerio,
    commonHeaders: { ...commonHeaders },
    kvStore,
    openWebView: async (url: string) => {
      throw new WafRequiredError(url);
    },
    getCookies: async () => ({}),
  };
}

export function isWafError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const err = error as { name?: string; code?: string; message?: string; response?: { status?: number } };
  if (err.code === "WAF_REQUIRED" || err.name === "WafRequiredError") return true;
  if (err.response?.status === 403) return true;
  const msg = String(err.message || "").toLowerCase();
  return msg.includes("cloudflare verification") || msg.includes("waf") || msg.includes("status code 403");
}
