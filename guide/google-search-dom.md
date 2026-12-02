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
6. `h2.qrShPb` (Google Knowledge Panel header)
7. Query input fallback: `input[name="q"], textarea[name="q"]` (with query sanitization).

#### Content Type Classification
The media is classified as `series` if:
- `div[data-attrid^="kc:/tv/tv_program:"]` exists.
- `div[data-attrid*="broadcast_program"]` exists.
- Subtitle contains words: `tv series`, `television series`, `season`, `episodes`.
Otherwise, it defaults to `movie`.

#### IMDb Identification
If an IMDb link is present anywhere within the SERP or Knowledge Panel:
```javascript
const imdbLink = document.querySelector("a[href*='imdb.com/title/tt'], a[href*='m.imdb.com/title/tt']");
const imdbId = imdbLink?.href.match(/title\/(tt\d+)/i)?.[1];
```
This enables exact, 1:1 content resolution via `nuvio:///detail/{contentType}/{imdbId}`.

## Mutation Observer & Dynamic SPA Navigations

Google Search handles user queries dynamically without full page reloads:
- When a user modifies their search in the input bar or clicks auto-complete suggestions, Google performs client-side fetches and swaps `#rcnt` or `#search`.
- The extension attaches a debounced `MutationObserver` on `#rcnt` (or `document.body` if `#rcnt` is absent) with a 150ms debounce window.
- If mutations add elements, `extractMediaMetadata()` re-evaluates the page.
- Existing injected elements are tagged with `.nuvio-injected` and verified by element ID to avoid layout thrashing and duplicate buttons.
