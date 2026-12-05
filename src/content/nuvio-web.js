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
  const SEARCH_SECTIONS_PREFIX = 'nuvio:search:sections:';
  const SEARCH_QUERY_PREFIX = 'nuvio:search:query:';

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

  function pickTmdbFindMatch(data, imdbId, preferredType, year) {
    if (!data || typeof data !== 'object') return null;
    const movies = Array.isArray(data.movie_results) ? data.movie_results : [];
    const tv = Array.isArray(data.tv_results) ? data.tv_results : [];

    const matches = preferredType === 'tv' ? tv : preferredType === 'movie' ? movies : [...movies, ...tv];
    if (matches.length !== 1) return null;
    const chosen = matches[0];
    const resolvedType = tv.includes(chosen) ? 'tv' : 'movie';

    const releaseYear = extractYear(chosen?.release_date || chosen?.first_air_date);
    if (year && releaseYear && year !== releaseYear) return null;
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
        const response = await fn(url, { signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
        if (response && response.ok) {
          return await response.json();
        }
      } catch (e) {
        if (signal && signal.aborted) return null;
      }
    }
    return null;
  }

  async function resolveImdbToTmdb(imdbId, preferredType, year) {
    if (!imdbId) return null;
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), 5000) : null;

    try {
      const url = `https://api.themoviedb.org/3/find/${encodeURIComponent(imdbId)}?api_key=${TMDB_API_KEY}&external_source=imdb_id`;
      const data = await safeFetchJson(url, controller ? controller.signal : null);
      return data ? pickTmdbFindMatch(data, imdbId, preferredType, year) : null;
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

  function itemKitsuId(item) {
    return /^(kitsu:[1-9]\d{0,9})$/.exec(String(item.id))?.[1] ?? null;
  }

  function itemImdbIds(item) {
    const meta = item.addon?.meta;
    return [item.id, item.tmdbMovie?.imdb_id, meta?.imdbId, meta?.imdb_id, meta?.ids?.imdb]
      .map((value) => /^(?:imdb:)?(tt\d{5,12})$/i.exec(String(value))?.[1]?.toLowerCase())
      .filter(Boolean);
  }

  function itemMatchesType(item, section, type) {
    const itemType = normalizeType(item.mediaType || item.addon?.type || item.tmdbMovie?.media_type);
    return itemType ? !type || itemType === type : sectionMatchesType(section.title, section.kind, type);
  }

  function targetTitles(criteria) {
    return new Set([criteria.query, criteria.tmdbMovie?.title, criteria.tmdbMovie?.name]
      .map(normalizeTitle).filter(Boolean));
  }

  function targetYear(criteria) {
    return criteria.year || extractYear(criteria.tmdbMovie?.release_date || criteria.tmdbMovie?.first_air_date);
  }

  function candidateItems(sections, criteria) {
    const type = criteria.mediaType || criteria.tmdbMovie?.media_type;
    return orderSectionsByType(sections, type).flatMap((section) =>
      (Array.isArray(section.items) ? section.items : []).flatMap((item, index) =>
        item && itemMatchesType(item, section, type) ? [{ section, item, index }] : []
      )
    );
  }

  function isVerifiedKitsuMatch(payload, item, criteria) {
    const id = itemKitsuId(item);
    const mapping = payload?.mappings;
    const year = targetYear(criteria);
    const titles = targetTitles(criteria);
    if (!id || !criteria.imdbId || !year || mapping?.type !== 'TV' ||
        (criteria.mediaType || criteria.tmdbMovie?.media_type) !== 'tv' ||
        normalizeType(item.mediaType || item.addon?.type) !== 'tv' ||
        id !== 'kitsu:' + mapping?.kitsu_id ||
        criteria.imdbId !== mapping?.imdb_id ||
        (criteria.tmdbMovie?.id && mapping?.themoviedb_id &&
          String(criteria.tmdbMovie.id) !== String(mapping.themoviedb_id)) ||
        itemImdbIds(item).some((imdbId) => imdbId !== criteria.imdbId)) return false;

    const itemYear = extractYear(item.year);
    const premiereYear = extractYear(payload?.episodes?.['1']?.airDate);
    return (!itemYear || itemYear === year) && premiereYear === year &&
      titles.has(normalizeTitle(item.title)) &&
      Object.values(payload?.titles || {}).some((title) => typeof title === 'string' && titles.has(normalizeTitle(title)));
  }

  function findMatchingSectionItem(sections, criteria) {
    const candidates = candidateItems(sections, criteria).filter(({ item }) => {
      const imdbIds = itemImdbIds(item);
      return !criteria.imdbId || imdbIds.every((id) => id === criteria.imdbId);
    });

    const kitsu = candidates.filter(({ item }) => criteria.verifiedKitsuIds?.has(itemKitsuId(item)));
    if (new Set(kitsu.map(({ item }) => itemKitsuId(item))).size > 1) return null;
    if (kitsu.length) return kitsu[0];

    const exact = candidates.filter(({ item }) => {
      if (itemKitsuId(item)) return false;
      const expectedTmdb = criteria.tmdbMovie?.id;
      return itemImdbIds(item).includes(criteria.imdbId) ||
        (expectedTmdb && (String(item.tmdbMovie?.id) === String(expectedTmdb) || item.id === 'tmdb:' + expectedTmdb));
    });
    if (exact.length) return exact.find(({ item }) => item.addon) || exact[0];
    if (criteria.imdbId || !criteria.mediaType || !targetYear(criteria)) return null;

    const titles = targetTitles(criteria);
    const narrowed = candidates.filter(({ item }) =>
      titles.has(normalizeTitle(item.title)) && extractYear(item.year) === targetYear(criteria)
    );
    if (narrowed.length === 1) return narrowed[0];
    return null;
  }

  function snapshotSearchCaches() {
    const entries = new Map();
    try {
      for (let index = 0; index < sessionStorage.length; index++) {
        const key = sessionStorage.key(index);
        if (key?.startsWith(SEARCH_SECTIONS_PREFIX)) entries.set(key, sessionStorage.getItem(key));
      }
    } catch { /* Search stays usable without session storage. */ }
    return entries;
  }

  function readSearchResult(query, previousCaches) {
    try {
      const current = [...snapshotSearchCaches()].filter(([key, value]) =>
        value !== previousCaches.get(key) &&
        sessionStorage.getItem(SEARCH_QUERY_PREFIX + key.slice(SEARCH_SECTIONS_PREFIX.length)) === query
      );
      if (current.length !== 1) return null;
      const [key, value] = current[0];
      const { sections } = JSON.parse(value);
      return Array.isArray(sections) && sections.length ? { key, value, sections } : null;
    } catch {
      return null;
    }
  }

  function findDomCardForMatch(root, match, sections) {
    if (!root || !match) return null;

    // A row label is the only stable bridge between cached results and the rendered cards.
    if (sections.filter(({ title }) => title === match.section.title).length !== 1) return null;
    const rows = Array.from(root.querySelectorAll('main section'))
      .filter((row) => row.getAttribute('aria-label') === match.section.title);
    if (rows.length !== 1) return null;

    const buttons = rows[0].querySelectorAll(CARD_BUTTON_SELECTOR);
    if (buttons.length !== match.section.items.length) return null;
    const card = buttons[match.index];
    if (!card) return null;
    const fields = card.querySelectorAll('p');
    const badge = card.querySelector('[data-media-type]');
    const subtitle = badge?.parentElement?.querySelector('span:not([data-media-type])') ?? fields[1];
    const year = extractYear(match.item.year);
    const itemType = normalizeType(match.item.mediaType || match.item.addon?.type || match.item.tmdbMovie?.media_type);
    if (normalizeTitle(fields[0]?.textContent) !== normalizeTitle(match.item.title) ||
        (year && extractYear(subtitle?.textContent) !== year) ||
        (badge && itemType && normalizeType(badge.getAttribute('data-media-type')) !== itemType)) return null;

    // Two visually indistinguishable items cannot be safely bound to cached indices.
    const sameLabel = match.section.items.filter((item) =>
      normalizeTitle(item.title) === normalizeTitle(match.item.title) && extractYear(item.year) === year
    );
    return sameLabel.length === 1 ? card : null;
  }

  async function verifyKitsuCandidates(sections, criteria) {
    const type = criteria.mediaType || criteria.tmdbMovie?.media_type;
    const year = targetYear(criteria);
    if (!criteria.imdbId || type !== 'tv' || !year) return new Set();

    const titles = targetTitles(criteria);
    const items = new Map();
    for (const { item } of candidateItems(sections, criteria)) {
      const id = itemKitsuId(item);
      const itemYear = extractYear(item.year);
      if (item.addon && id && (!itemYear || itemYear === year) && titles.has(normalizeTitle(item.title))) {
        if (!items.has(id)) items.set(id, []);
        items.get(id).push(item);
      }
    }
    if (items.size === 0 || items.size > 4) return new Set();

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    try {
      const checked = await Promise.all([...items].map(async ([id, matches]) => {
        const payload = await safeFetchJson('https://api.ani.zip/mappings?kitsu_id=' + id.slice(6), controller.signal);
        return { id, available: Boolean(payload?.mappings), verified: matches.every((item) => isVerifiedKitsuMatch(payload, item, criteria)) };
      }));
      if (checked.some(({ available }) => !available)) return new Set();
      return new Set(checked.filter(({ verified }) => verified).map(({ id }) => id));
    } finally {
      clearTimeout(timer);
    }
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
      ? resolveImdbToTmdb(launch.imdbId, launch.mediaType, launch.year)
      : Promise.resolve(null);

    let searchQuery = launch.query;
    if (!searchQuery) {
      const resolved = await tmdbPromise;
      searchQuery = (resolved?.title || resolved?.name || '').trim();
    }
    if (!searchQuery) return;

    const previousCaches = snapshotSearchCaches();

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

    // The scoped cache is published when the add-on search finishes.
    const deadline = Date.now() + 8000;
    const stillOnSearch = () => window.location.search === searchString &&
      window.location.pathname.replace(/\/$/, '') === '/search' &&
      document.querySelector(SEARCH_INPUT_SELECTOR)?.value.trim() === searchQuery &&
      !document.querySelector("[role='dialog']");

    let verifiedResult = null;
    while (stillOnSearch() && Date.now() < deadline) {
      const result = readSearchResult(searchQuery, previousCaches);
      if (result && !isSearchInFlight()) {
        if (verifiedResult?.key !== result.key || verifiedResult?.value !== result.value) {
          criteria.verifiedKitsuIds = await verifyKitsuCandidates(result.sections, criteria);
          verifiedResult = result;
        }

        if (!stillOnSearch()) break;
        const active = readSearchResult(searchQuery, previousCaches);
        if (active?.key === result.key && active?.value === result.value) {
          const match = findMatchingSectionItem(result.sections, criteria);
          if (!match) break;
          const card = findDomCardForMatch(document, match, result.sections);
          if (card) {
            card.click();
            break;
          }
        }
      }
      await new Promise((resolve) => setTimeout(resolve, 150));
    }
    markHandled(searchString);
  }

  global.NuvioWebResolver = {
    normalizeType,
    extractYear,
    normalizeTitle,
    parseLaunchParams,
    pickTmdbFindMatch,
    sectionMatchesType,
    findMatchingSectionItem,
    findDomCardForMatch,
    isVerifiedKitsuMatch,
    snapshotSearchCaches,
    readSearchResult
  };

  if (typeof document !== 'undefined' && typeof window !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', handleAutoSearch);
    } else {
      handleAutoSearch();
    }
  }
})(typeof window !== 'undefined' ? window : (typeof self !== 'undefined' ? self : this));
