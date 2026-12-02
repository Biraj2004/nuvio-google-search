# Configuration & Settings Guide

## Storage Schema

All user preferences are persisted using the browser's synchronized storage API (`chrome.storage.sync` or fallback `chrome.storage.local`).

| Key | Type | Default Value | Description |
| :--- | :--- | :--- | :--- |
| `enableFabFallback` | `boolean` | `true` | Show the floating shortcut on movie and TV Knowledge Panels. |
| `autoSearchWeb` | `boolean` | `true` | Automatically runs the title search on Nuvio Web. |

---

## Direct Web Launch Behavior

The destination is fixed to `https://nuvio-web-enhanced-rho.vercel.app/`.

When clicking the Nuvio shortcut in Google, DuckDuckGo, or Brave Search, the extension:
1. Gathers the entity title, release year, content type (movie or series), and verified IMDb ID.
2. Formats the search URL targeting `https://nuvio-web-enhanced-rho.vercel.app/search?q={title}&imdb={imdbId}&type={type}&year={year}`.
3. Opens the URL in a new browser tab with zero prompts, zero native protocol handlers, and zero desktop app dependencies.
4. With Auto-Search enabled, the companion script runs search, resolves the exact match, and opens its detail modal automatically.
