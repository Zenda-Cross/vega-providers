const { test } = require("node:test");
const assert = require("node:assert/strict");
const { buildSync } = require("esbuild");
const vm = require("node:vm");

function loadRequestModule() {
  const code = buildSync({
    entryPoints: ["providers/missav/request.ts"],
    bundle: true,
    platform: "node",
    format: "cjs",
    target: "es2015",
    write: false,
  }).outputFiles[0].text;
  const module = { exports: {} };
  vm.runInNewContext(code, {
    module,
    exports: module.exports,
    URL,
    Promise,
    Error,
    Object,
    String,
    Boolean,
  });
  return module.exports;
}

test("missav getPage reuses jar cf_clearance without opening WebView and avoids sec-ch-ua mismatch", async () => {
  const { getPage } = loadRequestModule();
  const seenHeaders = [];
  let webViewCalls = 0;

  const ctx = {
    commonHeaders: {
      "User-Agent": "Mozilla/5.0 (Linux; Android 10) Chrome/120.0 Mobile",
      "sec-ch-ua": '"Chromium";v="120"',
      "sec-ch-ua-platform": '"Android"',
    },
    kvStore: {
      get: async () => ({ cookies: "", userAgent: "Mozilla/5.0 (Linux; Android 14) Chrome/131.0 Mobile" }),
      set: async () => undefined,
      delete: async () => undefined,
    },
    getCookies: async () => ({ cf_clearance: "valid_jar_cookie" }),
    openWebView: async () => {
      webViewCalls++;
      return { data: "", cookies: "", url: "https://missav.live/dm265/en", userAgent: "" };
    },
    axios: {
      get: async (_url, cfg) => {
        seenHeaders.push(cfg.headers);
        return { status: 200, data: "<html><title>MissAV</title></html>" };
      },
    },
  };

  const res = await getPage("https://missav.live/dm265/en", ctx);
  assert.equal(res.status, 200);
  assert.equal(webViewCalls, 0);
  assert.equal(seenHeaders[0].Cookie, "cf_clearance=valid_jar_cookie");
  assert.equal(seenHeaders[0]["User-Agent"], "Mozilla/5.0 (Linux; Android 14) Chrome/131.0 Mobile");
  assert.equal(seenHeaders[0]["sec-ch-ua"], undefined);
  assert.equal(seenHeaders[0]["sec-ch-ua-platform"], undefined);
});

test("missav getPage uses force=false when no cf_clearance was sent, and force=true only after stale clearance 403", async () => {
  const { getPage } = loadRequestModule();
  const webViewOpts = [];

  const ctxNoCookie = {
    commonHeaders: { "User-Agent": "VegaMobile/1.0" },
    kvStore: { get: async () => null, set: async () => undefined, delete: async () => undefined },
    openWebView: async (_url, opts) => {
      webViewOpts.push(opts);
      return {
        data: "<html><title>MissAV Home</title><div class=\"aspect-w-16\"></div></html>",
        cookies: "",
        userAgent: "RealWebViewUA/1.0",
        url: "https://missav.live/dm265/en",
      };
    },
    axios: {
      get: async () => {
        const err = new Error("HTTP 403");
        err.response = { status: 403, data: "<title>Just a moment...</title>" };
        throw err;
      },
    },
  };

  const res = await getPage("https://missav.live/dm265/en", ctxNoCookie);
  assert.equal(res.status, 200);
  assert.equal(webViewOpts.length, 1);
  assert.equal(webViewOpts[0].force, false);
  assert.ok(typeof webViewOpts[0].injectedJavaScript === "string");
  assert.equal(webViewOpts[0].headers["User-Agent"], undefined);

  const ctxStale = {
    ...ctxNoCookie,
    kvStore: {
      get: async () => ({ cookies: "cf_clearance=stale", userAgent: "RealWebViewUA/1.0" }),
      set: async () => undefined,
      delete: async () => undefined,
    },
  };
  await getPage("https://missav.live/dm265/en", ctxStale);
  assert.equal(webViewOpts.length, 2);
  assert.equal(webViewOpts[1].force, true);
});

test("missav getPage falls back without injectedJavaScript on hosts that disallow provider JS", async () => {
  const { getPage } = loadRequestModule();
  const calls = [];

  const ctx = {
    commonHeaders: { "User-Agent": "VegaWeb/1.0" },
    kvStore: { get: async () => null, set: async () => undefined, delete: async () => undefined },
    openWebView: async (_url, opts) => {
      calls.push(opts);
      if (opts.injectedJavaScript) {
        throw new Error("Browser verification supports only cf_clearance and does not run provider JavaScript.");
      }
      return {
        data: "",
        cookies: "cf_clearance=fresh",
        userAgent: "BrowserHostUA/1.0",
        url: "https://missav.live/dm265/en",
      };
    },
    axios: {
      get: async (_url, cfg) => {
        if (!cfg.headers.Cookie) {
          const err = new Error("HTTP 403");
          err.response = { status: 403, data: "<title>Just a moment...</title>" };
          throw err;
        }
        return { status: 200, data: "<html><title>MissAV</title></html>" };
      },
    },
  };

  const res = await getPage("https://missav.live/dm265/en", ctx);
  assert.equal(res.status, 200);
  assert.equal(calls.length, 2);
  assert.ok(calls[0].injectedJavaScript);
  assert.equal(calls[1].injectedJavaScript, undefined);
});
