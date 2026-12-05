# Google Search DOM Reverse Engineering & Selectors

## Google Knowledge Graph Architecture

Google Search serves rich entity cards (Knowledge Panels) for films, television series, and broadcast programs. These cards do not use standard semantic class names, as Google employs randomized hash classes (e.g. `.wDYxhc`, `.qrShPb`) that rotate between builds. Instead, Google relies on stable semantic attributes known as `data-attrid`.

## Knowledge Panel Detection

The extension checks for the film, TV, or broadcast program `data-attrid` prefix. It mounts a fixed link directly on the document body, outside Google’s Watch row. A debounced observer updates the link or removes it when the current result changes.

## Entity Metadata Selectors

#### Title Extraction
The title is resolved in priority order:
1. `div[data-attrid="title"]`
2. `div[data-attrid="kc:/film/film:title"]`
3. `div[data-attrid="kc:/tv/tv_program:title"]`
4. `h2[data-attrid="title"]`
5. `div[data-attrid*="title"] h2`
6. `.qrShPb` (Google Knowledge Panel header)
7. Query input fallback: `input[name="q"], textarea[name="q"]` (with query sanitization).

#### Content Type Classification
The media is classified as `series` if:
- `div[data-attrid^="kc:/tv/tv_program:"]` exists.
- `div[data-attrid*="broadcast_program"]` exists.
- Subtitle contains words: `tv series`, `television series`, `season`, `episodes`.
Otherwise, it defaults to `movie`.

#### IMDb Identification
Verified `imdb.com/title/tt...` links inside the Knowledge Panel / Infobox are preferred before organic SERP links, rejecting non-`imdb.com` domains and `/name/nm...` person links:
```javascript
const imdbLink = document.querySelector("a[href*='imdb.com/title/tt']");
// Validated via extractImdbIdFromHref() against imdb.com hostname and /title/tt... path
```
This enables exact, 1:1 content resolution when constructing `https://nuvio-web-enhanced-rho.vercel.app/search?q={title}&imdb={imdbId}&type={contentType}&year={year}`.

## Brave Search & DuckDuckGo Selectors

- **Brave Search (`https://search.brave.com/search*`)**:
  - Container: `#infobox` / `#infobox-snippet`
  - Title: `.infobox-header-title a`, `.infobox-header-title`, or `header .desktop-heading-h3`
  - Subtitle: `header .t-tertiary`
  - Guarded to activate only when `#infobox` contains a verified `/title/tt...` IMDb link, film/series subtitle terms, or media action tabs (`Cast` + `Watch`/`Trailer`/`Seasons`/`Episodes`).
- **DuckDuckGo (`https://duckduckgo.com/*` with `?q=`)**:
  - Container: `[data-testid='about-redesign']`, `[data-testid='about-pole-redesign']`, `[data-testid='about-infobox']`, or `.module--about` (scoped up to `[data-testid='sidebar']` / card container)
  - Title & Subtitle: `h2` / `.module__title` and `h2 + p` / `header p`
  - Guarded to activate only when the panel contains a verified `/title/tt...` IMDb link, film/series subtitle terms, or media infobox labels (`Directed by`, `Running time`, `Box office`, `No. of seasons`, `Original network`, `Where To Watch`).

## Mutation Observer & Dynamic SPA Navigations

Google Search handles user queries dynamically without full page reloads:
- When a user modifies their search in the input bar or clicks auto-complete suggestions, Google performs client-side fetches and swaps the Knowledge Panel DOM.
- The extension attaches a `MutationObserver` on `document.body` (`childList`, `subtree`, `characterData`), plus `popstate` and `hashchange` listeners. The first scan runs as soon as settings load. Dynamic scans share a 100 ms minimum interval and skip mutations caused by inserting the shortcut.
- When mutations occur, `extractMediaMetadata()` re-evaluates the page.
- The injected shortcut is tagged with `.nuvio-injected` and `#nuvio-floating-action-pill` so its `href` updates in place or removes cleanly without duplicating nodes.
