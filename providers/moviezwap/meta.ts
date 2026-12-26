import { formatSeasonLinks } from "../formatSeasonLinks";
import { Info, Link, ProviderContext } from "../types";
import { getBaseUrl } from "../getBaseUrl";
import { throwProviderError } from "../providerErrors";

export const getMeta = async function ({
  link,
  providerContext,
}: {
  link: string;
  providerContext: ProviderContext;
}): Promise<Info> {
  try {
    const { axios, cheerio } = providerContext;
    const baseUrl = (await getBaseUrl("moviezwap")).replace(/\/+$/, "");
    const url = new URL(link, `${baseUrl}/`).href;
    const res = await axios.get(url);
    const data = res.data;
    const $ = cheerio.load(data);

    let image = $('img[width="260"]').attr("src") || "";
    if (image && !image.startsWith("http")) {
      image = new URL(image, `${baseUrl}/`).href;
    }

    const tags = $("font[color='steelblue']")
      .map((i, el) => $(el).text().trim())
      .get()
      .slice(0, 2);

    const title = $("title").text().replace(" - MoviezWap", "").trim() || "";

    let synopsis = "";
    let imdbId = "";
    $("td:contains('Movie Information')")
      .parent()
      .nextAll("tr")
      .each((i, el) => {
        const tds = $(el).find("td");
        if (tds.length === 2) {
          const key = tds.eq(0).text().trim();
          const value = tds.eq(1).text().trim();
          if (key.toLowerCase().includes("plot")) synopsis = value;
          if (key.toLowerCase().includes("imdb")) imdbId = value;
        }
      });
    if (!synopsis) {
      synopsis = $("p:contains('plot')").text().trim();
    }

    const links: Link[] = [];
    $('a[href*="download.php?file="], a[href*="dwload.php?file="]').each(
      (i, el) => {
        const downloadPage =
          $(el).attr("href")?.replace("dwload.php", "download.php") || "";
        const text = $(el).text().trim();
        if (downloadPage && /\d+p/i.test(text)) {
          links.push({
            title: text,
            directLinks: [
              { title: "Movie", link: new URL(downloadPage, `${baseUrl}/`).href },
            ],
          });
        }
      },
    );

    $("img[src*='/images/play.png']").each((i, el) => {
      const downloadPage = $(el).siblings("a").attr("href") || "";
      const text = $(el).siblings("a").text().trim();
      if (
        !downloadPage ||
        !text ||
        /(?:download|dwload)\.php\?file=/i.test(downloadPage)
      ) {
        return;
      }
      links.push({
        title: text,
        episodesLink: new URL(downloadPage, `${baseUrl}/`).href,
      });
    });

    const type =
      links.length > 0 &&
      links.every((l) => Boolean(l.episodesLink && !l.directLinks?.length))
        ? "series"
        : "movie";

    return {
      title,
      synopsis,
      image,
      imdbId,
      tags,
      type,
      linkList: formatSeasonLinks(links),
      webUrl: url,
    };
  } catch (err) {
    throwProviderError("MoviezWap", "metadata", err);
  }
};
