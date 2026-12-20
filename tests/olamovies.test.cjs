const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { transformSync } = require("esbuild");
const cheerio = require("cheerio");

const BASE_URL = "https://v7.olamovies.mov";
const PROVIDER_DIR = path.join("providers", "olamovies");

function transform(file) {
  return transformSync(fs.readFileSync(file, "utf8"), {
    loader: "ts",
    format: "cjs",
    target: "es2015",
  }).code;
}

const extractorMocks = {
  hubcloudExtractor: async () => [
    { server: "GDrive (download only)", link: "https://hubcloud.example/drive/file.mkv", type: "mkv" },
  ],
  vegadriveExtractor: async () => [],
  gofileExtractor: async () => ({ link: "https://gofile.example/file.mkv", token: "t" }),
};

function loadModule(file) {
  const mod = { exports: {} };
  new Function("module", "exports", "require", transform(file))(
    mod,
    mod.exports,
    (key) => {
      if (key === "./helper") return loadModule(path.join(PROVIDER_DIR, "helper.ts"));
      if (key === "./meta") return loadModule(path.join(PROVIDER_DIR, "meta.ts"));
      if (key === "../types") return {};
      if (key === "../extractors/hubcloud") return { hubcloudExtractor: extractorMocks.hubcloudExtractor };
      if (key === "../extractors/vegadrive") return { vegadriveExtractor: extractorMocks.vegadriveExtractor };
      if (key === "../extractors/gofile") return { gofileExtractor: extractorMocks.gofileExtractor };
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
    commonHeaders: { "User-Agent": "olamovies-test" },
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

const CARD =
  `<main><div data-post-grid="true">` +
  `<a href="/movies/secret-of-kalinga-2026">` +
  `<img src="https://img.ol-am.top/posters/tt41944664/abc-342.webp">` +
  `<span class="posters:sr-only">Secret of Kalinga (2026) 720p + 1080p + 2160p 4K AMZN WEB-DL</span>` +
  `<span><span aria-hidden="true">IMDb</span><span class="posters:sr-only">IMDb rating</span>4.3</span></a>` +
  `<a href="/tv-series/pretty-little-liars-original-sin-2022">` +
  `<img src="/_next/image?url=https%3A%2F%2Fimg.ol-am.top%2Fuploads%2FPLL.jpg&w=640">` +
  `<span class="posters:sr-only">Pretty Little Liars: Original Sin (2022) Season 1 S01 720p</span></a>` +
  `</div></main>`;

const ITEMS_RSC = `<script>self.__next_f.push([1,"{\\"btnId\\":\\"ABC123\\",\\"url\\":\\"https://links.ol-am.top/ABC123\\",\\"label\\":\\"720p ds4k [1.11gb]\\",\\"episode\\":null,\\"filename\\":\\"Secret of Kalinga (2026) 720p AMZN WEBRip x265.mkv\\",\\"filesize\\":\\"1.11GB\\"},{\\"btnId\\":\\"DEF456\\",\\"url\\":\\"https://links.ol-am.top/DEF456\\",\\"label\\":\\"2160p 4k [16.67gb]\\",\\"episode\\":null,\\"filename\\":\\"Secret of Kalinga (2026) 2160p 4K.mkv\\",\\"filesize\\":\\"16.67GB\\"}"])</script>`;

const MOVIE_PAGE = `<html><head>
<title>Secret of Kalinga (2026) 720p + 2160p 4K AMZN WEB-DL</title>
<meta property="og:image" content="https://img.ol-am.top/uploads/Secret-of-Kalinga-2026.jpg">
<meta property="og:description" content="Secret of Kalinga is a 2026 film.">
</head><body>
<h1>Secret of Kalinga 2026</h1>
<a href="https://www.imdb.com/title/tt41944664/">IMDb★4.3</a>
${ITEMS_RSC}
</body></html>`;

const TV_PAGE = `<html><head>
<title>[Season 1-2] Pretty Little Liars: Original Sin (2022) S01-S02 720p</title>
<meta property="og:image" content="https://img.ol-am.top/uploads/PLL.jpg">
<meta property="og:description" content="A series.">
</head><body><h1>Pretty Little Liars: Original Sin 2022</h1>
<script>self.__next_f.push([1,"{\\"btnId\\":\\"EP1\\",\\"url\\":\\"https://links.ol-am.top/EP1\\",\\"label\\":\\"episode 01\\",\\"episode\\":1,\\"filename\\":\\"Show.S01E01.720p.mkv\\",\\"filesize\\":\\"246MB\\"},{\\"btnId\\":\\"EP2\\",\\"url\\":\\"https://links.ol-am.top/EP2\\",\\"label\\":\\"episode 02\\",\\"episode\\":2,\\"filename\\":\\"Show.S01E02.720p.mkv\\",\\"filesize\\":\\"261MB\\"}"])</script>
</body></html>`;

test("catalog exposes hero rows, categories and genres", () => {
  const { catalog, genres } = loadModule(path.join(PROVIDER_DIR, "catalog.ts"));
  assert.ok(catalog.some((c) => c.hero && c.filter === "/"));
  assert.ok(catalog.some((c) => c.filter === "/categories/tv-series"));
  assert.ok(genres.some((g) => g.filter === "/tags/comedy"));
  const filters = [...catalog, ...genres].map((e) => e.filter);
  assert.equal(new Set(filters).size, filters.length);
});

test("getPosts parses movie/series cards with year, rating and imdb id; paginates with ?page=", async () => {
  const { getPosts } = loadModule(path.join(PROVIDER_DIR, "posts.ts"));
  const seen = [];
  const ctx = createContext((url) => {
    seen.push(String(url));
    return { data: CARD, headers: {} };
  });
  const posts = await getPosts({ filter: "/categories/movies", page: 2, providerValue: "olamovies", signal: undefined, providerContext: ctx });
  assert.equal(seen[0], `${BASE_URL}/categories/movies?page=2`);
  assert.equal(posts.length, 2);
  assert.equal(posts[0].type, "movie");
  assert.equal(posts[0].year, 2026);
  assert.equal(posts[0].rating, 4.3);
  assert.equal(posts[0].ids.imdb, "tt41944664");
  assert.equal(posts[1].type, "series");
  assert.ok(posts[1].image.startsWith("https://img.ol-am.top/uploads/PLL.jpg"));
});

test("getMeta parses movie download items into quality linkList entries", async () => {
  const { getMeta } = loadModule(path.join(PROVIDER_DIR, "meta.ts"));
  const ctx = createContext(() => ({ data: MOVIE_PAGE, headers: {} }));
  const info = await getMeta({ link: "/movies/secret-of-kalinga-2026", providerContext: ctx });
  assert.equal(info.type, "movie");
  assert.equal(info.imdbId, "tt41944664");
  assert.equal(info.linkList.length, 2);
  assert.equal(info.linkList[0].quality, "720p");
  assert.equal(info.linkList[0].directLinks[0].link, "https://links.ol-am.top/ABC123#q=720p");
  assert.equal(info.linkList[1].quality, "2160p");
});

test("getMeta groups TV items by season with episode numbers", async () => {
  const { getMeta } = loadModule(path.join(PROVIDER_DIR, "meta.ts"));
  const ctx = createContext(() => ({ data: TV_PAGE, headers: {} }));
  const info = await getMeta({ link: "/tv-series/pretty-little-liars-original-sin-2022", providerContext: ctx });
  assert.equal(info.type, "series");
  assert.equal(info.linkList[0].title, "Season 1");
  assert.equal(info.linkList[0].directLinks.length, 2);
  assert.equal(info.linkList[0].directLinks[1].episodeNumber, 2);
  assert.equal(info.linkList[0].directLinks[0].type, "series");
});

test("getStream resolves gate link through hubcloud extractor with quality hint", async () => {
  const { getStream } = loadModule(path.join(PROVIDER_DIR, "stream.ts"));
  const ctx = createContext((url) => {
    const u = String(url);
    if (u.includes("links.ol-am.top")) {
      return {
        data: `<html><body><a href="https://hubcloud.example/drive/abc">HubCloud</a></body></html>`,
        headers: {},
      };
    }
    return { data: "", headers: {} };
  });
  const streams = await getStream({
    link: "https://links.ol-am.top/ABC123#q=720p",
    providerContext: ctx,
  });
  assert.equal(streams.length, 1);
  assert.equal(streams[0].server, "GDrive", "'(download only)' suffix stripped so Vega treats it as streamable");
  assert.equal(streams[0].quality, "720");
});
