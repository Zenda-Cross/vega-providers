const { test } = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const { buildSync } = require("esbuild");

const code = buildSync({
  entryPoints: ["providers/hlsDownloadOptions.ts"],
  bundle: true,
  format: "cjs",
  target: "es2015",
  write: false,
}).outputFiles[0].text;

function loadHelper() {
  const m = { exports: {} };
  vm.runInNewContext(code, {
    module: m,
    exports: m.exports,
    URL,
    console: { log() {}, warn() {}, error() {} },
  });
  return m.exports;
}

const norm = (v) => JSON.parse(JSON.stringify(v));

test("parseHlsDownloadOptions parses multi-audio and multi-quality master with DEFAULT first", () => {
  const { parseHlsDownloadOptions } = loadHelper();
  const manifest = `#EXTM3U
#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="aud",NAME="Hindi",LANGUAGE="hi",DEFAULT=NO,AUTOSELECT=YES,URI="audio/hi.m3u8"
#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="aud",NAME="English",LANGUAGE="en",DEFAULT=YES,AUTOSELECT=YES,URI="audio/en.m3u8"
#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="aud",NAME="Japanese",LANGUAGE="ja",DEFAULT=NO,AUTOSELECT=NO,URI="https://cdn.example/audio/ja.m3u8"
#EXT-X-STREAM-INF:BANDWIDTH=1500000,RESOLUTION=1280x720,AUDIO="aud"
v720/prog.m3u8
#EXT-X-STREAM-INF:BANDWIDTH=4500000,RESOLUTION=1920x1080,AUDIO="aud"
v1080/prog.m3u8
#EXT-X-STREAM-INF:BANDWIDTH=4200000,RESOLUTION=1920x1080,AUDIO="aud"
v1080_alt/prog.m3u8
`;

  const { downloadOptions, variants } = parseHlsDownloadOptions(
    manifest,
    "https://cdn.example/show/master.m3u8",
  );

  assert.equal(variants.length, 3);
  assert.equal(variants[0].quality, "1080p");
  assert.equal(variants[0].bandwidth, 4500000);

  // Deduplicates lower-bandwidth 1080p duplicate, sorts 1080p before 720p, DEFAULT=YES (en) first
  assert.deepEqual(norm(downloadOptions), [
    {
      id: "1080p-en",
      quality: "1080p",
      audio: "English",
      link: "https://cdn.example/show/v1080/prog.m3u8",
      type: "m3u8",
      audioLink: "https://cdn.example/show/audio/en.m3u8",
    },
    {
      id: "1080p-hi",
      quality: "1080p",
      audio: "Hindi",
      link: "https://cdn.example/show/v1080/prog.m3u8",
      type: "m3u8",
      audioLink: "https://cdn.example/show/audio/hi.m3u8",
    },
    {
      id: "1080p-ja",
      quality: "1080p",
      audio: "Japanese",
      link: "https://cdn.example/show/v1080/prog.m3u8",
      type: "m3u8",
      audioLink: "https://cdn.example/audio/ja.m3u8",
    },
    {
      id: "720p-en",
      quality: "720p",
      audio: "English",
      link: "https://cdn.example/show/v720/prog.m3u8",
      type: "m3u8",
      audioLink: "https://cdn.example/show/audio/en.m3u8",
    },
    {
      id: "720p-hi",
      quality: "720p",
      audio: "Hindi",
      link: "https://cdn.example/show/v720/prog.m3u8",
      type: "m3u8",
      audioLink: "https://cdn.example/show/audio/hi.m3u8",
    },
    {
      id: "720p-ja",
      quality: "720p",
      audio: "Japanese",
      link: "https://cdn.example/show/v720/prog.m3u8",
      type: "m3u8",
      audioLink: "https://cdn.example/audio/ja.m3u8",
    },
  ]);
});

test("parseHlsDownloadOptions rejects SAMPLE-AES and non-identity KEYFORMAT playlists", () => {
  const { parseHlsDownloadOptions } = loadHelper();
  const drmManifest = `#EXTM3U
#EXT-X-SESSION-KEY:METHOD=SAMPLE-AES,KEYFORMAT="urn:uuid:edef8ba9-79d6-4ace-a3c8-27dcd51d21ed",URI="data:text/plain;base64,AAA="
#EXT-X-STREAM-INF:BANDWIDTH=2000000,RESOLUTION=1280x720
720.m3u8
`;
  const result = parseHlsDownloadOptions(drmManifest, "https://cdn.example/m.m3u8");
  assert.deepEqual(norm(result.downloadOptions), []);
});

test("parseHlsDownloadOptions handles muxed variants and ignores media-only playlists", () => {
  const { parseHlsDownloadOptions } = loadHelper();
  const mediaOnly = `#EXTM3U
#EXT-X-TARGETDURATION:6
#EXTINF:6.0,
seg1.ts
#EXT-X-ENDLIST
`;
  assert.deepEqual(
    norm(parseHlsDownloadOptions(mediaOnly, "https://cdn.example/seg.m3u8").downloadOptions),
    [],
  );

  const muxed = `#EXTM3U
#EXT-X-STREAM-INF:BANDWIDTH=800000,RESOLUTION=854x480
480.m3u8
#EXT-X-STREAM-INF:BANDWIDTH=2500000,RESOLUTION=1920x1080
1080.m3u8
`;
  const { downloadOptions } = parseHlsDownloadOptions(muxed, "https://cdn.example/master.m3u8");
  assert.deepEqual(norm(downloadOptions), [
    { id: "1080p", quality: "1080p", link: "https://cdn.example/1080.m3u8", type: "m3u8" },
    { id: "480p", quality: "480p", link: "https://cdn.example/480.m3u8", type: "m3u8" },
  ]);
});

test("parseHlsDownloadOptions maps generic stream_N audio names via LANGUAGE code", () => {
  const { parseHlsDownloadOptions } = loadHelper();
  const manifest = `#EXTM3U
#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="a",NAME="stream_0",LANGUAGE="hi",URI="a0.m3u8"
#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="a",NAME="stream_1",LANGUAGE="ta",URI="a1.m3u8"
#EXT-X-STREAM-INF:BANDWIDTH=3000000,RESOLUTION=1920x1080,AUDIO="a"
v1080.m3u8
#EXT-X-STREAM-INF:BANDWIDTH=1500000,RESOLUTION=1280x720,AUDIO="a"
v720.m3u8
`;
  const { downloadOptions } = parseHlsDownloadOptions(manifest, "https://cdn.example/master.m3u8");
  assert.deepEqual(
    norm(downloadOptions.map((o) => ({ id: o.id, q: o.quality, a: o.audio }))),
    [
      { id: "1080p-hi", q: "1080p", a: "Hindi" },
      { id: "1080p-ta", q: "1080p", a: "Tamil" },
      { id: "720p-hi", q: "720p", a: "Hindi" },
      { id: "720p-ta", q: "720p", a: "Tamil" },
    ],
  );
});

test("attachHlsDownloadOptions attaches options, skips DRM/single-option, reuses preloaded and caches identical URLs", async () => {
  const { attachHlsDownloadOptions } = loadHelper();
  let calls = 0;
  const master = `#EXTM3U
#EXT-X-STREAM-INF:BANDWIDTH=2000000,RESOLUTION=1280x720
720.m3u8
#EXT-X-STREAM-INF:BANDWIDTH=4000000,RESOLUTION=1920x1080
1080.m3u8
`;
  const single = `#EXTM3U
#EXT-X-STREAM-INF:BANDWIDTH=2000000,RESOLUTION=1280x720
720.m3u8
`;
  const streams = [
    { server: "S1", link: "https://cdn.example/a/master.m3u8", type: "m3u8" },
    { server: "S2", link: "https://cdn.example/a/master.m3u8", type: "m3u8" },
    { server: "Preloaded", link: "https://cdn.example/b/master.m3u8", type: "m3u8" },
    { server: "Single", link: "https://cdn.example/c/master.m3u8", type: "m3u8" },
    { server: "DRM", link: "https://cdn.example/d/master.m3u8", type: "m3u8", drm: { type: "widevine" } },
    { server: "MP4", link: "https://cdn.example/e/video.mp4", type: "mp4" },
  ];
  const preloaded = new Map([["https://cdn.example/b/master.m3u8", master]]);

  await attachHlsDownloadOptions(
    streams,
    {
      get: async (url) => {
        calls++;
        if (url.includes("/c/")) return { data: single };
        return { data: master };
      },
    },
    new AbortController().signal,
    { preloaded },
  );

  // Only S1/S2 (cached once) and Single should fetch; Preloaded, DRM, MP4 skipped
  assert.equal(calls, 2);
  assert.equal(streams[0].downloadOptions.length, 2);
  assert.equal(streams[1].downloadOptions.length, 2);
  assert.equal(streams[2].downloadOptions.length, 2);
  assert.equal(streams[3].downloadOptions, undefined);
  assert.equal(streams[4].downloadOptions, undefined);
  assert.equal(streams[5].downloadOptions, undefined);
});
