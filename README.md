<div align="center">

<img src="assets/logo.svg" width="96" height="96" alt="Nuvio Logo" />

# Nuvio for Google Search

**Adds a floating Watch on Nuvio shortcut to movie and TV results on Google Search, DuckDuckGo, and Brave Search.**

Directly opens titles in **[Nuvio Web Enhanced](https://nuvio-web-enhanced-rho.vercel.app/)** (`https://nuvio-web-enhanced-rho.vercel.app/`) with exact title resolution, zero desktop app requirements, and zero popups.

[![Version: 1.2.2](https://img.shields.io/badge/Version-1.2.2-111111?style=flat-square)](src/manifest.json)
[![Manifest V3](https://img.shields.io/badge/Manifest-V3-111111?style=flat-square&logo=googlechrome&logoColor=white)](src/manifest.json)
[![License: MIT](https://img.shields.io/badge/License-MIT-111111?style=flat-square)](LICENSE)
[![Search Engines](https://img.shields.io/badge/Search-Google%20|%20DuckDuckGo%20|%20Brave-111111?style=flat-square)](#where-it-works)
[![Cross-Browser](https://img.shields.io/badge/Browsers-Chrome%20|%20Brave%20|%20Edge%20|%20Opera%20|%20Firefox-111111?style=flat-square)](#where-it-works)
[![Zero Dependencies](https://img.shields.io/badge/Dependencies-Zero-111111?style=flat-square)](src/)

---

</div>

## Table of Contents

- [Overview](#overview)
- [Where It Works](#where-it-works)
- [Key Features](#key-features)
- [How It Works](#how-it-works)
- [Quick Start & Installation](#quick-start--installation)
- [Site Access](#site-access)
- [Configuration](#configuration)
- [Documentation Index](#documentation-index)
- [Project Architecture](#project-architecture)
- [Data Sources & Disclaimer](#data-sources--disclaimer)
- [Contributing](#contributing)
- [License](#license)

---

## Overview

When Google Search, DuckDuckGo, or Brave Search shows a movie or TV panel, **Nuvio for Google Search** adds a floating **Watch on Nuvio** shortcut.

Clicking the Nuvio option initiates a direct web streaming pipeline:
1. **Direct Web Launch**: Immediately opens the title inside the [Nuvio Web client](https://nuvio-web-enhanced-rho.vercel.app/) in a new browser tab with `q`, `imdb`, `type`, and `year` context.
2. **Exact Auto-Open**: The companion script searches and opens a verified IMDb or TMDB match. For Kitsu series, it checks the public Kitsu ID through [AniZip](https://ani.zip/) and opens the matched add-on card. Ambiguous results stay open for you to choose.
3. **Zero Friction**: No Windows desktop application schemes, no detection timeouts, and no in-page permission popups.

---

## Where It Works

### 1. Supported Streaming Client

| Target | URL | Behavior |
| :--- | :--- | :--- |
| **Nuvio Web Enhanced** | [`https://nuvio-web-enhanced-rho.vercel.app/`](https://nuvio-web-enhanced-rho.vercel.app/) | All **Watch on Nuvio** launches open directly on `/search`, trigger search automatically, resolve exact IMDb/TMDB/year/type matches, and open the movie or series detail modal. |

### 2. Supported Search Engines

| Search Engine | Supported URL Pattern | Detection & Behavior |
| :--- | :--- | :--- |
| **Google Search** | `https://www.google.com/search*` | Detects movie, TV, and broadcast Knowledge Panels (`data-attrid`), extracts title, release year, type (`movie` / `series`), and verified IMDb ID. *(Regional Google domains such as `google.co.in` should search via `www.google.com`.)* |
| **DuckDuckGo** | `https://duckduckgo.com/*` (active `?q=` searches) | Detects movie and TV About/sidebar panels (`about-redesign`, `about-infobox`), works across SPA searches from the DuckDuckGo homepage, and ignores non-media entities. |
| **Brave Search** | `https://search.brave.com/search*` | Detects movie and TV `#infobox` cards, extracts title, release year, type, and verified IMDb ID, and ignores non-media infoboxes. |

### 3. Supported Browsers

| Browser | Engine | Manifest Format | Notes |
| :--- | :--- | :--- | :--- |
| **Google Chrome** | Chromium | Manifest V3 | Load [the Chromium ZIP](https://github.com/Biraj2004/nuvio-google-search/releases/latest) (`dist/chromium/`). |
| **Brave Browser** | Chromium | Manifest V3 | Load [the Chromium ZIP](https://github.com/Biraj2004/nuvio-google-search/releases/latest) (`dist/chromium/`). |
| **Microsoft Edge** | Chromium | Manifest V3 | Load [the Chromium ZIP](https://github.com/Biraj2004/nuvio-google-search/releases/latest) (`dist/chromium/`). |
| **Opera / Opera GX** | Chromium | Manifest V3 | Load [the Chromium ZIP](https://github.com/Biraj2004/nuvio-google-search/releases/latest) (`dist/chromium/`) and enable **Allow access to search page results** on `opera://extensions/`. |
| **Vivaldi** | Chromium | Manifest V3 | Load [the Chromium ZIP](https://github.com/Biraj2004/nuvio-google-search/releases/latest) (`dist/chromium/`). |
| **Mozilla Firefox** | Gecko (109+) | Manifest V3 (Gecko MV3) | Load [the Firefox ZIP](https://github.com/Biraj2004/nuvio-google-search/releases/latest) (`dist/firefox/`) via `about:debugging#/runtime/this-firefox`. |

---

## Key Features

- **Multi-Engine Knowledge Panel Integration**: Works on Google Search, DuckDuckGo, and Brave Search while keeping native search controls intact.
- **Direct Web Navigation & Exact Detail Open**: Opens `https://nuvio-web-enhanced-rho.vercel.app/` and resolves ambiguous titles (such as `King (2026)`) directly to their detail modal.
- **Companion Auto-Search**: React-compatible automated input dispatch triggers search immediately upon landing on Nuvio Web.
- **Live Extension Status & Version Detection**: `src/content/status.js` responds to same-page UUID checks on Nuvio Web's Extensions page so users see their exact installed version vs missing status.
- **No Popups or Prompts**: Clean, instant one-click streaming experience without dialogs or background scroll interference.
- **Cross-Browser Engine Support**: Manifest V3 compliant across Chromium (Chrome, Brave, Opera, Microsoft Edge, Vivaldi) and Gecko (Mozilla Firefox).
- **Zero Runtime Dependencies**: Written entirely in vanilla JavaScript (ES6+), standard WebExtension APIs, and pure CSS.
- **Accessible High-Contrast Capsule**: Uses a crisp dark capsule with visible keyboard focus outlines and reduced-motion support.
- **Strict Privacy**: Zero tracking, zero telemetry, and zero third-party analytics.

---

## How It Works

<p align="center">
  <img src="assets/diagrams/search-launch-flow.svg" alt="Nuvio for Google Search Web Launch and Status Pipeline" width="880" />
</p>

## Companion Nuvio Ecosystem

| Project | Role | Integration |
| :--- | :--- | :--- |
| **[Nuvio Web Enhanced](https://github.com/Biraj2004/nuvio-web-enhanced)** | Next.js web client & multi-engine player | Receives `?q=&imdb=&type=&year=` launches, opens exact details, and checks extension version on `/extensions`. |
| **[UnifiedMeta (`UNI-Metadata-Sync`)](https://github.com/Biraj2004/UNI-Metadata-Sync)** | Hosted Cloudflare AIOMetadata + AniSync gateway | Supplies unified Kitsu, IMDb, and TMDB catalogs and UTC-safe `+1 TBA` episode rosters inside Nuvio Web ([live](https://uni-metadata-sync.newkid.workers.dev/)). |
| **[Dupur Matinee (`Dupur-Matinee`)](https://github.com/Biraj2004/Dupur-Matinee)** | Rule-based peak Bengali movie catalog (`138` films) | Serves the single `Dupur Bengali Movies` (`dupur.catalog`) daily 70/30 IST shelf inside Nuvio Web ([live](https://dupur-matinee.newkid.workers.dev/)). |
| **[Torbox Library Sync Addon](https://github.com/Biraj2004/torbox-library-sync-addon)** | Personal TorBox Torrent / WebDL / Usenet streamer | Resolves cached TorBox cloud streams inside Nuvio Web and Stremio via HKDF + AES-256-GCM tokens ([live](https://torbox-library-sync-addon.vercel.app/)). |

---

## Quick Start & Installation

### Option A: Install from Pre-Built Packages
Download the current Chromium or Firefox ZIP from [GitHub Releases](https://github.com/Biraj2004/nuvio-google-search/releases/latest).
- **Chromium (Chrome, Brave, Edge, Opera, Vivaldi)**: Extract the Chromium ZIP, open `chrome://extensions/` (or `edge://extensions/`, `brave://extensions/`, `opera://extensions/`), enable **Developer mode**, click **Load unpacked**, and select the extracted folder. In Opera, also enable **Allow access to search page results** on the extension card.
- **Mozilla Firefox**: Extract the Firefox ZIP, open `about:debugging#/runtime/this-firefox`, click **Load Temporary Add-on...**, and select `manifest.json`.

### Option B: Build from Source

1. Clone or download this repository:
   ```bash
   git clone https://github.com/Biraj2004/nuvio-google-search.git
   cd nuvio-google-search
   ```
2. Build the distribution packages:
   ```bash
   python scripts/build.py
   ```
3. Load the generated distributions from `dist/chromium/` or `dist/firefox/`.

### Automated releases

A tested push to the default branch publishes the manifest version if its release does not already exist. Update `src/manifest.json` when preparing a new version. The workflow uploads both browser ZIPs and their SHA-256 checksums. Pull requests and manual dry runs build and test packages without publishing.

Detailed browser-by-browser instructions are documented in the [Installation Guide](guide/installation.md).

---

## Site Access

| Site | Used for |
| :--- | :--- |
| `https://www.google.com/search*` | Detects movie and TV Knowledge Panels on Google Search and displays the floating shortcut. |
| `https://duckduckgo.com/*` | Detects movie and TV About/infobox panels on DuckDuckGo Search and displays the floating shortcut. |
| `https://search.brave.com/search*` | Detects movie and TV infobox panels on Brave Search and displays the floating shortcut. |
| `https://nuvio-web-enhanced-rho.vercel.app/*` | Confirms the installed extension version for same-page pings on the Nuvio Web Extensions page (`src/content/status.js`). |
| `https://nuvio-web-enhanced-rho.vercel.app/search*` | Opens the title search, resolves exact matches, and opens the detail modal when Auto-Search is enabled. |

The browser lists site access by origin. The scripts run on the search pages described above. The extension uses the browser’s `storage` permission for its settings. If your regional Google URL stays on its own domain, search from [Google Search](https://www.google.com/) to use the extension.

## Configuration

The extension includes a toolbar popup and a dedicated Options page:

| Setting | Default | Description |
| :--- | :--- | :--- |
| **Show Floating Shortcut** | `true` | Show the shortcut on movie and TV Knowledge Panels. |
| **Auto-Search Web** | `true` | Pre-populates and triggers search when opening Nuvio Web. |

Full configuration reference available in the [Configuration Guide](guide/configuration.md).

---

## Documentation Index

Comprehensive technical documentation is maintained in the [`guide/`](guide/) directory:

- [Architecture Overview](guide/architecture.md): System diagrams, component lifecycle, and data flows.
- [Architecture Decision Records (ADRs)](guide/decisions.md): Technical trade-offs and decisions.
- [Design Specifications](guide/design.md): Color tokens, typography, and UI components.
- [Google Search DOM Analysis](guide/google-search-dom.md): Reverse engineering Knowledge Panel attributes and selectors.
- [Cross-Browser Compatibility](guide/cross-browser-compatibility.md): Chromium and Firefox Manifest V3 support details.
- [Configuration Reference](guide/configuration.md): Storage keys and customization options.
- [Installation Guide](guide/installation.md): Developer sideloading and packaging guide.
- [Agent & Developer Manual](AGENTS.md): Repository guidelines, code conventions, and maintenance policies.

---

## Project Architecture

```
nuvio-google-search/
├── .github/workflows/build.yml     # Automated CI packaging, testing, and GitHub Releases
├── AGENTS.md                       # Developer & AI Agent instructions
├── LICENSE                         # MIT License
├── README.md                       # Main project documentation
├── assets/
│   ├── diagrams/
│   │   └── search-launch-flow.svg  # End-to-end search launch & ecosystem diagram
│   ├── logo.png
│   └── logo.svg
├── extensions/                     # Packaging reference & legacy offline archives (latest ZIPs on GitHub Releases)
│   └── README.md                   # Packaging reference
├── guide/                          # Technical guides and specifications
│   ├── architecture.md
│   ├── configuration.md
│   ├── cross-browser-compatibility.md
│   ├── decisions.md
│   ├── design.md
│   ├── google-search-dom.md
│   └── installation.md
├── src/                            # Manifest V3 extension source (25 packaged assets)
│   ├── manifest.json
│   ├── content/google.js
│   ├── content/google.css
│   ├── content/nuvio-web.js
│   ├── content/status.js
│   ├── icons/
│   │   ├── icon-*.png
│   │   ├── icon.svg
│   │   └── nuvio-provider-*.png
│   ├── options/
│   ├── popup/
│   └── utils/
│       ├── browser-polyfill.js
│       ├── protocol-launcher.js
│       └── storage.js
├── scripts/
│   └── build.py                    # Build and packaging automation
└── tests/
    ├── shortcut.test.cjs           # Kitsu AniZip verification & shortcut DOM unit tests
    └── test_runner.py              # Automated test suite (manifest, syntax, DOM, zips, 0-emoji guard)
```

---

## Data Sources & Disclaimer

> **Public Data & Non-Ownership Disclaimer:** Movie and series titles, release years, IMDb/TMDB/Kitsu identifiers, and search panels processed by this extension come strictly from publicly available search result pages (Google Search, DuckDuckGo, Brave Search), public metadata APIs ([AniZip](https://ani.zip/)), and your configured [Nuvio Web Enhanced](https://nuvio-web-enhanced-rho.vercel.app/) addons. None of this third-party media data belongs to, is hosted by, or is claimed by the developer (`Biraj Sarkar` / `@Biraj2004`), and no affiliation or endorsement with Google, DuckDuckGo, Brave, IMDb, or TMDB is implied.

- **Client-Side Tooling Only:** This repository provides browser extension scripts only and stores no external media catalog, video files, or user browsing telemetry.
- **Public Upstream Attribution:** All displayed movie/TV metadata and identifiers originate from public third-party search engines and community APIs strictly on an informational basis.

---

## Contributing

Contributions are welcome. Please ensure all contributions adhere to the project standards:
- Strictly no emojis in code, documentation, or commit messages.
- Maintain zero external runtime dependencies.
- Follow Conventional Commits format (`feat:`, `fix:`, `docs:`, `refactor:`, `style:`, `chore:`).
- Run `python tests/test_runner.py` and `python scripts/build.py` prior to submitting pull requests to verify all tests and assets.

---

## License

This project is licensed under the MIT License. See the [LICENSE](LICENSE) file for details.
