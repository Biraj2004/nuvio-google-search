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
