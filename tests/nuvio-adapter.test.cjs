const test = require("node:test");
const assert = require("node:assert/strict");
const esbuild = require("esbuild");
const path = require("node:path");

function loadTs(relPath) {
  const full = path.resolve(__dirname, "..", relPath);
  const res = esbuild.buildSync({
    entryPoints: [full],
    bundle: true,
    platform: "node",
    format: "cjs",
    target: "es2015",
    write: false,
  });
  const mod = { exports: {} };
  const fn = new Function("require", "module", "exports", res.outputFiles[0].text);
  fn(require, mod, mod.exports);
  return mod.exports;
}

const { normalizeTitle, scorePost, matchPosts } = loadTs("compatibility/nuvio/titleMatcher.ts");
const { resolvePlayableItems } = loadTs("compatibility/nuvio/episodeMatcher.ts");
const { toNuvioStream, deduplicateNuvioStreams } = loadTs("compatibility/nuvio/streamMapper.ts");
const { createNuvioProvider } = loadTs("compatibility/nuvio/adapter.ts");
const { WafRequiredError } = loadTs("compatibility/nuvio/context.ts");
const { installBufferShim } = loadTs("compatibility/nuvio/bufferShim.ts");

test("titleMatcher prefers exact ID/title/year and rejects wrong movie", () => {
  const media = {
    tmdbId: "414906",
    imdbId: "tt1877830",
    title: "The Batman",
    altTitles: ["The Batman"],
    year: 2022,
    mediaType: "movie",
  };
  const posts = [
    { title: "Batman Begins (2005) 1080p", link: "/begins", image: "" },
    { title: "The Batman (2022) Hindi Dubbed 4K UHD", link: "/the-batman-2022", image: "" },
    { title: "The Batman (2004) Complete Season 1", link: "/batman-2004-tv", image: "" },
  ];

  const matched = matchPosts(posts, media, 3);
  assert.equal(matched.length, 1);
  assert.equal(matched[0].post.link, "/the-batman-2022");
  assert.equal(normalizeTitle("The Batman (2022) Hindi Dubbed 4K UHD"), "the batman");
  assert.ok(scorePost({ title: "x", link: "/tt1877830", image: "" }, media).score >= 180);
});

test("episodeMatcher matches structured fields first and falls back to regex + dynamic episodes", async () => {
  const meta = {
    title: "Show",
    image: "",
    synopsis: "",
    imdbId: "tt1396",
    type: "series",
    linkList: [
      {
        title: "Season 1",
        seasonNumber: 1,
        directLinks: [
          { title: "Part One", link: "/s1e1", seasonNumber: 1, episodeNumber: 1 },
        ],
      },
      {
        title: "Season 2 [1080p]",
        episodesLink: "season-2-id",
      },
    ],
  };

  const items = await resolvePlayableItems({
    vega: {
      getSearchPosts: async () => [],
      getMeta: async () => meta,
      getEpisodeLinks: async ({ url }) => {
        assert.equal(url, "season-2-id");
        return [
          { title: "Episode 04", link: "/s2e4" },
          { title: "S02E05 - Breakage", link: "/s2e5" },
        ];
      },
      getStream: async () => [],
    },
    meta,
    mediaType: "tv",
    season: 2,
    episode: 5,
    context: {},
    signal: new AbortController().signal,
  });

  assert.equal(items.length, 1);
  assert.equal(items[0].link, "/s2e5");
});

test("streamMapper converts Vega streams, strips DRM, and deduplicates URLs", () => {
  const mapped = [
    toNuvioStream(
      {
        server: "Server 1",
        link: "https://cdn.example.com/master.m3u8",
        type: "m3u8",
        quality: "1080",
        headers: { Referer: "https://example.com/", Empty: "" },
        subtitles: [{ title: "English", language: "en", type: "text/vtt", uri: "https://cdn.example.com/en.vtt" }],
      },
      "TestProvider",
    ),
    toNuvioStream(
      {
        server: "Server 2",
        link: "https://cdn.example.com/master.m3u8",
        type: "m3u8",
        quality: "1080p",
      },
      "TestProvider",
    ),
    toNuvioStream(
      {
        server: "DRM Server",
        link: "https://cdn.example.com/drm.mpd",
        type: "mpd",
        drm: { type: "widevine", licenseServer: "https://license.example.com" },
      },
      "TestProvider",
    ),
  ].filter(Boolean);

  const deduped = deduplicateNuvioStreams(mapped);
  assert.equal(deduped.length, 1);
  assert.equal(deduped[0].quality, "1080p");
  assert.equal(deduped[0].type, "m3u8");
  assert.equal(deduped[0].provider, "TestProvider");
  assert.deepEqual(deduped[0].headers, { Referer: "https://example.com/" });
  assert.equal(deduped[0].subtitles[0].url, "https://cdn.example.com/en.vtt");
  assert.equal(deduped[0].subtitles[0].language, "en");
});

test("streamMapper extracts Nuvio badges, size, language, and type from release labels", () => {
  const mapped = toNuvioStream(
    {
      server: "CF Worker",
      link: "https://cdn.example.com/movie.mkv",
      type: "mkv",
      quality: "2160",
      tag: "Direct",
    },
    "4kHDHub",
    "Dune Part Two (2024) 2160p WEB-DL DV HDR10+ HEVC 10bit Atmos 5.1 Hindi English [12.4 GB]",
  );

  assert.equal(mapped.quality, "2160p");
  assert.equal(mapped.size, "12.4 GB");
  assert.equal(mapped.language, "Hindi, English");
  assert.equal(mapped.type, "mkv");
  assert.equal(mapped.provider, "4kHDHub");
  for (const tag of ["CF Worker", "4K", "Direct", "DV", "HDR10+", "WEB-DL", "HEVC", "10bit", "Atmos", "5.1"]) {
    assert.ok(mapped.name.includes(tag), `expected ${tag} in ${mapped.name}`);
  }
  assert.ok(!mapped.name.includes("• HDR10 •"), "should not duplicate HDR10 when HDR10+ is present");

  const fromUrl = toNuvioStream(
    {
      server: "CF Worker",
      link: "https://cdn.example.com/Fight%20Club%20(1999)%202160p%20BluRay%20HDR%2010bit%20HEVC%20Hindi%20DDP%205.1%20DTS-HD.mkv",
      type: "mkv",
    },
    "4kHDHub",
  );
  assert.equal(fromUrl.quality, "2160p");
  assert.equal(fromUrl.size, undefined);
  assert.equal(fromUrl.language, "Hindi");
  for (const tag of ["4K", "HDR", "BluRay", "HEVC", "10bit", "DTS-HD", "DD+", "5.1"]) {
    assert.ok(fromUrl.name.includes(tag), `expected ${tag} in ${fromUrl.name}`);
  }
});

test("adapter gracefully returns [] when a conditional WAF provider hits openWebView", async () => {
  const originalFetch = global.fetch;
  global.fetch = async (url) => {
    if (String(url).includes("api.themoviedb.org")) {
      return {
        ok: true,
        status: 200,
        url: String(url),
        headers: new Headers({ "content-type": "application/json" }),
        text: async () => JSON.stringify({
          title: "Fight Club",
          release_date: "1999-10-15",
          external_ids: { imdb_id: "tt0137523" },
        }),
      };
    }
    throw new Error("Unexpected fetch: " + url);
  };

  try {
    const getStreams = createNuvioProvider({
      id: "mockWaf",
      name: "MockWAF",
      vega: {
        getSearchPosts: async ({ providerContext }) => {
          await providerContext.openWebView("https://example.com/");
          return [];
        },
        getMeta: async () => { throw new WafRequiredError("https://example.com/"); },
        getStream: async () => [],
      },
    });

    const result = await getStreams("550", "movie", null, null);
    assert.deepEqual(result, []);
  } finally {
    global.fetch = originalFetch;
  }
});

test("bufferShim round-trips utf8, base64, base64url, and hex", () => {
  const orig = globalThis.Buffer;
  globalThis.Buffer = undefined;
  try {
    installBufferShim();
    assert.equal(globalThis.Buffer.from("hello world", "utf8").toString("base64"), "aGVsbG8gd29ybGQ=");
    assert.equal(globalThis.Buffer.from("aGVsbG8gd29ybGQ=", "base64").toString("utf8"), "hello world");
    assert.equal(globalThis.Buffer.from("6869", "hex").toString("utf8"), "hi");
    assert.equal(globalThis.Buffer.from("hi", "utf8").toString("hex"), "6869");
  } finally {
    globalThis.Buffer = orig;
  }
});

test("axiosShim works with NuvioMobile fetch (headers.get only) and preserves query params", async () => {
  const { createAxiosShim } = loadTs("compatibility/nuvio/axiosShim.ts");
  const originalFetch = global.fetch;
  let capturedUrl = "";
  global.fetch = async (url) => {
    capturedUrl = String(url);
    const map = { "content-type": "application/json", "set-cookie": "a=1" };
    return {
      ok: true,
      status: 200,
      statusText: "OK",
      url: capturedUrl,
      headers: {
        get: (name) => map[String(name).toLowerCase()] || null,
      },
      text: async () => JSON.stringify({ ok: true }),
      arrayBuffer: async () => new ArrayBuffer(0),
    };
  };

  try {
    const client = createAxiosShim();
    const res = await client.get("https://api.example.com/search?existing=1#frag", {
      params: { q: "fight club", page: 2 },
    });
    assert.deepEqual(res.data, { ok: true });
    assert.equal(res.headers["content-type"], "application/json");
    assert.deepEqual(res.headers["set-cookie"], ["a=1"]);
    assert.equal(capturedUrl, "https://api.example.com/search?existing=1&q=fight%20club&page=2#frag");
  } finally {
    global.fetch = originalFetch;
  }
});
