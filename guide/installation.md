# Installation and Developer Sideloading Guide

## Pre-Built Release Archives

If you prefer not to build from source, pre-compiled release packages are provided directly in the [`extensions/`](../extensions/) directory:
- `nuvio-google-search-chromium-v1.1.0.zip` (for Chrome, Brave, Edge, Opera, Vivaldi)
- `nuvio-google-search-firefox-v1.1.0.zip` (for Mozilla Firefox)

Each archive contains an internal release directory (e.g. `nuvio-google-search-chromium-v1.1.0/`) with all extension files ready to extract and load.

---

## Quick Start from Source

### Prerequisites
- Python 3.8+ (for building release packages).
- Any modern web browser (Chrome, Brave, Opera, Edge, Firefox).

### 1. Build the Distribution
Run the build script to validate assets and generate browser-specific distributions:

```bash
python scripts/build.py
```

This creates:
- `dist/chromium/`: Ready for Chrome, Brave, Opera, and Microsoft Edge.
- `dist/firefox/`: Ready for Mozilla Firefox.
- `dist/releases/*.zip`: Standalone zip archives for packaging and distribution.

---

## Browser-Specific Instructions

### Google Chrome & Chromium-based Browsers

1. Open Chrome and navigate to:
   ```
   chrome://extensions/
   ```
2. Enable **Developer mode** toggle in the top-right corner.
3. Click **Load unpacked** in the top-left toolbar.
4. Select the `dist/chromium` folder (or directly the `src` folder).
5. The extension "Nuvio for Google Search" will now appear in your extensions list.

---

### Brave Browser

1. Navigate to:
   ```
   brave://extensions/
   ```
2. Enable **Developer mode** in the top-right corner.
3. Click **Load unpacked**.
4. Select the `dist/chromium` folder.

---

### Microsoft Edge

1. Navigate to:
   ```
   edge://extensions/
   ```
2. Toggle on **Developer mode** in the left sidebar.
3. Click **Load unpacked**.
4. Select the `dist/chromium` folder.

---

### Opera & Opera GX

1. Open Opera and navigate to:
   ```
   opera://extensions/
   ```
2. Toggle on **Developer mode** in the top-right corner.
3. Click **Load unpacked**.
4. Select the `dist/chromium` folder.
5. Enable **Allow access to search page results** on the extension card so Opera permits content scripts on Google, DuckDuckGo, and Brave Search.

---

### Mozilla Firefox

1. Open Firefox and navigate to:
   ```
   about:debugging#/runtime/this-firefox
   ```
2. Click **Load Temporary Add-on...**
3. Navigate to the `dist/firefox` directory and select `manifest.json`.
4. The extension will load and remain active for your browsing session.

---

## Updating an Existing Installation

Replace the files in your extracted extension folder with the new package, or rebuild if you loaded from `dist/`. Use **Reload** for the existing extension in your browser’s extensions manager, then refresh any Google Search tabs you already had open.

## Verifying the Installation

1. Search for a known movie or show on [Google Search](https://www.google.com/), [DuckDuckGo](https://duckduckgo.com/), or [Brave Search](https://search.brave.com/), such as **The Mentalist** or **King**.
2. Look for **Watch on Nuvio** near the lower corner. Narrow or short windows show the Nuvio icon.
3. Select the shortcut. It opens `https://nuvio-web-enhanced-rho.vercel.app/` in a new tab and automatically opens the exact title modal.
4. If the shortcut or auto-search is missing, check that site access for `www.google.com`, `duckduckgo.com`, `search.brave.com`, and `nuvio-web-enhanced-rho.vercel.app` is allowed in the extension details (and **Allow access to search page results** in Opera).
