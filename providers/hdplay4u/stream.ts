import { Stream, ProviderContext } from "../types";
import { throwProviderError } from "../providerErrors";

const providerName = "HDPlay4u";

export const getStream = async function ({
  link,
  signal,
  providerContext,
}: {
  link: string;
  type?: string;
  signal?: AbortSignal;
  providerContext: ProviderContext;
  isDownload?: boolean;
}): Promise<Stream[]> {
  try {
    const { axios, commonHeaders } = providerContext;
    const response = await axios.get(link, { headers: commonHeaders, signal });
    const html = typeof response.data === "string" ? response.data : "";
    const m3u8 = html.match(/https?:[^"'\s]+\.m3u8[^"'\s]*/i)?.[0];
    if (!m3u8) return [];

    return [
      {
        server: "HDPlay4u",
        link: m3u8.replace(/\\u0026/g, "&").replace(/\\\//g, "/"),
        type: "m3u8",
      },
    ];
  } catch (error) {
    throwProviderError(providerName, "getStream", error);
  }
};
