import { Info, ProviderContext } from "../types";
import { throwProviderError } from "../providerErrors";
import {
  PROVIDER_NAME,
  absoluteUrl,
  cleanUrl,
  getWithWAF,
  normalizeText,
  resolveBaseUrl,
  trimBaseUrl,
} from "./helper";

type MetaArgs = {
  link: string;
  providerContext: ProviderContext;
};

export type DownloadItem = {
  btnId: string;
  url: string;
  label: string;
  episode: number | null;
  filename: string;
  filesize: string;
  quality?: string;
  season?: number;
};

export function parseDownloadItems(html: string): DownloadItem[] {
  const text = html.replace(/\\"/g, '"').replace(/&quot;/g, '"');
  const re =
    /"btnId":"([^"]+)","url":("[^"]+"|null),"label":"([^"]*)","episode":(null|\d+),"filename":"([^"]*)","filesize":"([^"]*)"/g;
  const items: DownloadItem[] = [];
  const seen = new Set<string>();
  let match: RegExpExecArray | null;
  while ((match = re.exec(text)) !== null) {
    const [, btnId, rawUrl, label, ep, filename, filesize] = match;
    if (rawUrl === "null" || seen.has(btnId)) continue;
    seen.add(btnId);
    const url = cleanUrl(rawUrl.replace(/^"|"$/g, ""));
    if (!url) continue;
    const quality =
      label.match(/^(\d{3,4}p)/i)?.[1] ||
      filename.match(/\.(\d{3,4}p)\./i)?.[1] ||
      filename.match(/(\d{3,4}p)/i)?.[1];
    const seasonMatch = filename.match(/[Ss](\d{1,2})[Ee](\d{1,3})/);
    items.push({
      btnId,
      url,
      label: normalizeText(label),
      episode: ep === "null" ? null : Number(ep),
      filename: normalizeText(filename),
      filesize: normalizeText(filesize),
      ...(quality ? { quality: quality.toLowerCase() } : {}),
      ...(seasonMatch ? { season: Number(seasonMatch[1]) } : {}),
    });
  }
  return items;
}

function cleanTitle(value: string): string {
  return normalizeText(value)
    .replace(/^\[[^\]]*\]\s*/, "")
    .replace(/\s*(?:720p|1080p|2160p|480p|4K)\b.*$/i, "")
    .replace(/[\s|:]+$/g, "")
    .trim();
}

export const getMeta = async ({ link, providerContext }: MetaArgs): Promise<Info> => {
  try {
    const baseUrl = await resolveBaseUrl(providerContext);
    const postUrl = absoluteUrl(link, baseUrl);
    if (!postUrl) throw new Error(`Invalid link: ${link}`);

    const response = await getWithWAF(postUrl, providerContext);
    const html = String(response.data ?? "");
    const $ = providerContext.cheerio.load(html);
    const path = new URL(postUrl).pathname;

    const rawTitle =
      normalizeText($("h1").first().text()) ||
      normalizeText($("title").first().text());
    const yearMatch = rawTitle.match(/\((\d{4})\)/);
    const title = cleanTitle(rawTitle) || rawTitle;

    const image =
      normalizeText($('meta[property="og:image"]').attr("content")) ||
      absoluteUrl($("img").first().attr("src"), baseUrl);

    const synopsis = normalizeText(
      $('meta[property="og:description"]').attr("content"),
    );

    const imdbId =
      html.match(/imdb\.com\/title\/(tt\d{7,8})/i)?.[1] ||
      html.match(/\/posters\/(tt\d{7,8})\//i)?.[1] ||
      "";
    const imdbAnchorText = normalizeText(
      $('a[href*="imdb.com"]').first().text(),
    );
    const rating =
      imdbAnchorText.match(/★\s*([\d.]+)/)?.[1] ||
      imdbAnchorText.match(/([\d.]+)\s*$/)?.[1] ||
      html.match(/IMDb rating\\?\s*"?\s*([\d.]+)/i)?.[1] ||
      html.match(/\\u2605\s*([\d.]+)/)?.[1] ||
      undefined;

    const items = parseDownloadItems(html);
    const isSeries =
      path.startsWith("/tv-series/") ||
      path.startsWith("/tv-shows/") ||
      items.some((i) => i.episode !== null);

    const gateLink = (item: DownloadItem) =>
      item.quality ? `${item.url}#q=${item.quality}` : item.url;

    let linkList: Info["linkList"];
    if (isSeries) {
      const bySeason = new Map<string, DownloadItem[]>();
      for (const item of items) {
        const sNum = item.season ?? 1;
        const key = String(sNum);
        if (!bySeason.has(key)) bySeason.set(key, []);
        bySeason.get(key)!.push(item);
      }
      if (!bySeason.size) bySeason.set("1", []);
      linkList = [...bySeason.entries()].map(([sNum, sItems]) => ({
        title: `Season ${sNum}`,
        seasonNumber: Number(sNum),
        directLinks: sItems.map((item) => ({
          title:
            item.episode !== null
              ? `Episode ${item.episode}${item.quality ? ` ${item.quality}` : ""}`
              : item.label,
          link: gateLink(item),
          type: "series" as const,
          seasonNumber: Number(sNum),
          ...(item.episode !== null ? { episodeNumber: item.episode } : {}),
          description: item.filename,
        })),
      }));
    } else {
      linkList = items.map((item) => ({
        title: item.label || item.filename,
        ...(item.quality ? { quality: item.quality } : {}),
        directLinks: [
          {
            title: item.filename || item.label,
            link: gateLink(item),
            type: "movie" as const,
            description: item.filesize || undefined,
          },
        ],
      }));
      if (!linkList.length) {
        linkList = [
          {
            title: "Movie",
            directLinks: [{ title: "Movie", link: path, type: "movie" as const }],
          },
        ];
      }
    }

    return {
      title,
      synopsis,
      image,
      poster: image || undefined,
      imdbId,
      type: isSeries ? "series" : "movie",
      ...(rating ? { rating } : {}),
      webUrl: trimBaseUrl(baseUrl),
      linkList,
    };
  } catch (error) {
    throwProviderError(PROVIDER_NAME, "meta", error);
  }
};
