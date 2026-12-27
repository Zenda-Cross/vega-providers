import { DownloadOption, ProviderContext, Stream, TextTracks } from "../types";
import { KAA_HEADERS as defaultHeaders, resolveKaaBaseUrl } from "./baseUrl";

const hlsAttribute = (line: string, name: string): string | undefined => {
  const match = line.match(new RegExp(`[:,]\\s*${name}=("([^"]*)"|[^,]*)`));
  return match ? (match[2] ?? match[1]) : undefined;
};

const resolvePlaylistUrl = (target: string, baseUrl: string): string => {
  try {
    return new URL(target, baseUrl).toString();
  } catch {
    return target.startsWith("http")
      ? target
      : baseUrl.substring(0, baseUrl.lastIndexOf("/") + 1) + target;
  }
};

function parseMasterDownloadOptions(
  content: string,
  manifestUrl: string
): {
  downloadOptions: DownloadOption[];
  variants: { quality: string; url: string; bandwidth: number }[];
} {
  const lines = content.split("\n").map((line) => line.trim());
  const audioByGroup = new Map<
    string,
    { name: string; language?: string; uri?: string; isDefault: boolean }[]
  >();

  for (const line of lines) {
    if (!line.startsWith("#EXT-X-MEDIA:")) continue;
    if (hlsAttribute(line, "TYPE") !== "AUDIO") continue;
    const groupId = hlsAttribute(line, "GROUP-ID");
    if (!groupId) continue;
    const rawUri = hlsAttribute(line, "URI");
    const name =
      hlsAttribute(line, "NAME") ||
      hlsAttribute(line, "LANGUAGE") ||
      "Audio";
    const language = hlsAttribute(line, "LANGUAGE");
    const isDefault =
      hlsAttribute(line, "DEFAULT") === "YES" ||
      hlsAttribute(line, "AUTOSELECT") === "YES";
    const list = audioByGroup.get(groupId) || [];
    list.push({
      name,
      language,
      uri: rawUri ? resolvePlaylistUrl(rawUri, manifestUrl) : undefined,
      isDefault,
    });
    audioByGroup.set(groupId, list);
  }

  const variants: {
    quality: string;
    url: string;
    bandwidth: number;
    audioGroup?: string;
  }[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line.startsWith("#EXT-X-STREAM-INF")) continue;
    const resMatch = line.match(/RESOLUTION=\d+x(\d+)/);
    const bwMatch = line.match(/BANDWIDTH=(\d+)/);
    const bandwidth = bwMatch ? parseInt(bwMatch[1], 10) : 0;
    const quality = resMatch ? `${resMatch[1]}p` : "Auto";
    const audioGroup = hlsAttribute(line, "AUDIO");

    let nextUrl = "";
    for (let j = i + 1; j < lines.length; j++) {
      if (lines[j] && !lines[j].startsWith("#")) {
        nextUrl = lines[j];
        break;
      }
    }
    if (!nextUrl) continue;
    variants.push({
      quality,
      url: resolvePlaylistUrl(nextUrl, manifestUrl),
      bandwidth,
      audioGroup,
    });
  }

  variants.sort((a, b) => b.bandwidth - a.bandwidth);

  const downloadOptions: DownloadOption[] = [];
  const usedIds = new Set<string>();
  const makeId = (base: string) => {
    const slug = base.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "option";
    let candidate = slug;
    let suffix = 2;
    while (usedIds.has(candidate)) {
      candidate = `${slug}-${suffix++}`;
    }
    usedIds.add(candidate);
    return candidate;
  };

  for (const variant of variants) {
    const audioTracks = variant.audioGroup
      ? audioByGroup.get(variant.audioGroup) || []
      : [];
    if (audioTracks.length > 0) {
      for (const track of audioTracks) {
        downloadOptions.push({
          id: makeId(`${variant.quality}-${track.language || track.name}`),
          quality: variant.quality,
          audio: track.name,
          link: variant.url,
          ...(track.uri ? { audioLink: track.uri } : {}),
        });
      }
    } else {
      downloadOptions.push({
        id: makeId(variant.quality),
        quality: variant.quality,
        link: variant.url,
      });
    }
  }

  return { downloadOptions, variants };
}

function fixUrl(rawUrl: string, baseUrl: string): string {
  let trimmed = rawUrl.trim();
  if (trimmed.startsWith("https://") || trimmed.startsWith("http://")) {
    trimmed = trimmed.replace(/^(https?:)\/\/+/, "$1//");
  } else if (trimmed.startsWith("//")) {
    trimmed = "https://" + trimmed.replace(/^\/+/, "");
  } else if (trimmed.startsWith("/")) {
    try {
      const u = new URL(baseUrl);
      trimmed = `${u.origin}${trimmed}`;
    } catch {
      trimmed = `${baseUrl}${trimmed}`;
    }
  }
  return trimmed;
}

export const getStream = async function ({
  link,
  signal,
  providerContext,
}: {
  link: string;
  type: string;
  signal?: AbortSignal;
  providerContext: ProviderContext;
}): Promise<Stream[]> {
  const { axios } = providerContext;
  const kaaBaseUrl = await resolveKaaBaseUrl(axios, signal);

  let epApiUrl = link;
  let epParsed: { slug?: string; epNum?: string; epSlug?: string; lang?: string } | null = null;
  if (link.startsWith("{")) {
    try {
      const parsed = JSON.parse(link);
      epParsed = parsed;
      const slug = parsed.slug;
      const epNum = parsed.epNum;
      const epSlug = parsed.epSlug;
      const num = epNum || "1";
      epApiUrl = epSlug
        ? `${kaaBaseUrl}/api/show/${slug}/episode/ep-${num}-${epSlug}`
        : `${kaaBaseUrl}/api/show/${slug}/episode/ep-${num}`;
    } catch {
      // keep as link
    }
  }

  let servers: { name: string; src: string }[] = [];
  try {
    const srvRes = await axios.get(epApiUrl, { headers: defaultHeaders, signal });
    servers = srvRes.data?.servers || [];

    if (servers.length === 0 && epParsed?.slug && epParsed.lang && epParsed.lang !== "ja-JP") {
      try {
        const num = epParsed.epNum || "1";
        const jaRes = await axios.get(
          `${kaaBaseUrl}/api/show/${epParsed.slug}/episodes?page=1&lang=ja-JP`,
          { headers: defaultHeaders, signal }
        );
        const jaEps = jaRes.data?.result || [];
        const matching = jaEps.find(
          (e: any) => String(e.episode_string) === String(num) || String(e.episode_number) === String(num)
        );
        if (matching?.slug) {
          const fallbackRes = await axios.get(
            `${kaaBaseUrl}/api/show/${epParsed.slug}/episode/ep-${num}-${matching.slug}`,
            { headers: defaultHeaders, signal }
          );
          servers = fallbackRes.data?.servers || [];
        }
      } catch {
        // fallback failed
      }
    }
  } catch {
    return [];
  }

  if (servers.length === 0) {
    return [];
  }

  const streams: Stream[] = [];

  for (const srv of servers) {
    if (!srv.src) continue;
    try {
      let src = srv.src;
      if (src.includes("/cat-player/vast")) {
        src = src.replace("/cat-player/vast", "/cat-player/player");
      }
      const playerUrl = fixUrl(src, kaaBaseUrl);
      const playerRes = await axios.get(playerUrl, {
        headers: {
          ...defaultHeaders,
          Referer: `${kaaBaseUrl}/`,
        },
        signal,
      });

      const html = typeof playerRes.data === "string" ? playerRes.data : JSON.stringify(playerRes.data);
      const cleanHtml = html.replace(/&quot;/g, '"');

      // 1. New Player (Manifest-based)
      const manifestMatch =
        cleanHtml.match(/manifest":\[\d+,"(?:https?:)?(\/\/[^"]+)"]/);
      const directManifestMatch =
        manifestMatch || cleanHtml.match(/manifest":\[\d+,"([^"]+)"]/);

      if (directManifestMatch) {
        const rawManifest = directManifestMatch[1].split("\\").join("");
        const manifestUrl = fixUrl(rawManifest, playerUrl);

        let origin = "";
        try {
          origin = new URL(playerUrl).origin;
        } catch {
          origin = kaaBaseUrl;
        }

        const hlsHeaders: Record<string, string> = {
          "User-Agent": defaultHeaders["User-Agent"],
          Origin: origin,
          Referer: playerUrl,
        };

        // Extract subtitles
        const subtitles: TextTracks = [];
        const trackRegex =
          /"language":\[\d+,"([^"]+)"][^}]+?"name":\[\d+,"([^"]+)"][^}]+?"src":\[\d+,"([^"]+)"]/g;
        let tMatch;
        while ((tMatch = trackRegex.exec(cleanHtml)) !== null) {
          const lang = tMatch[1];
          const subName = tMatch[2];
          const subSrc = tMatch[3].split("\\").join("");
          const subUrl = fixUrl(subSrc, playerUrl);
          const proxyUrl = `https://fetch.1proxy.workers.dev/fetch?url=${encodeURIComponent(
            subUrl
          )}&headers=${encodeURIComponent(JSON.stringify(hlsHeaders))}`;

          const isSrt = subUrl.toLowerCase().includes(".srt");
          subtitles.push({
            title: `${subName} (${lang})`,
            language: lang,
            type: isSrt ? "application/x-subrip" : "text/vtt",
            uri: proxyUrl,
          });
        }

        if (manifestUrl.includes(".m3u8")) {
          const autoStream: Stream = {
            server: `${srv.name} (Auto)`,
            link: manifestUrl,
            type: "m3u8",
            quality: "auto",
            subtitles: subtitles.length > 0 ? subtitles : undefined,
            headers: hlsHeaders,
          };
          streams.push(autoStream);

          // Try fetching master m3u8 to populate downloadOptions and sub-streams
          try {
            const m3u8Res = await axios.get(manifestUrl, {
              headers: hlsHeaders,
              signal,
            });
            const m3u8Text =
              typeof m3u8Res.data === "string"
                ? m3u8Res.data
                : String(m3u8Res.data || "");
            const { downloadOptions, variants } = parseMasterDownloadOptions(
              m3u8Text,
              manifestUrl
            );
            if (downloadOptions.length > 0) {
              autoStream.downloadOptions = downloadOptions;
            }
            for (const variant of variants) {
              streams.push({
                server: `${srv.name} (${variant.quality})`,
                link: variant.url,
                type: "m3u8",
                quality: variant.quality,
                subtitles: subtitles.length > 0 ? subtitles : undefined,
                headers: hlsHeaders,
              });
            }
          } catch {
            // Master stream is already present in streams list
          }
        } else if (manifestUrl.includes(".mpd") || playerUrl.includes("type=dash")) {
          streams.push({
            server: `${srv.name} (DASH)`,
            link: manifestUrl,
            type: "dash" as any,
            quality: "auto",
            subtitles: subtitles.length > 0 ? subtitles : undefined,
            headers: hlsHeaders,
          });
        }
        continue;
      }

      // 2. Old Player fallback (JSON source list)
      const sourcesMatch = cleanHtml.match(/sources:\s*(\[[^\]]+\])/);
      if (sourcesMatch) {
        try {
          const sources = JSON.parse(sourcesMatch[1]);
          for (const s of sources) {
            if (s.file) {
              const streamUrl = fixUrl(s.file, playerUrl);
              streams.push({
                server: `${srv.name} (${s.label || "default"})`,
                link: streamUrl,
                type: streamUrl.includes(".m3u8") ? "m3u8" : "mp4",
                quality: s.label || "unknown",
              });
            }
          }
        } catch {
          // ignore parse errors
        }
      }
    } catch {
      // server failed, try next
    }
  }

  return streams;
};
