const assert = require("node:assert/strict");
const { test } = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const { buildSync } = require("esbuild");
const cheerio = require("cheerio");

function loadTs(relPath, extraGlobals = {}) {
  const code = buildSync({
    entryPoints: [path.join(__dirname, "..", relPath)],
    bundle: true,
    platform: "browser",
    format: "cjs",
    write: false,
  }).outputFiles[0].text;
  const module = { exports: {} };
  new Function(
    "module",
    "exports",
    "require",
    "URL",
    "URLSearchParams",
    "fetch",
    code,
  )(
    module,
    module.exports,
    () => {
      throw new Error("Unexpected require");
    },
    URL,
    URLSearchParams,
    extraGlobals.fetch || global.fetch,
  );
  return module.exports;
}

test("tracking helpers extract confident season/episode and reject ambiguous labels", () => {
  const {
    extractConfidentSeason,
    extractConfidentEpisode,
    annotateLinkList,
  } = loadTs("providers/tracking.ts");

  assert.equal(extractConfidentSeason("Season 2 • 1080p • WEB-DL"), 2);
  assert.equal(extractConfidentSeason("Attack on Titan 3rd Season"), 3);
  assert.equal(extractConfidentSeason("S01 | 1080p | 5.2 GB"), 1);
  assert.equal(extractConfidentSeason("Season 1-2 • 1080p"), undefined);
  assert.equal(extractConfidentSeason("S01-S03 Complete"), undefined);
  assert.equal(extractConfidentSeason("Season 1 & 2"), undefined);
  assert.equal(extractConfidentSeason("Attack on Titan"), undefined);

  assert.deepEqual(extractConfidentEpisode("Episode 5", 2), {
    seasonNumber: 2,
    episodeNumber: 5,
  });
  assert.deepEqual(extractConfidentEpisode("S02E09 - Battle"), {
    seasonNumber: 2,
    episodeNumber: 9,
  });
  assert.deepEqual(extractConfidentEpisode("2x04"), {
    seasonNumber: 2,
    episodeNumber: 4,
  });
  assert.deepEqual(extractConfidentEpisode("05. Episode Name", 1), {
    seasonNumber: 1,
    episodeNumber: 5,
  });

  // Reject fractional, multi-episode, packs, conflicting seasons, years, resolutions
  assert.deepEqual(extractConfidentEpisode("Episode 12.5 - Recap", 1), {});
  assert.deepEqual(extractConfidentEpisode("Episode 1-2", 1), {});
  assert.deepEqual(extractConfidentEpisode("S01E01-E02", 1), {});
  assert.deepEqual(extractConfidentEpisode("Complete Series Pack", 1), {});
  assert.deepEqual(extractConfidentEpisode("S02E05", 1), {});
  assert.deepEqual(extractConfidentEpisode("Movie (2024) [1080p]"), {});
  assert.deepEqual(extractConfidentEpisode("1080. Movie"), {});

  const annotated = annotateLinkList([
    {
      title: "Season 2 • 1080p",
      directLinks: [
        { title: "Episode 1", link: "https://ex/1" },
        { title: "Episode 2-3", link: "https://ex/2" },
      ],
    },
    {
      title: "Season 1-2 • 1080p",
      episodesLink: "https://ex/all",
    },
  ]);

  assert.equal(annotated[0].seasonNumber, 2);
  assert.equal(annotated[0].directLinks[0].seasonNumber, 2);
  assert.equal(annotated[0].directLinks[0].episodeNumber, 1);
  assert.equal(annotated[0].directLinks[1].episodeNumber, undefined);
  assert.equal(annotated[1].seasonNumber, undefined);
});

test("torrentio meta sets seasonNumber, episodeNumber, and isAnime", async () => {
  const { getMeta } = loadTs("providers/torrentio/meta.ts");
  const info = await getMeta({
    link: "series::tt0944947",
    providerContext: {
      kvStore: { get: async () => false },
      axios: {
        get: async (url) => {
          if (url.includes("/meta/series/tt0944947.json")) {
            return {
              data: {
                meta: {
                  imdb_id: "tt0944947",
                  moviedb_id: 1399,
                  name: "Attack on Titan",
                  type: "series",
                  genres: ["Anime", "Action"],
                  videos: [
                    { season: 1, episode: 1, name: "Pilot", released: "2013-04-07T00:00:00.000Z" },
                    { season: 2, episode: 3, name: "Southwest", released: "2017-04-15T00:00:00.000Z" },
                  ],
                },
              },
            };
          }
          throw new Error("Unexpected URL: " + url);
        },
      },
    },
  });

  assert.equal(info.isAnime, true);
  assert.equal(info.tmdbId, "1399");
  assert.equal(info.linkList[0].seasonNumber, 1);
  assert.equal(info.linkList[0].directLinks[0].seasonNumber, 1);
  assert.equal(info.linkList[0].directLinks[0].episodeNumber, 1);
  assert.equal(info.linkList[1].seasonNumber, 2);
  assert.equal(info.linkList[1].directLinks[0].seasonNumber, 2);
  assert.equal(info.linkList[1].directLinks[0].episodeNumber, 3);
});

test("1flex meta and episodes set tmdbId, isAnime, seasonNumber, and episodeNumber", async () => {
  const { getMeta } = loadTs("providers/1flex/meta.ts");
  const { getEpisodes } = loadTs("providers/1flex/episodes.ts");

  const axios = {
    get: async (url) => {
      if (url.includes("/tv/1429?")) {
        return {
          data: {
            name: "Attack on Titan",
            overview: "Titans",
            genres: [{ id: 16, name: "Animation" }],
            origin_country: ["JP"],
            original_language: "ja",
            external_ids: { imdb_id: "tt2560140" },
            seasons: [
              { season_number: 0, name: "Specials" },
              { season_number: 2, name: "Season 2" },
            ],
          },
        };
      }
      if (url.includes("/tv/1429/season/2")) {
        return {
          data: {
            episodes: [{ id: 101, episode_number: 4, name: "Soldier" }],
          },
        };
      }
      throw new Error("Unexpected URL: " + url);
    },
  };

  const info = await getMeta({
    link: JSON.stringify({ id: "1429", type: "tv" }),
    providerContext: { axios, commonHeaders: {} },
  });
  assert.equal(info.isAnime, true);
  assert.equal(info.tmdbId, "1429");
  assert.equal(info.imdbId, "tt2560140");
  assert.equal(info.linkList.length, 1);
  assert.equal(info.linkList[0].seasonNumber, 2);

  const eps = await getEpisodes({
    url: info.linkList[0].episodesLink,
    providerContext: { axios, commonHeaders: {} },
  });
  assert.equal(eps[0].seasonNumber, 2);
  assert.equal(eps[0].episodeNumber, 4);
});

test("aniDream only sets seasonNumber when confident via regex and skips fractional episodes", async () => {
  const { encodeSeroval } = loadTs("providers/aniDream/seroval.ts");
  const { getMeta } = loadTs("providers/aniDream/meta.ts");

  const encode = (result) => JSON.parse(encodeSeroval({ result }));
  const makeCtx = (titleObj) => ({
    commonHeaders: {},
    cheerio,
    axios: {
      get: async (url) => {
        if (url.includes("505b30ac")) {
          return {
            data: encode({
              id: 100,
              tmdb_id: 1429,
              format: "TV",
              title: titleObj,
            }),
          };
        }
        if (url.includes("33c4f1e3")) {
          return {
            data: encode([
              { number: 1, title: { english: "Start" }, has_dub: true },
              { number: 12.5, title: { english: "Recap" }, has_dub: false },
            ]),
          };
        }
        if (url.includes("93a33c99")) return { data: encode(null) };
        throw new Error("Unexpected URL: " + url);
      },
    },
  });

  const ambiguous = await getMeta({
    link: "https://anidream.to/anime/100",
    provider: "aniDream",
    providerContext: makeCtx({ english: "Attack on Titan", romaji: "Shingeki no Kyojin" }),
  });
  assert.equal(ambiguous.isAnime, true);
  assert.equal(ambiguous.linkList[0].seasonNumber, undefined);
  assert.equal(ambiguous.linkList[0].directLinks[0].seasonNumber, undefined);
  assert.equal(ambiguous.linkList[0].directLinks[0].episodeNumber, 1);
  assert.equal(ambiguous.linkList[0].directLinks[1].episodeNumber, undefined);

  const explicit = await getMeta({
    link: "https://anidream.to/anime/100",
    provider: "aniDream",
    providerContext: makeCtx({ english: "Attack on Titan Season 2", romaji: "Shingeki no Kyojin 2nd Season" }),
  });
  assert.equal(explicit.linkList[0].seasonNumber, 2);
  assert.equal(explicit.linkList[0].directLinks[0].seasonNumber, 2);
  assert.equal(explicit.linkList[0].directLinks[0].episodeNumber, 1);
});

test("vega episodes attach confident season/episode numbers and skip multi-episode labels", async () => {
  const { getEpisodes } = loadTs("providers/vega/episodes.ts");
  const episodes = await getEpisodes({
    url: "https://nexdrive.example/post/1#cinemetaMeta=%7B%22imdbId%22%3A%22tt0944947%22%2C%22season%22%3A2%7D",
    providerContext: {
      cheerio,
      commonHeaders: {},
      kvStore: { get: async () => false },
      axios: {
        get: async (url) => {
          if (url === "https://nexdrive.example/post/1") {
            return {
              data: `
                <div class="entry-content">
                  <h3>Episode 1</h3>
                  <p><a href="https://hubcloud.example/1">V-Cloud</a></p>
                  <h3>Episode 2-3</h3>
                  <p><a href="https://hubcloud.example/2">V-Cloud</a></p>
                </div>
              `,
            };
          }
          if (url.includes("v3-cinemeta.strem.io")) {
            return { data: { meta: null } };
          }
          throw new Error("Unexpected URL: " + url);
        },
      },
    },
  });

  assert.equal(episodes.length, 2);
  assert.equal(episodes[0].seasonNumber, 2);
  assert.equal(episodes[0].episodeNumber, 1);
  assert.equal(episodes[1].seasonNumber, 2);
  assert.equal(episodes[1].episodeNumber, undefined);
});
