const { test } = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const { buildSync } = require("esbuild");
const cheerio = require("cheerio");

const compiledCode = buildSync({
  entryPoints: ["providers/extractors/hubcloud.ts"],
  bundle: true,
  format: "cjs",
  target: "es2015",
  write: false,
}).outputFiles[0].text;

function loadHubcloud(fetchImpl) {
  const m = { exports: {} };
  vm.runInNewContext(compiledCode, {
    module: m,
    exports: m.exports,
    require,
    URL,
    atob: (s) => Buffer.from(s, "base64").toString("utf8"),
    console: { log() {}, warn() {}, error() {} },
    fetch: fetchImpl,
  });
  return m.exports.hubcloudExtractor;
}

function makeInitialAndTokenPages(buttonsHtml) {
  const initial = `<html><script>var url = 'https://gamerxyt.com/hubcloud.php?host=hubcloud&id=abc&token=123';</script></html>`;
  const tokenPage = `<html>${buttonsHtml}</html>`;
  return { initial, tokenPage };
}

test("hubcloudExtractor skips TBOX landing pages and worker archives", async () => {
  const requested = [];
  const { initial, tokenPage } = makeInitialAndTokenPages(`
    <a class="btn-success btn-lg h6" href="https://r2.cloudflarestorage.com/hub/file.mkv">Download [FSLv2 Server]</a>
    <a class="btn-secondary" href="https://hubcloud.mov/drive/zd/abc123token">Download [TBOX Server]</a>
    <a class="btn-secondary" href="https://ddl2.example.workers.dev/archive/download">Download [TBOX Server]</a>
    <a class="btn-secondary" href="https://media.example.workers.dev/video.mkv">Download [CF Worker]</a>
  `);

  const axios = async (url) => {
    requested.push(url);
    return { status: 200, headers: { "content-type": "text/html" }, data: initial };
  };
  axios.get = async (url) => {
    requested.push(url);
    if (url.includes("gamerxyt.com")) {
      return { status: 200, headers: { "content-type": "text/html" }, data: tokenPage };
    }
    throw new Error(`Unexpected request to ${url}`);
  };

  const extract = loadHubcloud(async (url) => {
    requested.push(url);
    throw new Error(`Unexpected fetch to ${url}`);
  });

  const streams = await extract(
    "https://hubcloud.mov/drive/abc",
    new AbortController().signal,
    axios,
    cheerio,
    {},
    undefined,
    true,
  );

  assert.equal(streams.length, 2);
  assert.equal(streams[0].server, "CF Storage");
  assert.equal(streams[1].link, "https://media.example.workers.dev/video.mkv");
  assert.ok(!requested.some((u) => u.includes("/drive/zd/")));
});

test("hubcloudExtractor rejects unresolved or text/html /?id= GDrive links", async () => {
  const { initial, tokenPage } = makeInitialAndTokenPages(`
    <a class="btn-danger" href="https://instant.example/?id=dead">Download [Instant Server]</a>
  `);

  const axios = async () => ({ status: 200, headers: {}, data: initial });
  axios.get = async (url) => {
    if (url.includes("gamerxyt.com")) return { status: 200, headers: {}, data: tokenPage };
    return {
      status: 200,
      headers: { "content-type": "text/html; charset=utf-8" },
      data: "<!doctype html><html><title>Expired</title></html>",
    };
  };

  const extract = loadHubcloud(async () => ({
    ok: true,
    url: "https://instant.example/?id=dead",
    headers: new Map([["content-type", "text/html"]]),
    body: { cancel() {} },
  }));

  const streams = await extract(
    "https://hubcloud.mov/drive/abc",
    new AbortController().signal,
    axios,
    cheerio,
    {},
    undefined,
    true,
  );

  assert.equal(streams.length, 0);
});

test("hubcloudExtractor keeps valid googleusercontent GDrive redirects and unwraps ?link=", async () => {
  const directVideo = "https://video-downloads.googleusercontent.com/ADGPM2xyz";
  const { initial, tokenPage } = makeInitialAndTokenPages(`
    <a class="btn-danger" href="https://instant.example/?id=live123">Download [GDrive Server]</a>
  `);

  const axios = async () => ({ status: 200, headers: {}, data: initial });
  axios.get = async (url, config) => {
    if (url.includes("gamerxyt.com")) return { status: 200, headers: {}, data: tokenPage };
    assert.equal(config.maxRedirects, 0);
    assert.equal(config.headers.Range, "bytes=0-0");
    return {
      status: 302,
      headers: {
        location: `https://video-downloads.googleusercontent.com/proxy?link=${directVideo}`,
      },
      data: "",
    };
  };

  const extract = loadHubcloud();
  const streams = await extract(
    "https://hubcloud.mov/drive/abc",
    new AbortController().signal,
    axios,
    cheerio,
    {},
    undefined,
    true,
  );

  assert.equal(streams.length, 1);
  assert.equal(streams[0].server, "GDrive (download only)");
  assert.equal(streams[0].link, directVideo);
});

test("hubcloudExtractor falls back to fetch when axios cannot expose redirect Location", async () => {
  const directVideo = "https://video-downloads.googleusercontent.com/ADGPM2fetch";
  const { initial, tokenPage } = makeInitialAndTokenPages(`
    <a class="btn-danger" href="https://instant.example/?id=live456">Download [GDrive Server]</a>
  `);
  let cancelled = false;

  const axios = async () => ({ status: 200, headers: {}, data: initial });
  axios.get = async (url) => {
    if (url.includes("gamerxyt.com")) return { status: 200, headers: {}, data: tokenPage };
    return { status: 200, headers: {}, data: "" };
  };

  const extract = loadHubcloud(async (url, opts) => {
    assert.equal(url, "https://instant.example/?id=live456");
    assert.equal(opts.headers.Range, "bytes=0-0");
    return {
      ok: true,
      url: directVideo,
      headers: new Map([["content-type", "video/x-matroska"]]),
      body: { cancel() { cancelled = true; } },
    };
  });

  const streams = await extract(
    "https://hubcloud.mov/drive/abc",
    new AbortController().signal,
    axios,
    cheerio,
    {},
    undefined,
    true,
  );

  assert.equal(cancelled, true);
  assert.equal(streams.length, 1);
  assert.equal(streams[0].server, "GDrive (download only)");
  assert.equal(streams[0].link, directVideo);
});

test("HubCloud resolves its Buzz, SendCM and MGT mirrors through the host extractors", async () => {
  const buzzPage = "https://fuckingfast.net/buzzfile";
  const sendPage = "https://send.now/sendfile";
  const transferPage = "https://transfer.it/t/transferFile";
  const sendFile = "https://cdn.send.now/files/send.mkv";
  const { initial, tokenPage } = makeInitialAndTokenPages(`
    <a class="btn-secondary" href="${buzzPage}">Download [Buzz Server]</a>
    <a class="btn-secondary" href="${sendPage}">Download [SendCM Server]</a>
    <a class="btn-secondary" href="${transferPage}">Download [MGT Server]</a>
    <a class="btn-secondary" href="${transferPage}">Duplicate MGT</a>
  `);
  const signal = new AbortController().signal;
  const axios = async () => ({ data: initial });
  axios.get = async (url, config) => {
    if (url.includes("gamerxyt.com")) return { data: tokenPage };
    assert.equal(config.headers.Cookie, undefined);
    if (url === buzzPage) return { data: '<a class="download-btn" hx-get="/buzzfile/download">Download</a>' };
    assert.equal(url, sendPage);
    assert.equal(config.signal, signal);
    return { data: `<a class="download-btn" href="/instructions">Instructions</a><a download href="${sendFile}">Download</a>` };
  };
  axios.head = async (url, config) => {
    if (url === buzzPage + "/download") {
      assert.equal(config.headers["HX-Request"], "true");
      return { status: 200, headers: { "hx-redirect": "https://cdn.example/buzz.mkv" } };
    }
    assert.equal(config.headers.Referer, sendPage);
    if (url === "https://send.now/instructions") {
      return { status: 200, headers: { "content-type": "text/html" } };
    }
    assert.equal(url, sendFile);
    return { status: 200, headers: { "content-type": "video/x-matroska" } };
  };
  const transferCalls = [];
  axios.post = async (url, commands) => {
    assert.equal(new URL(url).searchParams.get("x"), "transferFile");
    transferCalls.push(commands[0].a);
    return commands[0].a === "f"
      ? { data: [{ f: [{ t: 0, h: "fileNode" }] }] }
      : { data: [{ g: "https://cdn.example/transfer" }] };
  };

  const extract = loadHubcloud();
  const streams = await extract("https://hubcloud.mov/box/file", signal, axios, cheerio, { Cookie: "hubcloud_session=sample" });
  assert.deepEqual(Array.from(streams, ({ server, link, type }) => [server, link, type]), [
    ["Buzzheavier", "https://cdn.example/buzz.mkv", "mkv"],
    ["SendCM", sendFile, "mkv"],
    ["Transfer.it", "https://cdn.example/transfer/video.mp4", "mkv"],
  ]);
  assert.deepEqual(transferCalls, ["f", "g"]);
});

test("HubCloud keeps its playable fallback when Buzz and SendCM require verification", async () => {
  const { initial, tokenPage } = makeInitialAndTokenPages(`
    <a class="btn-secondary" href="https://fuckingfast.net/buzzfile">Download [Buzz Server]</a>
    <a class="btn-secondary" href="https://send.now/sendfile">Download [SendCM Server]</a>
    <a class="btn-secondary" href="https://pixeldrain.dev/u/testfile">Download [PixelServer]</a>
  `);
  const axios = async () => ({ data: initial });
  axios.get = async (url) => {
    if (url.includes("gamerxyt.com")) return { data: tokenPage };
    throw Object.assign(new Error("Verification required"), { response: { status: 403 } });
  };
  const streams = await loadHubcloud()("https://hubcloud.mov/box/file", new AbortController().signal, axios, cheerio, {});
  assert.deepEqual(Array.from(streams, ({ server }) => server), ["Pixeldrain"]);
});
