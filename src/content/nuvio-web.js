/**
 * Companion script for Nuvio Web client (https://nuvio-web-enhanced-rho.vercel.app/*).
 * Populates search from URL parameters, resolves exact media matches via IMDb/year/type,
 * and opens the target MovieDetails modal automatically.
 */
(function (global) {
  'use strict';

  const TMDB_API_KEY = '439c478a771f35c05022f9feabcca01c';
  const SEARCH_INPUT_SELECTOR = "input[placeholder^='Search movies, series'], main input[type='text']";
  const CARD_BUTTON_SELECTOR = "button[aria-label^='View details for ']";
  const HANDLED_SEARCH_KEY = 'nuvioExtHandledSearch';
  const PENDING_RELOAD_KEY = 'nuvioExtPendingReload';
  const SEARCH_SECTIONS_KEY = 'lastSearchSectionsV2';
  const LAST_QUERY_KEY = 'lastSearchQuery';
  const LAST_OPENED_KEY = 'lastOpenedMovie';

  function normalizeType(rawType) {
    if (!rawType) return null;
    const t = String(rawType).trim().toLowerCase();
    if (t === 'series' || t === 'tv' || t === 'show' || t === 'anime.series') return 'tv';
    if (t === 'movie' || t === 'film' || t === 'anime.movie') return 'movie';
    return null;
  }

  function extractYear(value) {
    if (value == null) return '';
    const match = String(value).match(/\b(19\d{2}|20\d{2})\b/);
    return match ? match[1] : '';
  }

  function normalizeTitle(text) {
    if (!text) return '';
    return String(text)
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function parseLaunchParams(searchString) {
    const params = new URLSearchParams(searchString || '');
    const rawQuery = params.get('q') || params.get('query') || params.get('title') || '';
    const rawImdb = (params.get('imdb') || '').trim();
    const imdbMatch = rawImdb.match(/^(tt\d{5,12})$/i);

    return {
      query: rawQuery.trim(),
      imdbId: imdbMatch ? imdbMatch[1].toLowerCase() : null,
      mediaType: normalizeType(params.get('type')),
      year: extractYear(params.get('year'))
    };
  }

  function sanitizeImagePath(path) {
    return typeof path === 'string' && /^\/[a-zA-Z0-9_.\-/]+$/.test(path) ? path : undefined;
  }

  function pickTmdbFindMatch(data, imdbId, preferredType) {
    if (!data || typeof data !== 'object') return null;
    const movies = Array.isArray(data.movie_results) ? data.movie_results : [];
    const tv = Array.isArray(data.tv_results) ? data.tv_results : [];

    let chosen = null;
    let resolvedType = null;

    if (preferredType === 'tv') {
      if (tv[0]) {
        chosen = tv[0];
        resolvedType = 'tv';
      } else if (movies[0]) {
        chosen = movies[0];
        resolvedType = 'movie';
      }
    } else if (movies[0]) {
      chosen = movies[0];
      resolvedType = 'movie';
    } else if (tv[0]) {
      chosen = tv[0];
      resolvedType = 'tv';
    }

    const numericId = Number(chosen?.id);
    if (!chosen || !Number.isInteger(numericId) || numericId <= 0) return null;

    return {
      id: numericId,
      title: typeof chosen.title === 'string' ? chosen.title : undefined,
      name: typeof chosen.name === 'string' ? chosen.name : undefined,
      overview: typeof chosen.overview === 'string' ? chosen.overview : '',
      poster_path: sanitizeImagePath(chosen.poster_path),
      backdrop_path: sanitizeImagePath(chosen.backdrop_path),
      vote_average: typeof chosen.vote_average === 'number' ? chosen.vote_average : 0,
      release_date: typeof chosen.release_date === 'string' ? chosen.release_date : undefined,
      first_air_date: typeof chosen.first_air_date === 'string' ? chosen.first_air_date : undefined,
      genre_ids: Array.isArray(chosen.genre_ids)
        ? chosen.genre_ids.filter((id) => Number.isInteger(id))
        : [],
      original_language: typeof chosen.original_language === 'string' ? chosen.original_language : undefined,
      media_type: resolvedType,
      imdb_id: imdbId || (typeof chosen.imdb_id === 'string' ? chosen.imdb_id : undefined)
    };
  }

  async function safeFetchJson(url, signal) {
    const fetchers = [];
    if (typeof global.fetch === 'function') fetchers.push(global.fetch);
    if (global.content && typeof global.content.fetch === 'function') {
      fetchers.push(global.content.fetch.bind(global.content));
    }
    for (const fn of fetchers) {
      try {
        const response = await fn(url, signal ? { signal } : undefined);
        if (response && response.ok) {
          return await response.json();
        }
      } catch (e) {
        if (signal && signal.aborted) return null;
      }
    }
    return null;
  }

  async function resolveImdbToTmdb(imdbId, preferredType) {
    if (!imdbId) return null;
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), 5000) : null;

    try {
      const url = `https://api.themoviedb.org/3/find/${encodeURIComponent(imdbId)}?api_key=${TMDB_API_KEY}&external_source=imdb_id`;
      const data = await safeFetchJson(url, controller ? controller.signal : null);
      return data ? pickTmdbFindMatch(data, imdbId, preferredType) : null;
    } catch (e) {
      return null;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  function sectionMatchesType(sectionTitle, sectionKind, preferredType) {
    if (!preferredType) return true;
    const title = String(sectionTitle || '').toLowerCase();
    if (sectionKind === 'movie' || title === 'movies') return preferredType === 'movie';
    if (sectionKind === 'series' || title === 'series') return preferredType === 'tv';
    if (sectionKind === 'anime' || title === 'anime') return true;
    if (preferredType === 'movie') return !title.includes('series') && !title.includes('tv');
    return !title.includes('movie');
  }

  function orderSectionsByType(sections, preferredType) {
    if (!Array.isArray(sections)) return [];
    if (!preferredType) return sections.slice();
    const preferred = [];
    const fallback = [];
    for (const sec of sections) {
      if (sectionMatchesType(sec?.title, sec?.kind, preferredType)) {
        preferred.push(sec);
      } else {
        fallback.push(sec);
      }
    }
    return preferred.concat(fallback);
  }

  function findMatchingSectionItem(sections, criteria) {
    const ordered = orderSectionsByType(sections, criteria.tmdbMovie?.media_type || criteria.mediaType);
    const targetTmdbId = criteria.tmdbMovie?.id ? String(criteria.tmdbMovie.id) : null;
    const targetImdbId = criteria.imdbId ? criteria.imdbId.toLowerCase() : null;

    // 1. Exact ID match from TMDB /find or IMDb ID in addon catalog results
    if (targetTmdbId || targetImdbId) {
      for (const section of ordered) {
        const items = Array.isArray(section?.items) ? section.items : [];
        for (let i = 0; i < items.length; i++) {
          const item = items[i];
          if (!item) continue;
          const itemTmdbId = item.tmdbMovie?.id != null ? String(item.tmdbMovie.id) : null;
          const itemId = String(item.id || '').toLowerCase();
          if (
            (targetTmdbId && (itemTmdbId === targetTmdbId || itemId === `tmdb:${targetTmdbId}`)) ||
            (targetImdbId && (itemId === targetImdbId || String(item.tmdbMovie?.imdb_id || '').toLowerCase() === targetImdbId))
          ) {
            return { section, item, index: i };
          }
        }
      }
    }

    // 2. High-confidence title + year + type fallback
    const preferredType = criteria.tmdbMovie?.media_type || criteria.mediaType;
    const targetYear = criteria.year || extractYear(criteria.tmdbMovie?.release_date || criteria.tmdbMovie?.first_air_date);
    const targetTitles = new Set(
      [criteria.query, criteria.tmdbMovie?.title, criteria.tmdbMovie?.name]
        .map(normalizeTitle)
        .filter(Boolean)
    );
    if (targetTitles.size === 0) return null;

    const typeFiltered = ordered.filter((sec) => sectionMatchesType(sec?.title, sec?.kind, preferredType));
    const candidates = [];
    for (const section of typeFiltered) {
      const items = Array.isArray(section?.items) ? section.items : [];
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (!item) continue;
        if (targetTitles.has(normalizeTitle(item.title))) {
          candidates.push({ section, item, index: i });
        }
      }
    }

    const narrowed = targetYear
      ? candidates.filter((c) => extractYear(c.item.year) === targetYear)
      : candidates;

    if (narrowed.length === 0) return null;

    const uniqueIds = new Set(narrowed.map((c) => c.item.tmdbMovie?.id || `${normalizeTitle(c.item.title)}:${extractYear(c.item.year)}`));
    if (uniqueIds.size === 1) {
      return narrowed.find((c) => Boolean(c.item.tmdbMovie)) || narrowed[0];
    }

    return null;
  }

  function findDomCardForCriteria(root, criteria) {
    if (!root) return null;
    const preferredType = criteria.tmdbMovie?.media_type || criteria.mediaType;
    const sections = Array.from(root.querySelectorAll('main section'));
    const orderedSections = orderSectionsByType(
      sections.map((el) => ({ el, title: el.getAttribute('aria-label') || '' })),
      preferredType
    );

    // 1. Direct poster/backdrop path match from TMDB /find
    const imagePath = criteria.tmdbMovie?.poster_path || criteria.tmdbMovie?.backdrop_path || '';
    if (imagePath) {
      for (const entry of orderedSections) {
        const buttons = entry.el.querySelectorAll(CARD_BUTTON_SELECTOR);
        for (const btn of buttons) {
          const img = btn.querySelector('img');
          if (img && img.src && img.src.endsWith(imagePath)) {
            return btn;
          }
        }
      }
    }

    // 2. Match via sessionStorage sections (covers titles without posters)
    try {
      const raw = sessionStorage.getItem(SEARCH_SECTIONS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        const match = findMatchingSectionItem(parsed?.sections, criteria);
        if (match) {
          const secEntry = orderedSections.find((s) => s.title === match.section.title);
          if (secEntry) {
            const buttons = secEntry.el.querySelectorAll(CARD_BUTTON_SELECTOR);
            if (match.item.posterUrl) {
              for (const btn of buttons) {
                const img = btn.querySelector('img');
                if (img && img.src === match.item.posterUrl) return btn;
              }
            }
            const indexedBtn = buttons[match.index];
            if (indexedBtn) {
              const titleText = indexedBtn.querySelector('p')?.textContent || '';
              if (normalizeTitle(titleText) === normalizeTitle(match.item.title)) {
                return indexedBtn;
              }
            }
          }
        }
      }
    } catch (e) {
      // Ignore malformed sessionStorage
    }

    // 3. Direct DOM fallback when IMDb lookup unavailable (title + year + type)
    const targetYear = criteria.year || extractYear(criteria.tmdbMovie?.release_date || criteria.tmdbMovie?.first_air_date);
    const targetTitles = new Set(
      [criteria.query, criteria.tmdbMovie?.title, criteria.tmdbMovie?.name]
        .map(normalizeTitle)
        .filter(Boolean)
    );
    if (targetTitles.size === 0) return null;

    const matchingSections = orderedSections.filter((s) => sectionMatchesType(s.title, null, preferredType));
    const candidates = [];
    for (const entry of matchingSections) {
      const buttons = entry.el.querySelectorAll(CARD_BUTTON_SELECTOR);
      for (const btn of buttons) {
        const paragraphs = btn.querySelectorAll('p');
        const cardTitle = paragraphs[0]?.textContent || '';
        const cardYear = extractYear(paragraphs[1]?.textContent || '');
        if (!targetTitles.has(normalizeTitle(cardTitle))) continue;
        if (targetYear && cardYear !== targetYear) continue;
        candidates.push({ btn, title: normalizeTitle(cardTitle), year: cardYear });
      }
    }

    if (candidates.length === 1) return candidates[0].btn;
    if (candidates.length > 1 && targetYear) {
      const uniqueKeys = new Set(candidates.map((c) => `${c.title}:${c.year}`));
      if (uniqueKeys.size === 1) return candidates[0].btn;
    }

    return null;
  }

  function setReactInputValue(input, value) {
    const descriptor = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value');
    if (descriptor && descriptor.set) {
      descriptor.set.call(input, value);
    } else {
      input.value = value;
    }
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function markHandled(searchString) {
    try {
      sessionStorage.setItem(HANDLED_SEARCH_KEY, searchString);
    } catch (e) {
      // Ignore sessionStorage restrictions
    }
  }

  function isSearchInFlight() {
    const input = document.querySelector(SEARCH_INPUT_SELECTOR);
    const searchBoxWrap = input?.parentElement;
    return Boolean(searchBoxWrap?.querySelector('.animate-spin'));
  }

  async function handleAutoSearch() {
    if (window.location.pathname.replace(/\/$/, '') !== '/search') return;

    const searchString = window.location.search;
    try {
      if (sessionStorage.getItem(PENDING_RELOAD_KEY) === searchString) {
        sessionStorage.removeItem(PENDING_RELOAD_KEY);
        markHandled(searchString);
        return;
      }
      if (sessionStorage.getItem(HANDLED_SEARCH_KEY) === searchString) {
        return;
      }
    } catch (e) {
      // Continue if sessionStorage is restricted
    }

    const launch = parseLaunchParams(searchString);
    if (!launch.query && !launch.imdbId) return;

    if (global.NuvioStorage) {
      const settings = await global.NuvioStorage.getSettings();
      if (settings.autoSearchWeb === false) return;
    }

    // Start IMDb -> TMDB lookup immediately in parallel with Nuvio Web hydration
    const tmdbPromise = launch.imdbId
      ? resolveImdbToTmdb(launch.imdbId, launch.mediaType)
      : Promise.resolve(null);

    let searchQuery = launch.query;
    if (!searchQuery) {
      const resolved = await tmdbPromise;
      searchQuery = (resolved?.title || resolved?.name || '').trim();
    }
    if (!searchQuery) return;

    // Clear stale previous session results if query changed or a targeted launch starts
    try {
      const prevQuery = sessionStorage.getItem(LAST_QUERY_KEY);
      if (prevQuery !== searchQuery) {
        sessionStorage.removeItem(LAST_OPENED_KEY);
        sessionStorage.removeItem(SEARCH_SECTIONS_KEY);
      } else if (launch.imdbId || launch.year || launch.mediaType) {
        sessionStorage.removeItem(LAST_OPENED_KEY);
      }
      sessionStorage.setItem(LAST_QUERY_KEY, searchQuery);
    } catch (e) {
      // Ignore sessionStorage restrictions
    }

    // Populate search input once mounted
    let inputAttempts = 0;
    const fillSearchInput = () => {
      const input = document.querySelector(SEARCH_INPUT_SELECTOR);
      if (input) {
        if (!input.value || input.value === searchQuery) {
          setReactInputValue(input, searchQuery);
        }
        return true;
      }
      return false;
    };

    if (!fillSearchInput()) {
      await new Promise((resolve) => {
        const timer = setInterval(() => {
          inputAttempts++;
          if (fillSearchInput() || inputAttempts >= 30) {
            clearInterval(timer);
            resolve();
          }
        }, 150);
      });
    }

    const tmdbMovie = await tmdbPromise;
    const criteria = {
      query: searchQuery,
      imdbId: launch.imdbId,
      mediaType: launch.mediaType,
      year: launch.year,
      tmdbMovie
    };

    // Wait for search cards to appear and auto-open the exact match
    await new Promise((resolve) => {
      let finished = false;
      let sawCards = false;
      let observer = null;
      let checkTimer = null;
      let maxTimer = null;

      const finish = () => {
        if (finished) return;
        finished = true;
        if (observer) observer.disconnect();
        if (checkTimer) clearInterval(checkTimer);
        if (maxTimer) clearTimeout(maxTimer);
        markHandled(searchString);
        resolve();
      };

      const tryMatchOrFallback = (allowReloadFallback) => {
        if (finished) return;

        // Respect user interaction: abort if modal already open or query changed
        if (document.querySelector("[role='dialog']")) {
          finish();
          return;
        }
        const input = document.querySelector(SEARCH_INPUT_SELECTOR);
        if (input && input.value && input.value.trim() !== searchQuery) {
          finish();
          return;
        }

        const matchedCard = findDomCardForCriteria(document, criteria);
        if (matchedCard) {
          finish();
          matchedCard.click();
          return;
        }

        const hasCards = Boolean(document.querySelector(CARD_BUTTON_SELECTOR));
        if (hasCards) sawCards = true;

        if (allowReloadFallback && criteria.tmdbMovie && (sawCards || !isSearchInFlight())) {
          // Title was not in the top search cards; preload lastOpenedMovie once for mount
          try {
            sessionStorage.setItem(LAST_QUERY_KEY, searchQuery);
            sessionStorage.setItem(LAST_OPENED_KEY, JSON.stringify(criteria.tmdbMovie));
            sessionStorage.setItem(PENDING_RELOAD_KEY, searchString);
            finished = true;
            if (observer) observer.disconnect();
            if (checkTimer) clearInterval(checkTimer);
            if (maxTimer) clearTimeout(maxTimer);
            window.location.reload();
            resolve();
            return;
          } catch (e) {
            // Fall through to finish
          }
        }
      };

      tryMatchOrFallback(false);
      if (finished) return;

      const root = document.querySelector('main') || document.body;
      observer = new MutationObserver(() => tryMatchOrFallback(false));
      observer.observe(root, { childList: true, subtree: true });

      const startTime = Date.now();
      checkTimer = setInterval(() => {
        const elapsed = Date.now() - startTime;
        // Once search settles (has cards or spinner stops after debounce) allow fallback
        const settled = elapsed > 1800 && !isSearchInFlight() && (sawCards || elapsed > 3500);
        tryMatchOrFallback(settled);
      }, 250);

      maxTimer = setTimeout(() => {
        tryMatchOrFallback(true);
        finish();
      }, 7000);
    });
  }

  global.NuvioWebResolver = {
    normalizeType,
    extractYear,
    normalizeTitle,
    parseLaunchParams,
    pickTmdbFindMatch,
    sectionMatchesType,
    findMatchingSectionItem,
    findDomCardForCriteria
  };

  if (typeof document !== 'undefined' && typeof window !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', handleAutoSearch);
    } else {
      handleAutoSearch();
    }
  }
})(typeof window !== 'undefined' ? window : (typeof self !== 'undefined' ? self : this));
