#!/usr/bin/env python3
"""
Comprehensive automated test suite for Nuvio for Google Search extension.
Validates:
1. Manifest validity & Chromium/Gecko Match Pattern RFC compliance.
2. Icon suite dimensions, channels, and integrity.
3. JavaScript engine syntax checks via node --check.
4. Direct Nuvio Web Launcher URL builder and execution logic.
5. Verification of zero desktop protocol invocations and zero popups.
6. Build script packaging, zip archive structures, and subfolder integrity.
7. Zero emoji policy across all repository files.
"""

import os
import sys
import json
import re
import zipfile
import subprocess
from PIL import Image

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC_DIR = os.path.join(ROOT_DIR, 'src')
DIST_DIR = os.path.join(ROOT_DIR, 'dist')
RELEASES_DIR = os.path.join(DIST_DIR, 'releases')

MATCH_PATTERN_RE = re.compile(r'^(\*|https?|file|ftp)://(\*|\*\.[^/*]+|[^/*]+)(/.*)$')

class TestRunner:
    def __init__(self):
        self.passed = 0
        self.failed = 0
        self.errors = []

    def log(self, status, name, details=""):
        if status:
            self.passed += 1
            print(f"  [PASS] {name}")
        else:
            self.failed += 1
            msg = f"  [FAIL] {name}: {details}"
            print(msg)
            self.errors.append(msg)

    def run_all(self):
        print("=" * 70)
        print("RUNNING COMPREHENSIVE TEST SUITE: Nuvio for Google Search")
        print("=" * 70)

        self.test_manifests()
        self.test_icons()
        self.test_javascript_syntax()
        self.test_direct_web_launcher()
        shortcut = subprocess.run(
            ['node', '--test', os.path.join(ROOT_DIR, 'tests', 'shortcut.test.cjs')],
            capture_output=True, text=True,
        )
        self.log(shortcut.returncode == 0, "Shortcut timing, dynamic updates, and preference behavior", shortcut.stdout + shortcut.stderr)
        self.test_build_and_zip_archives()
        self.test_zero_emojis()

        print("=" * 70)
        print(f"RESULTS: {self.passed} passed, {self.failed} failed.")
        print("=" * 70)

        if self.failed > 0:
            print("\nFailures:")
            for err in self.errors:
                print(err)
            sys.exit(1)
        else:
            print("\nALL VERIFICATIONS AND TESTS PASSED SUCCESSFULLY!")
            sys.exit(0)

    # --------------------------------------------------------------------------
    # 1. Manifest & Match Pattern Compliance
    # --------------------------------------------------------------------------
    def test_manifests(self):
        print("\n--- 1. Manifest & Match Pattern Compliance ---")
        manifest_path = os.path.join(SRC_DIR, 'manifest.json')
        try:
            with open(manifest_path, 'r', encoding='utf-8') as f:
                manifest = json.load(f)
            self.log(True, "src/manifest.json is valid JSON")
        except Exception as e:
            self.log(False, "src/manifest.json is valid JSON", str(e))
            return

        # Check MV3
        self.log(manifest.get('manifest_version') == 3, "Manifest version is 3")

        # Validate Match Patterns (Host Permissions)
        hp_valid = True
        hp_err = ""
        for p in manifest.get('host_permissions', []):
            if p == '<all_urls>':
                continue
            m = MATCH_PATTERN_RE.match(p)
            if not m:
                hp_valid = False
                hp_err = f"Malformed pattern: {p}"
                break
            _, host, _ = m.groups()
            if '*' in host and host != '*':
                if not host.startswith('*.'):
                    hp_valid = False
                    hp_err = f"Wildcard not at start: {p}"
                    break
                if '*' in host[2:]:
                    hp_valid = False
                    hp_err = f"Wildcard inside host: {p}"
                    break

        self.log(hp_valid, f"All {len(manifest.get('host_permissions', []))} host_permissions conform to Chromium spec", hp_err)

        # Validate Content Scripts Match Patterns
        cs_valid = True
        cs_err = ""
        total_cs_patterns = 0
        for cs_idx, cs in enumerate(manifest.get('content_scripts', [])):
            for p in cs.get('matches', []):
                total_cs_patterns += 1
                m = MATCH_PATTERN_RE.match(p)
                if not m:
                    cs_valid = False
                    cs_err = f"Malformed CS pattern: {p}"
                    break
                _, host, _ = m.groups()
                if '*' in host and host != '*':
                    if not host.startswith('*.'):
                        cs_valid = False
                        cs_err = f"Wildcard not at start: {p}"
                        break
                    if '*' in host[2:]:
                        cs_valid = False
                        cs_err = f"Wildcard inside host: {p}"
                        break
            if not cs_valid:
                break

        self.log(cs_valid, f"All {total_cs_patterns} content_script match patterns conform to Chromium spec", cs_err)

        # Validate Web Accessible Resources
        war_valid = True
        war_err = ""
        total_war_patterns = 0
        for war in manifest.get('web_accessible_resources', []):
            for p in war.get('matches', []):
                total_war_patterns += 1
                if p == '<all_urls>':
                    continue
                m = MATCH_PATTERN_RE.match(p)
                if not m:
                    war_valid = False
                    war_err = f"Malformed WAR pattern: {p}"
                    break
                _, host, _ = m.groups()
                if '*' in host and host != '*':
                    if not host.startswith('*.'):
                        war_valid = False
                        war_err = f"Wildcard not at start: {p}"
                        break
                    if '*' in host[2:]:
                        war_valid = False
                        war_err = f"Wildcard inside host: {p}"
                        break
        self.log(war_valid, f"All {total_war_patterns} web_accessible_resources match patterns conform to Chromium spec", war_err)

        search_matches = [
            'https://www.google.com/search*',
            'https://duckduckgo.com/*',
            'https://search.brave.com/search*'
        ]
        nuvio_search = ['https://nuvio-web-enhanced-rho.vercel.app/search*']
        nuvio_status = ['https://nuvio-web-enhanced-rho.vercel.app/*']
        script_matches = {
            filename: entry.get('matches')
            for entry in manifest.get('content_scripts', [])
            for filename in entry.get('js', [])
            if filename.startswith('content/')
        }
        self.log(
            script_matches == {
                'content/google.js': search_matches,
                'content/nuvio-web.js': nuvio_search,
                'content/status.js': nuvio_status,
            }
            and len(manifest.get('content_scripts', [])) == 3,
            "Content scripts are scoped to Google, DuckDuckGo, Brave Search, and Nuvio Web Enhanced",
            str(script_matches)
        )
        self.log(
            manifest.get('permissions') == ['storage']
            and not manifest.get('host_permissions')
            and not manifest.get('optional_host_permissions')
            and not manifest.get('optional_permissions'),
            "Only storage and the static content-script scopes are requested"
        )
        self.log(
            manifest.get('web_accessible_resources') == [{
                'resources': ['icons/nuvio-provider-32.png'],
                'matches': [
                    'https://www.google.com/*',
                    'https://duckduckgo.com/*',
                    'https://search.brave.com/*'
                ],
            }],
            "Only the shortcut icon is exposed to supported search engines"
        )

        # Verify all referenced files in manifest exist
        files_exist = True
        missing_file = ""
        for icon in manifest.get('icons', {}).values():
            if not os.path.exists(os.path.join(SRC_DIR, icon)):
                files_exist = False
                missing_file = icon
                break
        for cs in manifest.get('content_scripts', []):
            for js in cs.get('js', []):
                if not os.path.exists(os.path.join(SRC_DIR, js)):
                    files_exist = False
                    missing_file = js
                    break
            for css in cs.get('css', []):
                if not os.path.exists(os.path.join(SRC_DIR, css)):
                    files_exist = False
                    missing_file = css
                    break
        self.log(files_exist, "All files referenced in manifest exist on disk", missing_file)

        # Verify modal.js is NOT referenced
        modal_referenced = any('modal.js' in js for cs in manifest.get('content_scripts', []) for js in cs.get('js', []))
        self.log(not modal_referenced, "Modal script is not referenced in manifest (no popups)")

        # Verify background service worker is omitted (pure zero-overhead extension like Stremio)
        has_background = 'background' in manifest
        self.log(not has_background, "Background service worker is omitted (zero idle background processes)")

    # --------------------------------------------------------------------------
    # 2. Icon Suite Dimensions & Channels
    # --------------------------------------------------------------------------
    def test_icons(self):
        print("\n--- 2. Icon Suite Dimensions & Channels ---")
        provider_sizes = [16, 32, 48, 128, 256]
        all_provider_ok = True
        err_msg = ""
        for s in provider_sizes:
            p_path = os.path.join(SRC_DIR, 'icons', f'nuvio-provider-{s}.png')
            if not os.path.exists(p_path):
                all_provider_ok = False
                err_msg = f"Missing {p_path}"
                break
            im = Image.open(p_path)
            if im.size != (s, s) or im.mode != 'RGBA':
                all_provider_ok = False
                err_msg = f"{p_path} has size {im.size} mode {im.mode}"
                break
        self.log(all_provider_ok, "Provider icons (16, 32, 48, 128, 256) are valid RGBA PNGs", err_msg)

        all_ext_ok = True
        for s in provider_sizes:
            e_path = os.path.join(SRC_DIR, 'icons', f'icon-{s}.png')
            if not os.path.exists(e_path):
                all_ext_ok = False
                err_msg = f"Missing {e_path}"
                break
            im = Image.open(e_path)
            if im.size != (s, s) or im.mode != 'RGBA':
                all_ext_ok = False
                err_msg = f"{e_path} has size {im.size} mode {im.mode}"
                break
        self.log(all_ext_ok, "Extension icons (16, 32, 48, 128, 256) are valid RGBA PNGs", err_msg)

        logo_path = os.path.join(ROOT_DIR, 'assets', 'logo.png')
        logo_im = Image.open(logo_path)
        self.log(logo_im.size == (512, 512) and logo_im.mode == 'RGBA', "assets/logo.png is valid 512x512 RGBA PNG")

        svg_icon = os.path.join(SRC_DIR, 'icons', 'icon.svg')
        svg_logo = os.path.join(ROOT_DIR, 'assets', 'logo.svg')
        self.log(os.path.exists(svg_icon) and os.path.getsize(svg_icon) > 1000, "src/icons/icon.svg is non-empty vector asset")
        self.log(os.path.exists(svg_logo) and os.path.getsize(svg_logo) > 1000, "assets/logo.svg is non-empty vector asset")

    # --------------------------------------------------------------------------
    # 3. JavaScript Engine Syntax Checks
    # --------------------------------------------------------------------------
    def test_javascript_syntax(self):
        print("\n--- 3. JavaScript Engine Syntax Checks (Node.js) ---")
        js_files = []
        for r, d, fs in os.walk(SRC_DIR):
            for f in fs:
                if f.endswith('.js'):
                    js_files.append(os.path.join(r, f))

        syntax_ok = True
        first_err = ""
        for js in js_files:
            res = subprocess.run(['node', '--check', js], capture_output=True, text=True)
            if res.returncode != 0:
                syntax_ok = False
                first_err = f"{js}: {res.stderr}"
                break
        self.log(syntax_ok, f"All {len(js_files)} runtime JavaScript files pass node --check", first_err)

    # --------------------------------------------------------------------------
    # 4. Direct Nuvio Web Launcher Logic Tests
    # --------------------------------------------------------------------------
    def test_direct_web_launcher(self):
        print("\n--- 4. Direct Nuvio Web Launcher Logic ---")
        node_script = """
        const fs = require('fs');
        const vm = require('vm');
        const assert = require('assert');

        let openedUrl = null;
        const winLauncher = {
          window: null,
          self: null,
          URLSearchParams: URLSearchParams,
          encodeURIComponent: encodeURIComponent,
          open: (url) => { openedUrl = url; },
          NuvioStorage: {
            getSettings: async () => ({ webBaseUrl: 'https://example.com/' })
          }
        };
        winLauncher.window = winLauncher;
        winLauncher.self = winLauncher;

        const launcherCode = fs.readFileSync('src/utils/protocol-launcher.js', 'utf8');
        vm.runInNewContext(launcherCode, winLauncher);
        const launcher = winLauncher.NuvioLauncher;

        // Test URL construction
        assert.strictEqual(
          launcher.buildWebUrl({ title: 'The Mentalist', contentType: 'series', imdbId: 'tt1196946' }),
          'https://nuvio-web-enhanced-rho.vercel.app/search?q=The+Mentalist&imdb=tt1196946&type=series',
          'Web search URL with IMDb ID and series type'
        );

        assert.strictEqual(
          launcher.buildWebUrl({ title: 'Inception', contentType: 'movie', imdbId: 'tt1375666' }),
          'https://nuvio-web-enhanced-rho.vercel.app/search?q=Inception&imdb=tt1375666&type=movie',
          'Web search URL with IMDb ID and movie type'
        );

        assert.strictEqual(
          launcher.buildWebUrl({ title: 'King', contentType: 'movie', imdbId: 'tt28228084', year: 2026 }),
          'https://nuvio-web-enhanced-rho.vercel.app/search?q=King&imdb=tt28228084&type=movie&year=2026',
          'Web search URL includes release year when available'
        );

        assert.strictEqual(
          launcher.buildWebUrl({ title: 'Avatar' }),
          'https://nuvio-web-enhanced-rho.vercel.app/search?q=Avatar',
          'Web search URL with title only'
        );
        assert.strictEqual(
          launcher.buildWebUrl({ title: 'Avatar' }, 'https://example.com/'),
          'https://nuvio-web-enhanced-rho.vercel.app/search?q=Avatar',
          'A legacy custom URL cannot override the fixed host'
        );

        // Test direct launch without desktop protocol or popup
        (async () => {
          await launcher.launch({ title: 'The Mentalist', contentType: 'series', imdbId: 'tt1196946' });
          assert.strictEqual(
            openedUrl,
            'https://nuvio-web-enhanced-rho.vercel.app/search?q=The+Mentalist&imdb=tt1196946&type=series',
            'Direct launch opens web client URL directly'
          );
          console.log('ALL_LAUNCHER_TESTS_OK');
        })();
        """
        res = subprocess.run(['node', '-e', node_script], capture_output=True, text=True)
        if res.returncode == 0 and 'ALL_LAUNCHER_TESTS_OK' in res.stdout:
            self.log(True, "Nuvio Web URL builder accurately constructs search query parameters")
            self.log(True, "Direct launch immediately opens Nuvio Web in a new tab")
            self.log(True, "Zero desktop app protocol calls and zero popup dialogs")
        else:
            self.log(False, "Direct web launcher unit tests", res.stderr)

        resolver_script = """
        const fs = require('fs');
        const vm = require('vm');
        const assert = require('assert');

        const ctx = {
          URLSearchParams: URLSearchParams,
          encodeURIComponent: encodeURIComponent
        };
        ctx.window = ctx;
        ctx.self = ctx;

        const webCode = fs.readFileSync('src/content/nuvio-web.js', 'utf8');
        vm.runInNewContext(webCode, ctx);
        const R = ctx.NuvioWebResolver;

        assert.deepStrictEqual(
          JSON.parse(JSON.stringify(R.parseLaunchParams('?q=King&imdb=tt28228084&type=movie&year=2026'))),
          { query: 'King', imdbId: 'tt28228084', mediaType: 'movie', year: '2026' }
        );
        assert.strictEqual(R.parseLaunchParams('?q=King&imdb=tt28228084evil').imdbId, null);
        assert.strictEqual(R.normalizeType('series'), 'tv');

        const findPayload = {
          movie_results: [{ id: 1145110, title: 'King', release_date: '2026-12-24', poster_path: '/king2026.jpg', unexpected: '<script>' }],
          tv_results: [{ id: 9999, name: 'King', first_air_date: '1978-02-12', poster_path: '/king1978.jpg' }]
        };
        const pickedMovie = R.pickTmdbFindMatch(findPayload, 'tt28228084', 'movie');
        assert.strictEqual(pickedMovie.id, 1145110);
        assert.strictEqual(pickedMovie.media_type, 'movie');
        assert.strictEqual(pickedMovie.imdb_id, 'tt28228084');
        assert.strictEqual(pickedMovie.unexpected, undefined);

        const pickedTv = R.pickTmdbFindMatch(findPayload, 'tt0077038', 'tv');
        assert.strictEqual(pickedTv.id, 9999);
        assert.strictEqual(pickedTv.media_type, 'tv');

        const sections = [
          {
            id: 'tmdb:movies',
            title: 'Movies',
            kind: 'movie',
            items: [
              { id: 'tmdb:505', title: 'The King', year: '2019', tmdbMovie: { id: 505 } },
              { id: 'tmdb:1145110', title: 'King', year: '2026', tmdbMovie: { id: 1145110 } },
              { id: 'tmdb:202', title: 'King', year: '2004', tmdbMovie: { id: 202 } }
            ]
          }
        ];

        const byTmdb = R.findMatchingSectionItem(sections, {
          query: 'King',
          imdbId: 'tt28228084',
          mediaType: 'movie',
          year: '2026',
          tmdbMovie: pickedMovie
        });
        assert.strictEqual(byTmdb.item.id, 'tmdb:1145110');
        assert.strictEqual(byTmdb.index, 1);

        const byTitleYear = R.findMatchingSectionItem(sections, {
          query: 'King',
          imdbId: null,
          mediaType: 'movie',
          year: '2026',
          tmdbMovie: null
        });
        assert.strictEqual(byTitleYear.item.id, 'tmdb:1145110');

        const ambiguous = R.findMatchingSectionItem(sections, {
          query: 'King',
          imdbId: null,
          mediaType: 'movie',
          year: '',
          tmdbMovie: null
        });
        assert.strictEqual(ambiguous, null);

        console.log('ALL_RESOLVER_TESTS_OK');
        """
        res2 = subprocess.run(['node', '-e', resolver_script], capture_output=True, text=True)
        if res2.returncode == 0 and 'ALL_RESOLVER_TESTS_OK' in res2.stdout:
            self.log(True, "Nuvio Web resolver identifies exact IMDb/TMDB, year, and type matches safely")
        else:
            self.log(False, "Nuvio Web resolver unit tests", res2.stderr)

        status_script = """
        const fs = require('fs');
        const vm = require('vm');
        const assert = require('assert');
        const crypto = require('crypto');

        function setupStatusContext(useBrowserApi) {
          const posted = [];
          const origin = 'https://nuvio-web-enhanced-rho.vercel.app';
          const page = new EventTarget();
          page.location = { origin };
          page.postMessage = (data, target) => posted.push({ data, target });
          const globals = { window: page };
          if (useBrowserApi) {
            globals.browser = { runtime: { getManifest: () => ({ version: '1.2.2' }) } };
          } else {
            globals.chrome = { runtime: { getManifest: () => ({ version: '1.2.2' }) } };
          }
          const code = fs.readFileSync('src/content/status.js', 'utf8');
          vm.runInNewContext(code, globals);
          return { page, posted, origin };
        }

        for (const useBrowserApi of [false, true]) {
          const { page, posted, origin } = setupStatusContext(useBrowserApi);
          const id = crypto.randomUUID();
          const dispatch = (data, eventOrigin, source = page) => {
            const event = new MessageEvent('message', { origin: eventOrigin, data });
            Object.defineProperty(event, 'source', { value: source });
            page.dispatchEvent(event);
          };
          dispatch({ type: 'nuvio:search-status-request', id }, 'https://other.example');
          dispatch({ type: 'nuvio:search-status-request', id }, origin, {});
          dispatch({ type: 'nuvio:search-status-request', id: 'bad-id' }, origin);
          assert.strictEqual(posted.length, 0);
          dispatch({ type: 'nuvio:search-status-request', id }, origin);
          assert.strictEqual(posted.length, 1);
          assert.strictEqual(posted[0].target, origin);
          assert.deepStrictEqual(
            JSON.parse(JSON.stringify(posted[0].data)),
            { type: 'nuvio:search-status-response', id, version: '1.2.2' }
          );
        }
        console.log('ALL_STATUS_TESTS_OK');
        """
        res_status = subprocess.run(['node', '-e', status_script], capture_output=True, text=True)
        if res_status.returncode == 0 and 'ALL_STATUS_TESTS_OK' in res_status.stdout:
            self.log(True, "Status script confirms extension version only for same-page UUID requests")
        else:
            self.log(False, "Status script unit tests", res_status.stderr)

        unsafe_sinks = []
        unsafe_re = re.compile(r'\b(innerHTML|outerHTML|insertAdjacentHTML|eval\s*\(|new\s+Function\s*\(|document\.write\s*\()')
        for r, _, fs in os.walk(SRC_DIR):
            for f in fs:
                if f.endswith('.js'):
                    p = os.path.join(r, f)
                    with open(p, 'r', encoding='utf-8') as fp:
                        content = fp.read()
                    if unsafe_re.search(content):
                        unsafe_sinks.append(os.path.relpath(p, ROOT_DIR))
        self.log(len(unsafe_sinks) == 0, "Zero unsafe DOM/eval sinks across all src/ JavaScript files", ", ".join(unsafe_sinks))

        polyfill_script = """
        const fs = require('fs');
        const vm = require('vm');
        const assert = require('assert');

        const polyfillCode = fs.readFileSync('src/utils/browser-polyfill.js', 'utf8');

        (async () => {
          // 1. Firefox Promise-based browser.storage.sync failure falls back to local cleanly
          const ffCtx = {
            browser: {
              runtime: { id: 'nuvio-google-search@nuvio.tv', getURL: (p) => 'moz-extension://test/' + p },
              storage: {
                sync: {
                  get: () => Promise.reject(new Error('Sync disabled')),
                  set: () => Promise.reject(new Error('Sync disabled'))
                },
                local: {
                  get: async () => ({ autoSearchWeb: false }),
                  set: async () => undefined
                }
              }
            }
          };
          ffCtx.window = ffCtx;
          ffCtx.self = ffCtx;
          vm.runInNewContext(polyfillCode, ffCtx);
          assert.strictEqual(ffCtx.nuvioBrowser.isFirefox, true);
          const ffData = await ffCtx.nuvioBrowser.storage.sync.get({ autoSearchWeb: true });
          assert.strictEqual(ffData.autoSearchWeb, false);

          // 2. Chromium callback + lastError falls back to local cleanly
          const crCtx = {
            chrome: {
              runtime: { id: 'abcdef', lastError: null, getURL: (p) => 'chrome-extension://abcdef/' + p },
              storage: {
                sync: {
                  get: (_k, cb) => { crCtx.chrome.runtime.lastError = { message: 'Quota' }; cb(); }
                },
                local: {
                  get: (_k, cb) => { crCtx.chrome.runtime.lastError = null; cb({ enableFabFallback: false }); }
                }
              }
            }
          };
          crCtx.window = crCtx;
          crCtx.self = crCtx;
          vm.runInNewContext(polyfillCode, crCtx);
          assert.strictEqual(crCtx.nuvioBrowser.isFirefox, false);
          const crData = await crCtx.nuvioBrowser.storage.sync.get({ enableFabFallback: true });
          assert.strictEqual(crData.enableFabFallback, false);

          console.log('ALL_POLYFILL_TESTS_OK');
        })().catch((e) => { console.error(e); process.exit(1); });
        """
        res_pf = subprocess.run(['node', '-e', polyfill_script], capture_output=True, text=True)
        if res_pf.returncode == 0 and 'ALL_POLYFILL_TESTS_OK' in res_pf.stdout:
            self.log(True, "Firefox Promise and Chromium callback storage polyfills fall back cleanly")
        else:
            self.log(False, "Browser polyfill cross-engine tests", res_pf.stderr)

        extractor_script = """
        const fs = require('fs');
        const vm = require('vm');
        const assert = require('assert');

        const ctx = {
          URL: URL,
          URLSearchParams: URLSearchParams
        };
        ctx.window = ctx;
        ctx.self = ctx;

        const searchCode = fs.readFileSync('src/content/google.js', 'utf8');
        vm.runInNewContext(searchCode, ctx);
        const E = ctx.NuvioSearchExtractor;

        // 1. Search engine URL routing
        assert.strictEqual(E.getSearchEngine({ hostname: 'www.google.com', pathname: '/search', search: '?q=king' }), 'google');
        assert.strictEqual(E.getSearchEngine({ hostname: 'search.brave.com', pathname: '/search', search: '?q=king' }), 'brave');
        assert.strictEqual(E.getSearchEngine({ hostname: 'duckduckgo.com', pathname: '/', search: '?q=king' }), 'duckduckgo');
        assert.strictEqual(E.getSearchEngine({ hostname: 'duckduckgo.com', pathname: '/', search: '' }), null);

        // 2. Strict IMDb URL validation
        assert.strictEqual(E.extractImdbIdFromHref('https://www.imdb.com/title/tt28228084/'), 'tt28228084');
        assert.strictEqual(E.extractImdbIdFromHref('/url?q=https://m.imdb.com/title/tt1375666/&sa=U', 'https://www.google.com'), 'tt1375666');
        assert.strictEqual(E.extractImdbIdFromHref('https://notimdb.com/title/tt28228084/'), null);
        assert.strictEqual(E.extractImdbIdFromHref('https://www.imdb.com/name/nm0000138/'), null);

        function makeEl({ text = '', attrs = {}, children = {}, parent = null } = {}) {
          const el = {
            textContent: text,
            value: attrs.value || '',
            href: attrs.href || '',
            parentElement: parent,
            getAttribute: (k) => (k in attrs ? attrs[k] : null),
            closest: (sel) => {
              let cur = el;
              while (cur) {
                if (sel.split(',').some((s) => cur._matches && cur._matches.includes(s.trim()))) return cur;
                cur = cur.parentElement;
              }
              return null;
            },
            querySelector: (sel) => {
              for (const part of sel.split(',')) {
                const k = part.trim();
                if (children[k]) return Array.isArray(children[k]) ? children[k][0] : children[k];
              }
              return null;
            },
            querySelectorAll: (sel) => {
              const out = [];
              for (const part of sel.split(',')) {
                const k = part.trim();
                if (children[k]) out.push(...(Array.isArray(children[k]) ? children[k] : [children[k]]));
              }
              return out;
            }
          };
          return el;
        }

        // 3. Brave Search infobox movie & non-media rejection
        const braveImdb = makeEl({ text: '8.8/10 IMDb', attrs: { href: 'https://www.imdb.com/title/tt1375666/' } });
        const braveInfobox = makeEl({
          text: 'Inception 2010 film directed by Christopher Nolan Cast Watch Trailer 8.8/10 IMDb',
          children: {
            'header .t-tertiary': makeEl({ text: '2010 film directed by Christopher Nolan' }),
            '.infobox-header-title a': makeEl({ text: 'Inception' }),
            "a[href*='imdb.com/title/tt']": [braveImdb]
          }
        });
        const braveMovieDoc = makeEl({ children: { '#infobox': braveInfobox, "a[href*='imdb.com/title/tt']": [braveImdb] } });
        assert.deepStrictEqual(
          JSON.parse(JSON.stringify(E.extractBraveMetadata(braveMovieDoc, 'https://search.brave.com'))),
          { title: 'Inception', year: 2010, contentType: 'movie', imdbId: 'tt1375666' }
        );

        const bravePythonBox = makeEl({
          text: 'Python general-purpose programming language python.org Wikipedia',
          children: {
            'header .t-tertiary': makeEl({ text: 'general-purpose programming language' }),
            '.infobox-header-title a': makeEl({ text: 'Python' })
          }
        });
        assert.strictEqual(E.extractBraveMetadata(makeEl({ children: { '#infobox': bravePythonBox } }), 'https://search.brave.com'), null);

        // 4. DuckDuckGo sidebar TV series & non-media rejection
        const ddgImdb = makeEl({ text: 'IMDb', attrs: { href: 'https://www.imdb.com/title/tt1196946' } });
        const ddgSidebar = makeEl({
          text: 'The Mentalist American crime drama television series Release date 2008 Seasons 7 IMDb',
          children: {
            'h2': makeEl({ text: 'The Mentalist' }),
            'h2 + p': makeEl({ text: 'American crime drama television series' }),
            "[data-testid='about-infobox']": makeEl({ text: 'Release date September 23, 2008 No. of seasons 7' }),
            "a[href*='imdb.com/title/tt']": [ddgImdb]
          }
        });
        ddgSidebar._matches = ["[data-testid='sidebar']"];
        const ddgAbout = makeEl({ parent: ddgSidebar });
        const ddgDoc = makeEl({
          children: {
            "[data-testid='about-redesign']": ddgAbout,
            "a[href*='imdb.com/title/tt']": [ddgImdb]
          }
        });
        assert.deepStrictEqual(
          JSON.parse(JSON.stringify(E.extractDuckDuckGoMetadata(ddgDoc, 'https://duckduckgo.com'))),
          { title: 'The Mentalist', year: 2008, contentType: 'series', imdbId: 'tt1196946' }
        );

        const ddgNonMedia = makeEl({
          text: 'Python High-level programming language',
          children: { 'h2': makeEl({ text: 'Python' }), 'h2 + p': makeEl({ text: 'Programming language' }) }
        });
        assert.strictEqual(E.extractDuckDuckGoMetadata(makeEl({ children: { "[data-testid='about-redesign']": ddgNonMedia } }), 'https://duckduckgo.com'), null);

        console.log('ALL_EXTRACTOR_TESTS_OK');
        """
        res_ext = subprocess.run(['node', '-e', extractor_script], capture_output=True, text=True)
        if res_ext.returncode == 0 and 'ALL_EXTRACTOR_TESTS_OK' in res_ext.stdout:
            self.log(True, "Google, Brave Search, and DuckDuckGo extractors resolve media safely without false positives")
        else:
            self.log(False, "Multi-engine extractor unit tests", res_ext.stderr)

    # --------------------------------------------------------------------------
    # 5. Build Automation & Release Archives
    # --------------------------------------------------------------------------
    def test_build_and_zip_archives(self):
        print("\n--- 5. Build Automation & Release Archives ---")
        with open(os.path.join(SRC_DIR, 'manifest.json'), 'r', encoding='utf-8') as f:
            version = json.load(f).get('version', '1.1.0')

        build_script = os.path.join(ROOT_DIR, 'scripts', 'build.py')
        res = subprocess.run([sys.executable, build_script, '--dist-only'], capture_output=True, text=True)
        self.log(res.returncode == 0, "scripts/build.py executes with exit code 0", res.stderr)

        ff_manifest_path = os.path.join(ROOT_DIR, 'dist', 'firefox', 'manifest.json')
        try:
            with open(ff_manifest_path, 'r', encoding='utf-8') as f:
                ff_manifest = json.load(f)
            gecko = ff_manifest.get('browser_specific_settings', {}).get('gecko', {})
            self.log(
                bool(gecko.get('id')) and gecko.get('strict_min_version') == '109.0',
                "Firefox dist manifest includes valid browser_specific_settings.gecko"
            )
        except Exception as e:
            self.log(False, "Firefox dist manifest validation", str(e))

        for arch_name, expected_subfolder in [
            (f'nuvio-google-search-chromium-v{version}.zip', f'nuvio-google-search-chromium-v{version}'),
            (f'nuvio-google-search-firefox-v{version}.zip', f'nuvio-google-search-firefox-v{version}')
        ]:
            zip_path = os.path.join(RELEASES_DIR, arch_name)
            if not os.path.exists(zip_path):
                self.log(False, f"Release archive exists: {arch_name}", "File not found")
                continue

            with zipfile.ZipFile(zip_path, 'r') as z:
                # Test CRC integrity
                bad_file = z.testzip()
                self.log(bad_file is None, f"{arch_name} passes CRC integrity check", f"Bad file: {bad_file}")

                namelist = z.namelist()
                all_in_subfolder = all(n.startswith(expected_subfolder + '/') for n in namelist)
                self.log(all_in_subfolder, f"{arch_name} files reside within '{expected_subfolder}/' subfolder")

                has_manifest = f"{expected_subfolder}/manifest.json" in namelist
                self.log(has_manifest, f"{arch_name} contains manifest.json at subfolder root")
                self.log(len(namelist) == 25, f"{arch_name} contains exactly 25 packaged extension assets (actual: {len(namelist)})")

    # --------------------------------------------------------------------------
    # 6. Zero-Emoji Compliance
    # --------------------------------------------------------------------------
    def test_zero_emojis(self):
        print("\n--- 6. Zero Emoji Standard Compliance ---")
        EMOJI_PATTERN = re.compile(
            '['
            '\U0001F600-\U0001F64F'  # Emoticons
            '\U0001F300-\U0001F5FF'  # Misc Symbols and Pictographs
            '\U0001F680-\U0001F6FF'  # Transport and Map
            '\U0001F1E0-\U0001F1FF'  # Regional flags
            '\U0001F900-\U0001F9FF'  # Supplemental Symbols and Pictographs
            '\U0001FA70-\U0001FAFF'  # Symbols and Pictographs Extended-A
            '\U00002600-\U000026FF'  # Misc symbols (sun, umbrella, etc.)
            ']+',
            flags=re.UNICODE
        )

        violations = []
        for r, dirs, files in os.walk(ROOT_DIR):
            if any(p in r for p in ['.git', 'dist', 'scratch']):
                continue
            for f in files:
                if f.endswith(('.png', '.ico', '.zip', '.woff', '.woff2', '.ttf')):
                    continue
                filepath = os.path.join(r, f)
                try:
                    with open(filepath, 'r', encoding='utf-8', errors='ignore') as fp:
                        for line_no, line in enumerate(fp, 1):
                            matches = EMOJI_PATTERN.findall(line)
                            if matches:
                                violations.append((os.path.relpath(filepath, ROOT_DIR), line_no, matches, line.strip()))
                except Exception:
                    pass

        has_no_emojis = len(violations) == 0
        detail = ""
        if not has_no_emojis:
            detail = f"{len(violations)} violations found: " + ", ".join(f"{v[0]}:{v[1]}" for v in violations[:3])
        self.log(has_no_emojis, "Zero emojis across all tracked repository files", detail)

if __name__ == '__main__':
    runner = TestRunner()
    runner.run_all()
