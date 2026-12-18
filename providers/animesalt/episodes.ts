import { EpisodeLink, ProviderContext } from "../types";
import { toValidEpisode, toValidSeason } from "../tracking";
import {
  buildHtmlHeaders,
  extractSeriesEpisodesFromHtml,
  getOrigin,
  resolveAbsoluteUrl,
  resolveAnimeSaltBaseUrl,
} from "./shared";

export const getEpisodes = async function ({
  url,
  providerContext,
}: {
  url: string;
  providerContext: ProviderContext;
}): Promise<EpisodeLink[]> {
  const { axios, cheerio } = providerContext;

  let pageUrl = url;
  let targetSeason = 0;
  let isMovie = false;

  if (url.startsWith("watchanimeworld://movie")) {
    try {
      const u = new URL(url);
      pageUrl = decodeURIComponent(u.searchParams.get("url") || "");
      isMovie = true;
    } catch (e) {
      console.log("getEpisodes: failed to parse movie URL", e);
      return [];
    }
  } else if (url.startsWith("watchanimeworld://season")) {
    try {
      const u = new URL(url);
      pageUrl = decodeURIComponent(u.searchParams.get("url") || "");
      targetSeason = parseInt(u.searchParams.get("season") || "0", 10);
    } catch (e) {
      console.log("getEpisodes: failed to parse season URL", e);
      return [];
    }
  } else if (url.includes("/movies/") || url.includes("/movie/")) {
    isMovie = true;
    pageUrl = url;
  }

  if (!pageUrl) {
    console.log("getEpisodes: missing page URL");
    return [];
  }

  const defaultBaseUrl = await resolveAnimeSaltBaseUrl();
  pageUrl = resolveAbsoluteUrl(pageUrl, defaultBaseUrl);
  const origin = getOrigin(pageUrl, defaultBaseUrl);

  try {
    const res = await axios.get(pageUrl, {
      headers: buildHtmlHeaders(origin, providerContext),
      timeout: 15000,
    });
    const html = typeof res.data === "string" ? res.data : "";
    const $ = cheerio.load(html);

    if (isMovie) {
      const movieLinks: EpisodeLink[] = [];
      const SERVER_SELECTORS = [
        ".server-list li a",
        ".servers-list li a",
        "ul#player-list li a",
        ".mirror",
        ".play-button a",
        ".player-options li a",
        ".options-list li a",
      ];

      SERVER_SELECTORS.forEach((sel) => {
        $(sel).each((_: number, el: any) => {
          const href = $(el).attr("href") || $(el).attr("data-url") || "";
          if (!href) return;
          const full = resolveAbsoluteUrl(href, pageUrl);
          if (full === pageUrl || full.endsWith("#")) return;
          const label =
            $(el).text().trim() ||
            $(el).attr("title")?.trim() ||
            "Play Movie";
          if (!movieLinks.find((m) => m.link === full)) {
            movieLinks.push({ title: label, link: full });
          }
        });
      });

      if (movieLinks.length === 0) {
        movieLinks.push({ title: "Play", link: pageUrl });
      }
      return movieLinks;
    }

    // Next.js /series/<id> route
    if (/\/series\/\d+/i.test(pageUrl)) {
      const nextEpisodes = extractSeriesEpisodesFromHtml(html, $, pageUrl);
      if (nextEpisodes.length > 0) {
        return nextEpisodes;
      }
    }

    // Legacy WordPress AJAX / DOM fallback
    const postId =
      $(".season-buttons a.season-btn[data-post]").first().attr("data-post") ||
      $("a.season-btn[data-post]").first().attr("data-post") ||
      $("article.post").attr("id")?.replace("post-", "") ||
      "";

    const extractEpisodeInfo = (
      titleText: string,
      numEpiText: string,
    ): { season: number; episode: number } | null => {
      const titleMatch = titleText.match(/(\d+)x(\d+)/);
      if (titleMatch) {
        return {
          season: parseInt(titleMatch[1], 10),
          episode: parseInt(titleMatch[2], 10),
        };
      }
      const epNum = parseInt(numEpiText.trim(), 10);
      if (!isNaN(epNum)) {
        return { season: targetSeason || 1, episode: epNum };
      }
      return null;
    };

    let episodes: EpisodeLink[] = [];
    const reqHeaders = buildHtmlHeaders(origin, providerContext);

    if (postId && targetSeason) {
      try {
        const ajaxRes = await axios.get(`${origin}/wp-admin/admin-ajax.php`, {
          params: {
            action: "action_select_season",
            season: targetSeason,
            post: postId,
          },
          headers: {
            ...reqHeaders,
            Referer: pageUrl,
            "X-Requested-With": "XMLHttpRequest",
          },
        });

        let ajaxHtml = "";
        const data = ajaxRes.data;
        if (typeof data === "string") ajaxHtml = data;
        else if (data && typeof data === "object") {
          ajaxHtml = data.data || data.html || data.episodes || "";
          if (typeof ajaxHtml !== "string") ajaxHtml = "";
        }

        if (ajaxHtml.trim()) {
          const $$ = cheerio.load(ajaxHtml);
          $$("li article.episodes, li article.post.episodes").each((_: number, el: any) => {
            const $art = $$(el);
            const href =
              $art.find("a.lnk-blk").attr("href") ||
              $art.find("a").first().attr("href");
            if (!href) return;
            const info = extractEpisodeInfo(
              $art.find("h2.entry-title").text().trim(),
              $art.find(".num-epi").text().trim(),
            );
            if (!info) return;
            if (targetSeason && info.season !== targetSeason) return;
            const sNum = toValidSeason(info.season);
            const eNum = toValidEpisode(info.episode);
            episodes.push({
              ...(sNum !== undefined ? { seasonNumber: sNum } : {}),
              ...(eNum !== undefined ? { episodeNumber: eNum } : {}),
              title: `Episode ${info.episode}`,
              link: resolveAbsoluteUrl(href, pageUrl),
            });
          });
        }
      } catch (ajaxErr) {
        console.log("getEpisodes: AJAX attempt failed:", ajaxErr);
      }
    }

    if (episodes.length === 0) {
      $("#episode_by_temp li").each((_: number, el: any) => {
        const $art = $(el).find("article.episodes, article.post.episodes");
        if (!$art.length) return;
        const href = $art.find("a.lnk-blk").attr("href");
        if (!href) return;
        const info = extractEpisodeInfo(
          $art.find("h2.entry-title").text().trim(),
          $art.find(".num-epi").text().trim(),
        );
        if (!info) return;
        if (targetSeason && info.season !== targetSeason) return;
        const sNum = toValidSeason(info.season);
        const eNum = toValidEpisode(info.episode);
        episodes.push({
          ...(sNum !== undefined ? { seasonNumber: sNum } : {}),
          ...(eNum !== undefined ? { episodeNumber: eNum } : {}),
          title: `Episode ${info.episode}`,
          link: resolveAbsoluteUrl(href, pageUrl),
        });
      });
    }

    if (episodes.length === 0) {
      return extractSeriesEpisodesFromHtml(html, $, pageUrl);
    }

    episodes.sort((a, b) => {
      const na = parseInt(a.title.match(/\d+/)?.[0] || "0", 10);
      const nb = parseInt(b.title.match(/\d+/)?.[0] || "0", 10);
      return na - nb;
    });

    const seen = new Set<string>();
    return episodes.filter((e) => {
      if (seen.has(e.link)) return false;
      seen.add(e.link);
      return true;
    });
  } catch (err) {
    console.log("getEpisodes error:", err);
    return [];
  }
};
