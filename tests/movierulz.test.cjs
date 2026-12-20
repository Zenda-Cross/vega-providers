const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { transformSync } = require("esbuild");
const cheerio = require("cheerio");

const BASE_URL = "https://www.5movierulz.boutique";
const PROVIDER_DIR = path.join("providers", "movierulz");

function transform(file) {
  return transformSync(fs.readFileSync(file, "utf8"), {
    loader: "ts",
    format: "cjs",
    target: "es2015",
  }).code;
}

function loadModule(file) {
  const mod = { exports: {} };
  new Function("module", "exports", "require", transform(file))(
    mod,
    mod.exports,
    (key) => {
      if (key === "./helper") return loadModule(path.join(PROVIDER_DIR, "helper.ts"));
      if (key === "../types") return {};
      if (key === "../providerErrors") {
        return {
          throwProviderError: (provider, operation, error) => {
            throw new Error(`${provider} ${operation} failed: ${error?.message || error}`);
          },
        };
      }
      return require(key);
    },
  );
  return mod.exports;
}

function createContext(handler, kv = {}) {
  const store = new Map(Object.entries({ baseUrlOverride: BASE_URL, ...kv }));
  return {
    commonHeaders: { "User-Agent": "movierulz-test" },
    cheerio,
    axios: {
      get: (url, config) => handler(url, config),
      post: (url, config) => handler(url, config),
      head: (url, config) => handler(url, config),
    },
    openWebView: async () => {
      throw new Error("openWebView must not be called");
    },
    kvStore: {
      get: async (key) => store.get(key),
      set: async (key, value) => void store.set(key, value),
      delete: async (key) => store.delete(key),
      keys: async () => [...store.keys()],
      clear: async () => store.clear(),
    },
  };
}

const LISTING_HTML = `
<div id="list" class="films"><ul>
  <li><div class="boxed film"><div class="cont_display">
    <a title="ENE Repeat (2026) HDRip [Telugu]" href="https://www.5movierulz.boutique/ene-repeat-2026-hdrip-telugu-7918.html">
      <img src="https://www.5movierulz.boutique/uploads/ENE-Repeat-Telugu.jpg" alt="ENE Repeat"></a>
  </div><p><b>ENE Repeat (2026) HDRip [Telugu]</b></p></div></li>
  <li><div class="boxed film"><div class="cont_display">
    <a title="Bigg Boss Season 10 (2026) HDRip [Telugu]" href="https://www.5movierulz.boutique/bigg-boss-season-10-2026-hdrip-telugu-7448.html">
      <img src="https://www.5movierulz.boutique/uploads/Bigg-Boss-Telugu.jpg" alt="Bigg Boss"></a>
  </div><p><b>Bigg Boss Season 10 (2026) HDRip [Telugu]</b></p></div></li>
</ul></div>`;

const META_HTML = `
<html><head>
  <meta property="og:image" content="https://www.5movierulz.boutique/uploads/ENE-Repeat-Telugu.jpg">
</head><body>
  <h2 class="entry-title">ENE Repeat (2026) HDRip [Telugu]</h2>
  <div class="movie-poster-wrapper"><img src="https://www.5movierulz.boutique/uploads/ENE-Repeat-Telugu.jpg"></div>
  <div class="movie-info-block">
    <p><strong>Directed by:</strong> <a href="/director/x">Someone</a></p>
    <p><strong>Starring by:</strong> <a href="/actor/a">Actor A</a>, <a href="/actor/b">Actor B</a></p>
    <p><strong>Genres:</strong> <a href="/genre/comedy">Comedy</a>, <a href="/genre/drama">Drama</a></p>
    <p><strong>Quality:</strong> HDRip</p>
    <p><strong>IMDb:</strong> <a href="https://www.imdb.com/title/tt1234567/">tt1234567</a></p>
  </div>
  <div class="synopsis-section"><h4>Synopsis</h4><p>A gang returns.</p></div>
</body></html>`;

const POST_PAGE_HTML = `
<html><head><title>ENE Repeat (2026) HDRip [Telugu] | MovieRulz</title></head><body>
  <div class="streaming-links-container">
    <div class="mirror-link-card"><a href="https://ww7.vcdnlare.com/v/ABC123?sid=1&t=hls" class="stream-link-btn"><span class="platform-name">Streamlare</span></a></div>
    <div class="mirror-link-card"><a href="https://www.easysyncr.me/XYZ789" class="stream-link-btn"><span class="platform-name">Easysyncr</span></a></div>
    <div class="mirror-link-card"><a href="https://minochinos.com/f/FILE123" class="stream-link-btn"><span class="platform-name">Filelions</span></a></div>
  </div>
  <script>var locations = ["https:\\/\\/streamvin.com\\/video\\/VID123"];</script>
  <a href="magnet:?xt=urn:btih:abc" class="torrent-btn"><span class="btn-size">700 mb 320p</span></a>
  <a href="magnet:?xt=urn:btih:def" class="torrent-btn"><span class="btn-size">1.5 gb 1080p</span></a>
</body></html>`;

function streamHandler(url) {
  const u = String(url);
  if (u.includes("/ene-repeat-2026-hdrip-telugu-7918.html")) return { data: POST_PAGE_HTML, headers: {} };
  if (u.includes("vcdnlare.com")) {
    return {
      data: `<html><head><title>ENE Repeat Telugu HDRip - AAC - 700MB - ESub</title></head><body><source type="application/x-mpegURL" src="https://hls2.vcdnx.com/hls/TOKEN/master.m3u8"></body></html>`,
      headers: {},
    };
  }
  if (u.includes("hls2.vcdnx.com")) return { data: "#EXTM3U\n#EXT-X-VERSION:3\n#EXTINF:6,\nseg1.ts\n", headers: {} };
  if (u.includes("easysyncr.me/XYZ789/download")) {
    return { data: `<html><body><a href="/dl?code=XYZ789&token=t2">Download</a></body></html>`, headers: {} };
  }
  if (u.includes("easysyncr.me/XYZ789")) {
    return { data: `<html><head><title>Download ENE Repeat ESub.mkv - EasySyncr</title></head><body><a href="/XYZ789/download?token=t1">Download Now</a></body></html>`, headers: {} };
  }
  if (u.includes("easysyncr.me/dl")) {
    return { data: "", headers: { location: "https://files.example.com/ENE%20Repeat.mkv?token=signed" } };
  }
  if (u.includes("minochinos.com/f/")) {
    return { data: `<html><body><video src="https://cdn.example.com/hls2/FILE123/master.m3u8"></video></body></html>`, headers: {} };
  }
  if (u.includes("streamvin.com/player/index.php")) {
    return { data: JSON.stringify({ securedLink: "https://streamvin.com/cdn/hls/VID123/master.m3u8?md5=x" }), headers: {} };
  }
  if (u.includes("streamvin.com/cdn/hls/")) {
    return { data: "#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=644000,RESOLUTION=720x304,NAME=\"304p\"\n/m3/variant-token\n", headers: {} };
  }
  if (u.includes("streamvin.com/m3/")) {
    return { data: "#EXTM3U\n#EXT-X-VERSION:3\n#EXTINF:6,\nseg.ts\n", headers: {} };
  }
  return { data: "", headers: {} };
}

test("catalog exposes hero rows, categories, years and genres", () => {
  const { catalog, genres } = loadModule(path.join(PROVIDER_DIR, "catalog.ts"));
  assert.ok(catalog.some((c) => c.hero && c.filter === "/movies"));
  assert.ok(catalog.some((c) => c.filter === "/year/2026"));
  assert.ok(genres.some((g) => g.filter === "/genre/comedy"));
  const filters = [...catalog, ...genres].map((e) => e.filter);
  assert.equal(new Set(filters).size, filters.length);
});

test("getPosts parses cards with year, type and id, and paginates", async () => {
  const { getPosts } = loadModule(path.join(PROVIDER_DIR, "posts.ts"));
  const seen = [];
  const ctx = createContext((url) => {
    seen.push(String(url));
    return { data: LISTING_HTML, headers: {} };
  });
  const posts = await getPosts({ filter: "/category/telugu-featured", page: 2, providerValue: "movierulz", signal: undefined, providerContext: ctx });
  assert.equal(seen[0], `${BASE_URL}/category/telugu-featured/page/2`);
  assert.equal(posts.length, 2);
  assert.equal(posts[0].year, 2026);
  assert.equal(posts[0].type, "movie");
  assert.equal(posts[0].id, "ene-repeat-2026-hdrip-telugu-7918.html");
  assert.equal(posts[1].type, "series");
});

test("getMeta parses movie info with imdb id and cast/genres", async () => {
  const { getMeta } = loadModule(path.join(PROVIDER_DIR, "meta.ts"));
  const ctx = createContext(() => ({ data: META_HTML, headers: {} }));
  const info = await getMeta({ link: "/ene-repeat-2026-hdrip-telugu-7918.html", providerContext: ctx });
  assert.equal(info.title, "ENE Repeat (2026)");
  assert.equal(info.type, "movie");
  assert.equal(info.imdbId, "tt1234567");
  assert.deepEqual(info.cast, ["Actor A", "Actor B"]);
  assert.deepEqual(info.tags, ["Comedy", "Drama"]);
  assert.equal(info.linkList[0].quality, "HDRip");
});

test("getMeta treats season titles as series with a season linkList", async () => {
  const { getMeta } = loadModule(path.join(PROVIDER_DIR, "meta.ts"));
  const html = META_HTML.replace("ENE Repeat (2026) HDRip [Telugu]", "Bigg Boss Season 10 (2026) HDRip [Telugu]");
  const ctx = createContext(() => ({ data: html, headers: {} }));
  const info = await getMeta({ link: "/bigg-boss-season-10-2026-hdrip-telugu-7448.html", providerContext: ctx });
  assert.equal(info.type, "series");
  assert.equal(info.linkList[0].title, "Season 10");
  assert.equal(info.linkList[0].seasonNumber, 10);
  assert.equal(info.linkList[0].directLinks[0].type, "series");
  assert.equal(info.linkList[0].directLinks[0].episodeNumber, 1);
});

test("getStream returns playable HLS + download hosts by default, torrents opt-in", async () => {
  const { getStream } = loadModule(path.join(PROVIDER_DIR, "stream.ts"));

  const ctxOff = createContext(streamHandler);
  const def = await getStream({ link: "/ene-repeat-2026-hdrip-telugu-7918.html", providerContext: ctxOff });
  assert.ok(def.every((s) => s.type !== "torrent"), "no torrent streams by default");
  const streamlare = def.find((s) => s.server === "Streamlare");
  assert.ok(streamlare, "streamlare present");
  assert.equal(streamlare.quality, "320", "size-matched quality from torrent rows");
  const easy = def.find((s) => s.server === "Easysyncr");
  assert.ok(easy && easy.type === "mkv" && easy.link.includes("ENE"), "easysyncr direct mkv resolved");
  const filelions = def.find((s) => s.server === "Filelions");
  assert.ok(filelions && filelions.type === "m3u8", "filelions HLS from packed/raw page");
  const wishMaster = def.find((s) => s.server === "Streamwish" && s.link.includes("master.m3u8"));
  assert.ok(wishMaster, "streamwish master playlist kept as primary");
  assert.equal(wishMaster.quality, "304");

  const ctxOn = createContext(streamHandler, { showTorrents: true });
  const on = await getStream({ link: "/ene-repeat-2026-hdrip-telugu-7918.html", providerContext: ctxOn });
  assert.equal(on.filter((s) => s.type === "torrent").length, 2, "torrent qualities when opted in");
});
