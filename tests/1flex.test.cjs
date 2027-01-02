const assert = require("node:assert/strict");
const { test } = require("node:test");
const path = require("node:path");
const { buildSync } = require("esbuild");

function loadTs(relPath) {
  const code = buildSync({
    entryPoints: [path.join(__dirname, "..", relPath)],
    bundle: true,
    platform: "node",
    format: "cjs",
    write: false,
  }).outputFiles[0].text;
  const module = { exports: {} };
  new Function("module", "exports", "require", code)(module, module.exports, require);
  return module.exports;
}

test("verifyStreams unwraps JSON wrappers and drops failing 400/503/HTML mirrors", async () => {
  const { verifyStreams } = loadTs("providers/1flex/probe.ts");
  const seenCalls = [];

  const mockAxios = {
    get: async (url, config = {}) => {
      seenCalls.push({ url, headers: config.headers || {} });
      if (url === "https://s2.streamflixserver.site/movies/1999/fightclub.mkv") {
        return {
          status: 200,
          headers: { "content-type": "application/json; charset=utf-8" },
          data: { ok: true, url: "https://s2.streamflixserver.site/unwrapped-file.mkv" },
        };
      }
      if (url === "https://s2.streamflixserver.site/unwrapped-file.mkv") {
        return {
          status: 206,
          headers: { "content-type": "video/x-matroska" },
          data: Buffer.from([0x1a, 0x45, 0xdf, 0xa3]),
        };
      }
      if (url === "https://cdn.good/master.m3u8") {
        return {
          status: 200,
          headers: { "content-type": "application/vnd.apple.mpegurl" },
          data: "#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=2000000\n./720/index.m3u8\n",
        };
      }
      if (url === "https://cdn.good/720/index.m3u8") {
        return {
          status: 200,
          headers: { "content-type": "application/vnd.apple.mpegurl" },
          data: "#EXTM3U\n#EXTINF:6,\nseg-1.ts\n",
        };
      }
      if (url === "https://cdn.portland/master.m3u8") {
        return {
          status: 200,
          headers: { "content-type": "application/vnd.apple.mpegurl" },
          data: "#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=1000000\n/bad-variant.m3u8\n",
        };
      }
      if (url === "https://cdn.portland/bad-variant.m3u8") {
        return { status: 503, headers: {}, data: "Service Unavailable" };
      }
      if (url === "https://cdn.seattle/playlist.m3u8") {
        return {
          status: 200,
          headers: { "content-type": "application/vnd.apple.mpegurl" },
          data: "#EXTM3U\n#EXTINF:6,\n/r6/s/broken-seg\n",
        };
      }
      if (url === "https://cdn.seattle/r6/s/broken-seg") {
        return { status: 400, headers: {}, data: Buffer.from("bad") };
      }
      if (url === "https://cdn.html/master.m3u8") {
        return {
          status: 200,
          headers: { "content-type": "text/html" },
          data: "<html><body>Not Found</body></html>",
        };
      }
      return { status: 404, headers: {}, data: "" };
    },
  };

  const result = await verifyStreams(
    [
      { server: "Grace JSON", link: "https://s2.streamflixserver.site/movies/1999/fightclub.mkv", type: "mp4" },
      { server: "Good Master", link: "https://cdn.good/master.m3u8", type: "m3u8" },
      { server: "Portland 503", link: "https://cdn.portland/master.m3u8", type: "m3u8" },
      { server: "Seattle 400", link: "https://cdn.seattle/playlist.m3u8", type: "m3u8" },
      { server: "HTML 200", link: "https://cdn.html/master.m3u8", type: "m3u8" },
    ],
    mockAxios
  );

  assert.equal(result.length, 2);
  assert.equal(result[0].server, "Grace JSON");
  assert.equal(result[0].link, "https://s2.streamflixserver.site/unwrapped-file.mkv");
  assert.equal(result[0].type, "mp4");
  assert.equal(result[1].server, "Good Master");
  assert.equal(result[1].type, "m3u8");

  const unwrappedCall = seenCalls.find((c) => c.url === "https://s2.streamflixserver.site/unwrapped-file.mkv");
  assert.equal(unwrappedCall?.headers?.Range, "bytes=0-4095");
});

test("1flex stream module uses peak/dcloud fallback (never legacy tik) and merges subtitles", async () => {
  const { getStream } = loadTs("providers/1flex/stream.ts");
  const queriedUrls = [];

  const mockAxios = {
    get: async (url) => {
      queriedUrls.push(url);
      if (url.includes("/subs/")) {
        return {
          status: 200,
          data: [{ label: "English", file: "https://subs.example/en.vtt" }],
        };
      }
      if (url.includes("/streams/movie/550?s=peak")) {
        return {
          status: 200,
          data: { url: "https://cdn.peak.example/master.m3u8" },
        };
      }
      if (url.includes("/streams/movie/550?s=dcloud")) {
        return {
          status: 502,
          data: { error: "bad gateway" },
        };
      }
      if (url === "https://cdn.peak.example/master.m3u8") {
        return {
          status: 200,
          headers: { "content-type": "application/vnd.apple.mpegurl" },
          data: "#EXTM3U\n#EXTINF:6,\nhttps://cdn.peak.example/seg1.ts\n",
        };
      }
      if (url === "https://cdn.peak.example/seg1.ts") {
        return { status: 206, headers: { "content-type": "video/mp2t" }, data: Buffer.from([0x47]) };
      }
      throw new Error("offline");
    },
  };

  const streams = await getStream({
    link: JSON.stringify({ id: "550", type: "movie", title: "Fight Club", year: "1999", imdbId: "tt0137523" }),
    type: "movie",
    providerContext: {
      axios: mockAxios,
      commonHeaders: {},
    },
  });

  assert.equal(streams.length, 1);
  assert.equal(streams[0].server, "1Flex - Peak (1080p)");
  assert.equal(streams[0].link, "https://cdn.peak.example/master.m3u8");
  assert.equal(streams[0].subtitles?.[0]?.uri, "https://subs.example/en.vtt");
  assert.equal(queriedUrls.some((u) => u.includes("s=tik")), false);
  assert.equal(queriedUrls.some((u) => u.includes("s=peak")), true);
});

test("extractVidyStreams uses all 15 active vidy.st routes, skips retired ones, and does not double-encode title", async () => {
  const { extractVidyStreams } = loadTs("providers/1flex/vidy.ts");
  const called = [];
  const mockAxios = {
    get: async (url, config = {}) => {
      called.push({ url, params: config.params });
      if (url.includes("/seed?")) {
        return { status: 200, data: { seed: "testseed12", ttlMs: 30000 } };
      }
      return { status: 404, data: "" };
    },
  };

  await extractVidyStreams({
    tmdbId: "550",
    isMovie: true,
    title: "Fight Club",
    year: "1999",
    imdbId: "tt0137523",
    dbBase: "https://db.1flow.st",
    axios: mockAxios,
  });

  const sourceCalls = called.filter((c) => c.url.endsWith("/sources"));
  assert.equal(sourceCalls.length, 15);
  for (const dead of ["/oakland/", "/dallas/", "/boise/"]) {
    assert.equal(sourceCalls.some((c) => c.url.includes(dead)), false);
  }
  for (const added of ["/detroit/", "/portland/", "/nashville/", "/munich/", "/berlin/", "/paris/", "/cancun/"]) {
    assert.equal(sourceCalls.some((c) => c.url.includes(added)), true);
  }
  for (const call of sourceCalls) {
    assert.equal(call.params.title, "Fight Club");
  }
});
