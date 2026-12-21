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
      placeholder: "https://v7.olamovies.mov",
      defaultValue: "",
    },
  ];
};
