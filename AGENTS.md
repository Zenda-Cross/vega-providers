# Vega App Provider - AI Agent Instructions

You are an AI coding assistant helping a developer build a "Provider" (extension) for the Vega App.
A Provider is a scraping module that extracts catalog, metadata, streaming, and episode information from a specific movie/TV show streaming website.

For a new provider or a port, use the [Create a Vega Provider skill](.agents/skills/create-vega-provider/SKILL.md) (`$create-vega-provider`) for the workflow and bundle checks.

Follow these strict rules and conventions when creating or modifying a provider:

## 1. Directory Structure
Each provider MUST be placed in its own folder under `providers/` (e.g., `providers/myProvider/`).
A complete regular provider consists of up to 6 files:
- `catalog.ts` (Required when capability includes `catalog`)
- `meta.ts` (Required when capability includes `stream`)
- `posts.ts` (Required when capability includes `stream`; optional for catalog-only extensions if `getPosts` is exported from `catalog.ts`)
- `stream.ts` (Required when capability includes `stream`)
- `episodes.ts` (Optional - only needed if episodes must be fetched dynamically)
- `settings.ts` (Optional - exports `getSettingsSchema` to provide a settings UI in Provider Manager)

Manifest entries may set optional `capabilities` (`"catalog"`, `"stream"`, `"search"`). Omitting `capabilities` preserves regular provider behavior (`["catalog", "stream", "search"]`). Catalog-only extensions use `"capabilities": ["catalog"]` and appear only in Extensions and Feed. See [Provider capabilities & catalog extensions](docs/provider-capabilities.md).

## 2. API Signatures & Types
ALWAYS import types from `../types`. Do NOT define your own types for the core returns.

### `catalog.ts`
Export two arrays: `catalog` and optionally `genres`.
Each catalog item can optionally declare `hero`, `filters`, and `customFilters` (see [docs/provider-capabilities.md](docs/provider-capabilities.md)).
Single-file catalog-only extensions may also export `getPosts`, optional `getDetails`, and optional `getSearchPosts` directly from `catalog.ts`.
```ts
export const catalog = [
  { title: "Popular Movies", filter: "/category/popular-movies" },
];
```

### `posts.ts`
Export `getPosts` and `getSearchPosts`.
Posts can include an optional direct video or GIF preview (see [Hold to preview](docs/hold-to-preview.md)) and optional metadata/IDs (`id`, `type`, `year`, `rating`, `background`, `logo`, `description`, `genres`, `isAnime`, `ids`) for Feed hero enrichment and import matching.
```ts
import { Post, ProviderContext } from "../types";

export const getPosts = async function ({ filter, page, filters, providerValue, signal, providerContext }): Promise<Post[]> {
  const { axios, cheerio } = providerContext;
  // Use `filter`, `page`, and optional `filters` (including `filters.custom`) to scrape a list of posts
  // Return array of `{ title, link, image }` (plus optional metadata/IDs)
}

export const getSearchPosts = async function ({ searchQuery, page, providerValue, signal, providerContext }): Promise<Post[]> {
  // Use `searchQuery` and `page` to scrape search results
}
```

### `meta.ts`
Export `getMeta`.
```ts
import { Info, ProviderContext } from "../types";

export const getMeta = async function ({ link, providerContext }): Promise<Info> {
  const { axios, cheerio } = providerContext;
  // Scrape the movie/show page
  // `type` must be "movie" or "series"
  // `imdbId` should be extracted if possible (for Cinemeta enrichment)
  // `linkList` defines the available media (see LinkList rules below).
  return { title, synopsis, image, imdbId, type, linkList };
}
```

### `stream.ts`
Export `getStream`.
```ts
import { Stream, ProviderContext } from "../types";

export const getStream = async function ({ link, type, signal, providerContext, isDownload }): Promise<Stream[]> {
  const { axios, cheerio, commonHeaders } = providerContext;
  // Scrape and resolve the final video files (e.g., .m3u8, .mp4)
  // - If isDownload is true: sort download-optimized / download-only servers first
  // - If isDownload is false/undefined: sort streaming-optimized servers first
  // - Return all applicable servers; omit DRM streams when isDownload is true
  // Return array of `{ server, link, type, quality }`
}
```

### DRM streams (`stream.ts`)
- Import `Stream` / `StreamDrm` from `../types`; return optional JSON-serializable `drm` on each stream.
- Read [docs/provider-drm.md](docs/provider-drm.md) for ClearKey and license-server examples and platform limits.
- Inline ClearKey uses `type: "clearkey"` and `clearKeys: { [hexKeyId]: hexKey }`; IDs and keys are 32-character hexadecimal strings. Multiple keys are supported.
- License-based DRM uses `type` and an HTTP(S) `licenseServer`. Keep `drm.headers` (license requests) separate from stream `headers` (media requests).
- Use either `clearKeys` or `licenseServer`. Do not return license callback functions or import native DRM libraries into providers.
- DRM is playback-only: when `isDownload` is true, omit DRM streams; return an empty array if no downloadable sources remain. The app also filters DRM streams from downloads.
- Refresh expiring URLs/cookies during `getStream`; never log DRM keys or license tokens.
- Requires a DRM-capable Vega mobile build. Inline ClearKey DASH targets Android / Android TV; do not assume support in older apps, iOS, casting, or offline downloads.

### Download options (`stream.ts`)
- Import `DownloadOption`, `DownloadTrack`, and `DownloadByteRange` from `../types` and return optional `downloadOptions` alongside `link` and `type` (which remain the playback source and legacy fallback for older app versions).
- Read [docs/download-options.md](docs/download-options.md) for HLS (`link`, `variantLink`, `audioLink`) and clear DASH/CMAF (`tracks`, optional `initRange`/`range`) examples.
- Keep each option's `id` stable across signed URL refreshes. Omit `downloadOptions` to keep automatic selection; returning a single option skips the picker automatically.

### `episodes.ts` (Optional)
Export `getEpisodes`.
```ts
import { EpisodeLink, ProviderContext } from "../types";

export const getEpisodes = async function ({ url, providerContext }): Promise<EpisodeLink[]> {
  // Used for fetching episode lists dynamically for a selected season
  // Return array of `{ title, link }`
}
```

## 3. LinkList Rules (`meta.ts`)
The `linkList` array in `meta.ts` tells the Vega app what media is available.
- For **Movies**: 
  ```ts
  linkList: [
    { title: "Movie", quality: "1080p", directLinks: [{ title: "Movie", link: streamLink, type: "movie" }] }
  ]
  ```
- For **Series (Static)**: If you can scrape all episodes on the main page, populate `directLinks`.
  ```ts
  linkList: [
    { 
      title: "Season 1", 
      directLinks: [
        { title: "Episode 1", link: ep1Link, type: "series" },
        { title: "Episode 2", link: ep2Link, type: "series" }
      ] 
    }
  ]
  ```
- For **Series (Dynamic)**: If each season requires an extra HTTP request, OMIT `directLinks` entirely and provide an `episodesLink`. The Vega app will call `episodes.ts` using the `episodesLink` to load the episodes.
  ```ts
  linkList: [
    { title: "Season 1", episodesLink: season1Link },
    { title: "Season 2", episodesLink: season2Link }
  ]
  ```

## 4. How a Provider Works (The Sandbox environment)
Providers in the Vega App execute inside a strict, isolated JavaScript sandbox (a Web Worker or JavaScriptCore) for security and performance reasons.
Because of this strict sandbox environment, you MUST adhere to the following rules:
- **NO THIRD-PARTY LIBRARIES**: You CANNOT install or import any third-party NPM libraries (e.g., `npm install <package>`). The sandbox does not have a module resolution system for external Node modules.
- **NO NATIVE APIs**: You CANNOT use Node.js built-ins like `fs`, `path`, or `child_process`.
- **INJECTED CONTEXT ONLY**: The only tools you can use are the ones explicitly injected into the `providerContext` by the Vega App sandbox. This includes a custom `axios` instance, `cheerio`.
- **CRITICAL WARNING**: If you use, `require()`, `import`, or install unauthorized NPM packages, the provider will fail to bundle or will crash immediately when loaded into the Vega App.

## 5. How the Data Flows (Execution Order)
To understand how to build a provider, you must understand how the Vega App calls these files in sequence:
1. **`catalog.ts`**: The app reads this file first to get the list of categories (e.g., "Trending Movies") and optional filter configs.
2. **`posts.ts` (or `catalog.ts` for single-file catalog-only extensions)**: When a user opens a category, the app passes the category's `filter`, `page`, and optional `filters` to `getPosts({ filter, page, filters })`.
3. **`getDetails()` (Optional, on `catalog.ts` or `posts.ts`)**: For catalog-only Feed hero items missing backdrop/logo/description/genres, Vega calls `getDetails({ id, link, providerValue, signal, providerContext })` before falling back to ID-based enrichment.
4. **`meta.ts` (Streaming providers)**: When a user taps on a specific movie/show, the app passes that post's `link` to `getMeta({ link })`. For catalog-only extensions, Vega opens the Import dialog or linked source instead.
5. **`episodes.ts` (Optional)**: If it's a dynamic TV show, the app passes the `episodesLink` to `getEpisodes({ url })` to load the episodes for a season.
6. **`stream.ts` (Streaming providers)**: When the user clicks "Play" on a movie or an episode, the app passes the final media link to `getStream({ link })`.

## 6. Dependencies and Error Handling
- Use `axios` and `cheerio` provided in `providerContext`. Do NOT use `fetch` or import `axios`/`cheerio` globally, because the context objects are injected with special caching/interceptor logic by the Vega app.
- Use `commonHeaders` from `providerContext` when making axios requests to avoid blocking.
- When an extractor fails, you can use `throwProviderError(providerName, functionName, err)` to throw standard errors.

## 7. Testing
To verify if your scraping logic works, you can test specific functions using the provided CLI test script:
`npm run test:provider -- <providerName> <functionName> [--rebuild]`
or
`npm run test -- <providerName> (this will test the provider end to end)

Examples:
- `npm run test:provider -- myProvider getPosts --rebuild`
- `npm run test:provider -- myProvider getMeta`
- `npm run test:provider -- myProvider getStream`

The script will prompt you for the necessary parameters (like filter, link, etc.) and validate the output against the expected JSON schema. Always use the `--rebuild` flag if you have just made changes to the TypeScript files.

## 8. Bundling
After modifying or creating a provider, it MUST be built using:
`npm run build`
This generates the CommonJS outputs into the `dist/` folder, which the Vega app consumes.

## 9. Advanced: Settings & Key-Value Storage

### A. Provider Settings (`settings.ts`)

Settings can include an action button (requires an app version supporting `button`):
```ts
export const getSettingsSchema = () => [{
  key: 'refresh', type: 'button', label: 'Refresh data',
  description: 'Fetch fresh provider data',
}];

export const onSettingsAction = async ({key, providerContext}: {
  key: string; providerContext: ProviderContext;
}) => {
  if (key === 'refresh') {
    // Fetch or refresh provider-owned data using the existing context.
    await providerContext.kvStore.delete('cachedData');
  }
};
```
Buttons run immediately inside the provider sandbox and have no saved value.
Throw an Error to report failure. Unsaved form edits are not passed to the action;
the callback reads persisted values from `providerContext.kvStore`.
Older apps render unknown field types as text inputs, so do not rely on this
action working there or reuse its key for an existing stored setting.
Providers can expose user-configurable settings in the Vega App by adding `settings.ts`.
Export `getSettingsSchema`:
```ts
import { ProviderContext, SettingsField } from "../types";

export const getSettingsSchema = async function ({
  providerContext,
}: {
  providerContext: ProviderContext;
}): Promise<SettingsField[]> {
  return [
    {
      key: "preferredQuality",
      type: "select",
      label: "Preferred Quality",
      description: "Default streaming resolution",
      options: [
        { label: "Auto", value: "auto" },
        { label: "1080p", value: "1080" },
        { label: "720p", value: "720" },
      ],
      defaultValue: "auto",
    },
    {
      key: "allowedResolutions",
      type: "multiselect",
      label: "Allowed Resolutions",
      description: "Filter streams by selected resolutions",
      options: [
        { label: "4K (2160p)", value: "2160" },
        { label: "1080p", value: "1080" },
        { label: "720p", value: "720" },
      ],
      defaultValue: ["1080", "720"],
    },
    {
      key: "baseUrlOverride",
      type: "text",
      label: "Custom Domain / Mirror URL",
      placeholder: "https://my-domain.com",
      defaultValue: "",
    },
    {
      key: "autoSubtitles",
      type: "toggle",
      label: "Auto-enable subtitles",
      defaultValue: true,
    },
    {
      key: "timeoutSecs",
      type: "number",
      label: "Request Timeout (seconds)",
      defaultValue: 15,
      min: 5,
      max: 60,
    },
  ];
};
```

### B. Persistent Key-Value Store (`providerContext.kvStore`)
Each provider has an isolated persistent storage instance injected into `providerContext.kvStore`:
- `await kvStore.get<T>(key: string): Promise<T | undefined>`
- `await kvStore.set(key: string, value: unknown): Promise<void>`
- `await kvStore.delete(key: string): Promise<boolean>`
- `await kvStore.keys(): Promise<string[]>`
- `await kvStore.clear(): Promise<void>`

User settings configured in the app are automatically saved under their respective `key`. Scraper functions can read them directly:
```ts
export const getStream = async function ({ link, type, signal, providerContext }): Promise<Stream[]> {
  const { axios, kvStore } = providerContext;
  
  // Read user-defined settings
  const customDomain = await kvStore.get<string>("baseUrlOverride");
  const preferredQuality = await kvStore.get<string>("preferredQuality");
  const allowed = await kvStore.get<string[]>("allowedResolutions");

  // Read or cache session tokens/cookies
  let token = await kvStore.get<string>("sessionToken");
  if (!token) {
    token = await fetchToken(axios);
    await kvStore.set("sessionToken", token);
  }

  // ... implementation ...
};
```

