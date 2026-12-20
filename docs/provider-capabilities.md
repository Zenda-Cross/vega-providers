# Provider capabilities & catalog extensions

Providers share one unified manifest and extension system. An optional `capabilities` array controls which modules are required and where a provider appears in Vega.

## Manifest `capabilities`

```json
{
  "display_name": "Anime Charts",
  "value": "animeCharts",
  "version": "1.0.0",
  "type": "anime",
  "capabilities": ["catalog"]
}
```

Valid capabilities: `"catalog"`, `"stream"`, `"search"`.

Omit `capabilities` to keep legacy regular provider behavior (`["catalog", "stream", "search"]`).

| Capabilities | Required files | Home | Feed | Global search | Import source | Playback |
|---|---|:---:|:---:|:---:|:---:|:---:|
| Omitted or `["catalog", "stream", "search"]` | `catalog`, `posts`, `meta`, `stream` | Yes | Yes | Yes | Yes | Yes |
| `["catalog"]` (catalog-only) | `catalog` | — | Yes | — | — | — |
| `["catalog", "search"]` | `catalog` | — | Yes | — | — | — |
| `["stream", "search"]` | `posts`, `meta`, `stream` | — | — | Yes | Yes | Yes |

- **Regular provider** titles open their own `Info` page directly.
- **Catalog-only** titles open Vega's **Import** dialog (or an already linked streaming/local source).
- Catalog-only extensions appear in **Extensions** with a **Catalog** badge and test only the `catalog` and `posts` stages.
- `episodes.ts` and `settings.ts` remain optional for all providers.

## Stable links and older saved items

Use the same stable title link in every catalog and search result. Keep display names and artwork in the post fields. Keep accepting historical links in `getMeta` so older watchlists and downloads can open.

Mobile providers that previously used JSON links can declare `linkIdentity` in their manifest entry. Older clients ignore this optional field.

```json
{
  "linkIdentity": {
    "titleField": "showId",
    "titlePrefix": "show:",
    "episodeField": "videoId",
    "episodePrefix": "video:",
    "seriesSeparator": ":"
  }
}
```

This example matches a legacy `{"showId":"42","poster":"old.jpg"}` with `show:42`. The optional episode fields match the complete ID in payloads such as `{"videoId":"video:42:10"}`. Choose a globally unique episode prefix because older progress records store only the raw episode link.

Set `seriesSeparator` only when the portion before the final separator uniquely identifies the series. That allows a fallback catalog with a different link format to match the same series using its episodes. Two conflicting explicit title IDs remain separate.

## Single-file catalog-only extensions

When `posts.ts` is omitted for a catalog-only extension, export `getPosts` (and optionally `getDetails` / `getSearchPosts`) directly from `catalog.ts`. Vega does not auto-invoke handler exports when reading `catalog` or `genres`.

```ts
import type { Catalog, Post, ProviderDetails, ProviderType } from "../types";

export const catalog: Catalog[] = [
  {
    title: "Discover Anime",
    filter: "discover",
    hero: true,
    filters: {
      contentType: ["movie", "series"],
      genre: [
        { label: "Action", value: "action" },
        { label: "Romance", value: "romance" },
      ],
      year: true,
      season: true,
      sortBy: [
        { label: "Popular", value: "popular" },
        { label: "Top Rated", value: "rating" },
      ],
    },
    customFilters: [
      {
        key: "platform",
        label: "Streaming Platform",
        type: "select",
        options: [
          { label: "Netflix", value: "netflix" },
          { label: "Crunchyroll", value: "crunchyroll" },
        ],
      },
      {
        key: "dubbed",
        label: "Dubbed only",
        type: "toggle",
        default: false,
      },
    ],
  },
];

export async function getPosts({
  filter,
  page,
  filters,
  providerContext,
}: Parameters<ProviderType["GetHomePosts"]>[0]): Promise<Post[]> {
  if (page > 1) return [];
  // filters may contain: contentType, genre, year, season, seasonYear,
  // language, timePeriod, sortBy, and custom: { [key]: string | boolean }
  return [
    {
      id: "161645",
      title: "The Apothecary Diaries",
      link: "",
      type: "series",
      image: "https://example.com/poster.jpg",
      year: 2023,
      rating: 8.6,
      isAnime: true,
      ids: {
        tmdb: 209867,
        anilist: 161645,
        mal: 54492,
      },
    },
  ];
}

export async function getDetails({
  id,
  link,
  providerContext,
}: Parameters<NonNullable<ProviderType["GetDetails"]>>[0]): Promise<ProviderDetails | undefined> {
  return {
    background: "https://example.com/backdrop.jpg",
    logo: "https://example.com/logo.png",
    description: "Optional synopsis for the Feed hero.",
    genres: ["Drama", "Mystery"],
    ids: { tmdb: 209867 },
  };
}
```

## Configurable catalog filters

Both regular and catalog-only providers can declare `filters` and `customFilters` on any `Catalog` entry.

- **Feed:** Vega renders the filter editor in **Customize catalog** / **Edit catalog** and saves filters per row.
- **Home (regular providers):** Vega renders a filter icon button beside configurable catalog headings and persists selections per provider row.
- Older catalogs using `{ title, filter }` continue working unchanged.

Supported `filters` keys:
- `contentType`: `true` or subset of `["all", "movie", "series"]`
- `genre`: `{ label, value }[]`
- `year`: `boolean`
- `season`: `boolean`
- `language`: `{ label, value }[]`
- `timePeriod`: subset of `["day", "week", "month", "year", "all"]`
- `sortBy`: `{ label, value }[]`

Supported `customFilters` entries:
- `type: "select"` with `options: { label, value }[]` and optional `default: string`
- `type: "toggle"` with optional `default: boolean`

## Enhanced `Post` fields & hero metadata

Optional `Post` fields:
- `id`: stable item ID (useful for catalog-only items without a page `link`)
- `type`: `"movie" | "series"`
- `year`, `rating`
- `background`, `logo`, `description`, `genres`
- `isAnime`: `boolean`
- `ids`: `{ tmdb?: number; imdb?: string; anilist?: number; mal?: number }`

Set `hero: false` on a `Catalog` entry to exclude its items from the Feed hero pool.

For provider items, Vega resolves Feed hero metadata in priority order:
1. Metadata returned directly on the `Post`.
2. Optional provider `getDetails({ id, link, providerValue, signal, providerContext })`.
3. Automatic ID-based enrichment (`tmdb`, `imdb`, and `anilist`/`mal` via Vega's local AniBridge mapping DB to TMDB, plus Cinemeta fallback).
4. Poster and title text fallback.
