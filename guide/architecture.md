# Architecture Documentation

## Overview

The Nuvio for Google Search extension integrates Nuvio streaming access into Google Search Knowledge Panels for movies and television series. It provides a direct one-click web streaming pipeline: clicking "Watch on Nuvio" opens the title directly in the Nuvio Web client (`https://nuvio-web-enhanced-rho.vercel.app/`) with automated search query execution, requiring zero desktop applications and zero popups.

## System Architecture

<p align="center">
  <img src="../assets/diagrams/search-launch-flow.svg" alt="Nuvio for Google Search Architecture Flow" width="880" />
</p>

## Component Breakdown

### 1. Search Engine Content Script (`src/content/google.js`)
- **Matches**: `https://www.google.com/search*`, `https://duckduckgo.com/*`, and `https://search.brave.com/search*`.
- **Metadata Extraction**: Scrapes the current page for verified IMDb ID (`tt\d+`), entity title, media type (`movie` vs `series`), and release year while ignoring non-media infoboxes.
- **Floating shortcut**: Adds a fixed link to the viewport on movie and TV panels. Native search controls stay in their original containers.
- **Mutation observer**: Monitors `document.body` to update or remove the shortcut on dynamic SPA searches.

### 2. Direct Web Launcher (`src/utils/protocol-launcher.js`)
- Formats destination search URL: `https://nuvio-web-enhanced-rho.vercel.app/search?q={query}&imdb={imdbId}&type={contentType}&year={year}`.
- Sets the destination for the shortcut, which opens in a new tab.
- Operates with zero desktop application checks, zero in-page prompt dialogs, and zero background thread overhead.

### 3. Companion Content Script (`src/content/nuvio-web.js`)
- Activates on `https://nuvio-web-enhanced-rho.vercel.app/search*`.
- Parses incoming launch parameters (`q`, `imdb`, `type`, `year`).
- Fills the search input and matches cards against the freshly completed, scoped search results. Exact IMDb or TMDB IDs identify standard titles. For Kitsu series, [AniZip](https://ani.zip/) verifies the public Kitsu ID against IMDb, media type, title, and the premiere year before the extension opens the add-on card. A plain title link can auto-open only when title, year, and media type identify one result. Ambiguous results stay visible for manual selection.

### 4. Status Version Responder (`src/content/status.js`)
- Runs on `https://nuvio-web-enhanced-rho.vercel.app/*` at `document_start`.
- Listens only for same-page requests carrying a matching request UUID from the Nuvio Web **Extensions** page and replies with `chrome.runtime.getManifest().version`, enabling exact installed version display without background workers or broad permissions.

### 5. Storage & Preference Layer (`src/utils/storage.js`)
- Wraps `chrome.storage.sync` with automatic fallback to `chrome.storage.local`.
- Directly accessible from content scripts, popup, and options page without requiring a background service worker.
- Persists user preferences:
  - `enableFabFallback`: `true`.
  - `autoSearchWeb`: `true`.

### 6. User Interface Panels
- **Popup (`src/popup/`)**: Displays active extension status, current target URL, direct "Open Nuvio Web" button, and settings access.
- **Options (`src/options/`)**: Toggles for showing the floating Google Search shortcut (`enableFabFallback`) and auto-triggering search on Nuvio Web (`autoSearchWeb`).
