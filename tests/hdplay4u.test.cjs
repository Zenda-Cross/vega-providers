const { test } = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const { buildSync } = require("esbuild");
const cheerio = require("cheerio");

function loadModule(entry, globals = {}) {
  const code = buildSync({
    entryPoints: [entry],
    bundle: true,
    format: "cjs",
    target: "es2015",
    write: false,
  }).outputFiles[0].text;
  const m = { exports: {} };
  vm.runInNewContext(code, {
    module: m,
    exports: m.exports,
    require,
    URL,
    URLSearchParams,
    console: { log() {}, warn() {}, error() {} },
    ...globals,
  });
  return m.exports;
}

test("hdplay4u catalog uses real Movies and Series type filters", () => {
  const { catalog } = loadModule("providers/hdplay4u/catalog.ts");
  assert.equal(catalog.find((c) => c.title === "Movies")?.filter, "/?type=movie");
  assert.equal(catalog.find((c) => c.title === "Series")?.filter, "/?type=series");
});

test("hdplay4u getPosts resolves links against baseUrl and parses imdb id with trailing slash", async () => {
  const { getPosts } = loadModule("providers/hdplay4u/posts.ts");
  const html = `
    <article class="poster-card">
      <a class="poster-link" href="watch/tt1234567/?ref=home" aria-label="Sample Movie">
        <img src="img/poster.jpg" />
      </a>
    </article>
  `;
  const posts = await getPosts({
    filter: "/?lang=hi",
    page: 1,
    providerContext: {
      cheerio,
      commonHeaders: {},
      axios: { get: async () => ({ data: html }) },
    },
  });
  assert.equal(posts.length, 1);
  assert.equal(posts[0].link, "https://hdplay4u.net/watch/tt1234567/?ref=home");
  assert.equal(posts[0].image, "https://hdplay4u.net/img/poster.jpg");
  assert.equal(posts[0].id, "tt1234567");
  assert.deepEqual(JSON.parse(JSON.stringify(posts[0].ids)), { imdb: "tt1234567" });
});

test("hdplay4u getSearchPosts queries /api/search.php and handles pagination", async () => {
  const { getSearchPosts } = loadModule("providers/hdplay4u/posts.ts");
  const seenUrls = [];
  const ctx = {
    cheerio,
    commonHeaders: {},
    axios: {
      get: async (url) => {
        seenUrls.push(url);
        return {
          data: {
            ok: true,
            page: 1,
            pages: 1,
            items: [
              {
                title: "Dark",
                imdb_id: "tt5753856",
                tmdb_id: 70523,
                media_type: "series",
                watch: "/series/tt5753856",
                poster: "https://image.tmdb.org/t/p/w500/dark.jpg",
                year: "2019",
              },
            ],
          },
        };
      },
    },
  };

  const page1 = await getSearchPosts({ searchQuery: "dark", page: 1, providerContext: ctx });
  assert.match(seenUrls[0], /\/api\/search\.php\?q=dark&page=1$/);
  assert.equal(page1.length, 1);
  assert.equal(page1[0].type, "series");
  assert.equal(page1[0].link, "https://hdplay4u.net/series/tt5753856");
  assert.deepEqual(JSON.parse(JSON.stringify(page1[0].ids)), { imdb: "tt5753856", tmdb: 70523 });

  const page2 = await getSearchPosts({ searchQuery: "dark", page: 2, providerContext: ctx });
  assert.equal(page2.length, 0);
});

test("hdplay4u getMeta sorts seasons/episodes, strips trailing slash, omits missing tmdbId, and validates tracking numbers", async () => {
  const { getMeta } = loadModule("providers/hdplay4u/meta.ts");
  const seriesObj = {
    title: "Test Show",
    imdb_id: "tt9999999",
    poster: "https://img.example/p.jpg",
    seasons: {
      s2: {
        number: 2,
        label: "Season 2",
        episodes: {
          e2: { number: 2, title: "Ep 2" },
          e1: { number: 1, title: "Ep 1" },
        },
      },
      s1: {
        number: 1,
        label: "Season 1",
        episodes: {
          e1: { number: 1, title: "Pilot" },
        },
      },
    },
  };
  const meta = await getMeta({
    link: "https://hdplay4u.net/series/tt9999999/?from=search",
    providerContext: {
      commonHeaders: {},
      axios: {
        get: async () => ({
          data: `<script>window.__PA_SERIES__ = ${JSON.stringify(seriesObj)};</script>`,
        }),
      },
    },
  });

  assert.equal("tmdbId" in meta, false);
  assert.deepEqual(JSON.parse(JSON.stringify(meta.linkList.map((s) => s.seasonNumber))), [1, 2]);
  assert.deepEqual(JSON.parse(JSON.stringify(meta.linkList[1].directLinks.map((e) => e.episodeNumber))), [1, 2]);
  assert.equal(meta.linkList[1].directLinks[0].link, "https://hdplay4u.net/series/tt9999999/s-02/ep-01");
});

test("hdplay4u getStream ignores pages without a direct playlist", async () => {
  const { getStream } = loadModule("providers/hdplay4u/stream.ts");
  for (const data of [{ ok: true }, '<script src="/player.js"></script>']) {
    const streams = await getStream({
      link: "https://watch.example/watch/tt1234567",
      providerContext: {
        commonHeaders: {},
        axios: { get: async () => ({ data }) },
      },
    });
    assert.equal(streams.length, 0);
  }
});

test("hdplay4u labels unique direct playlists and uses the watch page origin as Referer", async () => {
  const { getStream } = loadModule("providers/hdplay4u/stream.ts");
  const seenUrls = [];
  const direct = await getStream({
    link: "https://watch.example/watch/tt1234567",
    providerContext: {
      commonHeaders: {},
      axios: {
        get: async (url) => {
          seenUrls.push(url);
          return {
            data: `
              "https:\\/\\/cdn.example\\/master.m3u8?a=1\\u0026b=2"
              "https://cdn.example/master.m3u8?a=1&amp;b=2"
              "https://cdn.example/backup.m3u8"
              "https://cdn.example/master.m3u8.txt"
            `,
          };
        },
      },
    },
  });
  assert.deepEqual(seenUrls, ["https://watch.example/watch/tt1234567"]);
  assert.deepEqual(JSON.parse(JSON.stringify(direct)), [
    {
      server: "HDPlay4u",
      link: "https://cdn.example/master.m3u8?a=1&b=2",
      type: "m3u8",
      headers: { Referer: "https://watch.example/" },
    },
    {
      server: "HDPlay4u 2",
      link: "https://cdn.example/backup.m3u8",
      type: "m3u8",
      headers: { Referer: "https://watch.example/" },
    },
  ]);
});

test("hdplay4u resolves relative episode pages and exposes HLS audio and quality choices for downloads", async () => {
  const { getStream } = loadModule("providers/hdplay4u/stream.ts", {
    fetch: async () => ({
      ok: true,
      json: async () => ({ hdplay4u: { url: "https://mirror.example/" } }),
    }),
  });
  const episodeUrl = "https://mirror.example/series/tt1234567/s-01/ep-02";
  const playlistUrl = "https://cdn.example/master.m3u8";
  const playlist = [
    "#EXTM3U",
    '#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="audio",NAME="English",LANGUAGE="en",DEFAULT=YES,URI="en.m3u8"',
    '#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="audio",NAME="Hindi",LANGUAGE="hi",URI="hi.m3u8"',
    '#EXT-X-STREAM-INF:BANDWIDTH=2500000,RESOLUTION=1280x720,AUDIO="audio"',
    "720.m3u8",
    '#EXT-X-STREAM-INF:BANDWIDTH=1000000,RESOLUTION=640x360,AUDIO="audio"',
    "360.m3u8",
  ].join("\n");
  const seenUrls = [];
  const { signal } = new AbortController();
  const streams = await getStream({
    link: "/series/tt1234567/s-01/ep-02",
    isDownload: true,
    signal,
    providerContext: {
      commonHeaders: {},
      axios: {
        get: async (url, options) => {
          seenUrls.push(url);
          assert.equal(options.signal, signal);
          if (url === episodeUrl) return { data: `<video src="${playlistUrl}"></video>` };
          assert.equal(options.headers.Referer, "https://mirror.example/");
          return { data: playlist };
        },
      },
    },
  });
  assert.deepEqual(seenUrls, [episodeUrl, playlistUrl]);
  assert.equal(streams[0].link, playlistUrl);
  assert.deepEqual(
    Array.from(streams[0].downloadOptions, ({ quality, audio, link, audioLink }) => [quality, audio, link, audioLink]),
    [
      ["720p", "English", "https://cdn.example/720.m3u8", "https://cdn.example/en.m3u8"],
      ["720p", "Hindi", "https://cdn.example/720.m3u8", "https://cdn.example/hi.m3u8"],
      ["360p", "English", "https://cdn.example/360.m3u8", "https://cdn.example/en.m3u8"],
      ["360p", "Hindi", "https://cdn.example/360.m3u8", "https://cdn.example/hi.m3u8"],
    ],
  );
});

test("hdplay4u getStream unseals window.__PA_PLAY__.k and returns stream with referer", async () => {
  const { getStream } = loadModule("providers/hdplay4u/stream.ts");
  const k = {"v":2,"s":"9d4e4d2d5e307291","c":"e1c35024cfe02b7b351a27bcf02868e4062655972844f7173f52b602b3b915c7","m":150000,"b":"ZXVuxRz1GbtGNeY72MuW/9AJhnQgHFGYUzipyeNFS+3x8maqPgEFZf4TaMuj63KFXuM7pNWUIao5pekF5bynPzF1jwr4Pijhu+Dv/soYLLU+6ATPvLD2bpt4C75NqVAx7syZaF1bTeAE23bo5OPN5xhcSB5t5lZzANuFCyr7RxJWADT4q+jJx4/GhmXZNG6qTeD2kUELYnILsgQ5IC1guYgmG5xOLQm7Sn0/GENZ+ZEMtjNljtD++415RORnBChoiXUdcINH975ZQrklzkN8a6KotL3X7jHKIFdy6wAOUnA9H/g6SxplYO3cXkNvM0wNT6oYEanEkdsyWw5jH28fydRIBdQMPs/6/ZJoZpe/BnvK9+sh1c+S9Sj3TA1BmhEBpbmzvbeSh3hqDF+9FWs/RzZsXiMRXDk33Gk+bBnhjexeDgst3po3+oTu4dOdCUa0eAAAA5muZTeB5U5z4HzEDx4XPUvhNuj/yK+BPSm+Ho2Bmqu0yBRKRZ0S4cfgckzKn8Ehw5KgUBColCmaLFb3qWmaJEOY27GGZUhUbHR32RVk1ZK/6BEafM6NGSU7pj9ekCJ5t1TyrYkcglt35vS/yCyjWngP4hS2u6TY8eX95UdtuoKZOcIF0ZXWjAxJuP7sULOCl1VH0zDJXWtH/RnXF2Z0pk1mZkly07Ns2bS0ddILZFLsr0yhOyRjLwMiSlYQcBgvBAie0Zj0K4vVS6h0R8/Yeh7Z9qiE8pRZMT5rPGn27L2+hWeSGgDhvdqBdWI6bv7fK/HLIE5TcEppfsfiW6B4BFj0fYoDI9RaKy2qhm/HieMOBfIpcjzLQfVeiwttYW0y2zjf5HaQ388U7nkVyZMQeGnoSf2WV6Ys9RIUdxmhXXGwt/29+vfUUDyROYglTBPJQ14+KcFx1XORGLsJOhF1owTYFQI4oKF0xYHT0enAHmBWxr8G1I4T5KX18x6pRYelEzD8ccHMw2YVbRxHZ7PeASgmkoFw8NZUbTqYMX2GtCsAgNhBdqnx/gXVlIm8Znc2uQBivV8l9zjCthDxfrc4LaGV1tr8l0gbpsKCeF/gxOOD/dECWZUpubvaVFsA1csQ65TqnJ5V7Z8ok1BVwIRjPyFy99shB1nxOmd+YU8RCn40+xm/QWtPwh6G6yRqWqz/g8XAhn3FPZxr8ppKUBozQ+EWl0QDZURS6CfK6cQ7/8+fS4VIGXC08OYqZOY1OiThvXz0HQPPobShrsvnuF+76REuQSLaoDmpNn5GpZlvk4YoDdlwB0LsJmzle8gt4xo01KHEGuL1f3FT0LQrpxxEwMIO4mKK3SSNLVA/DL68NyLJQpF1nc6dbElt+0yECWquRBsbhzyYb8hUhB7tf3Y0ApLKddFxLeXPRiO/PIvJ1i5y9bYJg9vhNatzgHXlV/hU3O31SBAYnW32PPLClS2rr3H/4G/uux0jVxrxhS5GMvLHiby5C9UnQ15gP6ZdjEzPxvL3UOoTZwIgLn4ZiQxkE0o8CgROt38T/jH7OrjhZT+EGKh2WUHhRrOfV9cSpguCYCIOCevouo/3XlTqIvKrqw/eYfmBs6sF7N/rY2cxD7bOkQOjDNLJ2D/YzqhLAAmw+A4WQClBXPb8Yvp6cN+ePSiUKhr/3us/q+/YTA6tVe9g6n8="};
  const html = `<script>window.__PA_PLAY__ = ${JSON.stringify({
    ok: true,
    streams: [{ m3u8_url: "", thumbs_vtt_url: "" }],
    item: { video_url: "" },
    k,
  })};</script>`;
  const streams = await getStream({
    link: "https://hdplay4u.net/watch/tt14309446",
    providerContext: {
      commonHeaders: {},
      axios: { get: async () => ({ data: html }) },
    },
  });
  assert.deepEqual(JSON.parse(JSON.stringify(streams)), [
    {
      server: "HDPlay4u",
      link: "https://zephyrine.top/range/AR_92K2mVnpWs9-sTZN3mvty-i4NfjYOZNU_GTlx6_524L7afCSmJOREYLpc4KO5CyMb1fFojpd43cYiAo9f8rs1Iqz1GPkx6dNVAi6-X9aFKPljzexU2KdsAGjOGg.html",
      type: "m3u8",
      headers: { Referer: "https://hdplay4u.net/" },
    },
  ]);
});

test("hdplay4u getStream honors an aborted signal before fetching", async () => {
  const { getStream } = loadModule("providers/hdplay4u/stream.ts");
  const controller = new AbortController();
  controller.abort();
  let fetched = false;
  const streams = await getStream({
    link: "https://hdplay4u.net/watch/tt14309446",
    signal: controller.signal,
    providerContext: {
      commonHeaders: {},
      axios: {
        get: async () => {
          fetched = true;
          return { data: "" };
        },
      },
    },
  });
  assert.equal(streams.length, 0);
  assert.equal(fetched, false);
});
