# Cross-Browser Compatibility Guide

## Supported Browsers

The extension is architected to run across all major modern browser engines:

| Browser | Engine | Manifest Support | Status |
| :--- | :--- | :--- | :--- |
| **Google Chrome** | Chromium | Manifest V3 | Fully Supported |
| **Brave** | Chromium | Manifest V3 | Fully Supported |
| **Microsoft Edge** | Chromium | Manifest V3 | Fully Supported |
| **Opera / Opera GX** | Chromium | Manifest V3 | Fully Supported |
| **Vivaldi** | Chromium | Manifest V3 | Fully Supported |
| **Mozilla Firefox** | Gecko | Manifest V3 | Fully Supported |

## Key Platform Differences & Handling

### 1. Pure Zero-Overhead Content Script Architecture
- **Unified Across All Engines (Chromium & Firefox)**:
  Nuvio requires zero background service workers or background scripts.
  - No background memory overhead or idle wakeups.
  - Direct web launch uses a link that opens in a new tab.
  - Direct storage access via standard WebExtension `storage.sync` APIs.
  - Firefox distribution only requires adding `browser_specific_settings.gecko.id` to `manifest.json`, which `scripts/build.py` handles automatically.

### 2. API Namespace (`chrome.*` vs `browser.*`)
To ensure zero dependency on external node modules while remaining 100% compliant:
- `src/utils/browser-polyfill.js` exposes `window.nuvioBrowser`.
- Wraps callback-based Chromium methods in native JavaScript Promises.
- Maps `nuvioBrowser.storage.sync` with automatic fallback to `nuvioBrowser.storage.local` if synchronization quotas are exceeded or disabled by browser policies.

### 3. Site Access

- `https://www.google.com/search*` loads the Google Search integration.
- `https://duckduckgo.com/*` loads the DuckDuckGo integration when a `?q=` query is active.
- `https://search.brave.com/search*` loads the Brave Search integration.
- `https://nuvio-web-enhanced-rho.vercel.app/search*` loads the companion script on the enhanced site’s search route.
- `https://www.google.com/*`, `https://duckduckgo.com/*`, and `https://search.brave.com/*` in `web_accessible_resources` allow those search pages to display the shortcut icon.
- The content-script matches supply the extension’s site access. The only API permission is `storage`.
- In **Opera / Opera GX**, ensure **Allow access to search page results** is enabled on `opera://extensions/` so Opera does not suppress search-engine content scripts.
- In **Mozilla Firefox**, `browser_polyfill.js` handles Promise-based `browser.storage.sync` with automatic `storage.local` fallback when Sync is unavailable, and `nuvio-web.js` falls back cleanly across `fetch` and `content.fetch`.

Google announced that it would redirect country-domain traffic to `google.com`. Where a regional URL still serves search results directly, use `https://www.google.com/` to get the shortcut. [Google’s Search domain update](https://blog.google/products-and-platforms/products/search/country-code-top-level-domains/)
