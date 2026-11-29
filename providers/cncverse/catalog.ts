import { Catalog, ProviderContext } from "../types";
import {
  bridgeCatalogs,
  catalogTitle,
  getBridge,
  hiddenCatalogs,
  makeRef,
  openSetupPage,
  SETUP_FILTER,
  SETUP_HELP_FILTER,
} from "./bridge";

const FALLBACK: Catalog[] = [
  { title: "VegaMovies", filter: "other|cnc_VegaMovies_other" },
  { title: "HDHub4U", filter: "other|cnc_HDHub4U_other" },
  { title: "4K HDHUB", filter: "other|cnc_4KHDHUB_other" },
  { title: "Netflix", filter: "other|cnc_Netflix_other" },
  { title: "Prime Video", filter: "other|cnc_PrimeVideo_other" },
  { title: "Jio Tv +", filter: "tv|cnc_JioTvPlus_tv" },
];

/**
 * One Vega category per CloudStream plugin the bridge exposes: VOD collections
 * (VegaMovies, Netflix, HDHub4U, …) and Live TV groups (Jio TV +, Clown IPTV, …).
 */
export const catalog = async (params?: {
  providerContext?: ProviderContext;
  signal?: AbortSignal;
}): Promise<Catalog[]> => {
  const providerContext = params?.providerContext;
  if (!providerContext) return FALLBACK;
  // Every user runs their own bridge. The app calls this function again when
  // it refreshes the catalog list, so connect here instead of waiting for the
  // user to tap a tile: the page's install button saves the manifest URL, and
  // this same call returns the bridge catalogs right after it closes.
  if (!(await getBridge(providerContext))) {
    const saved = await openSetupPage(providerContext);
    if (!saved) {
      // Cancelled, blocked, or an app build without injected scripts: leave a
      // tappable entry that retries the same flow from getPosts.
      return [{ title: "Connect CNCVerse", filter: SETUP_HELP_FILTER }];
    }
  }
  let list;
  try {
    list = await bridgeCatalogs(providerContext, params?.signal);
  } catch {
    // A saved but unreachable bridge must not look like a working catalog list.
    return [{ title: "Bridge unavailable - check settings", filter: SETUP_FILTER }];
  }
  const hidden = new Set(await hiddenCatalogs(providerContext));
  const seen = new Set<string>();
  const out: Catalog[] = [];
  for (const item of list) {
    const title = catalogTitle(item.name);
    if (!title) continue;
    const filter = makeRef(item.type, item.id);
    if (seen.has(filter) || hidden.has(filter)) continue;
    seen.add(filter);
    out.push({ title, filter });
  }
  return out.length ? out : [{ title: "No catalogs enabled - check settings", filter: SETUP_FILTER }];
};

export const genres: Catalog[] = [];
