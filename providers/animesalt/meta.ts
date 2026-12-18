import { Info, ProviderContext } from "../types";
import { toValidSeason } from "../tracking";
import {
  buildHtmlHeaders,
  extractSeriesEpisodesFromHtml,
  getOrigin,
  resolveAbsoluteUrl,
  resolveAnimeSaltBaseUrl,
  unwrapImageUrl,
} from "./shared";

export const getMeta = async function ({
  link,
  providerContext,
}: {
  link: string;
  providerContext: ProviderContext;
}): Promise<Info> {
  const { axios, cheerio } = providerContext;

    const empty: Info = {
    title: "",
    synopsis: "",
    image: "",
    isAnime: true,
    imdbId: "",
    type: "series",
    linkList: [],
  };

  try {
    const defaultBaseUrl = await resolveAnimeSaltBaseUrl();
    let pageUrl = resolveAbsoluteUrl(link, defaultBaseUrl);
    const origin = getOrigin(pageUrl, defaultBaseUrl);

    const epPathMatch = pageUrl.match(/\/episode\/(\d+)x\d+/i);
    if (epPathMatch?.[1]) {
      pageUrl = `${origin}/series/${epPathMatch[1]}`;
    }

    const response = await axios.get(pageUrl, {
      headers: buildHtmlHeaders(origin, providerContext),
      timeout: 15000,
    });
    const html = typeof response.data === "string" ? response.data : "";
    const $ = cheerio.load(html);

    const result: Info = {
      title: "",
      synopsis: "",
      image: "",
      isAnime: true,
      imdbId: "",
      type: "series",
      linkList: [],
    };

    const rawOgTitle = ($("meta[property='og:title']").attr("content") || "")
      .replace(/^Watch\s+/i, "")
      .replace(/\s+Free\s+in\s+.*$/i, "")
      .replace(/\s*[-–|]\s*AnimeSalt\s*$/i, "")
      .trim();

    result.title =
      $("h1").first().text().trim() ||
      $(".dfxb.alg-cr .entry-title").text().trim() ||
      $("h1.entry-title").first().text().trim() ||
      $("h1.post-title").first().text().trim() ||
      rawOgTitle ||
      $("title").text().trim();

    const rawImage =
      $("meta[property='og:image']").attr("content") ||
      $(".dfxb.alg-cr img[alt]").attr("src") ||
      $("figure img").first().attr("src") ||
      "";
    result.image = unwrapImageUrl(rawImage, origin);

    let nextSynopsis = "";
    $("p").each((_: number, el: any) => {
      const text = $(el).text().trim();
      if (text.length > 40 && !/^AnimeSalt is the best website/i.test(text)) {
        nextSynopsis = text;
        return false;
      }
    });
    result.synopsis =
      $(".description p").text().trim() ||
      $(".entry-content p").first().text().trim() ||
      nextSynopsis ||
      $("meta[name='description']").attr("content")?.trim() ||
      "";

    const isMovie = pageUrl.includes("/movies/") || pageUrl.includes("/movie/");
    if (isMovie) {
      result.type = "movie";
      result.linkList.push({
        title: result.title || "Play Movie",
        quality: "HD",
        directLinks: [{ title: "Play", link: pageUrl, type: "movie" }],
      });
      return result;
    }

    result.type = "series";

    // Next.js RSC episode data & direct /episode/<id>x<ep> links
    const nextEpisodes = extractSeriesEpisodesFromHtml(html, $, pageUrl);
    if (nextEpisodes.length > 0) {
      result.linkList.push({
        title: "Episodes",
        quality: "HD",
        directLinks: nextEpisodes.map((ep) => ({
          ...ep,
          type: "series" as const,
        })),
      });
      return result;
    }

    // Legacy WordPress season markup fallback
    const seasonSet = new Set<number>();
    $(".season-buttons a.season-btn").each((_: number, el: any) => {
      const s = parseInt($(el).attr("data-season") || "", 10);
      if (!isNaN(s) && s > 0) seasonSet.add(s);
    });
    $(".choose-season .aa-cnt li a").each((_: number, el: any) => {
      const s = parseInt($(el).attr("data-season") || "", 10);
      if (!isNaN(s) && s > 0) seasonSet.add(s);
    });
    $("#episode_by_temp .post.episodes").each((_: number, el: any) => {
      const title = $(el).find("h2.entry-title").text().trim();
      const match = title.match(/(\d+)x(\d+)/);
      if (match) seasonSet.add(parseInt(match[1], 10));
    });

    const seasons = Array.from(seasonSet).sort((a, b) => a - b);
    if (seasons.length === 0) {
      result.linkList.push({
        title: result.title || "Watch",
        quality: "Series",
        episodesLink: pageUrl,
        directLinks: [],
      });
    } else {
      for (const s of seasons) {
        const validSeason = toValidSeason(s);
        result.linkList.push({
          ...(validSeason !== undefined ? { seasonNumber: validSeason } : {}),
          title: `Season ${s}`,
          quality: `S${s}`,
          episodesLink: `watchanimeworld://season?url=${encodeURIComponent(
            pageUrl,
          )}&season=${s}`,
          directLinks: [],
        });
      }
    }

    return result;
  } catch (err) {
    console.log("Meta error:", err);
    return empty;
  }
};
