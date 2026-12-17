const assert = require("node:assert/strict");
const { test } = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const { transformSync } = require("esbuild");
const cheerio = require("cheerio");

function loadVegaStream({ hubcloudExtractor, vegadriveExtractor }) {
  const file = path.join(__dirname, "../providers/vega/stream.ts");
  const code = transformSync(fs.readFileSync(file, "utf8"), {
    loader: "ts",
    format: "cjs",
  }).code;
  const module = { exports: {} };
  const deps = {
    "../extractors/hubcloud": { hubcloudExtractor },
    "../extractors/vegadrive": { vegadriveExtractor },
    "../providerErrors": {
      throwProviderError(_provider, _stage, err) {
        throw err;
      },
    },
  };
  new Function("module", "exports", "require", code)(
    module,
    module.exports,
    (key) => {
      if (deps[key]) return deps[key];
      throw new Error("Unexpected import: " + key);
    },
  );
  return module.exports.getStream;
}

function createDotlinkAxios() {
  const dotlinkHtml = `
    <html><body>
      <a href="https://fastdl.example/go/1">G-Direct [Instant]</a>
      <a href="https://vegadrive.example/s/abc">Vega Drive</a>
      <a href="https://hubcloud.example/drive/xyz">V-Cloud</a>
      <a href="https://filepress.example/file/fp1">Filepress</a>
    </body></html>
  `;
  return {
    get: async (url) => {
      if (url === "https://dotlink.example/post/1") {
        return { data: dotlinkHtml };
      }
      if (url === "https://fastdl.example/go/1") {
        return {
          data: '<script>var reurl="https://fastdl.example/redirect?link=https%3A%2F%2Fvideo-downloads.googleusercontent.com%2Fmovie.mkv";</script>',
        };
      }
      throw new Error("Unexpected GET: " + url);
    },
    post: async (url) => {
      if (url === "https://filepress.example/api/file/downlaod/") {
        return { data: { status: true, data: "fp-token" } };
      }
      if (url === "https://filepress.example/api/file/downlaod2/") {
        return { data: { data: ["https://cdn.filepress.example/movie.mkv"] } };
      }
      throw new Error("Unexpected POST: " + url);
    },
  };
}

function createStubGetStream() {
  return loadVegaStream({
    vegadriveExtractor: async () => [
      { server: "Buzzheavier", link: "https://cdn.example/buzz.mkv", type: "mp4" },
      { server: "Gofile", link: "https://cdn.example/gofile.mkv", type: "mp4" },
      { server: "Transfer.it", link: "https://cdn.example/transfer.mkv", type: "mp4" },
    ],
    hubcloudExtractor: async (_link, _signal, _axios, _cheerio, _headers, _ctx, isDownload) => {
      const worker = { server: "CF Worker", link: "https://worker.example/movie.mkv", type: "mkv" };
      const gdrive = { server: "GDrive (download only)", link: "https://googleusercontent.com/hc.mkv", type: "mkv" };
      return isDownload ? [gdrive, worker] : [worker, gdrive];
    },
  });
}

test("puts Instant (Google CDN) and GDrive (download only) at the bottom during playback", async () => {
  const getStream = createStubGetStream();
  const streams = await getStream({
    link: "https://dotlink.example/post/1",
    type: "movie",
    signal: new AbortController().signal,
    providerContext: {
      axios: createDotlinkAxios(),
      cheerio,
      commonHeaders: { "User-Agent": "test" },
    },
    isDownload: false,
  });

  assert.deepEqual(
    streams.map((s) => s.server),
    [
      "Buzzheavier",
      "Gofile",
      "Transfer.it",
      "CF Worker",
      "filepress",
      "Instant (Google CDN)",
      "GDrive (download only)",
    ],
  );
});

test("keeps Instant (Google CDN) at the top for downloads by default and respects preferred server", async () => {
  const getStream = createStubGetStream();
  const defaultDownloadStreams = await getStream({
    link: "https://dotlink.example/post/1",
    type: "movie",
    signal: new AbortController().signal,
    providerContext: {
      axios: createDotlinkAxios(),
      cheerio,
      commonHeaders: { "User-Agent": "test" },
    },
    isDownload: true,
  });

  assert.equal(defaultDownloadStreams[0].server, "Instant (Google CDN)");

  const preferredDownloadStreams = await getStream({
    link: "https://dotlink.example/post/1",
    type: "movie",
    signal: new AbortController().signal,
    providerContext: {
      axios: createDotlinkAxios(),
      cheerio,
      commonHeaders: { "User-Agent": "test" },
      kvStore: {
        get: async (key) => (key === "vega_preferredDownloadServer" ? "cf worker" : undefined),
      },
    },
    isDownload: true,
  });

  assert.equal(preferredDownloadStreams[0].server, "CF Worker");
});
