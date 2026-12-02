# Architecture Decision Records (ADRs)

This document records the architectural and design decisions made for the Nuvio for Google Search browser extension.

---

### ADR-001: Manifest V3 Architecture Across Chromium and Gecko

- **Status**: Accepted
- **Context**: Modern browsers require Manifest V3 for new extensions. Chromium browsers (Chrome, Brave, Opera, Edge, Vivaldi) support standard MV3 manifests, while Firefox MV3 requires `browser_specific_settings.gecko.id`.
- **Decision**: Develop against a unified Manifest V3 codebase without a background service worker. Use a build step (`scripts/build.py`) that exports target-specific manifests:
  - `dist/chromium`: Native MV3 manifest copied from `src/manifest.json`.
  - `dist/firefox`: MV3 manifest with `browser_specific_settings.gecko` injected.
- **Consequences**: Single source of truth in `src/`, with automated generation of fully compliant distributions for both browser families without runtime compromises.

---

### ADR-002: Direct Web Client Streaming (Zero Windows App Requirement, Zero Popups)

- **Status**: Accepted (Supersedes prior protocol detection & modal prompt)
- **Context**: Relying on custom Windows desktop protocol schemes (`nuvio://`) and displaying intermediate permission modal prompts introduces unnecessary cognitive load, browser warnings, and launch latency. Users prefer directly streaming movies and series online.
- **Decision**: Streamline the watch action directly to the Nuvio Web streaming client (`https://nuvio-web-enhanced-rho.vercel.app/`):
  1. Clicking "Watch on Nuvio" immediately navigates to Nuvio Web in a new tab.
  2. Bypasses all Windows desktop application protocols, timeouts, and native confirmation gates.
  3. Eliminates all in-page modal dialogs and background scroll interruptions.
- **Consequences**: Instantaneous one-click streaming, zero platform-specific protocol hurdles, zero permission dialog friction, and optimal cross-browser reliability.

---

### ADR-003: Floating Watch Shortcut

- **Status**: Accepted
- **Context**: Adding a provider to Google’s Watch row changes how Google sizes its controls and may wrap labels.
- **Decision**: Use a fixed shortcut with the Nuvio icon and label. Show the icon alone on narrow and short viewports.
- **Consequences**: Google, Netflix, and Stremio keep their original layout and actions.

---

### ADR-004: Knowledge Panel Detection

- **Status**: Accepted
- **Decision**: Detect film, television, and broadcast panels via semantic `data-attrid` prefixes. Observe the document body for panel updates.
- **Consequences**: The shortcut can update when Google swaps the search results dynamically.

---

### ADR-005: Companion Script for Web Client Auto-Search

- **Status**: Accepted
- **Context**: Navigating directly to `https://nuvio-web-enhanced-rho.vercel.app/` should take the user straight to the movie or show results, rather than dropping them on an empty search bar.
- **Decision**: Include a lightweight content script targeting `https://nuvio-web-enhanced-rho.vercel.app/search*` that reads query parameters (`?q=...`), sets `sessionStorage.lastSearchQuery`, and simulates synthetic input events on the search bar to trigger automatic search results.
- **Consequences**: Seamless end-to-end user experience across both desktop and web paths.

---

### ADR-006: Zero External Runtime Dependencies

- **Status**: Accepted
- **Context**: Modern extension security requires avoiding bloated dependency chains and untrusted third-party npm bundles.
- **Decision**: Build the entire extension using native modern JavaScript (ES6+), standard WebExtension APIs, and pure CSS.
- **Consequences**: Zero build friction, instant loading speed, minimal memory footprint, and streamlined review compliance for Chrome Web Store and Firefox Add-ons.

---

### ADR-007: Zero Background Service Worker Architecture

- **Status**: Accepted
- **Context**: Content-script-driven extensions that only inject elements into web pages and open destination URLs upon user click gestures do not require a persistent or event-driven background service worker in Manifest V3. Extensions like Stremio Google Search operate purely as content script extensions.
- **Decision**: Remove the background service worker entirely. Rely directly on DOM content script execution, a direct link that opens in a new tab, and direct `chrome.storage.sync` access from content and UI panels.
- **Consequences**: Zero idle memory overhead, zero service worker wakeups, no "Inspect views: service worker (Inactive)" badge in `chrome://extensions`, and maximum responsiveness.
