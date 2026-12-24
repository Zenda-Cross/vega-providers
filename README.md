My personal providers for the Vega app

<a href="https://vega.8man.in/add-source">
  <img width="341" height="56" alt="Click to Add Provider" src="https://github.com/user-attachments/assets/803654a2-12e4-4331-a835-cd4846e7a6ba" />
</a>

***
<a href="https://vega.8man.in/add-source?url=https%3A%2F%2Fcdn.jsdelivr.net%2Fgh%2FZenda-Cross%2Fvega-providers%40main%2Fmanifest-nsfw.json&name=Zenda-Cross%20(NSFW)">
  <img width="341" height="56 alt="Click to add NSFW Providers" src="https://github.com/user-attachments/assets/8c2182cd-5e81-4f49-aeea-ab6bd7af95fd" />
</a>



---


<a href="https://vega-app.in/donate">
  <img width="197" height="59" alt="Click to Add Provider" src="https://github.com/user-attachments/assets/4547c759-3561-4429-bd30-3ce7913a0a69" />
</a>


## DMCA Notice
We issue this notice to clarify that this repository operate like standard web browsers by retrieving video files from the Internet and do not, by themselves, contravene the Digital Millennium Copyright Act (17 U.S.C. §§ 1201–1205, 17 U.S.C. § 512) or other applicable law. Any content accessed through this addon is provided by third-party websites or file hosts and is not hosted, controlled, or maintained on this repository. Pursuant to the DMCA, copyright owners seeking removal of infringing material should follow the notice-and-takedown procedures set forth in 17 U.S.C. §§ 1201–1205, 17 U.S.C. § 512. If you believe any content accessed via the addon infringed intellectual property rights, please direct your complaints to the hosting websites or file hosts rather than to this repository.


## DRM streams

Providers can return `Stream.drm` for inline ClearKey or license-server DRM.
See [DRM configuration, examples, and platform limits](docs/provider-drm.md).

## Catalog providers & capabilities

Providers can declare optional `capabilities`, configurable catalog `filters`/`customFilters`, enhanced `Post` metadata/IDs, and optional `getDetails()`.
See [Provider capabilities & catalog extensions](docs/provider-capabilities.md).

## Creating providers

Agents can use the [Create a Vega Provider skill](.agents/skills/create-vega-provider/SKILL.md) (`$create-vega-provider`) for the workflow and bundle checks.
