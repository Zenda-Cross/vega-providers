import { Post, ProviderContext } from "../types";
import {
  ChannelEntry,
  channelImage,
  encodeLinkRef,
  fetchChannelsForFilter,
  searchAllSources,
} from "./sources";

const PAGE_SIZE = 40;

function toPost(entry: ChannelEntry, showSourceInTag: boolean): Post {
  const country = entry.linkRef.src.startsWith("tvgarden:")
    ? entry.linkRef.src.slice(9)
    : undefined;
  return {
    title: entry.title,
    image: channelImage(entry.logo, "card", country),
    link: encodeLinkRef(entry.linkRef),
    tag: showSourceInTag ? `LIVE · ${entry.sourceLabel}` : "LIVE",
    aspectRatio: 4 / 3,
  };
}

export async function getPosts({
  filter,
  page = 1,
  providerContext,
  signal,
}: {
  filter?: string;
  page?: number;
  providerValue?: string;
  providerContext: ProviderContext;
  signal?: AbortSignal;
}): Promise<Post[]> {
  const list = await fetchChannelsForFilter(
    filter || "sports:all",
    providerContext,
    signal,
  );
  const offset = (Math.max(1, page) - 1) * PAGE_SIZE;
  return list.slice(offset, offset + PAGE_SIZE).map(item => toPost(item, filter === "sports:all"));
}

export async function getSearchPosts({
  searchQuery,
  page = 1,
  providerContext,
  signal,
}: {
  searchQuery: string;
  page?: number;
  providerValue?: string;
  providerContext: ProviderContext;
  signal?: AbortSignal;
}): Promise<Post[]> {
  const list = await searchAllSources(searchQuery || "", providerContext, signal);
  const offset = (Math.max(1, page) - 1) * PAGE_SIZE;
  return list.slice(offset, offset + PAGE_SIZE).map(item => toPost(item, true));
}
