const esbuild = require("esbuild");
const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const PROVIDERS_DIR = path.join(ROOT, "providers");
const COMPAT_DIR = path.join(ROOT, "compatibility", "nuvio");
const OVERRIDES_DIR = path.join(COMPAT_DIR, "overrides");
const OUT_DIR = path.join(ROOT, "dist-nuvio");
const OUT_PROVIDERS_DIR = path.join(OUT_DIR, "providers");

const SKIP_MINIFY = process.env.SKIP_MINIFY === "true";

function loadJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function inferLanguages(vegaMeta) {
  const type = String(vegaMeta.type || "").toLowerCase();
  if (type === "india") return ["hi", "en"];
  if (type === "anime") return ["ja", "en"];
  if (type === "korean" || type === "kdrama") return ["ko", "en"];
  return ["en"];
}

function detectExportedName(filePath, candidates) {
  if (!fs.existsSync(filePath)) return null;
  const content = fs.readFileSync(filePath, "utf8");
  for (const name of candidates) {
    const patterns = [
      new RegExp(`export\\s+(?:async\\s+)?(?:function|const|let|var)\\s+${name}\\b`),
      new RegExp(`export\\s*\\{[^}]*\\b${name}\\b`),
    ];
    if (patterns.some((re) => re.test(content))) return name;
  }
  return null;
}

function buildEntrySource(entry) {
  const vegaDir = path.join(PROVIDERS_DIR, entry.id);
  const episodesFile = path.join(vegaDir, "episodes.ts");
  const episodeExport = detectExportedName(episodesFile, ["getEpisodes", "getEpisodeLinks"]);
  const overrideFile = path.join(OVERRIDES_DIR, `${entry.id}.ts`);
  const hasOverride = fs.existsSync(overrideFile);

  const postsImport = path.join(vegaDir, "posts.ts").replace(/\\/g, "/");
  const metaImport = path.join(vegaDir, "meta.ts").replace(/\\/g, "/");
  const streamImport = path.join(vegaDir, "stream.ts").replace(/\\/g, "/");
  const episodesImport = episodeExport ? episodesFile.replace(/\\/g, "/") : null;
  const overrideImport = hasOverride ? overrideFile.replace(/\\/g, "/") : null;
  const adapterImport = path.join(COMPAT_DIR, "adapter.ts").replace(/\\/g, "/");
  const bufferImport = path.join(COMPAT_DIR, "bufferShim.ts").replace(/\\/g, "/");
  const urlsImport = path.join(ROOT, "urls.json").replace(/\\/g, "/");

  return `
import { installBufferShim } from ${JSON.stringify(bufferImport)};
installBufferShim();

import { getSearchPosts } from ${JSON.stringify(postsImport)};
import { getMeta } from ${JSON.stringify(metaImport)};
import { getStream } from ${JSON.stringify(streamImport)};
${episodesImport ? `import { ${episodeExport} as _getEpisodes } from ${JSON.stringify(episodesImport)};` : "const _getEpisodes: any = undefined;"}
import { createNuvioProvider } from ${JSON.stringify(adapterImport)};
import bundledUrls from ${JSON.stringify(urlsImport)};
${overrideImport ? `import options from ${JSON.stringify(overrideImport)};` : "const options = undefined;"}

const getStreams = createNuvioProvider({
  id: ${JSON.stringify(entry.id)},
  name: ${JSON.stringify(entry.name)},
  vega: {
    getSearchPosts,
    getMeta,
    getEpisodeLinks: _getEpisodes,
    getStream,
  },
  options,
  bundledUrls,
});

export { getStreams };
`;
}

function discoverEntries(vegaManifest, config) {
  const skipMap = config.skip || {};
  const overrides = config.overrides || {};
  const entries = [];
  const skipped = [];

  for (const item of vegaManifest) {
    if (item.disabled) continue;
    const id = item.value;
    if (skipMap[id]) {
      skipped.push({ id, reason: skipMap[id] });
      continue;
    }

    const vegaDir = path.join(PROVIDERS_DIR, id);
    const hasRequired = ["posts.ts", "meta.ts", "stream.ts"].every((f) =>
      fs.existsSync(path.join(vegaDir, f)),
    );
    if (!hasRequired) {
      skipped.push({ id, reason: "missing posts.ts, meta.ts, or stream.ts" });
      continue;
    }

    const custom = overrides[id] || {};
    entries.push({
      id,
      name: custom.name || item.display_name || id,
      description:
        custom.description || `${item.display_name || id} (auto-adapted from Vega)`,
      version: item.version || "1.0.0",
      supportedTypes: custom.supportedTypes || ["movie", "tv"],
      formats: custom.formats || ["m3u8", "mp4", "mkv"],
      contentLanguage: custom.contentLanguage || inferLanguages(item),
      logo: item.icon || undefined,
    });
  }

  entries.sort((a, b) => a.id.localeCompare(b.id));
  return { entries, skipped };
}

function findLeftoverRequires(code) {
  const matches = [...code.matchAll(/\brequire\s*\(\s*['"]([^'"]+)['"]/g)].map((m) => m[1]);
  return [...new Set(matches)];
}

async function buildProvider(entry) {
  const contents = buildEntrySource(entry);

  const result = await esbuild.build({
    stdin: {
      contents,
      resolveDir: ROOT,
      sourcefile: `nuvio-entry-${entry.id}.ts`,
      loader: "ts",
    },
    bundle: true,
    platform: "browser",
    format: "cjs",
    target: "es2015",
    write: false,
    minify: !SKIP_MINIFY,
    keepNames: true,
    treeShaking: true,
    define: {
      "process.env.NODE_ENV": '"production"',
    },
    logLevel: "warning",
  });

  let code = result.outputFiles[0].text;
  code = code.replace(/require\(['"]node:[^'"]+['"]\)/g, "{}");
  code = `// @vega-nuvio-adapter ${entry.id} v${entry.version}\n${code}`;

  const leftover = findLeftoverRequires(code);
  if (leftover.length > 0) {
    throw new Error(`Leftover require() in ${entry.id}: ${leftover.join(", ")}`);
  }

  const outFile = path.join(OUT_PROVIDERS_DIR, `${entry.id}.js`);
  fs.writeFileSync(outFile, code, "utf8");

  return {
    manifestEntry: {
      id: entry.id,
      name: entry.name,
      description: entry.description,
      version: entry.version,
      author: "Zenda-Cross",
      supportedTypes: entry.supportedTypes,
      filename: `providers/${entry.id}.js`,
      enabled: true,
      formats: entry.formats,
      contentLanguage: entry.contentLanguage,
      ...(entry.logo ? { logo: entry.logo } : {}),
    },
    sizeKb: Number((code.length / 1024).toFixed(1)),
  };
}

async function main() {
  const start = Date.now();
  const config = loadJson(path.join(COMPAT_DIR, "config.json"));
  const vegaManifest = loadJson(path.join(ROOT, "manifest.json"));
  const { entries, skipped } = discoverEntries(vegaManifest, config);

  if (fs.existsSync(OUT_DIR)) {
    fs.rmSync(OUT_DIR, { recursive: true, force: true });
  }
  fs.mkdirSync(OUT_PROVIDERS_DIR, { recursive: true });

  const scrapers = [];
  const failed = [];

  for (const entry of entries) {
    try {
      const { manifestEntry, sizeKb } = await buildProvider(entry);
      scrapers.push(manifestEntry);
      console.log(`Built ${manifestEntry.filename} v${manifestEntry.version} (${sizeKb} KB)`);
    } catch (err) {
      failed.push({ id: entry.id, error: err.message });
      console.error(`Failed ${entry.id}: ${err.message}`);
    }
  }

  const manifest = {
    id: config.manifestId || "vega-nuvio-compat",
    name: config.manifestName || "Vega Providers (Nuvio Adapter)",
    version: config.manifestVersion || "1.0.0",
    scrapers,
  };

  fs.writeFileSync(
    path.join(OUT_DIR, "manifest.json"),
    JSON.stringify(manifest, null, 2) + "\n",
    "utf8",
  );

  console.log(
    `\nDone: ${scrapers.length} built, ${skipped.length} skipped, ${failed.length} failed in ${((Date.now() - start) / 1000).toFixed(2)}s`,
  );
  if (skipped.length > 0) {
    console.log("Skipped:", skipped.map((s) => `${s.id} (${s.reason})`).join(", "));
  }
  if (failed.length > 0) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error("Nuvio build failed:", err);
  process.exit(1);
});
