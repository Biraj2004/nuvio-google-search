const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const { runInNewContext } = require('node:vm');

const root = path.resolve(__dirname, '..');
const launcher = readFileSync(path.join(root, 'src/utils/protocol-launcher.js'), 'utf8');
const shortcut = readFileSync(path.join(root, 'src/content/google.js'), 'utf8');
const flush = () => new Promise(setImmediate);
const movie = { title: 'Inception', subtitle: '2010 film', imdb: 'tt1375666' };
const series = { title: 'Dark', subtitle: '2017 TV series', imdb: 'tt5753856' };

function setup(script = shortcut, initialMedia = movie, initialEnabled = true) {
  let now = 0;
  let timerId = 0;
  let media = initialMedia;
  let enabled = initialEnabled;
  let observer, onSettings, link;
  let firstMount = null;
  let reads = 0;
  const timers = new Map();
  const events = new Map();
  const body = {
    append(node) {
      link = node;
      firstMount ??= now;
      mutate([node]);
    },
  };
  const panel = {
    closest: () => panel,
    querySelectorAll: () => [imdbLink()],
  };
  const imdbLink = () => ({ getAttribute: () => 'https://www.imdb.com/title/' + media.imdb + '/' });
  const mutate = (addedNodes = []) => observer([{ target: body, addedNodes, removedNodes: [] }]);
  const document = {
    body,
    readyState: 'interactive',
    getElementById: () => link,
    querySelector(selector) {
      if (!media) return null;
      if (selector.startsWith("[data-attrid^='kc:/film")) return panel;
      if (selector.includes('subtitle')) return { textContent: media.subtitle };
      if (selector === "div[data-attrid='title']") return { textContent: media.title };
      return null;
    },
    querySelectorAll: () => [imdbLink()],
    createElement() {
      const classes = new Set();
      const listeners = new Map();
      return {
        append() {}, setAttribute() {},
        contains(node) { return this === node; },
        get isConnected() { return this === link; },
        addEventListener: (name, fn) => listeners.set(name, fn),
        activate(name = 'click') {
          let prevented = false;
          listeners.get(name)?.({ preventDefault() { prevented = true; } });
          return prevented;
        },
        remove() { link = undefined; },
        classList: {
          contains: (name) => classes.has(name),
          toggle: (name, state) => state ? classes.add(name) : classes.delete(name),
        },
      };
    },
  };
  const window = {
    location: new URL('https://www.google.com/search?q=Inception'),
    scrollY: 0,
    addEventListener: (name, fn) => events.set(name, fn),
    removeEventListener: (name) => events.delete(name),
    nuvioBrowser: {
      isContextValid: () => true,
      runtime: { getURL: (url) => url },
      raw: { storage: { onChanged: { addListener: (fn) => { onSettings = fn; } } } },
    },
    NuvioStorage: {
      async getSettings() { reads++; return { enableFabFallback: enabled }; },
    },
  };
  const context = {
    window, document, URL, URLSearchParams, performance: { now: () => now },
    MutationObserver: class { constructor(cb) { observer = cb; } observe() {} disconnect() {} },
    setTimeout(fn, delay) { timers.set(++timerId, { at: now + delay, fn }); return timerId; },
    clearTimeout: (id) => timers.delete(id),
  };
  runInNewContext(launcher, context);
  runInNewContext(script, context);
  return {
    link: () => link,
    stats: () => ({ firstMount, reads }),
    update(nextMedia) { media = nextMedia; mutate(); },
    mutate,
    preference(value, area = 'sync') {
      enabled = value;
      onSettings({ enableFabFallback: { newValue: value } }, area);
    },
    scroll(y) { window.scrollY = y; events.get('scroll')(); },
    async advance(ms) {
      await flush();
      const end = now + ms;
      while (true) {
        const next = [...timers].sort((a, b) => a[1].at - b[1].at)[0];
        if (!next || next[1].at > end) break;
        const [id, { at, fn }] = next;
        timers.delete(id);
        now = at;
        fn();
        await flush();
      }
      now = end;
      await flush();
    },
  };
}

function assertMedia(link, media, type) {
  const url = new URL(link.href);
  assert.equal(url.origin + url.pathname, 'https://nuvio-web-enhanced-rho.vercel.app/search');
  assert.deepEqual(Object.fromEntries(url.searchParams), {
    q: media.title, year: media.subtitle.slice(0, 4), imdb: media.imdb, type,
  });
  assert.equal(link.target, '_blank');
  assert.equal(link.rel, 'noopener noreferrer');
}

test('mounts immediately after settings load and preserves exact media links through DOM changes', async () => {
  const page = setup();
  await flush();
  assertMedia(page.link(), movie, 'movie');
  assert.deepEqual(page.stats(), { firstMount: 0, reads: 1 });
  const original = page.link();
  page.update(series);
  for (let i = 0; i < 8; i++) {
    await page.advance(20);
    page.mutate();
  }
  assert.equal(page.link(), original);
  assertMedia(page.link(), series, 'series');
  assert.equal(page.stats().reads, 1);
  page.update(null);
  await page.advance(100);
  assert.equal(page.link(), undefined);
  page.update(movie);
  await page.advance(100);
  assertMedia(page.link(), movie, 'movie');
});

test('activation resolves a just-changed panel before the scheduled scan', async () => {
  const page = setup();
  await flush();
  const link = page.link();
  page.update(series);
  assert.equal(link.activate(), false);
  assertMedia(link, series, 'series');
  page.update(null);
  assert.equal(link.activate('auxclick'), true);
  assert.equal(page.link(), undefined);
});

test('respects disabled settings, reset events, and the existing scroll behavior', async () => {
  const page = setup(shortcut, movie, false);
  await page.advance(250);
  assert.equal(page.link(), undefined);
  page.preference(true, 'local');
  await flush();
  assertMedia(page.link(), movie, 'movie');
  page.scroll(300);
  assert.ok(page.link().classList.contains('nuvio-fab-hidden'));
  page.scroll(280);
  assert.ok(!page.link().classList.contains('nuvio-fab-hidden'));
  page.preference(false);
  await flush();
  assert.equal(page.link(), undefined);
});

if (process.env.NUVIO_COMPARE_BASELINE) {
  test('compare the old scheduler with the current scheduler under identical mutations', async (t) => {
    const previous = execFileSync('git', ['show', process.env.NUVIO_COMPARE_BASELINE + ':src/content/google.js'], { cwd: root, encoding: 'utf8' });
    const measurements = [];
    for (const script of [previous, shortcut]) {
      const page = setup(script);
      await page.advance(340);
      assertMedia(page.link(), movie, 'movie');
      page.update(series);
      let firstUpdated = null;
      for (let i = 1; i <= 12; i++) {
        await page.advance(20);
        if (firstUpdated === null && page.link().href.includes(series.imdb)) firstUpdated = i * 20;
        page.mutate();
      }
      for (let i = 13; i <= 24; i++) {
        await page.advance(20);
        if (firstUpdated === null && page.link().href.includes(series.imdb)) firstUpdated = i * 20;
      }
      assertMedia(page.link(), series, 'series');
      measurements.push({ ...page.stats(), dynamicUpdateMs: firstUpdated });
    }
    t.diagnostic(JSON.stringify({ before: measurements[0], after: measurements[1] }));
    assert.ok(measurements[1].firstMount < measurements[0].firstMount);
    assert.ok(measurements[1].dynamicUpdateMs < measurements[0].dynamicUpdateMs);
    assert.ok(measurements[1].reads < measurements[0].reads);
  });
}

test('Nuvio checks the active query cache and selects a verified Kitsu card over TMDB', () => {
  const data = new Map();
  const sessionStorage = {
    get length() { return data.size; },
    key: (i) => [...data.keys()][i],
    getItem: (key) => data.get(key) ?? null,
  };
  const ctx = { sessionStorage };
  runInNewContext(readFileSync(path.join(root, 'src/content/nuvio-web.js'), 'utf8'), ctx);
  const R = ctx.NuvioWebResolver;
  const kitsu = { id: 'kitsu:244', mediaType: 'tv', title: 'Bleach', year: '2004', addon: { meta: { id: 'kitsu:244' } } };
  const tmdb = { id: 'tmdb:30984', mediaType: 'tv', title: 'Bleach', year: '2004', tmdbMovie: { id: 30984, media_type: 'tv' } };
  const sections = [
    { title: 'TMDB - Anime', kind: 'anime', items: [tmdb] },
    { title: 'AIOMetadata - Anime', kind: 'addon', items: [kitsu] },
  ];
  const criteria = { query: 'Bleach', year: '2004', mediaType: 'tv', imdbId: 'tt0434665', tmdbMovie: tmdb.tmdbMovie };
  const verified = new Set(['kitsu:244']);
  assert.equal(R.findMatchingSectionItem(sections, { ...criteria, verifiedKitsuIds: verified })?.item.id, 'kitsu:244');
  assert.equal(R.findMatchingSectionItem(sections, criteria)?.item.id, 'tmdb:30984');
  assert.equal(R.findMatchingSectionItem(sections.slice(1), criteria), null);
  data.set('nuvio:search:query:old:0:mixed', 'Bleach');
  data.set('nuvio:search:sections:old:0:mixed', JSON.stringify({ sections: sections.slice(0, 1) }));
  const old = R.snapshotSearchCaches();
  assert.equal(R.readSearchResult('Bleach', old), null);
  data.set('nuvio:search:query:active:0:mixed', 'Bleach');
  data.set('nuvio:search:sections:active:0:mixed', JSON.stringify({ sections }));
  assert.equal(R.readSearchResult('Bleach', old).sections[1].items[0].id, 'kitsu:244');
  assert.equal(R.readSearchResult('Monster', old), null);

  const button = (title, year) => ({
    querySelector: () => null,
    querySelectorAll: () => [{ textContent: title }, { textContent: year }],
  });
  const tmdbButton = button('Bleach', '2004 · Series');
  const kitsuButton = button('Bleach', '2004 · Series');
  const section = (label, buttons) => ({ getAttribute: () => label, querySelectorAll: () => buttons });
  const view = { querySelectorAll: () => [section(sections[0].title, [tmdbButton]), section(sections[1].title, [kitsuButton])] };
  assert.equal(R.findDomCardForMatch(view, R.findMatchingSectionItem(sections, { ...criteria, verifiedKitsuIds: verified }), sections), kitsuButton);
  const duplicateRow = { querySelectorAll: () => [...view.querySelectorAll(), section(sections[1].title, [button('Bleach', '2004')])] };
  assert.equal(R.findDomCardForMatch(duplicateRow, R.findMatchingSectionItem(sections, { ...criteria, verifiedKitsuIds: verified }), sections), null);
});

test('Nuvio refuses conflicting anime IDs, split cours, and ambiguous title fallbacks', () => {
  const ctx = {};
  runInNewContext(readFileSync(path.join(root, 'src/content/nuvio-web.js'), 'utf8'), ctx);
  const R = ctx.NuvioWebResolver;
  const criteria = { query: 'Bleach', year: '2004', mediaType: 'tv', imdbId: 'tt0434665', tmdbMovie: { id: 30984, media_type: 'tv', name: 'Bleach' } };
  const payload = {
    titles: { en: 'Bleach' },
    mappings: { imdb_id: 'tt0434665', kitsu_id: 244, themoviedb_id: '30984', type: 'TV' },
    episodes: { '1': { airDate: '2004-10-05' } },
  };
  const item = { id: 'kitsu:244', mediaType: 'tv', title: 'Bleach', year: '2004' };
  assert.equal(R.isVerifiedKitsuMatch(payload, item, criteria), true);
  assert.equal(R.isVerifiedKitsuMatch({ ...payload, titles: { en: 'Bleach: Thousand-Year Blood War' } }, item, criteria), false);
  assert.equal(R.isVerifiedKitsuMatch({ ...payload, episodes: { '1': { airDate: '2022-10-10' } } }, item, criteria), false);
  assert.equal(R.isVerifiedKitsuMatch({ ...payload, mappings: { ...payload.mappings, imdb_id: 'tt0434706' } }, item, criteria), false);
  assert.equal(R.isVerifiedKitsuMatch(payload, { ...item, mediaType: 'movie' }, criteria), false);
  assert.equal(R.isVerifiedKitsuMatch(payload, { ...item, addon: { meta: { imdb_id: 'tt0434706' } } }, criteria), false);
  assert.equal(R.pickTmdbFindMatch({ movie_results: [{ id: 30984 }] }, criteria.imdbId, 'tv'), null);
  assert.equal(R.pickTmdbFindMatch({ tv_results: [{ id: 30984, first_air_date: '2004-10-05' }] }, 'tt14986406', 'tv', '2022'), null);
  const section = { title: 'Anime', kind: 'anime', items: [item, { ...item, id: 'kitsu:46903' }] };
  assert.equal(R.findMatchingSectionItem([section], { ...criteria, verifiedKitsuIds: new Set(['kitsu:244', 'kitsu:46903']) }), null);
  assert.equal(R.findMatchingSectionItem([section], { ...criteria, imdbId: null, tmdbMovie: null }), null);
});


function launchNuvioFixture({ query, imdbId, type, year, sections, fetchJson, storedByUser }) {
  const clicks = [];
  const requests = [];
  const reads = new Map();
  const search = '?' + new URLSearchParams({ q: query, imdb: imdbId, type, year });
  const cacheKey = 'nuvio:search:sections:guest:0:mixed';
  const queryKey = 'nuvio:search:query:guest:0:mixed';
  class Input {
    value = '';
    dispatchEvent() {
      reads.set(queryKey, this.value);
      reads.set(cacheKey, JSON.stringify({ sections }));
    }
  }
  const input = new Input();
  const rows = sections.map((section) => ({
    getAttribute: () => section.title,
    querySelectorAll: () => section.items.map((item) => ({
      querySelectorAll: () => [{ textContent: item.title }],
      querySelector: (selector) => selector === '[data-media-type]' ? {
        getAttribute: () => item.mediaType === 'tv' ? 'series' : 'movie',
        parentElement: { querySelector: () => ({ textContent: item.year }) },
      } : null,
      click: () => clicks.push(item.id),
    })),
  }));
  const ctx = {
    AbortController, setTimeout, clearTimeout, URLSearchParams, Event,
    HTMLInputElement: Input,
    window: { HTMLInputElement: Input, location: { pathname: '/search', search } },
    document: {
      readyState: 'loading',
      querySelector: (sel) => sel.includes('input') ? input : null,
      querySelectorAll: () => rows,
      addEventListener: (_event, fn) => { ctx.start = fn; },
    },
    sessionStorage: {
      get length() { return reads.size; },
      key: (i) => [...reads.keys()][i],
      getItem: (key) => reads.get(key) ?? null,
      setItem: (key, value) => reads.set(key, value),
    },
  };
  ctx.window.fetch = async (url, options) => {
    requests.push({ url, options });
    if (storedByUser && url.includes('api.ani.zip')) input.value = storedByUser;
    return { ok: true, json: async () => fetchJson(url) };
  };
  runInNewContext(readFileSync(path.join(root, 'src/content/nuvio-web.js'), 'utf8'), ctx);
  return { start: ctx.start, clicks, requests };
}

test('the companion fills search and opens the intended Bleach, Monster, and Drive details cards', async () => {
  for (const [query, imdbId, id, tmdb, year] of [
    ['Bleach', 'tt0434665', 'kitsu:244', 30984, '2004'],
    ['Monster', 'tt0434706', 'kitsu:10', 30981, '2004'],
    ['Drive', 'tt6593054', 'tmdb:505225', 505225, '2019'],
  ]) {
    const anime = id.startsWith('kitsu:');
    const type = anime ? 'series' : 'movie';
    const item = anime ? { addon: { meta: { id } } } : { tmdbMovie: { id: tmdb, media_type: 'movie' } };
    const fixture = launchNuvioFixture({
      query, imdbId, type, year,
      sections: [{
        title: anime ? 'AIOMetadata - Anime' : 'TMDB - Search - Movies',
        kind: anime ? 'addon' : 'movie',
        items: [{ id, title: query, year, mediaType: anime ? 'tv' : 'movie', ...item }],
      }],
      fetchJson: (url) => url.includes('api.ani.zip')
        ? {
          titles: { en: query },
          mappings: { kitsu_id: Number(id.slice(6)), imdb_id: imdbId, themoviedb_id: String(tmdb), type: 'TV' },
          episodes: { '1': { airDate: year + '-10-05' } },
        }
        : anime
          ? { tv_results: [{ id: tmdb, name: query, first_air_date: year + '-10-05' }] }
          : { movie_results: [{ id: tmdb, title: query, release_date: year + '-11-01' }] },
    });
    await fixture.start();
    assert.deepEqual(fixture.clicks, [id]);
    assert.equal(fixture.requests.length, anime ? 2 : 1);
    assert.equal(fixture.requests.at(-1).options.credentials, 'omit');
    assert.equal(fixture.requests.at(-1).options.referrerPolicy, 'no-referrer');
  }
});

test('the companion leaves results in place when verification fails or the user changes the query', async () => {
  for (const storedByUser of [undefined, 'Monster']) {
    const fixture = launchNuvioFixture({
      query: 'Bleach', imdbId: 'tt0434665', type: 'series', year: '2004', storedByUser,
      sections: [{
        title: 'AIOMetadata - Anime', kind: 'addon',
        items: [{ id: 'kitsu:244', title: 'Bleach', year: '2004', mediaType: 'tv', addon: {} }],
      }],
      fetchJson: (url) => url.includes('api.ani.zip') && storedByUser
        ? {
          titles: { en: 'Bleach' },
          mappings: { kitsu_id: 244, imdb_id: 'tt0434665', type: 'TV' },
          episodes: { '1': { airDate: '2004-10-05' } },
        }
        : null,
    });
    await fixture.start();
    assert.deepEqual(fixture.clicks, []);
  }
});
