// Run from the repository root after building a trusted local provider.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { createProviderHeader, extractManifestProviders } = require(
  path.resolve("provider-build-metadata.js"),
);

function loadManifestEntries(fileName) {
  if (!fs.existsSync(fileName)) return [];
  const parsed = JSON.parse(fs.readFileSync(fileName, "utf8"));
  return extractManifestProviders(parsed).map((entry) => ({ entry, fileName }));
}

function checkProvider(id) {
  assert(id && /^[A-Za-z0-9_-][A-Za-z0-9_.-]*$/.test(id), "Expected a provider ID");
  const allEntries = [
    ...loadManifestEntries("manifest.json"),
    ...loadManifestEntries("manifest-nsfw.json"),
  ];
  const matches = allEntries.filter(({ entry }) => entry.value === id);
  assert.equal(matches.length, 1, `Expected one manifest entry for ${id}`);
  const { entry, fileName } = matches[0];
  if (fileName === "manifest-nsfw.json") {
    assert.equal(entry.adult, true, `NSFW manifest entry for ${id} must set adult: true`);
  }

  const header = createProviderHeader(entry);
  const known = ["catalog", "search", "stream"];
  const caps = entry.capabilities ?? known;
  assert(Array.isArray(caps) && caps.length && caps.every((c) => known.includes(c)),
    "Expected a nonempty list of known capabilities");

  for (const dir of ["providers", "dist"]) {
    assert(fs.readdirSync(dir).includes(id), `Missing ${dir}/${id} (check casing)`);
  }
  const sources = fs.readdirSync(path.join("providers", id));
  const output = path.resolve("dist", id);
  const bundles = fs.readdirSync(output);
  const modules = new Map();
  for (const name of ["catalog", "posts", "meta", "stream", "episodes", "settings"]) {
    const file = name + ".js";
    assert.equal(bundles.includes(file), sources.includes(name + ".ts"),
      `Source and bundle disagree for ${name}. Run npm run build.`);
    if (!bundles.includes(file)) continue;
    const filename = path.join(output, file);
    const code = fs.readFileSync(filename, "utf8").replace(/\r\n/g, "\n");
    assert(code.startsWith(header), `Wrong provider or version header in ${file}`);
    modules.set(name, require(filename));
  }

  function handler(name, key) {
    assert.equal(typeof modules.get(name)?.[key], "function", `Missing ${name}.js export ${key}`);
  }
  const posts = caps.includes("stream") || modules.has("posts") ? "posts" : "catalog";
  if (caps.includes("catalog")) {
    const catalog = modules.get("catalog")?.catalog;
    assert(typeof catalog === "function" || (Array.isArray(catalog) && catalog.length),
      "Expected catalog.js to export a catalog function or nonempty array");
    handler(posts, "getPosts");
  }
  if (caps.includes("search")) handler(posts, "getSearchPosts");
  if (caps.includes("stream")) {
    assert(modules.has("posts"), "Missing posts.js for streaming provider");
    handler("meta", "getMeta");
    handler("stream", "getStream");
  }
  if (modules.has("episodes")) handler("episodes", "getEpisodes");
  assert.equal(entry.hasSettings === true, modules.has("settings"),
    "Manifest hasSettings must match settings.ts");
  if (modules.has("settings")) handler("settings", "getSettingsSchema");
  console.log(`${id} v${entry.version} (${fileName}) passed bundle checks (${modules.size} modules)`);
}

try {
  checkProvider(process.argv[2]);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
