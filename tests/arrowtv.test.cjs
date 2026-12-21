const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { transformSync } = require("esbuild");
const cheerio = require("cheerio");

const BASE_URL = "https://arrowtv.net";
const PROVIDER_DIR = path.join("providers", "arrowtv");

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
      if (key === "../extractors/vidbolt") {
        return {
          vidboltExtractor: async () => [
            { server: "Orion", link: "https://img.rousav.tech/media/x/index.m3u8?api_key=k", type: "m3u8", quality: "1080" },
          ],
        };
      }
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
    commonHeaders: { "User-Agent": "arrowtv-test" },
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

const LISTING_RSC = `<script>self.__next_f.push([1,"{\\"adult\\":false,\\"poster_path\\":\\"/abc.jpg\\",\\"id\\":693134,\\"title\\":\\"Dune: Part Two\\",\\"release_date\\":\\"2024-02-27\\",\\"vote_average\\":8.1,\\"media_type\\":\\"movie\\"},{\\"adult\\":false,\\"poster_path\\":\\"/sim.jpg\\",\\"id\\":456,\\"name\\":\\"The Simpsons\\",\\"first_air_date\\":\\"1989-12-17\\",\\"vote_average\\":8.0,\\"media_type\\":\\"tv\\"}"])</script>`;

const MOVIE_PAGE = `<html><head><title>Dune: Part Two — ArrowTV</title></head><body>
<img alt="Dune: Part Two" src="https://image.tmdb.org/t/p/w780/dune2.jpg">
<script>self.__next_f.push([1,"{\\"poster_path\\":\\"/dune2.jpg\\",\\"overview\\":\\"Paul unites with Chani.\\",\\"vote_average\\":8.1,\\"genres\\":[{\\"id\\":878,\\"name\\":\\"Science Fiction\\"},{\\"id\\":12,\\"name\\":\\"Adventure\\"}],\\"cast\\":[{\\"name\\":\\"Timothee Chalamet\\"}]}"])</script>
</body></html>`;

const TV_PAGE = `<html><head><title>The Simpsons — ArrowTV</title></head><body>
<img alt="The Simpsons" src="https://image.tmdb.org/t/p/w780/simpsons.jpg">
<script>self.__next_f.push([1,"{\\"poster_path\\":\\"/simpsons.jpg\\",\\"overview\\":\\"Set in Springfield.\\",\\"vote_average\\":8.0,\\"episode_count\\":13,\\"id\\":3582,\\"name\\":\\"Season 1\\",\\"season_number\\":1,\\"episode_count\\":22,\\"id\\":3583,\\"name\\":\\"Season 2\\",\\"season_number\\":2}"])</script>
</body></html>`;

const PUNKFLIX_JSON = {
  title: "Dune: Part Two",
  container: "mkv",
  quality: { resolution: "3840x2160" },
  stream: {
    original: "https://media.punkflix.net/s/abc/index.m3u8?t=999&s=sig",
    remux: "https://punkflix.net/a/123/token/fileid/file",
  },
  subtitles: [{ language: "eng", title: "English", url: "https://media.punkflix.net/subs/en.vtt?k=x" }],
};

const MASTER_M3U8 =
  "#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=8000000,RESOLUTION=1920x1080\nhttps://media.punkflix.net/s/abc/1080.m3u8?t=999&s=sig\n";

test("catalog exposes home, movies, shows, anime and kdrama", () => {
  const { catalog } = loadModule(path.join(PROVIDER_DIR, "catalog.ts"));
  assert.deepEqual(
    catalog.map((c) => c.filter),
    ["/", "/movies", "/tv", "/anime", "/kdrama"],
  );
});

test("getPosts parses RSC tmdb items with poster, year, rating and type", async () => {
  const { getPosts } = loadModule(path.join(PROVIDER_DIR, "posts.ts"));
  const ctx = createContext(() => ({ data: LISTING_RSC, headers: {} }));
  const posts = await getPosts({ filter: "/", page: 1, providerValue: "arrowtv", signal: undefined, providerContext: ctx });
  assert.equal(posts.length, 2);
  assert.equal(posts[0].title, "Dune: Part Two");
  assert.equal(posts[0].link, "/movie/693134");
  assert.equal(posts[0].year, 2024);
  assert.equal(posts[0].rating, 8.1);
  assert.ok(posts[0].image.startsWith("https://image.tmdb.org/t/p/w342/abc.jpg"));
  assert.equal(posts[1].type, "series");
  const page2 = await getPosts({ filter: "/", page: 2, providerValue: "arrowtv", signal: undefined, providerContext: ctx });
  assert.deepEqual(page2, [], "site ignores pagination — page 2 returns no duplicates");
});

test("getSearchPosts reads /api/search JSON", async () => {
  const { getSearchPosts } = loadModule(path.join(PROVIDER_DIR, "posts.ts"));
  const seen = [];
  const ctx = createContext((url) => {
    seen.push(String(url));
    return {
      data: [
        { adult: false, poster_path: "/abc.jpg", id: 693134, title: "Dune: Part Two", release_date: "2024-02-27", vote_average: 8.1, media_type: "movie", overview: "Paul unites." },
      ],
      headers: {},
    };
  });
  const posts = await getSearchPosts({ searchQuery: "dune", page: 1, providerValue: "arrowtv", signal: undefined, providerContext: ctx });
  assert.ok(seen[0].includes("/api/search?q=dune"));
  assert.equal(posts.length, 1);
  assert.equal(posts[0].link, "/movie/693134");
});

test("getMeta parses movie detail and builds a movie linkList", async () => {
  const { getMeta } = loadModule(path.join(PROVIDER_DIR, "meta.ts"));
  const ctx = createContext(() => ({ data: MOVIE_PAGE, headers: {} }));
  const info = await getMeta({ link: "/movie/693134", providerContext: ctx });
  assert.equal(info.title, "Dune: Part Two");
  assert.equal(info.type, "movie");
  assert.equal(info.rating, "8.1");
  assert.deepEqual(info.tags, ["Science Fiction", "Adventure"]);
  assert.deepEqual(info.cast, ["Timothee Chalamet"]);
  assert.equal(info.linkList[0].directLinks[0].link, "/movie/693134");
});

test("getMeta builds per-season episode linkLists for series", async () => {
  const { getMeta } = loadModule(path.join(PROVIDER_DIR, "meta.ts"));
  const ctx = createContext(() => ({ data: TV_PAGE, headers: {} }));
  const info = await getMeta({ link: "/tv/456", providerContext: ctx });
  assert.equal(info.type, "series");
  assert.equal(info.linkList.length, 2);
  assert.equal(info.linkList[0].title, "Season 1");
  assert.equal(info.linkList[0].directLinks.length, 13);
  assert.equal(info.linkList[0].directLinks[1].link, "/watch/tv/456?s=1&e=2");
  assert.equal(info.linkList[0].directLinks[1].episodeNumber, 2);
});

test("getStream resolves punkflix HLS master + variants + remux with cinezo referer", async () => {
  const { getStream } = loadModule(path.join(PROVIDER_DIR, "stream.ts"));
  const seen = [];
  const ctx = createContext((url, config) => {
    seen.push({ url: String(url), headers: config?.headers || {} });
    const u = String(url);
    if (u.includes("punkflix.net/movie/")) return { data: PUNKFLIX_JSON, headers: {} };
    if (u.includes("media.punkflix.net/s/abc/index.m3u8")) return { data: MASTER_M3U8, headers: {} };
    if (u.includes("q.vidgold.vip")) return { data: "#EXTM3U\n#EXT-X-VERSION:3\n#EXTINF:6,\nseg.ts\n", headers: {} };
    if (u.includes("yenime.net") && u.includes("sources=scarlet")) {
      return { data: { source: { url: "https://yenime.example/scarlet/index.m3u8" } }, headers: {} };
    }
    if (u.includes("proxy1.flikhub.net/subtitles/")) {
      return { data: [{ label: "English", file: "https://subs.example/en.srt", type: "srt" }], headers: {} };
    }
    if (u.includes("embed.vidrift.net/embed/")) {
      return {
        data: `<html><body><script>{"orionStreams":[{"url":"/api/orion/abc123/master.m3u8","type":"hls","provider":"Orion","rungs":[{"width":1150,"height":480}]}]}</script></body></html>`,
        headers: {},
      };
    }
    return { data: "", headers: {} };
  });
  const streams = await getStream({ link: "/movie/693134", providerContext: ctx });
  const apiCall = seen.find((s) => s.url.includes("punkflix.net/movie/"));
  assert.ok(apiCall, "punkflix json fetched");
  assert.equal(streams.length, 6, "play mode: master + variant + VidBolt + Anne + Scarlet + VidRift (no remux)");
  assert.ok(streams.every((s) => s.type === "m3u8"));
  const master = streams.find((s) => s.link.includes("index.m3u8") && s.server === "Jennifer 4K");
  assert.ok(master);
  assert.equal(master.type, "m3u8");
  assert.equal(master.quality, "2160");
  assert.equal(master.subtitles?.length, 2, "punkflix + flikhub subtitles merged");
  assert.ok(streams.some((s) => s.server === "Anne"));
  assert.ok(streams.some((s) => s.server === "Scarlet"));
  assert.ok(streams.some((s) => s.server.startsWith("VidBolt")), "VidBolt streams labeled");
  assert.ok(streams.some((s) => s.server === "VidRift (Orion)" && s.quality === "480"));
  assert.ok(streams.some((s) => s.quality === "1080" && s.type === "m3u8"));
  assert.ok(
    streams
      .filter((s) => s.server.startsWith("Jennifer"))
      .every((s) => (s.headers?.Referer || "").includes("player.cinezo.live")),
  );

  const dl = await getStream({ link: "/movie/693134", providerContext: ctx, isDownload: true });
  assert.ok(dl.some((s) => s.type === "mkv" && s.link.includes("/a/123/")), "remux offered for downloads");
  assert.equal(dl[0].type, "mkv", "remux sorts first for downloads");
});
