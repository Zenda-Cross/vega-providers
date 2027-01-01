import { throwProviderError } from "../providerErrors";
import { ProviderContext, Stream } from "../types";
import { buzzheavierExtractor } from "./buzzheavier";
import { gofileExtractor } from "./gofile";
import { sendcmExtractor } from "./sendcm";
import { transferitExtractor } from "./transferit";

const HUBCLOUD_FALLBACK_HOSTS = [
  "hubcloud.mov",
  "hubcloud.club",
  "hubcloud.pw",
  "hubcloud.one",
];

function isHubCloudHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (!lower || lower.endsWith(".example")) return false;
  return /^(?:[^.]+\.)?hubcloud\.[a-z0-9-]+$/i.test(lower);
}

function isTboxLink(url: string, label: string = ""): boolean {
  return /\/drive\/zd\//i.test(url) || /\btbox\b/i.test(label);
}

function isHubCloudLandingUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    if (!isHubCloudHost(parsed.hostname)) return false;
    return (
      /^\/(?:drive|box)(?:\/|$)/i.test(parsed.pathname) ||
      parsed.searchParams.has("id")
    );
  } catch {
    return true;
  }
}

function unwrapQueryLink(url: string): string {
  const idx = url.indexOf("?link=");
  if (idx === -1) return url;
  let inner = url.slice(idx + 6);
  if (/^https?%3A/i.test(inner)) {
    try {
      inner = decodeURIComponent(inner);
    } catch {}
  }
  return /^https?:\/\//i.test(inner) ? inner : url;
}

function isHtmlResponse(headers: any, data?: unknown): boolean {
  if (headers) {
    const ct =
      typeof headers.get === "function"
        ? headers.get("content-type")
        : headers["content-type"] || headers["Content-Type"];
    if (
      typeof ct === "string" &&
      /text\/html|application\/xhtml\+xml/i.test(ct)
    ) {
      return true;
    }
  }
  return (
    typeof data === "string" && /^\s*(?:<!doctype|<html)\b/i.test(data)
  );
}

function isValidDirectGdriveUrl(
  candidate: string,
  originalLink: string,
): boolean {
  if (!candidate || candidate === originalLink) return false;
  if (!/^https?:\/\//i.test(candidate)) return false;
  if (isTboxLink(candidate)) return false;
  if (isHubCloudLandingUrl(candidate)) return false;
  return true;
}

async function resolveGdriveRedirect(
  link: string,
  headers: Record<string, string>,
  signal: AbortSignal,
  axios: any,
): Promise<string | null> {
  const probeHeaders = { ...headers, Range: "bytes=0-0" };
  let cur = link;
  let sawHtml = false;
  let lastRedirectedUrl = "";

  try {
    for (let hop = 0; hop < 3; hop++) {
      const res = await axios.get(cur, {
        headers: probeHeaders,
        signal,
        maxRedirects: 0,
        validateStatus: (s: number) => s >= 200 && s < 400,
      });
      const location = res?.headers?.location || res?.headers?.Location;
      if (res?.status >= 300 && res?.status < 400 && location) {
        cur = new URL(String(location), cur).href;
        lastRedirectedUrl = cur;
        if (cur.includes("googleusercontent")) {
          const unwrapped = unwrapQueryLink(cur);
          return isValidDirectGdriveUrl(unwrapped, link) ? unwrapped : null;
        }
        continue;
      }

      if (isHtmlResponse(res?.headers, res?.data)) {
        sawHtml = true;
        return null;
      }

      const responseUrl =
        res?.request?.res?.responseUrl || res?.request?.responseURL;
      const finalUrl =
        typeof responseUrl === "string" && responseUrl ? responseUrl : cur;
      const unwrapped = unwrapQueryLink(finalUrl);
      if (isValidDirectGdriveUrl(unwrapped, link)) {
        return unwrapped;
      }
      break;
    }
  } catch (err: any) {
    if (isHtmlResponse(err?.response?.headers, err?.response?.data)) {
      sawHtml = true;
    }
  }

  if (sawHtml) return null;

  if (lastRedirectedUrl) {
    const unwrapped = unwrapQueryLink(lastRedirectedUrl);
    if (isValidDirectGdriveUrl(unwrapped, link)) {
      return unwrapped;
    }
  }

  try {
    if (typeof fetch !== "undefined") {
      const fRes = await fetch(link, {
        headers: probeHeaders,
        signal,
        redirect: "follow",
      });
      try {
        fRes.body?.cancel?.();
      } catch {}
      if (!fRes.ok || isHtmlResponse(fRes.headers)) {
        return null;
      }
      const unwrapped = unwrapQueryLink(fRes.url || "");
      if (isValidDirectGdriveUrl(unwrapped, link)) {
        return unwrapped;
      }
    }
  } catch {}

  return null;
}

async function fetchUrlWithWaf(
  targetUrl: string,
  headers: Record<string, string>,
  signal: AbortSignal,
  axios: any,
  openWebView?: ProviderContext["openWebView"],
): Promise<any> {
  const targetBaseUrl = targetUrl.split("/").slice(0, 3).join("/");
  try {
    return await axios(`${targetUrl}`, { headers, signal });
  } catch (error: any) {
    if (error?.response?.status === 403) {
      if (openWebView) {
        console.log(
          `hubcloudExtractor: WAF detected (403) for ${targetUrl}, using solver...`,
        );
        const cleanHeaders = { ...headers, Referer: targetBaseUrl };

        const wafResult = await openWebView(targetBaseUrl, {
          title: "Solve the captcha below and click done",
          description: "Required to bypass anti-bot protection.",
          headers: cleanHeaders,
          waitForCookie: "cf_clearance",
          force: true,
        });
        if (wafResult.userAgent) headers["User-Agent"] = wafResult.userAgent;
        headers["Cookie"] =
          (headers["Cookie"] ? headers["Cookie"] + "; " : "") +
          wafResult.cookies;
        return await axios(`${targetUrl}`, { headers, signal });
      }
      console.log(
        `hubcloudExtractor: 403 Forbidden for ${targetUrl}, but openWebView solver is not available!`,
      );
    }
    throw error;
  }
}

async function fetchInitialHubCloudPage(
  initialLink: string,
  headers: Record<string, string>,
  signal: AbortSignal,
  axios: any,
  openWebView?: ProviderContext["openWebView"],
): Promise<{ res: any; resolvedLink: string; baseUrl: string }> {
  const initialBaseUrl = initialLink.split("/").slice(0, 3).join("/");
  try {
    const res = await fetchUrlWithWaf(
      initialLink,
      headers,
      signal,
      axios,
      openWebView,
    );
    return { res, resolvedLink: initialLink, baseUrl: initialBaseUrl };
  } catch (initialError: any) {
    if (initialError?.response || signal?.aborted) {
      throw initialError;
    }

    let parsed: URL | null = null;
    try {
      parsed = new URL(initialLink);
    } catch {}

    if (!parsed || !isHubCloudHost(parsed.hostname)) {
      throw initialError;
    }

    const failedHost = parsed.hostname.toLowerCase();
    for (const host of HUBCLOUD_FALLBACK_HOSTS) {
      if (host.toLowerCase() === failedHost) continue;
      const candidateUrlObj = new URL(parsed.href);
      candidateUrlObj.hostname = host;
      const candidateUrl = candidateUrlObj.href;
      try {
        console.log(`hubcloudExtractor: retrying unreachable host on ${candidateUrl}`);
        const res = await fetchUrlWithWaf(
          candidateUrl,
          headers,
          signal,
          axios,
          openWebView,
        );
        return {
          res,
          resolvedLink: candidateUrl,
          baseUrl: candidateUrl.split("/").slice(0, 3).join("/"),
        };
      } catch (fallbackError: any) {
        if (fallbackError?.response?.status === 403 || signal?.aborted) {
          throw fallbackError;
        }
      }
    }

    throw initialError;
  }
}

const hubcloudDecode = function (value: string) {
  if (value === undefined) {
    return "";
  }
  return atob(value.toString());
};

const extractUrlFromScript = (html: string): string => {
  const doubleAtobMatch = html.match(
    /(?:var|let|const)\s+\w+\s*=\s*atob\(atob\(['"]([^'"]+)['"]\)\)/,
  );
  if (doubleAtobMatch?.[1]) {
    return atob(atob(doubleAtobMatch[1]));
  }
  const plainMatch = html.match(/var\s+url\s*=\s*['"]([^'"]+)['"]/);
  return (
    hubcloudDecode(plainMatch?.[1]?.split("r=")?.[1] ?? "") ||
    plainMatch?.[1] ||
    ""
  );
};

const getPixelDrainUrl = (html: string) => {
  const match = html.match(/var\s+pxl\s*=\s*['"]([^'"]+)['"];?/i);
  return match?.[1] || "";
};

const getRedirectedPixelDrainUrl = (
  ...htmlSources: Array<string | undefined>
) => {
  for (const html of htmlSources) {
    if (!html) {
      continue;
    }

    const redirectedUrl = getPixelDrainUrl(html);
    if (redirectedUrl) {
      return redirectedUrl;
    }
  }

  return "";
};



async function resolveGofileLink(
  gofileLink: string,
  axios: any,
  providerContext?: any,
) {
  try {
    const gofileUrl = new URL(gofileLink);
    const id = gofileUrl.pathname.split("/").filter(Boolean).pop();
    if (!id) return null;
    const gfResult = await gofileExtractor(id, axios, providerContext);
    if (!gfResult?.link || !gfResult?.token) return null;
    return {
      server: "Gofile",
      link: gfResult.link,
      type: "mkv",
      headers: {
        Referer: "https://gofile.io/",
        Cookie: `accountToken=${gfResult.token}`,
      },
    };
  } catch (error) {
    console.log("hubcloudExtractor: resolveGofileLink error:", error);
    return null;
  }
}

export async function hubcloudExtractor(
  link: string,
  signal: AbortSignal,
  axios: any,
  cheerio: any,
  headers: Record<string, string>,
  providerContext?: ProviderContext,
  isDownload?: boolean,
  providerValue?: string,
) {
  try {
    if (!headers["Cookie"]) {
      headers["Cookie"] =
        "ext_name=ojplmecpdpgccookcobabopnaifgidhf; xla=s4t; cf_clearance=woQrFGXtLfmEMBEiGUsVHrUBMT8s3cmguIzmMjmvpkg-1770053679-1.2.1.1-xBrQdciOJsweUF6F2T_OtH6jmyanN_TduQ0yslc_XqjU6RcHSxI7.YOKv6ry7oYo64868HYoULnVyww536H2eVI3R2e4wKzsky6abjPdfQPxqpUaXjxfJ02o6jl3_Vkwr4uiaU7Wy596Vdst3y78HXvVmKdIohhtPvp.vZ9_L7wvWdce0GRixjh_6JiqWmWMws46hwEt3hboaS1e1e4EoWCvj5b0M_jVwvSxBOAW5emFzvT3QrnRh4nyYmKDERnY";
    }
    console.log("hubcloudExtractor", link);
    // console.log("headers", headers);
    const streamLinks: Stream[] = [];
    const openWebView = providerContext?.openWebView;

    const initialPage = await fetchInitialHubCloudPage(
      link,
      headers,
      signal,
      axios,
      openWebView,
    );
    const resolvedLink = initialPage.resolvedLink;
    const baseUrl = initialPage.baseUrl;
    const vLinkRes = initialPage.res;

    const vLinkText = vLinkRes.data;
    const $vLink = cheerio.load(vLinkText);

    // Check if initial page contains any direct Gofile download button/links
    const vLinkGofileBtns = $vLink("a[href*='gofile.io']");
    for (const el of vLinkGofileBtns) {
      const gfHref = $vLink(el).attr("href");
      if (gfHref) {
        const gfStream = await resolveGofileLink(gfHref, axios, providerContext);
        if (gfStream && !streamLinks.some((s) => s.link === gfStream.link)) {
          streamLinks.push(gfStream);
        }
      }
    }

    let vcloudLink =
      extractUrlFromScript(vLinkText) ||
      $vLink(".fa-file-download.fa-lg").parent().attr("href") ||
      resolvedLink;
    console.log("vcloudLink", vcloudLink);
    if (vcloudLink?.startsWith("/")) {
      vcloudLink = `${baseUrl}${vcloudLink}`;
      console.log("New vcloudLink", vcloudLink);
    }

    // If vcloudLink is directly a Gofile URL
    if (vcloudLink?.includes("gofile.io")) {
      const gfStream = await resolveGofileLink(vcloudLink, axios, providerContext);
      if (gfStream && !streamLinks.some((s) => s.link === gfStream.link)) {
        streamLinks.push(gfStream);
      }
    }

    let vcloudText = "";
    if (vcloudLink && !vcloudLink.includes("gofile.io") && vcloudLink !== resolvedLink) {
      try {
        const vcloudRes = await axios.get(vcloudLink, { headers, signal });
        vcloudText = vcloudRes.data;
      } catch (error: any) {
        if (error.response?.status === 403 && openWebView) {
          console.log(
            `hubcloudExtractor: WAF detected (403) for ${vcloudLink}, using solver...`,
          );
          const vcloudBaseUrl = vcloudLink.split("/").slice(0, 3).join("/");
          const cleanHeaders2 = { ...headers, Referer: vcloudBaseUrl };


          const wafResult = await openWebView(vcloudBaseUrl, {
            title: "Solve the captcha below and click done",
            description: "Required to bypass anti-bot protection.",
            headers: cleanHeaders2,
            waitForCookie: "cf_clearance",
            force: true,
          });
          if (wafResult.userAgent) headers["User-Agent"] = wafResult.userAgent;
          headers["Cookie"] =
            (headers["Cookie"] ? headers["Cookie"] + "; " : "") +
            wafResult.cookies;
          const retryRes = await axios.get(vcloudLink, { headers, signal });
          vcloudText = retryRes.data;
        } else {
          throw error;
        }
      }
    }
    const $ = cheerio.load(vcloudText);
    // console.log("vcloudRes", $.text());

    const pendingMirrors = new Map<string, Promise<Stream | null>>();
    const userAgent = headers["User-Agent"] || headers["user-agent"];
    const mirrorHeaders: Record<string, string> = userAgent ? { "User-Agent": userAgent } : {};
    const linkClass = $(".btn-success.btn-lg.h6,.btn-danger,.btn-secondary");
    for (const element of linkClass) {
      const itm = $(element);
      let link = itm.attr("href") || "";
      let target: URL;
      try {
        target = new URL(link);
      } catch {
        continue;
      }
      if (!/^https?:$/.test(target.protocol) || pendingMirrors.has(target.href)) continue;
      const host = target.hostname;

      switch (true) {
        case /^(?:www\.)?(?:bzzhr\.co|buzzheavier\.[a-z0-9-]+|fuckingfast\.net)$/i.test(host):
          pendingMirrors.set(target.href, buzzheavierExtractor(target.href, axios, {
            cheerio,
            commonHeaders: mirrorHeaders,
          }));
          break;

        case /^(?:www\.)?send\.(?:cm|now)$/i.test(host):
          pendingMirrors.set(target.href, sendcmExtractor(target.href, axios, cheerio, mirrorHeaders, signal));
          break;

        case /^(?:www\.)?transfer\.it$/i.test(host): {
          const transferId = target.pathname.match(/^\/t\/([a-zA-Z0-9_-]+)\/?$/)?.[1];
          if (transferId) {
            pendingMirrors.set(target.href, transferitExtractor(transferId, axios, userAgent)
              .then((url) => url ? { server: "Transfer.it", link: url, type: "mkv" } : null));
          }
          break;
        }

        case link?.includes("pixeld"):
          console.log("Pixeldrain link found:", link);
          if (!link?.includes("api")) {
            const redirectedPixelDrainUrl = getRedirectedPixelDrainUrl(
              vLinkText,
              vcloudText,
            );
            if (redirectedPixelDrainUrl) {
              console.log(
                "Special case for token negn6f",
                redirectedPixelDrainUrl,
              );
              link = redirectedPixelDrainUrl;
            }

            const token = link.split("/").pop()?.split("?")[0];
            const baseUrl = link.split("/").slice(0, -2).join("/");
            link = `${baseUrl}/api/file/${token}?download`;
          }
          streamLinks.push({ server: "Pixeldrain", link: link, type: "mkv" });
          break;

        case link?.includes(".dev") && !link?.includes("/?id="):
          streamLinks.push({ server: "CF Worker", link: link, type: "mkv" });
          break;

        case link?.includes("hubcloud") || link?.includes("/?id="):
          if (isTboxLink(link, itm.text())) {
            console.log("hubcloudExtractor: skipping TBOX archive page:", link);
            break;
          }
          try {
            const newLink = await resolveGdriveRedirect(
              link,
              headers,
              signal,
              axios,
            );
            if (newLink) {
              streamLinks.push({
                server: "GDrive (download only)",
                link: newLink,
                type: "mkv",
              });
            } else {
              console.log(
                "hubcloudExtractor: skipping unresolved/HTML GDrive link:",
                link,
              );
            }
          } catch (error) {
            console.log("hubcloudExtractor error in hubcloud link: ", error);
          }
          break;

        case link?.includes("gofile.io"):
          try {
            const gfStream = await resolveGofileLink(link, axios, providerContext);
            if (gfStream && !streamLinks.some((s) => s.link === gfStream.link)) {
              streamLinks.push(gfStream);
            }
          } catch (error) {
            console.log("hubcloudExtractor error in gofile link: ", error);
          }
          break;

        case link?.includes("cloudflarestorage"):
          streamLinks.push({ server: "CF Storage", link: link, type: "mkv" });
          break;

        case link?.includes("fastdl") || link?.includes("fsl."):
          streamLinks.push({ server: "FastDl", link: link, type: "mkv" });
          break;

        case link.includes("hubcdn") && !link.includes("/?id="):
          streamLinks.push({
            server: "HubCdn",
            link: link,
            type: "mkv",
          });
          break;

        default:
          if (link?.includes(".mkv") || link?.includes("?token=")) {
            const serverName = "CF Worker";
            streamLinks.push({ server: serverName, link: link, type: "mkv" });
          }
          break;
      }
    }

    for (const stream of await Promise.all(pendingMirrors.values())) {
      if (stream && !streamLinks.some(({ link }) => link === stream.link)) {
        streamLinks.push(stream);
      }
    }

    let preferredServer = "auto";
    try {
      const specificKey = providerValue
        ? `${providerValue}_preferredDownloadServer`
        : "";
      preferredServer = (
        (specificKey
          ? await providerContext?.kvStore?.get<string>(specificKey)
          : undefined) ||
        (await providerContext?.kvStore?.get<string>("preferredDownloadServer")) ||
        "auto"
      )
        .toLowerCase()
        .trim();
    } catch { }

    const getPriority = (serverName: string = "") => {
      const s = serverName.toLowerCase();
      if (
        isDownload &&
        preferredServer !== "auto" &&
        preferredServer !== "" &&
        s.includes(preferredServer)
      ) {
        return 0;
      }
      if (isDownload) {
        if (s.includes("cf storage") || s.includes("storage") || s.includes("resumable")) return 1;
        if (s.includes("gdrive") || s.includes("google") || s.includes("instant")) return 2;
        if (s.includes("pixeldrain")) return 3;
        if (s.includes("gofile")) return 4;
        if (s.includes("fastdl") || s.includes("fsl")) return 5;
        if (s.includes("hubcdn")) return 6;
        if (s.includes("cf worker") || s.includes("worker") || s.includes("fast cloud")) return 8;
        return 10;
      } else {
        if (s.includes("cf storage") || s.includes("storage")) return 1;
        if (s.includes("cf worker") || s.includes("worker") || s.includes("fast cloud")) return 2;
        if (s.includes("gofile")) return 3;
        if (s.includes("pixeldrain")) return 4;
        if (s.includes("fastdl") || s.includes("fsl")) return 5;
        if (s.includes("hubcdn")) return 6;
        if (s.includes("gdrive") || s.includes("google")) return 7;
        return 10;
      }
    };

    streamLinks.sort((a, b) => getPriority(a.server) - getPriority(b.server));



    console.log("streamLinks", streamLinks);
    return streamLinks;
  } catch (error: any) {
    throwProviderError("HubCloud", `extract ${link}`, error);
  }
}
