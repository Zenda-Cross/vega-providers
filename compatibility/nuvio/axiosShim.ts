export interface ShimRequestConfig {
  url?: string;
  baseURL?: string;
  method?: string;
  headers?: Record<string, unknown>;
  params?: Record<string, unknown>;
  data?: unknown;
  timeout?: number;
  signal?: AbortSignal;
  responseType?: "json" | "text" | "arraybuffer";
  maxRedirects?: number;
  validateStatus?: (status: number) => boolean;
}

export interface ShimResponse<T = any> {
  data: T;
  status: number;
  statusText: string;
  headers: Record<string, any>;
  config: ShimRequestConfig;
  request: {
    res?: {
      responseUrl?: string;
    };
  };
}

class AxiosShimError extends Error {
  isAxiosError = true;
  code?: string;
  config: ShimRequestConfig;
  response?: ShimResponse;

  constructor(message: string, config: ShimRequestConfig, response?: ShimResponse, code?: string) {
    super(message);
    this.name = "AxiosError";
    this.config = config;
    this.response = response;
    this.code = code;
  }
}

function normalizeHeaders(input?: Record<string, unknown>): Record<string, string> {
  const out: Record<string, string> = {};
  if (!input || typeof input !== "object") return out;
  for (const [key, value] of Object.entries(input)) {
    if (value === undefined || value === null) continue;
    out[key] = Array.isArray(value) ? value.join(", ") : String(value);
  }
  return out;
}

const COMMON_RESPONSE_HEADERS = [
  "content-type",
  "content-length",
  "content-disposition",
  "content-encoding",
  "content-range",
  "accept-ranges",
  "location",
  "set-cookie",
  "etag",
  "last-modified",
  "cache-control",
  "expires",
  "date",
  "server",
  "cf-ray",
  "x-powered-by",
  "access-control-allow-origin",
];

function responseHeadersToObject(headers: Headers): Record<string, any> {
  const out: Record<string, any> = {};
  if (!headers) return out;
  if (typeof headers.forEach === "function") {
    headers.forEach((value, key) => {
      const lower = key.toLowerCase();
      if (lower === "set-cookie") {
        out[lower] = Array.isArray(out[lower]) ? [...out[lower], value] : [value];
      } else {
        out[lower] = value;
      }
    });
    return out;
  }
  if (typeof headers.get === "function") {
    for (const key of COMMON_RESPONSE_HEADERS) {
      const value = headers.get(key);
      if (value !== null && value !== undefined && value !== "") {
        out[key] = key === "set-cookie" ? [value] : value;
      }
    }
  }
  return out;
}

function buildUrl(config: ShimRequestConfig): string {
  const base = config.baseURL || "";
  const raw = config.url || "";
  let url = /^https?:\/\//i.test(raw)
    ? raw
    : raw.startsWith("//")
      ? `${/^http:/i.test(base) ? "http:" : "https:"}${raw}`
      : base
        ? new URL(raw, base).href
        : raw;
  if (config.params && typeof config.params === "object") {
    const hashIndex = url.indexOf("#");
    const hash = hashIndex >= 0 ? url.slice(hashIndex) : "";
    const withoutHash = hashIndex >= 0 ? url.slice(0, hashIndex) : url;
    const queryIndex = withoutHash.indexOf("?");
    const pathPart = queryIndex >= 0 ? withoutHash.slice(0, queryIndex) : withoutHash;
    const existingQuery = queryIndex >= 0 ? withoutHash.slice(queryIndex + 1) : "";
    const entries: Record<string, string> = {};
    if (existingQuery) {
      for (const pair of existingQuery.split("&")) {
        if (!pair) continue;
        const eq = pair.indexOf("=");
        const k = eq >= 0 ? decodeURIComponent(pair.slice(0, eq)) : decodeURIComponent(pair);
        const v = eq >= 0 ? decodeURIComponent(pair.slice(eq + 1)) : "";
        if (k) entries[k] = v;
      }
    }
    for (const [key, value] of Object.entries(config.params)) {
      if (value === undefined || value === null) continue;
      entries[key] = String(value);
    }
    const qs = Object.entries(entries)
      .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
      .join("&");
    url = `${pathPart}${qs ? `?${qs}` : ""}${hash}`;
  }
  return url;
}

function serializeBody(data: unknown, headers: Record<string, string>): BodyInit | undefined {
  if (data === undefined || data === null) return undefined;
  if (typeof data === "string") return data;
  if (typeof URLSearchParams !== "undefined" && data instanceof URLSearchParams) return data;
  if (typeof FormData !== "undefined" && data instanceof FormData) return data;
  if (data instanceof ArrayBuffer || ArrayBuffer.isView(data)) return data as BodyInit;
  const hasContentType = Object.keys(headers).some((k) => k.toLowerCase() === "content-type");
  if (!hasContentType) {
    headers["Content-Type"] = "application/json";
  }
  return JSON.stringify(data);
}

function createAbortSignal(timeout?: number, externalSignal?: AbortSignal): {
  signal?: AbortSignal;
  cleanup: () => void;
} {
  if (!timeout && !externalSignal) {
    return { signal: undefined, cleanup: () => {} };
  }
  if (typeof AbortController === "undefined") {
    return { signal: undefined, cleanup: () => {} };
  }
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const onAbort = () => controller.abort(externalSignal?.reason);

  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort(externalSignal.reason);
    } else {
      externalSignal.addEventListener("abort", onAbort, { once: true });
    }
  }
  if (timeout && timeout > 0) {
    timer = setTimeout(() => controller.abort(new Error(`Timeout of ${timeout}ms exceeded`)), timeout);
  }
  return {
    signal: controller.signal,
    cleanup: () => {
      if (timer) clearTimeout(timer);
      if (externalSignal) externalSignal.removeEventListener("abort", onAbort);
    },
  };
}

export function createAxiosShim(defaults: ShimRequestConfig = {}) {
  const defaultHeaders = normalizeHeaders(defaults.headers);

  async function request<T = any>(configOrUrl: string | ShimRequestConfig, extra?: ShimRequestConfig): Promise<ShimResponse<T>> {
    const config: ShimRequestConfig =
      typeof configOrUrl === "string"
        ? { ...defaults, ...extra, url: configOrUrl }
        : { ...defaults, ...configOrUrl };

    const method = (config.method || "GET").toUpperCase();
    const headers = {
      ...defaultHeaders,
      ...normalizeHeaders(config.headers),
    };
    const url = buildUrl(config);
    const body = method === "GET" || method === "HEAD" ? undefined : serializeBody(config.data, headers);
    const redirect: RequestRedirect = config.maxRedirects === 0 ? "manual" : "follow";
    const { signal, cleanup } = createAbortSignal(config.timeout, config.signal);

    try {
      const res = await fetch(url, { method, headers, body, redirect, signal });
      const resHeaders = responseHeadersToObject(res.headers);
      const contentType = String(resHeaders["content-type"] || "").toLowerCase();

      let data: any;
      if (method === "HEAD") {
        data = "";
      } else if (config.responseType === "arraybuffer") {
        data = await res.arrayBuffer();
      } else {
        const text = await res.text();
        if (config.responseType === "text") {
          data = text;
        } else if (config.responseType === "json" || contentType.includes("application/json")) {
          try {
            data = JSON.parse(text);
          } catch {
            data = text;
          }
        } else {
          data = text;
        }
      }

      const response: ShimResponse<T> = {
        data,
        status: res.status,
        statusText: res.statusText || "",
        headers: resHeaders,
        config,
        request: {
          res: {
            responseUrl: res.url || url,
          },
        },
      };

      const validate = config.validateStatus || ((s: number) => s >= 200 && s < 300);
      if (!validate(res.status)) {
        throw new AxiosShimError(`Request failed with status code ${res.status}`, config, response, "ERR_BAD_RESPONSE");
      }

      return response;
    } catch (error: any) {
      if (error instanceof AxiosShimError) throw error;
      throw new AxiosShimError(error?.message || "Network Error", config, undefined, error?.code || "ERR_NETWORK");
    } finally {
      cleanup();
    }
  }

  const client: any = request;
  client.defaults = { headers: { common: defaultHeaders } };
  client.interceptors = {
    request: { use: () => 0, eject: () => {} },
    response: { use: () => 0, eject: () => {} },
  };
  client.request = request;
  client.get = (url: string, config?: ShimRequestConfig) => request({ ...config, url, method: "GET" });
  client.head = (url: string, config?: ShimRequestConfig) => request({ ...config, url, method: "HEAD" });
  client.delete = (url: string, config?: ShimRequestConfig) => request({ ...config, url, method: "DELETE" });
  client.post = (url: string, data?: unknown, config?: ShimRequestConfig) =>
    request({ ...config, url, data, method: "POST" });
  client.put = (url: string, data?: unknown, config?: ShimRequestConfig) =>
    request({ ...config, url, data, method: "PUT" });
  client.patch = (url: string, data?: unknown, config?: ShimRequestConfig) =>
    request({ ...config, url, data, method: "PATCH" });
  client.isAxiosError = (err: any) => Boolean(err && err.isAxiosError);
  client.isCancel = (err: any) => Boolean(err && (err.name === "AbortError" || err.code === "ERR_CANCELED"));
  client.create = (nextDefaults: ShimRequestConfig = {}) =>
    createAxiosShim({
      ...defaults,
      ...nextDefaults,
      headers: { ...defaultHeaders, ...normalizeHeaders(nextDefaults.headers) },
    });

  return client;
}
