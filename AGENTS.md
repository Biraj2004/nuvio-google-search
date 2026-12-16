# AGENTS.md

## Repository Overview

`nuvio-google-search` is an open-source browser extension that integrates Nuvio streaming options directly into Google Search results for movies and television series. It launches titles directly in the Nuvio Web client (`https://nuvio-web-enhanced-rho.vercel.app/`) with automated search query execution, with zero Windows app requirements and zero intrusive popups.

## Project Principles

1. **No Emojis**: Do not use emojis in UI elements, user-facing text, markdown documentation, code comments, or commit messages. Maintain clean, professional typography.
2. **Unslop**: Write clean, concise, production-grade code. Avoid bloated marketing buzzwords, boilerplate wrappers, and artificial fluff.
3. **Zero External Runtime Dependencies**: All runtime extension code must remain vanilla modern JavaScript (ES6+), standard WebExtension APIs, and pure CSS. Do not introduce npm bundle dependencies into `src/`.
4. **Cross-Browser Compatibility**: Support Chrome, Brave, Opera, Microsoft Edge, Vivaldi, and Mozilla Firefox seamlessly via unified Manifest V3 design.
5. **Robust Error Boundaries**: Never break or interfere with Google Search's native functionality. Isolate all injected styles and scripts.

## Directory Structure

```
nuvio-google-search/
├── .github/
│   └── workflows/
│       └── build.yml               # Automated CI build and release workflow
├── .gitignore                      # Git ignore patterns
├── AGENTS.md                       # Agent & developer instructions (this file)
├── LICENSE                         # MIT License
├── README.md                       # Root open-source documentation
├── assets/
│   ├── diagrams/
│   │   └── search-launch-flow.svg  # Web launch & status flow diagram
│   ├── logo.png                    # 512x512 master extension logo
│   └── logo.svg                    # Vector master logo
├── extensions/                     # Packaging instructions (latest release zips on GitHub Releases)
│   └── README.md                   # Archive manifest and instructions
├── guide/                          # Comprehensive technical guides
│   ├── architecture.md             # System design and component data flow
│   ├── configuration.md            # Storage schema and option keys
│   ├── cross-browser-compatibility.md # Browser engine nuances and polyfills
│   ├── decisions.md                # Architecture Decision Records (ADRs)
│   ├── design.md                   # Visual design tokens and UI specs
│   ├── google-search-dom.md        # Google Knowledge Panel DOM selectors
│   └── installation.md             # Sideloading and developer installation
├── src/                            # Extension source files (Manifest V3)
│   ├── manifest.json               # Root extension manifest
│   ├── content/
│   │   ├── google.js               # Google SERP content script
│   │   ├── google.css              # Styles for injected cards and buttons
│   │   ├── nuvio-web.js            # Companion script for Nuvio Web client
│   │   └── status.js               # Version status responder for Nuvio Web /extensions
│   ├── icons/
│   │   ├── icon-16.png             # 16x16 icon
│   │   ├── icon-32.png             # 32x32 icon
│   │   ├── icon-48.png             # 48x48 icon
│   │   ├── icon-128.png            # 128x128 icon
│   │   ├── icon-256.png            # 256x256 icon
│   │   ├── icon.svg                # Vector SVG icon
│   │   ├── nuvio-provider-16.png   # 16x16 provider shortcut icon
│   │   ├── nuvio-provider-32.png   # 32x32 provider shortcut icon
│   │   ├── nuvio-provider-48.png   # 48x48 provider shortcut icon
│   │   ├── nuvio-provider-128.png  # 128x128 provider shortcut icon
│   │   └── nuvio-provider-256.png  # 256x256 provider shortcut icon
│   ├── options/
│   │   ├── options.html            # Extension options page
│   │   ├── options.css             # Options styling
│   │   └── options.js              # Options controller
│   ├── popup/
│   │   ├── popup.html              # Extension toolbar popup
│   │   ├── popup.css               # Popup styling
│   │   └── popup.js                # Popup controller
│   └── utils/
│       ├── browser-polyfill.js     # Unified chrome.* and browser.* wrapper
│       ├── protocol-launcher.js    # Direct Web launcher and URL builder
│       └── storage.js              # chrome.storage synchronization layer
├── scripts/
│   └── build.py                    # Build script generating dist/ and release zips
├── tests/
│   └── test_runner.py              # Automated test suite (manifest, syntax, DOM, zips)
└── dist/                           # Generated builds (git ignored)
    ├── chromium/                   # Chrome, Brave, Edge, Opera unpacked dist
    ├── firefox/                    # Firefox Gecko MV3 unpacked dist
    └── releases/                   # Zip packages for distribution
```

## Direct Web Launch Mechanics

When a user clicks "Watch" or "Watch on Nuvio":
1. **Metadata Resolution**: Scrapes title, release year, media type (`movie` vs `series`), and verified IMDb ID (`tt\d+`) across Google Search, DuckDuckGo, and Brave Search.
2. **Direct Web Navigation**: Immediately constructs the targeted search URL for `https://nuvio-web-enhanced-rho.vercel.app/` (`/search?q=<title>&imdb=<id>&type=<type>&year=<year>`) and opens it in a new tab.
3. **Companion Auto-Search & Exact Detail Open**: On `nuvio-web-enhanced-rho.vercel.app`, the companion content script automatically populates the search input, resolves the exact match via IMDb/TMDB (or year + type fallback), and opens the exact detail modal.
4. **Zero Friction**: No Windows desktop app protocol schemes (`nuvio://`), no detection timeouts, and no in-page permission popups.

## Manifest Site Access

- Keep static content-script matches limited to HTTPS search pages on `www.google.com`, `duckduckgo.com`, `search.brave.com`, and `nuvio-web-enhanced-rho.vercel.app`.
- Keep the API permissions limited to `storage`. The only web-accessible asset is `icons/nuvio-provider-32.png` on those search engine origins.

## Google Search DOM Strategy

- Never rely on single obfuscated class names (e.g. `.wDYxhc`). Use `data-attrid` attributes:
  - `div[data-attrid^="kc:/film/film:"]`
  - `div[data-attrid^="kc:/tv/tv_program:"]`
- Use `.nuvio-injected` and `#nuvio-floating-action-pill` for the fixed shortcut. Mount it outside Google’s Watch row so provider controls keep their original layout.
- Scan once as soon as the shortcut setting is loaded. Coalesce dynamic page mutations with a 100 ms minimum interval between scans.

## Build and Validation Commands

To execute the automated test suite:
```bash
python tests/test_runner.py
```

To build and package the extension:
```bash
python scripts/build.py
```

The script:
1. Validates that every file declared in `manifest.json` exists on disk.
2. Generates `dist/chromium/` and `dist/firefox/`.
3. Compiles production release zip archives in `extensions/` (and mirrors them in `dist/releases/`), ensuring all files are stored inside a versioned top-level subfolder for clean extraction.

## Conventional Commit Standards

All commits must follow the Conventional Commits specification:
- `feat: <description>` for new features
- `fix: <description>` for bug fixes
- `docs: <description>` for documentation changes
- `refactor: <description>` for code restructuring
- `style: <description>` for visual adjustments
- `chore: <description>` for maintenance or build changes
