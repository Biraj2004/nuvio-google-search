/**
 * Content script injected into Google Search.
 * Detects movie and series Knowledge Panels and injects Nuvio watch buttons.
 */
(function () {
  'use strict';

  if (window.location.pathname !== '/search') return;

  const SHORTCUT_ID = 'nuvio-floating-action-pill';
  const HIDE_AFTER_PX = 150;
  const MEDIA_PANEL = [
    "[data-attrid^='kc:/film/film:']",
    "[data-attrid^='kc:/tv/tv_program:']",
    "[data-attrid^='kc:/broadcast/broadcast_program:']"
  ].join(', ');

  let debounceTimer;
  let shortcutHidden = false;
  let observer = null;
  let onScroll = null;

  function isContextValid() {
    const nb = window.nuvioBrowser;
    if (!nb) return false;
    if (typeof nb.isContextValid === 'function') return nb.isContextValid();
    return true;
  }

  function teardown() {
    if (debounceTimer) {
      clearTimeout(debounceTimer);
      debounceTimer = null;
    }
    if (observer) {
      observer.disconnect();
      observer = null;
    }
    if (onScroll) {
      window.removeEventListener('scroll', onScroll);
      onScroll = null;
    }
    window.removeEventListener('popstate', scheduleInject);
    window.removeEventListener('hashchange', scheduleInject);
    try {
      window.nuvioBrowser?.raw?.storage?.onChanged?.removeListener(scheduleInject);
    } catch (e) {
      // Ignore invalidated extension context during listener cleanup
    }
  }

  /**
   * Helper to clean search query into a likely title.
   */
  function cleanSearchQuery(query) {
    if (!query) return '';
    return query
      .replace(/\b(where\s+to\s+watch|watch|streaming|stream|free\s+online|movie|film|series|tv\s+show|season|episode|online|full)\b/gi, '')
      .replace(/\s{2,}/g, ' ')
      .trim();
  }

  /**
   * Extract movie or TV show metadata from the current Google search DOM.
   */
  function extractMediaMetadata() {
    // 1. Detect IMDb code if present on the page
    let imdbId = null;
    const imdbLink = document.querySelector("a[href*='imdb.com/title/tt'], a[href*='m.imdb.com/title/tt']");
    if (imdbLink && imdbLink.href) {
      const match = imdbLink.href.match(/title\/(tt\d+)/i);
      if (match) {
        imdbId = match[1];
      }
    }

    // 2. Detect Content Type (movie vs series/tv)
    let contentType = 'movie';
    const isSeriesContainer = document.querySelector(
      "div[data-attrid^='kc:/tv/tv_program:'], div[data-attrid*='tv_program'], div[data-attrid*='broadcast_program']"
    );
    const subtitleText = (document.querySelector("div[data-attrid='subtitle'], div[data-attrid*='subtitle']")?.textContent || '').toLowerCase();

    if (
      isSeriesContainer ||
      subtitleText.includes('tv series') ||
      subtitleText.includes('television series') ||
      subtitleText.includes('season') ||
      subtitleText.includes('episodes')
    ) {
      contentType = 'series';
    }

    // 3. Extract Title
    let title = null;
    const titleCandidates = [
      document.querySelector("div[data-attrid='title']"),
      document.querySelector("div[data-attrid='kc:/film/film:title']"),
      document.querySelector("div[data-attrid='kc:/tv/tv_program:title']"),
      document.querySelector("h2[data-attrid='title']"),
      document.querySelector("div[data-attrid*='title'] h2"),
      document.querySelector(".qrShPb"),
      document.querySelector("div[role='heading'][aria-level='2']")
    ];

    for (const el of titleCandidates) {
      if (el && el.textContent && el.textContent.trim()) {
        const text = el.textContent.trim();
        // Skip generic headers
        if (!text.toLowerCase().includes('result') && !text.toLowerCase().includes('search')) {
          title = text;
          break;
        }
      }
    }

    // Fallback: extract from search query input
    if (!title) {
      const searchInput = document.querySelector("input[name='q'], textarea[name='q']");
      if (searchInput && searchInput.value) {
        title = cleanSearchQuery(searchInput.value);
      }
    }

    // 4. Extract Release Year
    let year = null;
    if (subtitleText) {
      const yearMatch = subtitleText.match(/\b(19\d{2}|20\d{2})\b/);
      if (yearMatch) {
        year = parseInt(yearMatch[1], 10);
      }
    }

    // Return null if neither title nor IMDb could be resolved
    if (!title && !imdbId) {
      return null;
    }

    return {
      title: title || (contentType === 'series' ? 'TV Show' : 'Movie'),
      year: year,
      contentType: contentType,
      imdbId: imdbId
    };
  }

  function createShortcut(href) {
    const link = document.createElement('a');
    link.id = SHORTCUT_ID;
    link.className = 'nuvio-fab nuvio-injected';
    link.classList.toggle('nuvio-fab-hidden', shortcutHidden);
    link.href = href;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.setAttribute('aria-label', 'Watch on Nuvio');
    link.title = 'Watch on Nuvio';

    const img = document.createElement('img');
    img.src = window.nuvioBrowser.runtime.getURL('icons/nuvio-provider-32.png');
    img.alt = '';
    img.width = 22;
    img.height = 22;

    const label = document.createElement('span');
    label.textContent = 'Watch on Nuvio';

    link.append(img, label);
    return link;
  }

  async function injectNuvio() {
    if (!isContextValid()) {
      teardown();
      return;
    }

    const existing = document.getElementById(SHORTCUT_ID);
    if (!document.querySelector(MEDIA_PANEL)) {
      existing?.remove();
      return;
    }

    const settings = window.NuvioStorage ? await window.NuvioStorage.getSettings() : {};
    if (!isContextValid()) {
      teardown();
      return;
    }

    const media = settings.enableFabFallback !== false ? extractMediaMetadata() : null;
    if (!media || !document.querySelector(MEDIA_PANEL)) {
      document.getElementById(SHORTCUT_ID)?.remove();
      return;
    }

    const href = window.NuvioLauncher.buildWebUrl(media);
    const shortcut = document.getElementById(SHORTCUT_ID);
    if (!shortcut) document.body.append(createShortcut(href));
    else if (shortcut.href !== href) shortcut.href = href;
  }

  /**
   * Debounced runner to avoid excessive DOM queries during rapid mutations.
   */
  function scheduleInject() {
    if (!isContextValid()) {
      teardown();
      return;
    }
    if (debounceTimer) {
      clearTimeout(debounceTimer);
    }
    debounceTimer = setTimeout(() => {
      injectNuvio();
    }, 150);
  }

  /**
   * Initialize observer and event listeners.
   */
  function init() {
    if (!isContextValid()) return;

    // Initial run
    scheduleInject();

    // The fixed shortcut is outside the Watch row and survives panel redraws.
    observer = new MutationObserver(scheduleInject);
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
    try {
      window.nuvioBrowser?.raw?.storage?.onChanged?.addListener(scheduleInject);
    } catch (e) {
      // Ignore if context is already invalid
    }

    let previousY = Math.max(0, window.scrollY);
    onScroll = () => {
      const y = Math.max(0, window.scrollY);
      if (y === previousY) return;
      const shouldHide = y > HIDE_AFTER_PX && y > previousY;
      previousY = y;
      if (shouldHide === shortcutHidden) return;

      shortcutHidden = shouldHide;
      document.getElementById(SHORTCUT_ID)?.classList.toggle('nuvio-fab-hidden', shouldHide);
    };
    window.addEventListener('scroll', onScroll, { passive: true });

    // Listen to history navigation
    window.addEventListener('popstate', scheduleInject);
    window.addEventListener('hashchange', scheduleInject);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
