const fs = require("fs");
const path = require("path");
const { z } = require("zod");
const { providerContext } = require("./provider-test-context");
const { extractManifestProviders } = require("../provider-build-metadata");
const rootDir = path.join(__dirname, "..");

// Zod schemas for response validation
const PostSchema = z.object({
  title: z.string().min(1, "Title cannot be empty"),
  link: z.string().min(1, "Link cannot be empty"),
  image: z.string().min(1, "Image cannot be empty"),
  tag: z.string().optional(),
  rating: z.string().optional(),
  provider: z.string().optional(),
  aspectRatio: z.number().optional(),
});

const StreamSchema = z.object({
  server: z.string().min(1, "Server name cannot be empty"),
  link: z.string().min(1, "Stream link cannot be empty"),
  type: z.string().min(1, "Type cannot be empty"),
  quality: z.string().optional(),
  subtitles: z
    .array(
      z.object({
        title: z.string().optional(),
        language: z.string().optional(),
        type: z.string().optional(),
        uri: z.string().optional(),
      }),
    )
    .optional(),
  headers: z.any().optional(),
  tags: z.array(z.string()).optional(),
  tag: z.string().optional(),
});

const DirectLinkItemSchema = z.object({
  title: z.string().min(1, "Direct link title cannot be empty"),
  link: z.string().min(1, "Direct link cannot be empty"),
  type: z.enum(["movie", "series"]).optional(),
  image: z.string().optional(),
  description: z.string().optional(),
  skip: z.array(z.any()).optional(),
});

const LinkSchema = z.object({
  title: z.string().min(1, "Link title cannot be empty"),
  quality: z.string().optional(),
  episodesLink: z.string().optional(),
  directLinks: z.array(DirectLinkItemSchema).optional(),
});

const InfoSchema = z.object({
  title: z.string().min(1, "Title cannot be empty"),
  image: z.string().optional(),
  synopsis: z.string().optional(),
  imdbId: z.string().optional(),
  tmdbId: z.string().optional(),
  type: z.string().min(1, "Type cannot be empty"),
  tags: z.array(z.string()).optional(),
  cast: z.array(z.string()).optional(),
  rating: z.string().optional(),
  linkList: z.array(LinkSchema),
});

const EpisodeLinkSchema = z.object({
  title: z.string().min(1, "Episode title cannot be empty"),
  link: z.string().min(1, "Episode link cannot be empty"),
  image: z.string().optional(),
  description: z.string().optional(),
  skip: z.array(z.any()).optional(),
});

function validateSchema(schema, data, label) {
  try {
    schema.parse(data);
    return { valid: true };
  } catch (err) {
    if (err instanceof z.ZodError) {
      const issues = err.issues.map((i) => {
        const p = i.path.join(".");
        return `${p ? `[${p}] ` : ""}${i.message}`;
      });
      return { valid: false, error: issues.join(", ") };
    }
    return { valid: false, error: err.message };
  }
}

/**
 * Sleep helper
 */
function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Build a clean search query from a scraped post title (stripping release tags/years).
 */
function deriveSearchQuery(title) {
  const cleaned = String(title || "")
    .replace(/\[[^\]]*\]|\([^)]*\)|\{[^}]*\}/g, " ")
    .replace(/\|.*$/, " ")
    .replace(
      /\b(480p|720p|1080p|2160p|4k|uhd|web[-.\s]?dl|webrip|bluray|hdrip|hdtc|hdts|dvdrip|x264|x265|hevc|avc|aac|ddp?\s?\d(?:\.\d)?|esubs?|msubs?|dual\s+audio|multi\s+audio|season\s*\d+|s\d{1,2}(?:e\d{1,2})?|ep?\s*\d+|hindi|english|tamil|telugu|malayalam|kannada|punjabi|bengali|marathi|gujarati)\b.*/i,
      " ",
    )
    .replace(/[:–—-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!cleaned) return "avengers";
  return cleaned.split(" ").slice(0, 3).join(" ");
}

/**
 * Provider testing utility - Full integration test
 */
class ProviderTester {
  constructor(options = {}) {
    this.timeout = options.timeout || 30000;
    this.signal = new AbortController().signal;
    this.useFirst = options.useFirst || false;
    this.postIndex = options.postIndex;
    this.isDownload = options.isDownload || false;
    this.searchQuery = options.searchQuery;
    this.results = {};
  }

  /**
   * Load provider module
   */
  loadModule(providerName, moduleName) {
    try {
      const modulePath = path.join(
        rootDir,
        "dist",
        providerName,
        `${moduleName}.js`,
      );
      delete require.cache[require.resolve(modulePath)];
      return require(modulePath);
    } catch (error) {
      return null;
    }
  }

  /**
   * Load manifest to get enabled providers
   */
  loadManifest() {
    try {
      const manifestPath = path.join(rootDir, "manifest.json");
      if (!fs.existsSync(manifestPath)) {
        return [];
      }
      return extractManifestProviders(
        JSON.parse(fs.readFileSync(manifestPath, "utf-8")),
      );
    } catch (error) {
      return [];
    }
  }

  /**
   * Get available providers from dist folder (excluding disabled ones)
   */
  getAvailableProviders() {
    const distPath = path.join(rootDir, "dist");
    if (!fs.existsSync(distPath)) {
      console.log("❌ dist folder not found. Run 'npm run build' first.");
      return [];
    }

    const manifest = this.loadManifest();
    const disabledProviders = manifest
      .filter((p) => p.disabled === true)
      .map((p) => p.value);

    return fs
      .readdirSync(distPath, { withFileTypes: true })
      .filter((dirent) => dirent.isDirectory())
      .map((dirent) => dirent.name)
      .filter((name) => {
        if (disabledProviders.includes(name)) {
          return false;
        }
        const caps = manifest.find((p) => p.value === name)?.capabilities;
        const files = caps?.includes("catalog") && !caps.includes("stream")
          ? ["catalog.js"]
          : ["catalog.js", "posts.js", "meta.js", "stream.js"];
        return files.every((file) => fs.existsSync(path.join(distPath, name, file)));
      });
  }

  /**
   * Test a single provider with full flow and show returned output of each function
   */
  async testProvider(providerName) {
    const available = this.getAvailableProviders();
    const resolvedName =
      available.find((p) => p.toLowerCase() === providerName.toLowerCase()) ||
      providerName;

    console.log(`\n${"=".repeat(60)}`);
    console.log(`🧪 Testing Provider: ${resolvedName}`);
    console.log("=".repeat(60));

    const result = {
      provider: resolvedName,
      catalog: { success: false, data: null, error: null },
      posts: { success: false, data: null, error: null },
      search: { success: false, data: null, error: null, skipped: false },
      meta: { success: false, data: null, error: null },
      episodes: { success: false, data: null, error: null, skipped: false },
      stream: { success: false, data: null, error: null, skipped: false },
      summary: { passed: 0, failed: 0, skipped: 0 },
    };

    try {
      // -------------------------------------------------------------
      // Step 1: catalog.ts
      // -------------------------------------------------------------
      console.log("\n📂 [1/5] catalog.ts: catalog & genres");
      console.log("-".repeat(60));

      const catalogModule = this.loadModule(resolvedName, "catalog");
      if (!catalogModule) {
        throw new Error(
          `catalog.js module not found for '${resolvedName}'. Make sure to run 'npm run build' first.`,
        );
      }

      const rawCatalog = catalogModule.catalog;
      const catalog =
        typeof rawCatalog === "function" ? await rawCatalog() : rawCatalog || [];
      const rawGenres = catalogModule.genres;
      const genres =
        typeof rawGenres === "function" ? await rawGenres() : rawGenres || [];

      const catalogOutput = {
        catalog,
        ...(genres && genres.length > 0 ? { genres } : {}),
      };

      console.log("Result (catalog.ts):");
      console.log(JSON.stringify(catalogOutput, null, 2));

      const allFilters = [...catalog, ...genres];
      if (allFilters.length === 0) {
        throw new Error("No catalog items or genres found in catalog.ts");
      }

      result.catalog.success = true;
      result.catalog.data = { count: allFilters.length };
      console.log(
        `\n✅ catalog.ts: ${catalog.length} catalog items${
          genres.length > 0 ? `, ${genres.length} genres` : ""
        }`,
      );

      // -------------------------------------------------------------
      // Step 2: posts.ts (getPosts)
      // -------------------------------------------------------------
      console.log("\n📝 [2/5] posts.ts: getPosts");
      console.log("-".repeat(60));

      const caps = this.loadManifest().find((p) => p.value === resolvedName)?.capabilities;
      const catalogOnly = caps?.includes("catalog") && !caps.includes("stream");
      const postsModule = catalogOnly && !fs.existsSync(path.join(rootDir, "dist", resolvedName, "posts.js"))
        ? catalogModule
        : this.loadModule(resolvedName, "posts");
      if (!postsModule || !postsModule.getPosts) {
        throw new Error("getPosts function not found in posts.ts");
      }

      const filterToUse = allFilters[0].filter;
      const postsParams = {
        filter: filterToUse,
        page: 1,
        providerValue: resolvedName,
      };

      console.log("Parameters:");
      console.log(JSON.stringify(postsParams, null, 2));

      const posts = await postsModule.getPosts({
        ...postsParams,
        signal: this.signal,
        providerContext,
      });

      console.log(
        `\nResult (getPosts - ${Array.isArray(posts) ? posts.length : 0} items):`,
      );
      console.log(JSON.stringify(posts, null, 2));

      if (!Array.isArray(posts) || posts.length === 0) {
        throw new Error("getPosts returned empty or invalid result");
      }

      const postsVal = validateSchema(z.array(PostSchema), posts, "getPosts");
      if (!postsVal.valid) {
        console.log(`\n⚠️  Schema Warning (getPosts): ${postsVal.error}`);
      } else {
        console.log(`\n✅ getPosts: ${posts.length} post(s) returned`);
      }

      result.posts.success = true;
      result.posts.data = { count: posts.length };

      let targetPost;
      if (
        typeof this.postIndex === "number" &&
        this.postIndex >= 0 &&
        this.postIndex < posts.length
      ) {
        targetPost = posts[this.postIndex];
      } else if (this.useFirst) {
        targetPost = posts[0];
      } else {
        const randomIndex = Math.floor(Math.random() * posts.length);
        targetPost = posts[randomIndex];
      }

      // -------------------------------------------------------------
      // Step 3: posts.ts (getSearchPosts)
      // -------------------------------------------------------------
      const supportsSearch = !Array.isArray(caps) || caps.includes("search");
      if (supportsSearch && postsModule.getSearchPosts) {
        console.log("\n🔎 [3/5] posts.ts: getSearchPosts");
        console.log("-".repeat(60));
        const queryToUse =
          this.searchQuery || deriveSearchQuery(targetPost?.title || posts[0]?.title);
        const searchParams = {
          searchQuery: queryToUse,
          page: 1,
          providerValue: resolvedName,
        };
        console.log("Parameters:");
        console.log(JSON.stringify(searchParams, null, 2));

        try {
          await sleep(300);
          const searchPosts = await postsModule.getSearchPosts({
            ...searchParams,
            signal: this.signal,
            providerContext,
          });
          console.log(
            `\nResult (getSearchPosts - ${Array.isArray(searchPosts) ? searchPosts.length : 0} items):`,
          );
          console.log(JSON.stringify(searchPosts, null, 2));

          if (!Array.isArray(searchPosts) || searchPosts.length === 0) {
            throw new Error(
              `getSearchPosts returned empty or invalid result for "${queryToUse}"`,
            );
          }

          const searchVal = validateSchema(
            z.array(PostSchema),
            searchPosts,
            "getSearchPosts",
          );
          if (!searchVal.valid) {
            console.log(`\n⚠️  Schema Warning (getSearchPosts): ${searchVal.error}`);
          } else {
            console.log(
              `\n✅ getSearchPosts: ${searchPosts.length} post(s) returned for "${queryToUse}"`,
            );
          }

          result.search.success = true;
          result.search.data = { count: searchPosts.length, query: queryToUse };
        } catch (searchError) {
          console.log(`\n❌ Search Error: ${searchError.message}`);
          result.search.error = searchError.message;
        }
      } else if (supportsSearch && Array.isArray(caps)) {
        result.search.error =
          "search capability declared, but getSearchPosts function not found";
      } else {
        result.search.skipped = true;
      }

      if (catalogOnly) {
        for (const stage of ["meta", "episodes", "stream"]) result[stage].skipped = true;
        result.summary.passed =
          Number(result.catalog.success) +
          Number(result.posts.success) +
          Number(result.search.success);
        result.summary.failed = Number(Boolean(result.search.error));
        result.summary.skipped = 3 + Number(result.search.skipped);
        return result;
      }

      // -------------------------------------------------------------
      // Step 4: meta.ts (getMeta)
      const postIdx = posts.indexOf(targetPost);
      console.log(
        `\n📋 [4/5] meta.ts: getMeta (post [${postIdx + 1}/${posts.length}]: "${targetPost.title}")`,
      );
      console.log("-".repeat(60));

      const metaModule = this.loadModule(resolvedName, "meta");
      if (!metaModule || !metaModule.getMeta) {
        throw new Error("getMeta function not found in meta.ts");
      }

      const metaParams = { link: targetPost.link };

      console.log("Parameters:");
      console.log(JSON.stringify(metaParams, null, 2));

      await sleep(300);
      const meta = await metaModule.getMeta({
        link: targetPost.link,
        providerContext,
      });

      console.log("\nResult (getMeta):");
      console.log(JSON.stringify(meta, null, 2));

      if (
        !meta ||
        !meta.linkList ||
        !Array.isArray(meta.linkList) ||
        meta.linkList.length === 0
      ) {
        throw new Error("getMeta returned missing or empty linkList");
      }

      const metaVal = validateSchema(InfoSchema, meta, "getMeta");
      if (!metaVal.valid) {
        console.log(`\n⚠️  Schema Warning (getMeta): ${metaVal.error}`);
      } else {
        console.log(
          `\n✅ getMeta: type=${meta.type}, linkList=${meta.linkList.length} entry/entries`,
        );
      }

      result.meta.success = true;
      result.meta.data = {
        type: meta.type,
        linkListCount: meta.linkList.length,
      };

      // -------------------------------------------------------------
      // Check linkList for episodesLink vs directLinks
      // -------------------------------------------------------------
      let episodeLinkTarget = null;
      let directLinkTarget = null;

      const episodeGroups = meta.linkList.filter((g) => g.episodesLink);
      const directGroups = meta.linkList.filter(
        (g) => g.directLinks && g.directLinks.length > 0,
      );

      if (episodeGroups.length > 0) {
        const group = this.useFirst
          ? episodeGroups[0]
          : episodeGroups[Math.floor(Math.random() * episodeGroups.length)];
        episodeLinkTarget = {
          title: group.title,
          url: group.episodesLink,
        };
      } else if (directGroups.length > 0) {
        const group = this.useFirst
          ? directGroups[0]
          : directGroups[Math.floor(Math.random() * directGroups.length)];
        const links = group.directLinks;
        directLinkTarget = this.useFirst
          ? links[0]
          : links[Math.floor(Math.random() * links.length)];
      }

      let streamLink = null;
      let streamType = meta.type || "movie";

      // -------------------------------------------------------------
      // Step 4: episodes.ts (getEpisodes - if episodesLink present)
      // -------------------------------------------------------------
      if (episodeLinkTarget) {
        console.log("\n📺 [5/6] episodes.ts: getEpisodes");
        console.log("-".repeat(60));

        const episodesModule = this.loadModule(resolvedName, "episodes");
        if (!episodesModule || !episodesModule.getEpisodes) {
          throw new Error(
            "episodesLink present in meta.linkList, but getEpisodes function not found in episodes.ts",
          );
        }

        const episodesParams = { url: episodeLinkTarget.url };
        console.log("Parameters:");
        console.log(JSON.stringify(episodesParams, null, 2));

        await sleep(300);
        const episodes = await episodesModule.getEpisodes({
          url: episodeLinkTarget.url,
          providerContext,
        });

        console.log(
          `\nResult (getEpisodes - ${
            Array.isArray(episodes) ? episodes.length : 0
          } items):`,
        );
        console.log(JSON.stringify(episodes, null, 2));

        if (!Array.isArray(episodes) || episodes.length === 0) {
          throw new Error("getEpisodes returned empty or invalid array");
        }

        const epVal = validateSchema(
          z.array(EpisodeLinkSchema),
          episodes,
          "getEpisodes",
        );
        if (!epVal.valid) {
          console.log(`\n⚠️  Schema Warning (getEpisodes): ${epVal.error}`);
        } else {
          console.log(`\n✅ getEpisodes: ${episodes.length} episode(s) returned`);
        }

        result.episodes.success = true;
        result.episodes.data = { count: episodes.length };

        const epToUse = this.useFirst
          ? episodes[0]
          : episodes[Math.floor(Math.random() * episodes.length)];
        streamLink = epToUse.link;
        streamType = "series";
      } else {
        result.episodes.skipped = true;
        if (directLinkTarget) {
          streamLink = directLinkTarget.link;
          streamType = directLinkTarget.type || meta.type || "movie";
        }
      }

      // -------------------------------------------------------------
      // Step 5: stream.ts (getStream)
      // -------------------------------------------------------------
      const streamStepNum = episodeLinkTarget ? "6/6" : "5/5";
      console.log(`\n🎬 [${streamStepNum}] stream.ts: getStream`);
      console.log("-".repeat(60));

      if (!streamLink) {
        throw new Error(
          "No media link found to test getStream (meta.linkList has neither episodesLink nor directLinks)",
        );
      }

      const streamModule = this.loadModule(resolvedName, "stream");
      if (!streamModule || !streamModule.getStream) {
        throw new Error("getStream function not found in stream.ts");
      }

      const streamParams = {
        link: streamLink,
        type: streamType,
      };

      console.log("Parameters:");
      console.log(JSON.stringify(streamParams, null, 2));

      await sleep(300);
      const streams = await streamModule.getStream({
        link: streamLink,
        type: streamType,
        signal: this.signal,
        providerContext,
        isDownload: this.isDownload,
      });

      console.log(
        `\nResult (getStream - ${Array.isArray(streams) ? streams.length : 0} items):`,
      );
      console.log(JSON.stringify(streams, null, 2));

      if (!Array.isArray(streams) || streams.length === 0) {
        throw new Error("getStream returned empty or invalid array");
      }

      const streamVal = validateSchema(
        z.array(StreamSchema),
        streams,
        "getStream",
      );
      if (!streamVal.valid) {
        console.log(`\n⚠️  Schema Warning (getStream): ${streamVal.error}`);
      } else {
        console.log(`\n✅ getStream: ${streams.length} stream(s) returned`);
      }

      result.stream.success = true;
      result.stream.data = { count: streams.length };
    } catch (error) {
      console.log(`\n❌ Error: ${error.message}`);
      if (!result.catalog.success) {
        result.catalog.error = error.message;
      } else if (!result.posts.success) {
        result.posts.error = error.message;
      } else if (!result.meta.success) {
        result.meta.error = error.message;
      } else if (!result.episodes.success && !result.episodes.skipped) {
        result.episodes.error = error.message;
      } else if (!result.stream.success) {
        result.stream.error = error.message;
      }
    }

    // Summary calculation
    const steps = ["catalog", "posts", "search", "meta", "episodes", "stream"];
    for (const step of steps) {
      if (result[step].success) {
        result.summary.passed++;
      } else if (result[step].skipped) {
        result.summary.skipped++;
      } else if (result[step].error) {
        result.summary.failed++;
      }
    }

    const isPassed = result.summary.failed === 0;

    console.log(`\n${"─".repeat(60)}`);
    console.log(`📊 Provider Summary: ${resolvedName}`);
    console.log("─".repeat(60));
    console.log(
      `   catalog:        ${
        result.catalog.success
          ? `✅ (${result.catalog.data.count} items)`
          : `❌ ${result.catalog.error}`
      }`,
    );
    console.log(
      `   getPosts:       ${
        result.posts.success
          ? `✅ (${result.posts.data.count} posts)`
          : `❌ ${result.posts.error}`
      }`,
    );
    if (result.search.success) {
      console.log(
        `   getSearchPosts: ✅ (${result.search.data.count} posts for "${result.search.data.query}")`,
      );
    } else if (result.search.skipped) {
      console.log(`   getSearchPosts: ⚪ (not supported)`);
    } else if (result.search.error) {
      console.log(`   getSearchPosts: ❌ ${result.search.error}`);
    }
    console.log(
      `   getMeta:        ${
        result.meta.success
          ? `✅ (type: ${result.meta.data.type}, ${result.meta.data.linkListCount} linkList entries)`
          : `❌ ${result.meta.error}`
      }`,
    );
    if (result.episodes.success) {
      console.log(`   getEpisodes:    ✅ (${result.episodes.data.count} episodes)`);
    } else if (result.episodes.skipped) {
      console.log(`   getEpisodes:    ⚪ (not applicable - direct links used)`);
    } else if (result.episodes.error) {
      console.log(`   getEpisodes:    ❌ ${result.episodes.error}`);
    }
    console.log(
      `   getStream:      ${
        result.stream.success
          ? `✅ (${result.stream.data.count} stream(s))`
          : `❌ ${result.stream.error}`
      }`,
    );
    console.log(
      `\n   ${isPassed ? "✅" : "❌"} Overall: ${isPassed ? "PASSED" : "FAILED"}`,
    );
    console.log("─".repeat(60));

    return result;
  }

  /**
   * Test all providers
   */
  async testAllProviders() {
    console.log("🚀 Starting comprehensive provider tests...\n");

    if (!providerContext) {
      console.log("❌ Provider context not loaded. Run 'npm run build' first.");
      return null;
    }

    const providers = this.getAvailableProviders();
    if (providers.length === 0) {
      console.log("❌ No providers found.");
      return null;
    }

    console.log(`📦 Found ${providers.length} providers to test:`);
    providers.forEach((p) => console.log(`   • ${p}`));

    const results = {};
    let passed = 0;
    let failed = 0;

    for (const provider of providers) {
      try {
        results[provider] = await this.testProvider(provider);
        if (results[provider].summary.failed === 0) {
          passed++;
        } else {
          failed++;
        }
      } catch (error) {
        console.log(
          `\n❌ Critical error testing ${provider}: ${error.message}`,
        );
        failed++;
        results[provider] = { error: error.message };
      }

      await sleep(500);
    }

    // Final summary
    console.log(`\n${"═".repeat(60)}`);
    console.log("📊 FINAL TEST SUMMARY");
    console.log("═".repeat(60));
    console.log(`   Total Providers: ${providers.length}`);
    console.log(`   ✅ Passed: ${passed}`);
    console.log(`   ❌ Failed: ${failed}`);

    if (failed > 0) {
      console.log(`\n${"─".repeat(60)}`);
      console.log("❌ FAILED PROVIDERS:");
      console.log("─".repeat(60));
      for (const [name, result] of Object.entries(results)) {
        if (result.error) {
          console.log(`\n   ❌ ${name}: ${result.error}`);
        } else if (result.summary?.failed > 0) {
          console.log(`\n   ❌ ${name}`);
          const steps = ["catalog", "posts", "search", "meta", "episodes", "stream"];
          for (const step of steps) {
            if (result[step]?.error && !result[step]?.skipped) {
              console.log(`      • ${step}: ${result[step].error}`);
            }
          }
        }
      }
    }

    if (passed > 0) {
      console.log(`\n${"─".repeat(60)}`);
      console.log("✅ PASSED PROVIDERS:");
      console.log("─".repeat(60));
      const passedProviders = Object.entries(results)
        .filter(([_, result]) => result.summary?.failed === 0 && !result.error)
        .map(([name]) => name);
      console.log(`   ${passedProviders.join(", ")}`);
    }

    console.log(`\n${"═".repeat(60)}`);
    return results;
  }
}

/**
 * CLI interface
 */
async function main() {
  const args = process.argv.slice(2);
  const providerName = args.find((a) => !a.startsWith("-"));
  const useFirst = args.includes("--first");
  const isDownload = args.includes("--download") || args.includes("-d");
  const postIndexArg = args.find((a) => a.startsWith("--index="));
  const postIndex = postIndexArg
    ? parseInt(postIndexArg.split("=")[1], 10)
    : undefined;
  const searchArg = args.find((a) => a.startsWith("--search="));
  const searchQuery = searchArg ? searchArg.slice("--search=".length) : undefined;

  const tester = new ProviderTester({
    useFirst,
    postIndex,
    isDownload,
    searchQuery,
  });

  if (args.includes("--help") || args.includes("-h")) {
    console.log(`
🎯 Vega Providers Integration Tester
=====================================

Usage: npm test -- [provider] [options]

Arguments:
  provider          Name of specific provider to test (optional)
                    If not provided, tests all providers

Options:
  --first           Always test the first post/link (deterministic)
  --download, -d    Test stream in download mode (isDownload = true)
  --index=N         Test a specific 0-based post index from results
  --search=QUERY    Override the search query used for getSearchPosts
  --help, -h        Show this help message

Default behavior:
  Picks a random post and link/episode to ensure diverse content testing.

Examples:
  npm test                                  # Test all providers
  npm test -- youtube                       # Test youtube provider
  npm test -- youtube --download            # Test youtube in download mode (triggers Cobalt MP4)
  npm test -- hdhub4u --first               # Always test first post (e.g. pinned/latest)
  npm test -- hdhub4u --index=2             # Test 3rd post
  npm test -- animesalt --search=frieren    # Test animesalt with a custom search query
  npm test -- kickAssAnime                  # Test kickAssAnime
    `);
    return;
  }

  if (providerName) {
    await tester.testProvider(providerName);
  } else {
    await tester.testAllProviders();
  }
}

if (require.main === module) {
  main().catch(console.error);
}

module.exports = ProviderTester;
