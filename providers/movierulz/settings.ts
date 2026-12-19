import { ProviderContext, SettingsField } from "../types";

export const getSettingsSchema = async function ({
}: {
  providerContext: ProviderContext;
}): Promise<SettingsField[]> {
  return [
    {
      key: "baseUrlOverride",
      type: "text",
      label: "Custom Domain / Mirror URL",
      placeholder: "https://www.5movierulz.boutique",
      defaultValue: "",
    },
    {
      key: "showTorrents",
      type: "toggle",
      label: "Show torrent qualities",
      description:
        "Also list torrent (magnet) streams for every quality. These need a torrent/debrid setup in the app to play; leave off for playable HLS streams only.",
      defaultValue: false,
    },
  ];
};
