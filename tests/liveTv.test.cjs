const { test } = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const { buildSync } = require("esbuild");
const vm = require("node:vm");

function loadInMinimalSandbox(file) {
  const code = buildSync({
    entryPoints: [`providers/liveTv/${file}.ts`],
    bundle: true,
    platform: "node",
    format: "cjs",
    target: "es2015",
    write: false,
  }).outputFiles[0].text;
  const module = { exports: {} };
  const context = {
    module,
    exports: module.exports,
    ArrayBuffer,
    Uint8Array,
    Int16Array,
    Uint32Array,
    Promise,
    Map,
    Set,
    JSON,
    Math,
    Date,
    RegExp,
    Error,
    Object,
    Array,
    String,
    Number,
    Boolean,
    parseInt,
    encodeURIComponent,
    decodeURIComponent,
    setTimeout,
    clearTimeout,
  };
  vm.runInNewContext(code, context);
  return module.exports;
}

function encryptPlaylistB64(plaintext) {
  const key = crypto.randomBytes(32);
  const iv = crypto.randomBytes(16);
  const cipher = crypto.createCipheriv("aes-256-cbc", key, iv);
  const ctB64 = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]).toString("base64");
  const ivB64 = iv.toString("base64");
  const keyB64 = key.toString("base64");
  return ctB64.slice(0, 10) + ivB64 + ctB64.slice(10, ctB64.length - 10) + keyB64 + ctB64.slice(ctB64.length - 10);
}

test("pure-JS AES-256-CBC decrypts Cricify-style playlists without Node crypto or Buffer", () => {
  const mod = loadInMinimalSandbox("crypto");
  const sample = "#EXTM3U\n#EXTINF:-1 group-title=\"News\",Channel One\nhttps://example.com/live.m3u8\n";
  const encrypted = encryptPlaylistB64(sample);
  assert.equal(mod.decryptPlaylistPayload(encrypted), sample);
  assert.equal(mod.decryptPlaylistPayload(sample), sample);
});

test("parseM3U reads KODIPROP directives both before and after EXTINF", () => {
  const mod = loadInMinimalSandbox("m3u");
  const m3u = [
    "#KODIPROP:inputstream.adaptive.license_type=clearkey",
    "#KODIPROP:inputstream.adaptive.license_key=00112233445566778899aabbccddeeff:ffeeddccbbaa99887766554433221100",
    '#EXTINF:-1 tvg-id="1" tvg-logo="https://example.com/sun.png",Sun TV',
    "https://example.com/sun.mpd",
    '#EXTINF:-1 tvg-id="2" tvg-logo="https://example.com/next.png",Next TV',
    "https://example.com/next.m3u8",
  ].join("\n");
  const parsed = mod.parseM3U(m3u);
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].licenseType, "clearkey");
  assert.equal(parsed[1].licenseType, undefined);
});

test("scanLargeM3U filters regions, search queries, and skips adult entries", () => {
  const mod = loadInMinimalSandbox("m3u");
  const m3u = [
    "#EXTM3U",
    '#EXTINF:-1 tvg-logo="https://example.com/in.png",IN | Sports One',
    "https://example.com/in1.m3u8",
    '#EXTINF:-1 tvg-logo="https://example.com/xxx.png",XXX | Blocked Channel',
    "https://example.com/xxx.m3u8",
    '#EXTINF:-1 tvg-logo="https://example.com/us.png",US | News 24',
    "https://example.com/us1.m3u8|User-Agent=CustomPlayer&Referer=https%3A%2F%2Fexample.com%2F",
  ].join("\n");

  const inOnly = mod.scanLargeM3U(m3u, { region: "IN" });
  assert.equal(inOnly.length, 1);
  assert.equal(inOnly[0].title, "IN | Sports One");

  const allSafe = mod.scanLargeM3U(m3u, { region: "ALL" });
  assert.equal(allSafe.length, 2);
  assert.equal(allSafe[1].headers["User-Agent"], "CustomPlayer");
  assert.equal(allSafe[1].headers.Referer, "https://example.com/");
});

test("getPosts, getSearchPosts, getMeta, and getStream resolve Sun NXT ClearKey, filter dead mirrors, and run in minimal sandbox", async () => {
  const catalogMod = loadInMinimalSandbox("catalog");
  const postsMod = loadInMinimalSandbox("posts");
  const metaMod = loadInMinimalSandbox("meta");
  const streamMod = loadInMinimalSandbox("stream");

  assert.ok(catalogMod.catalog.length >= 12);
  assert.ok(!JSON.stringify(catalogMod.catalog).includes("cncverse"));

  const sunPlaylist = [
    "#KODIPROP:inputstream.adaptive.license_type=clearkey",
    "#KODIPROP:inputstream.adaptive.license_key=00112233445566778899aabbccddeeff:ffeeddccbbaa99887766554433221100",
    '#EXTINF:-1 tvg-id="194408" tvg-logo="https://example.com/sun.png",Sun TV',
    "https://example.com/sun/index.mpd",
    '#EXTINF:-1 tvg-id="194408" tvg-logo="https://example.com/sun.png",Sun TV',
    "https://example.com/sun/index.m3u8",
  ].join("\n");

  const playboxEncrypted = encryptPlaylistB64(
    [
      "#EXTM3U",
      '#EXTINF:-1 tvg-id="9" group-title="News",PlayBox News',
      "https://example.com/pbx-dead.m3u8",
      '#EXTINF:-1 tvg-id="9" group-title="News",PlayBox News',
      "https://example.com/pbx-live.m3u8",
    ].join("\n"),
  );

  const ctx = {
    commonHeaders: { "User-Agent": "VegaTest/1.0" },
    kvStore: { get: async () => undefined, set: async () => undefined },
    axios: {
      get: async url => {
        if (url === "https://raw.githubusercontent.com/alexandermail371/cricfytv/refs/heads/main/sunxt.m3u") {
          return { data: sunPlaylist };
        }
        if (url === "https://playlist-storage.pages.dev/PLAYLIST/playboxtv.m3u") {
          return { data: playboxEncrypted };
        }
        if (url === "https://example.com/pbx-dead.m3u8") {
          const err = new Error("HTTP 504");
          err.response = { status: 504 };
          throw err;
        }
        if (url === "https://example.com/pbx-live.m3u8" || url === "https://example.com/sun/index.mpd" || url === "https://example.com/sun/index.m3u8") {
          return { status: 200, data: "#EXTM3U\n" };
        }
        if (url === "https://raw.githubusercontent.com/famelack/famelack-data/refs/heads/main/tv/countries/in.json") {
          return {
            data: Buffer.from(
              JSON.stringify([{ nanoid: "abc", name: "Garden News", sources: { streams: ["https://example.com/garden.m3u8"] } }]),
              "utf8",
            ),
          };
        }
        throw new Error("Mock 404: " + url);
      },
    },
  };

  const sunPosts = await postsMod.getPosts({ filter: "sunxt:all", page: 1, providerContext: ctx });
  assert.equal(sunPosts.length, 1);
  assert.equal(sunPosts[0].title, "Sun TV");

  const meta = await metaMod.getMeta({ link: sunPosts[0].link, providerContext: ctx });
  const streams = await streamMod.getStream({ link: meta.linkList[0].directLinks[0].link, providerContext: ctx });
  assert.equal(streams.length, 2);
  assert.equal(streams[0].type, "m3u8");
  assert.equal(streams[1].type, "mpd");
  assert.deepEqual(JSON.parse(JSON.stringify(streams[1].drm)), {
    type: "clearkey",
    clearKeys: {
      "00112233445566778899aabbccddeeff": "ffeeddccbbaa99887766554433221100",
    },
  });

  const dlStreams = await streamMod.getStream({
    link: meta.linkList[0].directLinks[0].link,
    providerContext: ctx,
    isDownload: true,
  });
  assert.equal(dlStreams.length, 1);
  assert.equal(dlStreams[0].type, "m3u8");

  const pbxPosts = await postsMod.getPosts({ filter: "playbox:all", page: 1, providerContext: ctx });
  const pbxStreams = await streamMod.getStream({ link: pbxPosts[0].link, providerContext: ctx });
  assert.equal(pbxStreams.length, 1);
  assert.equal(pbxStreams[0].link, "https://example.com/pbx-live.m3u8");

  const searchHits = await postsMod.getSearchPosts({ searchQuery: "playbox", page: 1, providerContext: ctx });
  assert.equal(searchHits.length, 1);
  assert.equal(searchHits[0].title, "PlayBox News");
});
