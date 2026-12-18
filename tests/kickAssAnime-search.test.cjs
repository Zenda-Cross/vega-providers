const assert = require("node:assert/strict");
const { test } = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const { transformSync } = require("esbuild");

function loadPosts({ baseUrlValue = "https://kaa.al", clearCache = true } = {}) {
  const baseUrlFile = path.join(__dirname, "../providers/kickAssAnime/baseUrl.ts");
  const postsFile = path.join(__dirname, "../providers/kickAssAnime/posts.ts");

  const baseUrlCode = transformSync(fs.readFileSync(baseUrlFile, "utf8"), {
    loader: "ts",
    format: "cjs",
  }).code;
  const postsCode = transformSync(fs.readFileSync(postsFile, "utf8"), {
    loader: "ts",
    format: "cjs",
  }).code;

  const baseUrlModule = { exports: {} };
  const getBaseUrlStub = {
    getBaseUrl: async () => baseUrlValue,
  };
  new Function("module", "exports", "require", baseUrlCode)(
    baseUrlModule,
    baseUrlModule.exports,
    (key) => {
      if (key === "../getBaseUrl") return getBaseUrlStub;
      throw new Error("Unexpected import in baseUrl.ts: " + key);
    },
  );

  if (clearCache) {
    baseUrlModule.exports.setCachedKaaOrigin("");
  }

  const postsModule = { exports: {} };
  new Function("module", "exports", "require", postsCode)(
    postsModule,
    postsModule.exports,
    (key) => {
      if (key === "./baseUrl") return baseUrlModule.exports;
      throw new Error("Unexpected import in posts.ts: " + key);
    },
  );

  return postsModule.exports;
}

test("getSearchPosts posts to resolved kaa.al/api/fsearch and maps results", async () => {
  const { getSearchPosts } = loadPosts({ baseUrlValue: "https://kaa.al" });
  const calls = [];
  const axios = {
    get: async (url) => {
      calls.push(["GET", url]);
      return { status: 200, headers: {} };
    },
    post: async (url, body, config) => {
      calls.push(["POST", url, body, config?.headers?.Referer]);
      return {
        data: {
          result: [
            {
              title_en: "Naruto",
              slug: "naruto-f3cf",
              poster: { hq: "naruto-hq" },
            },
          ],
        },
      };
    },
  };

  const results = await getSearchPosts({
    searchQuery: "naruto",
    page: 1,
    providerContext: { axios },
  });

  assert.deepEqual(results, [
    {
      title: "Naruto",
      link: "https://kaa.al/naruto-f3cf",
      image: "https://kaa.al/image/poster/naruto-hq.webp",
    },
  ]);
  assert.equal(calls.some((c) => c[0] === "POST" && c[1] === "https://kaa.al/api/fsearch"), true);
});

test("getSearchPosts recovers from stale 301 kaa.lt redirect to kaa.al", async () => {
  const { getSearchPosts } = loadPosts({ baseUrlValue: "https://kaa.lt" });
  const postedUrls = [];
  const axios = {
    get: async (url, config) => {
      if (url === "https://kaa.lt/" && config?.maxRedirects === 0) {
        return { status: 301, headers: { location: "https://kaa.al/" } };
      }
      return { status: 200, headers: {} };
    },
    post: async (url, body) => {
      postedUrls.push(url);
      assert.deepEqual(body, { page: 2, query: "one piece" });
      return {
        data: {
          result: [
            {
              title: "One Piece",
              slug: "one-piece-0923",
              poster: { sm: "one-piece-sm" },
            },
          ],
        },
      };
    },
  };

  const results = await getSearchPosts({
    searchQuery: "one piece",
    page: 2,
    providerContext: { axios },
  });

  assert.deepEqual(postedUrls, ["https://kaa.al/api/fsearch"]);
  assert.equal(results[0].link, "https://kaa.al/one-piece-0923");
  assert.equal(results[0].image, "https://kaa.al/image/poster/one-piece-sm.webp");
});

test("getSearchPosts falls back to default origin if POST hits 404 after transparent redirect", async () => {
  const { getSearchPosts } = loadPosts({ baseUrlValue: "https://kaa.lt" });
  const postedUrls = [];
  const axios = {
    get: async () => ({ status: 200, headers: {} }),
    post: async (url) => {
      postedUrls.push(url);
      if (url.startsWith("https://kaa.lt")) {
        const err = new Error("Not Found");
        err.response = { status: 404 };
        throw err;
      }
      return {
        data: {
          result: [{ title_en: "Bleach", slug: "bleach-1234" }],
        },
      };
    },
  };

  const results = await getSearchPosts({
    searchQuery: "bleach",
    page: 1,
    providerContext: { axios },
  });

  assert.deepEqual(postedUrls, [
    "https://kaa.lt/api/fsearch",
    "https://kaa.al/api/fsearch",
  ]);
  assert.equal(results[0].title, "Bleach");
  assert.equal(results[0].link, "https://kaa.al/bleach-1234");
});

test("getSearchPosts returns empty array for blank query without network calls", async () => {
  const { getSearchPosts } = loadPosts();
  let called = false;
  const axios = {
    get: async () => {
      called = true;
      return { data: {} };
    },
    post: async () => {
      called = true;
      return { data: {} };
    },
  };

  const results = await getSearchPosts({
    searchQuery: "   ",
    providerContext: { axios },
  });

  assert.deepEqual(results, []);
  assert.equal(called, false);
});
