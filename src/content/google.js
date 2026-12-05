/**
 * Content script injected into Google Search, DuckDuckGo, and Brave Search.
 * Detects movie and series info panels and injects the Nuvio watch shortcut.
 */
(function (global) {
  'use strict';

  const SHORTCUT_ID = 'nuvio-floating-action-pill';
  const HIDE_AFTER_PX = 250;
  const SCAN_INTERVAL_MS = 100;
  const GOOGLE_MEDIA_PANEL = [
    "[data-attrid^='kc:/film/film:']",
    "[data-attrid^='kc:/tv/tv_program:']",
    "[data-attrid^='kc:/broadcast/broadcast_program:']"
  ].join(', ');

  const SERIES_RE = /\b(tv\s*series|tv\s*show|television\s*series|television\s*program|miniseries|mini-series|sitcom|web\s*series|anime\s*series|soap\s*opera|season|episodes)\b/i;
  const MOVIE_SUBTITLE_RE = /\b(film|movie|motion\s*picture|documentary\s*film|animated\s*film|anime\s*film|feature\s*film)\b/i;

  let scanTimer = null;
  let lastScanAt = -Infinity;
  let shortcutEnabled = null;
  let settingsRead = 0;
  let shortcutHidden = false;
  let observer = null;
  let onScroll = null;

  function isContextValid() {
    const nb = global.nuvioBrowser;
    if (!nb) return false;
    if (typeof nb.isContextValid === 'function') return nb.isContextValid();
    return true;
  }

  function getSearchEngine(loc) {
    if (!loc) return null;
    const host = String(loc.hostname || '').toLowerCase();
    const path = String(loc.pathname || '');
    if (host === 'www.google.com' && path === '/search') return 'google';
    if (host === 'search.brave.com' && path === '/search') return 'brave';
    if (host === 'duckduckgo.com') {
      const params = new URLSearchParams(loc.search || '');
      if ((params.get('q') || '').trim()) return 'duckduckgo';
    }
    return null;
  }

  function teardown() {
    if (scanTimer !== null) {
      clearTimeout(scanTimer);
      scanTimer = null;
    }
    if (observer) {
      observer.disconnect();
      observer = null;
    }
    if (onScroll && typeof window !== 'undefined') {
      window.removeEventListener('scroll', onScroll);
      onScroll = null;
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('popstate', scheduleInject);
      window.removeEventListener('hashchange', scheduleInject);
    }
    try {
      global.nuvioBrowser?.raw?.storage?.onChanged?.removeListener(onSettingsChanged);
    } catch (e) {
      // Ignore invalidated extension context during listener cleanup
    }
  }

  function cleanSearchQuery(query) {
    if (!query) return '';
    return String(query)
      .replace(/\b(where\s+to\s+watch|watch|streaming|stream|free\s+online|movie|film|series|tv\s+show|season|episode|online|full)\b/gi, '')
      .replace(/\s{2,}/g, ' ')
      .trim();
  }

  function extractYearFromText(text) {
    if (!text) return null;
    const match = String(text).match(/\b(19\d{2}|20\d{2})\b/);
    return match ? parseInt(match[1], 10) : null;
  }

  function extractImdbIdFromHref(href, origin) {
    if (!href) return null;
    try {
      let targetUrl = new URL(href, origin || 'https://www.google.com');
      if (targetUrl.hostname.endsWith('google.com') && targetUrl.pathname === '/url') {
        const inner = targetUrl.searchParams.get('q') || targetUrl.searchParams.get('url');
        if (!inner) return null;
        targetUrl = new URL(inner);
      }
      if (!/(^|\.)imdb\.com$/i.test(targetUrl.hostname)) return null;
      const match = targetUrl.pathname.match(/^\/title\/(tt\d{5,12})(?:\/|$)/i);
      return match ? match[1].toLowerCase() : null;
    } catch (e) {
      return null;
    }
  }

  function findVerifiedImdb(doc, preferredContainer, origin) {
    const imdbSelector = "a[href*='imdb.com/title/tt']";
    if (preferredContainer) {
      for (const link of preferredContainer.querySelectorAll(imdbSelector)) {
        const id = extractImdbIdFromHref(link.getAttribute('href') || link.href, origin);
        if (id) return { imdbId: id, link, inPanel: true };
      }
    }
    for (const link of doc.querySelectorAll(imdbSelector)) {
      const id = extractImdbIdFromHref(link.getAttribute('href') || link.href, origin);
      if (id) return { imdbId: id, link, inPanel: false };
    }
    return { imdbId: null, link: null, inPanel: false };
  }

  function extractGoogleMetadata(doc, origin) {
    const panelEl = doc.querySelector(GOOGLE_MEDIA_PANEL);
    if (!panelEl) return null;

    const panelRoot = panelEl.closest('#rhs, .kp-wholepage') || panelEl.parentElement || panelEl;
    const imdbInfo = findVerifiedImdb(doc, panelRoot, origin || 'https://www.google.com');

    let contentType = 'movie';
    const isSeriesContainer = doc.querySelector(
      "div[data-attrid^='kc:/tv/tv_program:'], div[data-attrid*='tv_program'], div[data-attrid*='broadcast_program']"
    );
    const subtitleText = (doc.querySelector("div[data-attrid='subtitle'], div[data-attrid*='subtitle']")?.textContent || '').trim();

    if (isSeriesContainer || SERIES_RE.test(subtitleText)) {
      contentType = 'series';
    }

    let title = null;
    const titleSelectors = [
      "div[data-attrid='title']",
      "div[data-attrid='kc:/film/film:title']",
      "div[data-attrid='kc:/tv/tv_program:title']",
      "h2[data-attrid='title']",
      "div[data-attrid*='title'] h2",
      '.qrShPb',
      "div[role='heading'][aria-level='2']"
    ];

    for (const selector of titleSelectors) {
      const text = doc.querySelector(selector)?.textContent?.trim();
      if (text && !text.toLowerCase().includes('result') && !text.toLowerCase().includes('search')) {
        title = text;
        break;
      }
    }

    if (!title) {
      const searchInput = doc.querySelector("input[name='q'], textarea[name='q']");
      if (searchInput && searchInput.value) {
        title = cleanSearchQuery(searchInput.value);
      }
    }

    const releaseDateText = doc.querySelector(
      "[data-attrid*='release_date'], [data-attrid*='first_air_date']"
    )?.textContent || '';
    const year =
      extractYearFromText(subtitleText) ||
      extractYearFromText(releaseDateText) ||
      extractYearFromText(imdbInfo.link?.textContent || '');

    if (!title && !imdbInfo.imdbId) return null;

    return {
      title: title || (contentType === 'series' ? 'TV Show' : 'Movie'),
      year,
      contentType,
      imdbId: imdbInfo.imdbId
    };
  }

  function extractBraveMetadata(doc, origin) {
    const infobox = doc.querySelector('#infobox') || doc.querySelector('#infobox-snippet');
    if (!infobox) return null;

    const subtitle = (infobox.querySelector('header .t-tertiary')?.textContent || '').trim();
    const infoboxText = (infobox.textContent || '').trim();
    const imdbInfo = findVerifiedImdb(doc, infobox, origin || 'https://search.brave.com');

    const hasMediaTabs = /\bcast\b/i.test(infoboxText) && /\b(trailer|watch|seasons|episodes)\b/i.test(infoboxText);
    const hasMediaText = SERIES_RE.test(subtitle) || MOVIE_SUBTITLE_RE.test(subtitle);
    const isMediaPanel = imdbInfo.inPanel || hasMediaText || (hasMediaTabs && /\b(film|movie|series|television|directed by|seasons|episodes)\b/i.test(infoboxText));

    if (!isMediaPanel) return null;

    const contentType = (SERIES_RE.test(subtitle) || /\b(seasons|episodes)\b/i.test(infoboxText)) ? 'series' : 'movie';

    let title = infobox.querySelector('.infobox-header-title a, .infobox-header-title, header .desktop-heading-h3')?.textContent?.trim() || '';
    if (!title) {
      const searchInput = doc.querySelector("input[name='q'], textarea[name='q']");
      if (searchInput && searchInput.value) {
        title = cleanSearchQuery(searchInput.value);
      }
    }

    const year =
      extractYearFromText(subtitle) ||
      extractYearFromText(infoboxText) ||
      extractYearFromText(imdbInfo.link?.textContent || '');

    if (!title && !imdbInfo.imdbId) return null;

    return {
      title: title || (contentType === 'series' ? 'TV Show' : 'Movie'),
      year,
      contentType,
      imdbId: imdbInfo.imdbId
    };
  }

  function extractDuckDuckGoMetadata(doc, origin) {
    const aboutInner = doc.querySelector(
      "[data-testid='about-redesign'], [data-testid='about-pole-redesign'], [data-testid='about-infobox'], .module--about"
    );
    const panel = aboutInner?.closest("[data-testid='sidebar'], article, section") || aboutInner?.parentElement || aboutInner;
    if (!panel) return null;

    const titleEl = panel.querySelector("h2, .module__title, .about-info-box__heading");
    const subtitleEl = panel.querySelector("h2 + p, .module__subtitle, header p");
    const detailsEl = panel.querySelector("[data-testid='about-infobox'], [data-testid='about-redesign-overview-details'], .about-info-box");

    const subtitle = (subtitleEl?.textContent || '').trim();
    const detailsText = (detailsEl?.textContent || panel.textContent || '').trim();
    const imdbInfo = findVerifiedImdb(doc, panel, origin || 'https://duckduckgo.com');

    const hasMediaLabels =
      /\b(directed by|running time|box office|no\. of seasons|no\. of episodes|original network|where to watch)\b/i.test(detailsText) ||
      (/\bstarring\b/i.test(detailsText) && /\brelease date\b/i.test(detailsText));
    const isMediaPanel = imdbInfo.inPanel || SERIES_RE.test(subtitle) || MOVIE_SUBTITLE_RE.test(subtitle) || hasMediaLabels;

    if (!isMediaPanel) return null;

    const contentType = (SERIES_RE.test(subtitle) || /\b(no\. of seasons|no\. of episodes|original network|tv series|television series)\b/i.test(detailsText))
      ? 'series'
      : 'movie';

    let title = titleEl?.textContent?.trim() || '';
    if (!title) {
      const searchInput = doc.querySelector("input[name='q'], textarea[name='q']");
      if (searchInput && searchInput.value) {
        title = cleanSearchQuery(searchInput.value);
      }
    }

    const year =
      extractYearFromText(subtitle) ||
      extractYearFromText(detailsText) ||
      extractYearFromText(imdbInfo.link?.textContent || '');

    if (!title && !imdbInfo.imdbId) return null;

    return {
      title: title || (contentType === 'series' ? 'TV Show' : 'Movie'),
      year,
      contentType,
      imdbId: imdbInfo.imdbId
    };
  }

  function extractMediaMetadata(engine, doc, origin) {
    const activeDoc = doc || document;
    const activeEngine = engine || getSearchEngine(global.location);
    if (activeEngine === 'google') return extractGoogleMetadata(activeDoc, origin);
    if (activeEngine === 'brave') return extractBraveMetadata(activeDoc, origin);
    if (activeEngine === 'duckduckgo') return extractDuckDuckGoMetadata(activeDoc, origin);
    return null;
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

    const refreshDestination = (event) => {
      injectNuvio();
      if (!link.isConnected || !isContextValid()) event.preventDefault();
    };
    link.addEventListener('click', refreshDestination);
    link.addEventListener('auxclick', refreshDestination);

    const img = document.createElement('img');
    img.src = global.nuvioBrowser.runtime.getURL('icons/nuvio-provider-32.png');
    img.alt = '';
    img.width = 22;
    img.height = 22;

    const label = document.createElement('span');
    label.textContent = 'Watch on Nuvio';

    link.append(img, label);
    return link;
  }

  function injectNuvio() {
    if (!isContextValid()) {
      teardown();
      return;
    }

    if (shortcutEnabled === null) return;
    lastScanAt = performance.now();
    const shortcut = document.getElementById(SHORTCUT_ID);
    const engine = getSearchEngine(window.location);
    const media = shortcutEnabled && engine
      ? extractMediaMetadata(engine, document, window.location.origin)
      : null;

    if (!media) {
      shortcut?.remove();
      return;
    }

    const href = global.NuvioLauncher.buildWebUrl(media);
    if (!shortcut) document.body.append(createShortcut(href));
    else if (shortcut.href !== href) shortcut.href = href;
  }

  function scheduleInject() {
    if (!isContextValid()) {
      teardown();
      return;
    }
    if (!shortcutEnabled || scanTimer !== null) return;
    const delay = Math.max(0, SCAN_INTERVAL_MS - (performance.now() - lastScanAt));
    scanTimer = setTimeout(() => {
      scanTimer = null;
      injectNuvio();
    }, delay);
  }

  async function refreshShortcutSetting() {
    const request = ++settingsRead;
    const settings = await global.NuvioStorage?.getSettings();
    if (request !== settingsRead) return;
    shortcutEnabled = settings?.enableFabFallback !== false;
    injectNuvio();
  }

  function onSettingsChanged(changes, area) {
    if ((area === 'sync' || area === 'local') && changes.enableFabFallback) {
      void refreshShortcutSetting();
    }
  }

  function init() {
    if (!isContextValid()) return;

    observer = new MutationObserver((records) => {
      const shortcut = document.getElementById(SHORTCUT_ID);
      const hasPageChange = records.some(({ target, addedNodes, removedNodes }) =>
        !shortcut?.contains(target) && (removedNodes.length > 0 || addedNodes.length === 0 ||
          Array.from(addedNodes).some((node) => node !== shortcut))
      );
      if (hasPageChange) scheduleInject();
    });
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
    try {
      global.nuvioBrowser?.raw?.storage?.onChanged?.addListener(onSettingsChanged);
    } catch (e) {
      // Ignore if context is already invalid
    }

    void refreshShortcutSetting();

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
    window.addEventListener('popstate', scheduleInject);
    window.addEventListener('hashchange', scheduleInject);
  }

  global.NuvioSearchExtractor = {
    getSearchEngine,
    cleanSearchQuery,
    extractYearFromText,
    extractImdbIdFromHref,
    extractGoogleMetadata,
    extractBraveMetadata,
    extractDuckDuckGoMetadata,
    extractMediaMetadata
  };

  if (typeof document !== 'undefined' && typeof window !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', init);
    } else {
      init();
    }
  }
})(typeof window !== 'undefined' ? window : (typeof self !== 'undefined' ? self : this));
