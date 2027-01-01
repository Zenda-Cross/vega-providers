Zenda-X providers

## How to add in vega app
1. Go to Settings > Provider Manager > Available Providers.
2. Enter ```Zenda-Cross``` or ```https://github.com/Zenda-Cross/vega-providers```

### or

<a href="https://vega.8man.in/add-source">
  <img width="341" height="56" alt="Click to Add Provider" src="https://github.com/user-attachments/assets/803654a2-12e4-4331-a835-cd4846e7a6ba" />
</a>

***
<a href="https://vega.8man.in/add-source?url=https%3A%2F%2Fcdn.jsdelivr.net%2Fgh%2FZenda-Cross%2Fvega-providers%40main%2Fmanifest-nsfw.json&name=Zenda-Cross%20(NSFW)">
  <img width="341" height="56 alt="Click to add NSFW Providers" src="https://github.com/user-attachments/assets/8c2182cd-5e81-4f49-aeea-ab6bd7af95fd" />
</a>



---


## How to add in Nuvio (experimental)
1. Open Nuvio and go to **Settings > Content & Discovery > Plugins**.
2. Tap **Add Repository** and paste this manifest URL:
   ```text
   https://raw.githubusercontent.com/Zenda-Cross/vega-providers/nuvio/manifest.json
   ```
3. Sync/enable the providers you want. Tap **Refresh** on the repository whenever you want to pull the latest updates.

### Notes
- The `nuvio` branch is auto-generated from `main` via GitHub Actions whenever providers, `manifest.json`, `urls.json`, or `compatibility/nuvio/` change (including automated URL rotation updates).
- Includes enabled TMDB movie/TV providers (39 currently). Non-TMDB/utility and login-gated providers (`liveTv`, `youtube`, `internetArchive`, `torrentio`, `kartoons`) are skipped.
- Nuvio has no WebView, so if a provider hits a live Cloudflare/WAF challenge it skips cleanly and returns no streams.
- To build and test the Nuvio bundles locally:
  ```bash
  npm run build:nuvio
  node --test tests/nuvio-adapter.test.cjs
  ```


---


<!-- <a href="https://vega-app.in/donate">
  <img width="197" height="59" alt="Click to Add Provider" src="https://github.com/user-attachments/assets/4547c759-3561-4429-bd30-3ce7913a0a69" />
</a> -->


## DMCA Notice
We issue this notice to clarify that this repository operates like standard web browsers by retrieving video files from the Internet and do not, by themselves, contravene the Digital Millennium Copyright Act (17 U.S.C. §§ 1201–1205, 17 U.S.C. § 512) or other applicable law. Any content accessed through this addon is provided by third-party websites or file hosts and is not hosted, controlled, or maintained on this repository. Pursuant to the DMCA, copyright owners seeking removal of infringing material should follow the notice-and-takedown procedures set forth in 17 U.S.C. §§ 1201–1205, 17 U.S.C. § 512. If you believe any content accessed via the addon infringed intellectual property rights, please direct your complaints to the hosting websites or file hosts rather than to this repository.
