/* Nexus TV for Samsung (Tizen) via TizenBrew.
 * A remote-driven Stremio-addon client in plain JS (no build step), mirroring the Fire TV app:
 * Movies / Series / Library tabs, catalog rows, details with seasons & episodes, sources from your
 * stream addons, an HTML5 player with resume and subtitles, search, and Stremio account sync.
 * Only Stremio's auth key is stored (localStorage on the TV) -- never the password. */
(function () {
  'use strict';

  var VERSION = window.NX_CODE_VERSION || '0.7.21';
  // Loading screen. The installed Samsung app keeps the page it was installed with (only this code
  // updates itself), so draw the loading screen here too if that page doesn't have it.
  (function () {
    if (document.getElementById('splash') || !document.body) return;
    var css = '#splash{position:fixed;left:0;top:0;width:1920px;height:1080px;z-index:9999;background:var(--sp-bg,#050507);display:flex;flex-direction:column;align-items:center;justify-content:center;font-family:"Samsung One",Roboto,Arial,sans-serif;transition:opacity .45s ease}#splash.out{opacity:0}' +
      '#splash .sp-ring{width:132px;height:132px;border-radius:50%;background:conic-gradient(var(--sp-a,#E50914),var(--sp-b,#7A5CFF),var(--sp-a,#E50914));position:relative;animation:sp-spin 2.4s linear infinite}' +
      '#splash .sp-ring:after{content:"";position:absolute;left:22px;top:22px;width:88px;height:88px;border-radius:50%;background:var(--sp-bg,#050507)}' +
      '#splash .sp-word{margin-top:44px;font-size:56px;font-weight:800;letter-spacing:22px;padding-left:22px;color:#fff}' +
      '#splash .sp-bar{margin-top:40px;width:360px;height:3px;border-radius:2px;background:rgba(255,255,255,.1);overflow:hidden}' +
      '#splash .sp-bar i{display:block;width:40%;height:100%;border-radius:2px;background:var(--sp-a,#E50914);animation:sp-run 1.3s ease-in-out infinite}' +
      '#splash .sp-ver{position:absolute;bottom:48px;font-size:20px;letter-spacing:4px;color:rgba(255,255,255,.35)}' +
      '@keyframes sp-spin{to{transform:rotate(360deg)}}@keyframes sp-run{from{transform:translateX(-100%)}to{transform:translateX(250%)}}';
    var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
    try { var t = JSON.parse(localStorage.getItem('nx.theme') || 'null'), c = (t && t.colors) || {}, r = document.documentElement.style; if (c.bg) r.setProperty('--sp-bg', c.bg); if (c.accent) r.setProperty('--sp-a', c.accent); if (c.accent2) r.setProperty('--sp-b', c.accent2); } catch (e) {}
    var sp = document.createElement('div'); sp.id = 'splash';
    sp.innerHTML = '<div class="sp-ring"></div><div class="sp-word">NEXUS</div><div class="sp-bar"><i></i></div><div class="sp-ver" id="splashVer"></div>';
    document.body.appendChild(sp);
  })();
  // Fire TV: this same app runs inside the Nexus Fire TV shell, which plays video natively and updates the code.
  var NXA = window.NXAndroid || null;
  // The layout is 1920x1080; Fire TV's web view is usually 960x540 (or other sizes): scale it to fill the screen.
  if (NXA) (function () {
    function fit() {
      var b = document.body; if (!b) return;
      var sc = Math.min(window.innerWidth / 1920, window.innerHeight / 1080) || 1;
      b.style.transformOrigin = '0 0';
      b.style.transform = sc === 1 ? '' : 'scale(' + sc + ')';
      document.documentElement.style.overflow = 'hidden';
    }
    fit(); window.addEventListener('resize', fit); document.addEventListener('DOMContentLoaded', fit);
  })();
  if (NXA && !window.NX_UPDATE) window.NX_UPDATE = function (applyNow) {
    return new Promise(function (res, rej) { window.__nxUpd = { res: res, rej: rej }; NXA.update(!!applyNow); });
  };
  // Update channel: "stable" (default) gets versions promoted after testing; "beta" gets every change.
  // Stable code lives on the repo's stable branch, beta on main.
  var CHANNEL_URL = { stable: 'https://raw.githubusercontent.com/Eoinknd16/NexusTV/stable/app/', beta: 'https://raw.githubusercontent.com/Eoinknd16/NexusTV/main/app/' };
  function updChannel() { try { return localStorage.getItem('nx.channel') === 'beta' ? 'beta' : 'stable'; } catch (e) { return 'stable'; } }
  function setUpdChannel(c) {
    try { localStorage.setItem('nx.channel', c === 'beta' ? 'beta' : 'stable'); } catch (e) {}
    if (NXA && NXA.setChannel) NXA.setChannel(c === 'beta' ? 'beta' : 'stable');
  }
  // The installed Samsung app's loader looks up window.NX_UPDATE each time it checks, so this
  // channel-aware version takes over its checks (and the Settings button). Updates are only saved
  // once nxverify.js has checked they're signed by us; the checker is saved with the app.
  // Waits a moment: when the loader runs a downloaded copy, this code runs before the loader has
  // set up its own NX_UPDATE and NX_CODE_VERSION.
  if (!NXA && window.NX_BUNDLED) setTimeout(function () {
    var NAMES = ['nxverify.js', 'app.js', 'style.css'];
    window.NX_UPDATE = function (applyNow) {
      var have = window.NX_CODE_VERSION;
      if (!window.NXVerify) return Promise.reject(new Error('Update checker not ready yet; try again after a restart'));
      return window.NXVerify.fetchUpdate(updChannel(), have, NAMES).then(function (u) {
        if (!u) return 'Already up to date (' + have + ')';
        localStorage.setItem('nx.code', JSON.stringify({ version: u.version, js: u.files['nxverify.js'] + '\n;' + u.files['app.js'], css: u.files['style.css'] }));
        localStorage.removeItem('nx.codeBad');
        if (applyNow) setTimeout(function () { location.reload(); }, 800);
        return 'Updated to ' + u.version + (applyNow ? ', restarting' : ' (used from the next start)');
      });
    };
    // One-time step for TVs whose older copy saved this version without the checker: add it, from
    // the same place this version came from, so every update after this one is checked.
    var HEAD = '/* Nexus TV update checker';  // how nxverify.js starts
    if (!window.NXVerify) try {
      var saved = JSON.parse(localStorage.getItem('nx.code') || 'null');
      if (saved && saved.version === window.NX_CODE_VERSION && saved.js && saved.js.indexOf(HEAD) !== 0) {
        fetch(CHANNEL_URL[updChannel()] + 'nxverify.js?t=' + Date.now(), { cache: 'no-store' }).then(function (r) {
          if (!r.ok) throw new Error('HTTP ' + r.status);
          return r.text();
        }).then(function (t) {
          if (t.indexOf(HEAD) !== 0) return;
          var now = JSON.parse(localStorage.getItem('nx.code') || 'null');  // unless an update has replaced it since
          if (now && now.version === saved.version && now.js && now.js.indexOf(HEAD) !== 0) {
            now.js = t + '\n;' + now.js;
            localStorage.setItem('nx.code', JSON.stringify(now));
          }
          var sc = document.createElement('script'); sc.text = t; document.body.appendChild(sc);
        }).catch(function () {});
      }
    } catch (e) {}
  }, 0);
  var CINEMETA = 'https://v3-cinemeta.strem.io';
  var OPENSUBS = 'https://opensubtitles-v3.strem.io';
  var API = 'https://api.strem.io/api';

  // ---- Storage ----------------------------------------------------------------------------------
  // Profiles (off unless turned on in Settings): each person's progress, theme and searches are kept apart.
  // "main" is the household's own and is the one that uses the Stremio account's watch progress.
  var PER_PROFILE = { progress: 1, theme: 1, themeBase: 1, themeChoices: 1, lastSearch: 1, intro: 1 };
  var PROF = (function () { try { return JSON.parse(localStorage.getItem('nx.profiles') || 'null'); } catch (e) { return null; } })() || { on: false, list: [{ id: 'main', name: 'Me', color: '#E50914' }], pin: '' };
  PROF.cur = PROF.on ? (localStorage.getItem('nx.profLast') || 'main') : 'main';
  if (!PROF.list.some(function (x) { return x.id === PROF.cur; })) PROF.cur = 'main';
  function pkey(k) { return 'nx.' + (PROF.cur !== 'main' && PER_PROFILE[k] ? 'p.' + PROF.cur + '.' : '') + k; }
  function load(k, d) { try { var v = localStorage.getItem(pkey(k)); return v ? JSON.parse(v) : d; } catch (e) { return d; } }
  function save(k, v) { try { localStorage.setItem(pkey(k), JSON.stringify(v)); } catch (e) {} }
  function saveProf() { try { localStorage.setItem('nx.profiles', JSON.stringify({ on: PROF.on, list: PROF.list, pin: PROF.pin })); } catch (e) {} }
  function profMain() { return PROF.cur === 'main'; }
  function profNow() { return PROF.list.filter(function (x) { return x.id === PROF.cur; })[0] || PROF.list[0]; }

  var S = {
    auth: load('auth', { authKey: '', email: '' }),
    addons: load('addons', []),          // [{name,url,resources,catalogs,types,idPrefixes,rules,logo}]
    library: load('library', []),        // Stremio library items [{id,type,name,poster,inLibrary}]
    progress: load('progress', {}),
    watched: load('watched', {}),
    theme: load('theme', null),         // community theme in use (colours, picture)        // finished movie / episode ids -> 1 (ticks)      // videoId -> {pos,dur,at,itemId,type,name,poster,season,episode,epName}
    subLang: load('subLang', 'eng'),
    tab: load('tab', 'movie'),
    rows: load('rows', {}),            // per tab: [{key, on}] in the order you chose
    cinemetaPos: load('cinemetaPos', 0),
    subSize: load('subSize', 'M'),       // subtitle size: S, M, L, XL
    intro: load('intro', {}),            // show id -> seconds where its intro ends (for Skip intro)
    autoNext: load('autoNext', true),    // play the next episode by itself after a countdown
    saverMin: load('saverMin', 5),       // screensaver after this many idle minutes (0 = off)
  };

  // ---- Small helpers ----------------------------------------------------------------------------
  function $(s, r) { return (r || document).querySelector(s); }
  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function base(u) { return String(u).trim().replace(/^stremio:\/\//, 'https://').replace(/\/manifest\.json$/, '').replace(/\/$/, ''); }
  function encId(id) { return id.split(':').map(encodeURIComponent).join(':'); }
  function fmt(t) { t = Math.max(0, Math.floor(t || 0)); var h = Math.floor(t / 3600), m = Math.floor(t % 3600 / 60), s = t % 60; return (h ? h + ':' + (m < 10 ? '0' : '') : '') + m + ':' + (s < 10 ? '0' : '') + s; }
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function fmtDate(iso, long) {
    var d = iso ? new Date(iso) : null;
    if (!d || isNaN(d)) return '';
    var m = long ? ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][d.getUTCMonth()] : MONTHS[d.getUTCMonth()];
    return d.getUTCDate() + ' ' + m + ' ' + d.getUTCFullYear();
  }
  function isFuture(iso) { var t = Date.parse(iso || ''); return t && t > Date.now(); }
  function toast(msg, ms) { var t = $('#toast'); t.textContent = msg; t.classList.remove('hidden'); clearTimeout(toast.t); toast.t = setTimeout(function () { t.classList.add('hidden'); }, ms || 2600); }

  function getJson(url, ms) {
    var ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timer = ctl ? setTimeout(function () { ctl.abort(); }, ms || 12000) : 0;
    return fetch(url, ctl ? { signal: ctl.signal } : {}).then(function (r) {
      clearTimeout(timer);
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    });
  }
  function api(method, body) {
    return fetch(API + '/' + method, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json(); })
      .then(function (j) { if (j.error) throw new Error(j.error.message || 'Addon account error'); return j.result; });
  }

  // ---- Stremio protocol (same rules as the Android app) -----------------------------------------
  function parseManifest(m, url) {
    var rules = (m.resources || []).filter(function (r) { return typeof r === 'object'; })
      .map(function (r) { return { name: r.name, types: r.types || null, idPrefixes: r.idPrefixes || null }; });
    return {
      name: m.name || url, url: base(url), logo: m.logo || null,
      resources: (m.resources || []).map(function (r) { return typeof r === 'string' ? r : r.name; }),
      types: m.types || null, idPrefixes: m.idPrefixes || null, rules: rules,
      catalogs: (m.catalogs || []).filter(function (c) { return c.type && c.id; }).map(function (c) {
        var ex = c.extra || [];
        var req = ex.some(function (e) { return e.isRequired; }) || (c.extraRequired || []).length > 0;
        var srch = ex.some(function (e) { return e.name === 'search'; }) || (c.extraSupported || []).indexOf('search') >= 0;
        return { type: c.type, id: c.id, name: c.name || c.id, required: req, searchable: srch };
      }),
    };
  }
  // Audio language badges for a source: from flag emojis and words in its title ("ITA", "French", "MULTI"...).
  var LANG_WORDS = {
    EN: 'eng english', IT: 'ita italian italiano', ES: 'spa spanish español espanol castellano latino esp',
    FR: 'fre fra french français francais vf vff vfq vfi truefrench vostfr', DE: 'ger deu german deutsch',
    PT: 'por portuguese português portugues dublado ptbr', RU: 'rus russian', UK: 'ukr ukrainian',
    HI: 'hin hindi', TA: 'tamil tam', TE: 'telugu tel', JA: 'jpn japanese jap', KO: 'kor korean',
    ZH: 'chi chinese mandarin cantonese', PL: 'pol polish polski lektor', NL: 'dut nld dutch', TR: 'tur turkish',
    AR: 'ara arabic', CS: 'cze czech', HU: 'hun hungarian', EL: 'gre greek', HE: 'heb hebrew', SV: 'swe swedish'
  };
  var LANG_FLAGS = { GB: 'EN', US: 'EN', AU: 'EN', CA: 'EN', IE: 'EN', IT: 'IT', ES: 'ES', MX: 'ES', AR: 'ES', FR: 'FR', DE: 'DE', PT: 'PT', BR: 'PT',
    RU: 'RU', UA: 'UK', IN: 'HI', JP: 'JA', KR: 'KO', CN: 'ZH', TW: 'ZH', HK: 'ZH', PL: 'PL', NL: 'NL', TR: 'TR', SA: 'AR', AE: 'AR', EG: 'AR',
    CZ: 'CS', HU: 'HU', GR: 'EL', IL: 'HE', SE: 'SV' };
  var LANG_INDEX = (function () { var m = {}; Object.keys(LANG_WORDS).forEach(function (c) { LANG_WORDS[c].split(' ').forEach(function (w) { m[w] = c; }); }); return m; })();
  function langsOf(text) {
    text = String(text || '');
    var out = [], multi = false;
    function add(c) { if (out.indexOf(c) < 0) out.push(c); }
    // Flag emojis: two regional-indicator letters.
    var re = /\uD83C([\uDDE6-\uDDFF])\uD83C([\uDDE6-\uDDFF])/g, m;
    while ((m = re.exec(text))) {
      var cc = String.fromCharCode(m[1].charCodeAt(0) - 0xDDE6 + 65) + String.fromCharCode(m[2].charCodeAt(0) - 0xDDE6 + 65);
      if (LANG_FLAGS[cc]) add(LANG_FLAGS[cc]);
    }
    if (/pt[-_ .]?br/i.test(text)) add('PT');
    var words = text.toLowerCase().split(/[^a-z0-9À-ɏ]+/);
    words.forEach(function (w) {
      if (w === 'multi' || w === 'multilang' || w === 'dual') multi = true;
      if (LANG_INDEX[w]) add(LANG_INDEX[w]);
    });
    if (/[Ѐ-ӿ]/.test(text)) add('RU');
    if (multi || out.length > 2) return out.slice(0, 3).concat(['MULTI']);
    return out;
  }
  function supports(a, res, type, id) {
    if (a.resources.indexOf(res) < 0) return false;
    var rule = a.rules.filter(function (r) { return r.name === res; })[0];
    var t = (rule && rule.types) || a.types, p = (rule && rule.idPrefixes) || a.idPrefixes;
    if (t && t.length && t.indexOf(type) < 0) return false;
    if (p && p.length && !p.some(function (x) { return id.indexOf(x) === 0; })) return false;
    return true;
  }
  function catalog(url, type, id, extra) {
    var ex = [];
    if (extra && extra.search) ex.push('search=' + encodeURIComponent(extra.search));
    if (extra && extra.genre) ex.push('genre=' + encodeURIComponent(extra.genre));
    var u = base(url) + '/catalog/' + type + '/' + encodeURIComponent(id) + (ex.length ? '/' + ex.join('&') : '') + '.json';
    var fresh = getJson(u).then(function (j) { return (j.metas || []).filter(function (m) { return m.id && m.name; }).map(function (m) { m.type = m.type || type; return m; }); });
    if (extra && extra.search) return fresh;
    // Instant start: rows show straight away from the copy saved last time, while a fresh copy is
    // fetched in the background and saved for next time (catalogs barely change from hour to hour).
    var hit = CC.map[u];
    fresh.then(function (list) { ccPut(u, list); }, function () {});
    if (hit && Date.now() - hit.at < 3 * 86400000) return Promise.resolve(hit.m.map(function (m) { return JSON.parse(JSON.stringify(m)); }));
    return fresh;
  }
  // Saved catalog rows (small: the fields the rows use, 40 titles each, the 40 most recent catalogs).
  var CC = { map: load('cc', {}), t: 0 };
  function ccPut(u, list) {
    CC.map[u] = { at: Date.now(), m: list.slice(0, 40).map(function (m) {
      return { id: m.id, type: m.type, name: m.name, poster: m.poster, background: m.background, logo: m.logo, releaseInfo: m.releaseInfo, year: m.year, imdbRating: m.imdbRating, genres: (m.genres || []).slice(0, 4), description: m.description ? String(m.description).slice(0, 320) : undefined, runtime: m.runtime };
    }) };
    var keys = Object.keys(CC.map).sort(function (a, b) { return CC.map[b].at - CC.map[a].at; });
    keys.slice(40).forEach(function (k) { delete CC.map[k]; });
    clearTimeout(CC.t); CC.t = setTimeout(function () { try { save('cc', CC.map); } catch (e) { CC.map = {}; } }, 1500);
  }
  function meta(type, id) {
    var tries = [];
    if (id.indexOf('tt') === 0) tries.push(CINEMETA);
    S.addons.forEach(function (a) { if (supports(a, 'meta', type, id)) tries.push(a.url); });
    if (!tries.length) tries.push(CINEMETA);
    var i = 0;
    function next() {
      if (i >= tries.length) return Promise.reject(new Error('No details found'));
      var u = tries[i++];
      return getJson(base(u) + '/meta/' + type + '/' + encodeURIComponent(id) + '.json', 9000)
        .then(function (j) { if (!j.meta) throw new Error('empty'); return j.meta; })
        .catch(next);
    }
    return next();
  }
  function resOf(text) {
    if (/2160p|\b4k\b|uhd/i.test(text)) return '4K';
    if (/1440p/i.test(text)) return '1440p';
    if (/1080p/i.test(text)) return '1080p';
    if (/720p/i.test(text)) return '720p';
    if (/480p/i.test(text)) return '480p';
    return '';
  }
  var RES_RANK = { '4K': 5, '1440p': 4, '1080p': 3, '720p': 2, '480p': 1, '': 0 };
  function streams(type, id, onUpdate) {
    // Same order as Stremio: addons in the order they're installed in your account, and each addon's
    // own list in the order it sends it. (Sources trickle in as addons answer; the order still holds.)
    var list = S.addons.filter(function (a) { return supports(a, 'stream', type, id); });
    var all = [], pending = list.length, failed = [];
    if (!pending) { onUpdate([], true, []); return; }
    list.forEach(function (a, ai) {
      getJson(a.url + '/stream/' + type + '/' + encId(id) + '.json', 15000).then(function (j) {
        (j.streams || []).forEach(function (s, si) {
          var title = [s.name, s.title || s.description].filter(Boolean).join('\n') || 'Stream';
          var hints = s.behaviorHints || {};
          all.push({
            addon: a.name, title: title, url: s.url || null, infoHash: s.infoHash || null,
            res: resOf(title), langs: langsOf(title), needsHeaders: !!(hints.proxyHeaders && hints.proxyHeaders.request),
            external: s.externalUrl || null, ai: ai, si: si,
            name: String(s.name || '').split('\n')[0], group: hints.bingeGroup || null,
          });
        });
      }).catch(function () { failed.push(a.name); }).then(function () {
        pending--;
        all.sort(function (x, y) { return (x.ai - y.ai) || (x.si - y.si); });
        onUpdate(all.slice(), pending === 0, failed);
      });
    });
  }

  // ---- Stremio account --------------------------------------------------------------------------
  function sync() {
    if (!S.auth.authKey) return Promise.resolve();
    return Promise.all([
      api('addonCollectionGet', { type: 'AddonCollectionGet', authKey: S.auth.authKey, update: true }).then(function (r) {
        var out = [];
        (r.addons || []).forEach(function (e) {
          if (!e.transportUrl || !e.manifest) return;
          if (/^https?:\/\/(127\.0\.0\.1|localhost)/i.test(e.transportUrl)) return;
          // Cinemeta is built in; remember where it sits so the rows follow your Stremio board order.
          if (/v3-cinemeta\.strem\.io/.test(e.transportUrl)) { S.cinemetaPos = out.length; save('cinemetaPos', out.length); return; }
          out.push(parseManifest(e.manifest, e.transportUrl));
        });
        // Keep hand-added ones too.
        S.addons.forEach(function (a) { if (a.manual && !out.some(function (b) { return b.url === a.url; })) out.push(a); });
        S.addons = out; save('addons', out);
      }),
      api('datastoreGet', { authKey: S.auth.authKey, collection: 'libraryItem', all: true, ids: [] }).then(function (items) {
        var lib = [];
        RAWLIB = {};
        (items || []).forEach(function (o) {
          if (!o._id || !o.type || !o.name) return;
          RAWLIB[o._id] = o;
          var st = o.state || {};
          if (o.type === 'movie' && (st.timesWatched > 0 || st.flaggedWatched > 0)) S.watched[o._id] = 1;
          lib.push({
            id: o._id, type: o.type, name: o.name, poster: o.poster || null,
            inLibrary: !o.removed && !o.temp,
            pos: (st.timeOffset || 0) / 1000, dur: (st.duration || 0) / 1000, videoId: st.video_id || null,
            at: Date.parse(st.lastWatched || o._mtime || 0) || 0,
            removed: !!o.removed, temp: !!o.temp,
          });
        });
        S.library = lib; save('library', lib); save('watched', S.watched);
        S.lastSync = Date.now();
      }),
    ]);
  }

  // ---- Themes: community theme store (github.com/Eoinknd16/ClashPointNexus-Themes, index.json) ----
  var THEMES_INDEX = 'https://raw.githubusercontent.com/Eoinknd16/ClashPointNexus-Themes/main/index.json';
  var themeCache = null;
  function themeList() {
    if (themeCache) return Promise.resolve(themeCache);
    return fetch(THEMES_INDEX).then(function (r) { return r.json(); }).then(function (j) { themeCache = j.themes || []; return themeCache; });
  }
  function rgba(hex, a) { var n = parseInt(String(hex).slice(1), 16); return 'rgba(' + (n >> 16) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')'; }
  function applyTheme(t) {
    var r = document.documentElement.style;
    ['--bg', '--panel', '--line', '--text', '--muted', '--cyan', '--mag'].forEach(function (k) { r.removeProperty(k); });
    document.body.style.backgroundImage = '';
    var stars = $('#stars'); if (stars) stars.style.opacity = '';
    document.body.className = document.body.className.replace(/\b(ps|fx|rt|tr|hd|ly|shell)-\S+|\bno-titles\b/g, '').trim();
    r.removeProperty('--pr');
    if (!t) return;
    // A theme newer than this copy of Nexus TV (a way of browsing it doesn't know yet): fetch the update now.
    var wantShell = t.media && t.media.shell;
    if (wantShell && window.NX_UPDATE) setTimeout(function () {
      if (typeof SHELLS !== 'undefined' && !SHELLS[wantShell] && ['guide', 'magazine'].indexOf(wantShell) < 0) {
        toast('Getting the update this theme needs…', 4000);
        window.NX_UPDATE(true).then(function (msg) { toast(msg + ' Restart Nexus TV to use ' + (t.name || 'this theme') + '.', 6000); }, function () {});
      }
    }, 500);
    // Movies & shows layout from media themes.
    var md = t.media || {};
    if (md.posterSize === 'small' || md.posterSize === 'large') document.body.classList.add('ps-' + md.posterSize);
    if (md.posterRadius != null) r.setProperty('--pr', md.posterRadius + 'px');
    if (md.titles === false) document.body.classList.add('no-titles');
    if (md.focus && md.focus !== 'lift') document.body.classList.add('fx-' + md.focus);
    if (md.rowTitle === 'caps' || md.rowTitle === 'light') document.body.classList.add('rt-' + md.rowTitle);
    if (md.cards === 'compact') document.body.classList.add('ps-small');
    if (md.cards === 'landscape') document.body.classList.add('ps-land');
    if (md.transition) document.body.classList.add('tr-' + md.transition);
    if (md.header) document.body.classList.add('hd-' + md.header);
    if (md.layout === 'hero') document.body.classList.add('ly-hero');
    if (md.shell) document.body.classList.add('shell-' + md.shell);
    // The theme's typeface, from Google Fonts (falls back to the TV's own font if it can't load).
    var fl = $('#themeFont'); if (fl) fl.remove();
    document.body.style.fontFamily = '';
    if (t.font) {
      var fam = t.font === 'JetBrainsMono' ? 'JetBrains Mono' : t.font === 'Playfair' ? 'Playfair Display' : t.font === 'SpaceGrotesk' ? 'Space Grotesk' : t.font;
      fl = document.createElement('link'); fl.id = 'themeFont'; fl.rel = 'stylesheet';
      fl.href = 'https://fonts.googleapis.com/css2?family=' + encodeURIComponent(fam) + ':wght@300;400;600;800&display=swap';
      document.head.appendChild(fl);
      document.body.style.fontFamily = '"' + fam + '","Samsung One",Roboto,Arial,sans-serif';
    }
    var c = t.colors || {};
    if (c.bg) r.setProperty('--bg', c.bg);
    if (c.panel) r.setProperty('--panel', rgba(c.panel, 0.82));
    if (c.accent) { r.setProperty('--cyan', c.accent); r.setProperty('--line', rgba(c.accent, 0.18)); }
    if (c.accent2) r.setProperty('--mag', c.accent2);
    if (c.text) r.setProperty('--text', c.text);
    if (c.muted) r.setProperty('--muted', c.muted);
    // The theme's picture becomes the backdrop (dimmed); plain themes keep a flat colour.
    var n = parseInt(String(c.bg || '#000000').slice(1), 16), light = (0.2126 * (n >> 16) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) > 140;
    var veil = light ? 'rgba(255,255,255,.45),rgba(255,255,255,.6)' : 'rgba(0,0,0,.55),rgba(0,0,0,.7)';
    if (t.hero) { document.body.style.backgroundImage = 'linear-gradient(' + veil + '),url("' + t.hero + '")'; document.body.style.backgroundSize = 'cover'; if (stars) stars.style.opacity = '0'; }
    else if (t.backdrop === 'plain' && stars) stars.style.opacity = '0';
  }
  // ---- Theme options: every theme can be tuned (its own variants first, then the common ones) ----
  function swatch(label, hex) { return { label: label, swatch: hex, patch: { colors: { accent: hex } } }; }
  var COMMON_OPTIONS = [
    { id: 'shell', label: 'How you browse', choices: [{ label: 'Nexus (full-screen art)', patch: { media: { shell: 'cinema' } } }, { label: 'Record crate', patch: { media: { shell: 'crate' } } }, { label: 'TV guide', patch: { media: { shell: 'guide' } } }, { label: 'Cover-flow', patch: { media: { shell: 'coverflow' } } }, { label: 'Magazine', patch: { media: { shell: 'magazine' } } }, { label: 'Constellation', patch: { media: { shell: 'constellation' } } }, { label: 'Every row (Classic)', patch: { media: { shell: '' } } }] },
    { id: 'accent', label: 'Highlight colour', choices: [swatch('Red', '#E50914'), swatch('Blue', '#3D8BFF'), swatch('Cyan', '#40E0FF'), swatch('Green', '#3DDC97'), swatch('Gold', '#D4AF37'), swatch('Pink', '#FF5CA8'), swatch('Purple', '#A06BFF'), swatch('White', '#F5F5F7')] },
    { id: 'layout', label: 'Top of the screen', choices: [{ label: 'Featured banner', patch: { media: { layout: 'hero' } } }, { label: 'Rows only', patch: { media: { layout: 'rows' } } }] },
    { id: 'cards', label: 'Cards', choices: [{ label: 'Posters', patch: { media: { cards: 'poster' } } }, { label: 'Wide artwork', patch: { media: { cards: 'landscape' } } }, { label: 'Compact', patch: { media: { cards: 'compact' } } }] },
    { id: 'size', label: 'Poster size', choices: [{ label: 'Small', patch: { media: { posterSize: 'small' } } }, { label: 'Medium', patch: { media: { posterSize: 'medium' } } }, { label: 'Large', patch: { media: { posterSize: 'large' } } }] },
    { id: 'corners', label: 'Corners', choices: [{ label: 'Square', patch: { media: { posterRadius: 0 } } }, { label: 'Slight', patch: { media: { posterRadius: 6 } } }, { label: 'Rounded', patch: { media: { posterRadius: 16 } } }, { label: 'Round', patch: { media: { posterRadius: 26 } } }] },
    { id: 'focus', label: 'Selected item', choices: [{ label: 'Lift', patch: { media: { focus: 'lift' } } }, { label: 'Glow', patch: { media: { focus: 'glow' } } }, { label: 'Outline', patch: { media: { focus: 'ring' } } }, { label: 'Underline', patch: { media: { focus: 'underline' } } }] },
    { id: 'titles', label: 'Titles under posters', choices: [{ label: 'Show', patch: { media: { titles: true } } }, { label: 'Hide', patch: { media: { titles: false } } }] },
    { id: 'bg', label: 'Background', choices: [{ label: 'Theme picture', patch: {} }, { label: 'Stars', patch: { hero: null, backdrop: 'stars' } }, { label: 'Plain', patch: { hero: null, backdrop: 'plain' } }] },
    { id: 'font', label: 'Font', choices: ['Inter', 'Outfit', 'Sora', 'Manrope', 'Playfair', 'Space Grotesk', 'JetBrainsMono'].map(function (f) { return { label: f === 'JetBrainsMono' ? 'Mono' : f, patch: { font: f } }; }) },
    { id: 'headings', label: 'Row headings', choices: [{ label: 'Bold', patch: { media: { rowTitle: 'bold' } } }, { label: 'Light', patch: { media: { rowTitle: 'light' } } }, { label: 'Capitals', patch: { media: { rowTitle: 'caps' } } }] },
    { id: 'menu', label: 'Menu style', choices: [{ label: 'Pills', patch: { media: { header: 'pills' } } }, { label: 'Underline', patch: { media: { header: 'underline' } } }, { label: 'Minimal', patch: { media: { header: 'minimal' } } }] },
    { id: 'motion', label: 'Screen change', choices: [{ label: 'Fade', patch: { media: { transition: 'fade' } } }, { label: 'Slide', patch: { media: { transition: 'slide' } } }, { label: 'Zoom', patch: { media: { transition: 'zoom' } } }, { label: 'Rise', patch: { media: { transition: 'rise' } } }] },
  ];
  function themeOptions(t) { return (t.options || []).concat(COMMON_OPTIONS); }
  function merge(a, b) {
    if (b === null) return null;
    if (typeof b !== 'object' || Array.isArray(b) || typeof a !== 'object' || a === null || Array.isArray(a)) return b;
    var o = {}; Object.keys(a).forEach(function (k) { o[k] = a[k]; });
    Object.keys(b).forEach(function (k) { o[k] = merge(a[k], b[k]); });
    return o;
  }
  S.themeChoices = load('themeChoices', {});
  function tuned(t) {
    var picks = S.themeChoices[t.folder] || {}, out = t;
    themeOptions(t).forEach(function (o) { var c = o.choices[picks[o.id]]; if (c) out = merge(out, c.patch || {}); });
    return out;
  }
  // The built-in default, the same as the Nexus theme in the themes repo (so it works offline).
  var NEXUS_THEME = {
    folder: 'Nexus', name: 'Nexus', backdrop: 'plain', font: 'Outfit',
    colors: { bg: '#050507', surface: '#121218', panel: '#1A1A22', accent: '#E50914', accent2: '#7A5CFF', text: '#FFFFFF', muted: '#A9A9B2' },
    media: { shell: 'cinema', cards: 'landscape', posterRadius: 14, focus: 'ring', titles: true, header: 'pills', transition: 'rise', rowTitle: 'bold' },
    options: [],
  };
  function setTheme(t) {
    // Keep the theme as published (to re-tune later) and what's showing.
    S.themeBase = t ? { folder: t.folder, name: t.name, colors: t.colors, hero: t.hero, backdrop: t.backdrop, media: t.media, font: t.font, options: t.options } : null;
    save('themeBase', S.themeBase);
    var e = t ? tuned(S.themeBase) : null;
    S.theme = e ? { folder: e.folder, name: e.name, colors: e.colors, hero: e.hero, backdrop: e.backdrop, media: e.media, font: e.font } : null;
    save('theme', S.theme); applyTheme(S.theme);
  }

  // ---- Watched ticks: finished here, or on Stremio / another Nexus (Stremio's watched bitfield) ----
  function isWatched(id) { return !!S.watched[id]; }
  function markWatched(ids) {
    var changed = false;
    ids.forEach(function (id) { if (id && !S.watched[id]) { S.watched[id] = 1; changed = true; } });
    if (changed) save('watched', S.watched);
    return changed;
  }
  function zlib(bytes, inflate) {
    if (typeof DecompressionStream === 'undefined') return Promise.reject(new Error('zlib unsupported'));
    var st = inflate ? new DecompressionStream('deflate') : new CompressionStream('deflate');
    return new Response(new Blob([bytes]).stream().pipeThrough(st)).arrayBuffer().then(function (b) { return new Uint8Array(b); });
  }
  function videoIdsOf(m) { return (m.videos || []).map(function (v) { return v.id; }); }
  // "<anchor id>:<anchor length>:<base64 zlib bits>", one bit per video in the title's list.
  function decodeWatched(ser, ids) {
    if (!ser || !ids.length) return Promise.resolve([]);
    var parts = ser.split(':'); if (parts.length < 3) return Promise.resolve([]);
    var buf = parts.pop(), anchorLen = parseInt(parts.pop(), 10), anchor = parts.join(':');
    var raw = atob(buf), bytes = new Uint8Array(raw.length);
    for (var i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
    return zlib(bytes, true).then(function (bits) {
      var idx = ids.indexOf(anchor), off = idx >= 0 ? anchorLen - idx - 1 : 0, out = [];
      ids.forEach(function (id, i) { var j = i + off; if (j >= 0 && j < bits.length * 8 && (bits[j >> 3] & (1 << (j & 7)))) out.push(id); });
      return out;
    }).catch(function () { return []; });
  }
  function encodeWatched(ids, has) {
    var bytes = new Uint8Array((ids.length + 7) >> 3), last = -1;
    ids.forEach(function (id, i) { if (has[id]) { bytes[i >> 3] |= 1 << (i & 7); last = i; } });
    if (last < 0) last = ids.length - 1;
    return zlib(bytes, false).then(function (z) {
      var s2 = ''; for (var i = 0; i < z.length; i++) s2 += String.fromCharCode(z[i]);
      return ids[last] + ':' + (last + 1) + ':' + btoa(s2);
    });
  }
  // Pull a title's ticks from the account, then light them up in place.
  function syncWatchedFor(m) {
    var o = RAWLIB[m.id], st = o && o.state || {};
    var ids = videoIdsOf(m);
    if (!ids.length) { if (st.timesWatched > 0 || st.flaggedWatched > 0) markWatched([m.id]); return Promise.resolve(); }
    return decodeWatched(st.watched, ids).then(function (got) { if (markWatched(got)) paintTicks(); });
  }
  function paintTicks() {
    Array.prototype.forEach.call(document.querySelectorAll('.ep[data-vid]'), function (r) {
      if (isWatched(r.dataset.vid)) { r.classList.add('done'); var w = $('.w', r); if (w) w.textContent = '✓ Watched'; }
    });
  }

  // Watch progress goes back to the Stremio account too, so phone/PC/Stremio pick up where the TV left off.
  var RAWLIB = {};
  function pushProgress(c, pos, dur) {
    if (!S.auth.authKey || !c || !c.item || !profMain()) return Promise.resolve();
    var now = new Date().toISOString();
    var o = RAWLIB[c.item.id] || {
      _id: c.item.id, name: c.item.name, type: c.item.type, poster: c.item.poster || '', posterShape: 'poster',
      removed: true, temp: true, _ctime: now, behaviorHints: { defaultVideoId: null, featuredVideoId: null, hasScheduledVideos: false },
    };
    var st = o.state || {};
    var vid = c.ep ? c.ep.id : c.item.id;
    var sameVideo = (st.video_id || o._id) === vid;
    // Finished (90%+): tick it here and count it on the account, like the official apps.
    var finished = dur > 0 && pos >= dur * 0.9;
    var wasFinished = sameVideo && st.duration > 0 && st.timeOffset >= st.duration * 0.9;
    if (finished) markWatched([vid]);
    o.state = {
      lastWatched: now,
      timeWatched: Math.round((sameVideo ? (st.timeWatched || 0) : 0) + 5000),
      timeOffset: Math.round(pos * 1000),
      overallTimeWatched: Math.round((st.overallTimeWatched || 0) + 5000),
      timesWatched: (st.timesWatched || 0) + (finished && !wasFinished ? 1 : 0),
      flaggedWatched: st.flaggedWatched || 0,
      duration: Math.round(dur * 1000),
      video_id: vid,
      watched: st.watched || '',
      lastVidReleased: st.lastVidReleased || null,
      noNotif: !!st.noNotif,
    };
    o._mtime = now;
    RAWLIB[o._id] = o;
    // Mirror it locally so Continue watching updates straight away.
    var l = S.library.filter(function (x) { return x.id === o._id; })[0];
    if (!l) { l = { id: o._id, type: o.type, name: o.name, poster: o.poster, inLibrary: !o.removed && !o.temp }; S.library.push(l); }
    l.pos = pos; l.dur = dur; l.videoId = vid; l.at = Date.now();
    save('library', S.library);
    // A finished episode also goes into the account's watched list (so Stremio / the phone tick it).
    var bits = finished && c.ep && c.videoIds && c.videoIds.length
      ? decodeWatched(st.watched, c.videoIds).then(function (got) {
          var has = {}; got.forEach(function (id) { has[id] = 1; }); has[vid] = 1;
          return encodeWatched(c.videoIds, has).then(function (w) { o.state.watched = w; });
        }).catch(function () {})
      : Promise.resolve();
    return bits.then(function () { return api('datastorePut', { authKey: S.auth.authKey, collection: 'libraryItem', changes: [o] }); }).catch(function (e) { report('stremio', 'Couldn\'t save progress to the addon account: ' + e.message); });
  }

  // ---- Focus engine (D-pad spatial navigation) ---------------------------------------------------
  var F = { cur: null, scope: null };
  function focusables() {
    // A pop-up or player that has gone away must never keep the remote trapped inside it.
    if (F.scope && (!document.body.contains(F.scope) || F.scope.classList.contains('hidden') || (F.scope.id === 'modal' && !F.scope.firstChild))) F.scope = null;
    var root = F.scope || document;
    return Array.prototype.filter.call(root.querySelectorAll('[data-f]'), function (e) {
      return e.offsetParent !== null || e === document.activeElement;
    });
  }
  function setFocus(e, noScroll) {
    if (!e) return;
    // Read layout before touching classes so a key press costs one style pass, not two.
    if (!noScroll) reveal(e);
    if (F.cur) F.cur.classList.remove('focus');
    F.cur = e; e.classList.add('focus');
    if (e.tagName === 'INPUT') { /* keyboard only on OK */ } else if (document.activeElement && document.activeElement.tagName === 'INPUT') document.activeElement.blur();
    if (e.onfocusin2) e.onfocusin2();
    peekFor(e);
  }
  function reveal(e) {
    // Horizontal strips scroll themselves; vertical scrollers are moved by transform.
    // Both move by GPU transforms with an eased glide (scrollLeft/scrollTop repaint everything on TVs).
    var track = e.parentNode && e.parentNode.classList && e.parentNode.classList.contains('track') ? e.parentNode : null;
    if (track) {
      var view = track.parentNode.clientWidth - 160;
      if (!track._sw) track._sw = track.scrollWidth;
      var maxX = Math.max(0, track._sw - view);
      var x = Math.min(maxX, Math.max(0, e.offsetLeft - 150));
      if (track._x !== x) { track._x = x; track.style.transform = 'translate3d(' + (-x) + 'px,0,0)'; }
    }
    var sc = e.closest('.scroller, .list');
    if (sc) {
      var inner = sc.firstElementChild;
      var top = offsetWithin(e, inner);
      // The banner stays put while you're on it; on the home rows the focused row sits low so the
      // big info panel at the top has room.
      var homeCard = e.classList.contains('card') && sc.classList.contains('scroller') && stack.length === 1;
      var target = e.closest('.hero') ? 0 : Math.max(0, top - (homeCard ? 400 : sc.clientHeight * 0.3));
      var max = Math.max(0, inner.scrollHeight - sc.clientHeight + 40);
      var y = Math.round(Math.min(target, max));
      if (inner._y !== y) { inner._y = y; inner.style.transform = 'translate3d(0,' + (-y) + 'px,0)'; }
    }
  }
  function offsetWithin(e, ancestor) {
    var y = 0, n = e;
    while (n && n !== ancestor) { y += n.offsetTop; n = n.offsetParent; }
    return y;
  }
  // Areas the remote stays inside. Settings is two: the list of sections, and the settings themselves
  // (you only leave the settings by going all the way left, or with BACK).
  function zoneOf(e) { return e.closest('#modal') ? 'modal' : e.closest('header') ? 'header' : e.closest('.set-nav') ? 'setnav' : e.closest('.set-wrap .scroller') ? 'setbody' : 'view'; }
  function setNavOn() { return $('.set-nav .set-item.on') || $('.set-nav .set-item'); }
  function setBodyFirst() { return Array.prototype.filter.call(document.querySelectorAll('.set-wrap .scroller [data-f]'), function (x) { return x.offsetParent !== null; })[0]; }
  // Rows of cards are the hot path: neighbours are found directly instead of measuring the whole page.
  function fastMove(dir) {
    var c = F.cur;
    if (!c || !c.classList.contains('card') || F.scope || !c.parentNode.classList.contains('track')) return false;
    if (dir === 'left' || dir === 'right') {
      var n = dir === 'left' ? c.previousElementSibling : c.nextElementSibling;
      if (n && n.classList.contains('card')) setFocus(n);
      else bump(dir);
      return true;
    }
    var sec = c.closest('.row');
    if (!sec) return false;
    var other = sec;
    do { other = dir === 'up' ? other.previousElementSibling : other.nextElementSibling; }
    while (other && !(other.classList.contains('row') && other.querySelector('.track > .card')));
    if (!other) {
      if (dir === 'up') { var hp = $('#hero-play'); if (hp && sec.previousElementSibling && sec.previousElementSibling.classList.contains('hero')) { setFocus(hp); return true; } var t = $('#tabs .tab.on'); if (t) setFocus(t); return true; }
      bump(dir); return true;
    }
    // Same column on screen: pick the card whose centre is nearest the current one's.
    var a = c.getBoundingClientRect(), ax = a.left + a.width / 2, best = null, bd = 1e9;
    var cards = other.querySelector('.track').children;
    for (var i = 0; i < cards.length; i++) {
      var b = cards[i].getBoundingClientRect(), d = Math.abs(b.left + b.width / 2 - ax);
      if (d < bd) { bd = d; best = cards[i]; } else if (best && b.left > ax) break;
    }
    if (best) setFocus(best);
    return true;
  }
  // A tiny nudge when there's nowhere further to go, so the press still feels answered.
  function bump(dir) {
    var c = F.cur; if (!c) return;
    c.classList.remove('bump-left', 'bump-right', 'bump-up', 'bump-down');
    void c.offsetWidth;
    c.classList.add('bump-' + dir);
    clearTimeout(c._bt); c._bt = setTimeout(function () { c.classList.remove('bump-' + dir); }, 260);
  }
  function move(dir) {
    if (fastMove(dir)) return;
    var all = focusables();
    // Stay in the same area (rows, menu, pop-up); only leave it when there's nothing further that way.
    var z = F.cur ? zoneOf(F.cur) : 'view';
    var list = all.filter(function (e) { return e === F.cur || zoneOf(e) === z; });
    if (!F.cur || list.indexOf(F.cur) < 0) { setFocus(list[0]); return; }
    var a = F.cur.getBoundingClientRect();
    var ax = a.left + a.width / 2, ay = a.top + a.height / 2;
    var best = null, bestScore = 1e9;
    list.forEach(function (e) {
      if (e === F.cur) return;
      var b = e.getBoundingClientRect();
      var bx = b.left + b.width / 2, by = b.top + b.height / 2;
      var dx = bx - ax, dy = by - ay;
      var main, cross;
      if (dir === 'left') { if (b.right > a.left + 4 && bx >= ax) return; main = -dx; cross = Math.abs(dy); }
      if (dir === 'right') { if (b.left < a.right - 4 && bx <= ax) return; main = dx; cross = Math.abs(dy); }
      if (dir === 'up') { if (b.bottom > a.top + 4 && by >= ay) return; main = -dy; cross = Math.abs(dx); }
      if (dir === 'down') { if (b.top < a.bottom - 4 && by <= ay) return; main = dy; cross = Math.abs(dx); }
      if (main <= 0) return;
      // Prefer things in line; in rows, prefer the same row strongly.
      var score = main + cross * (dir === 'left' || dir === 'right' ? 4 : 1.2);
      if (e.dataset.row && F.cur.dataset.row && (dir === 'up' || dir === 'down')) {
        // keep roughly the same column when moving between rows
        score = main * 2 + Math.abs(bx - ax) * 0.6;
      }
      if (score < bestScore) { bestScore = score; best = e; }
    });
    if (best) setFocus(best);
    else if (z === 'setbody') { if (dir === 'left') { var sn = setNavOn(); if (sn) setFocus(sn); } } // up/down at the ends: stay put
    else if (z === 'setnav') {
      if (dir === 'right') { var sb = setBodyFirst(); if (sb) setFocus(sb); }
      else if (dir === 'up') { var t0 = $('#tabs .tab.on'); if (t0) setFocus(t0); }
    }
    else if (dir === 'up' && !F.scope && z === 'view') { var t = $('#tabs .tab.on'); if (t) setFocus(t); }
    else if (dir === 'down' && z === 'header') { var first = setNavOn() || all.filter(function (e) { return zoneOf(e) === 'view'; })[0]; if (first) setFocus(first); }
  }

  // ---- Router -----------------------------------------------------------------------------------
  var stack = [];
  function go(view, params, replace) {
    if (!replace && stack.length) stack[stack.length - 1].focusId = F.cur && F.cur.id;
    if (replace) stack.pop();
    stack.push({ view: view, params: params || {} });
    render();
  }
  function back() {
    if (!$('#modal').classList.contains('hidden')) { closeModal(); return; }
    // In the settings, Back first goes to the list of sections.
    if (F.cur && zoneOf(F.cur) === 'setbody') { var sn = setNavOn(); if (sn) { setFocus(sn); return; } }
    // In the rows, Back first jumps up to the menu (and the rows back to the top).
    if (stack.length === 1 && F.cur && zoneOf(F.cur) === 'view') {
      var inner = $('#view .scroller > div'); if (inner) { inner._y = 0; inner.style.transform = 'translate3d(0,0,0)'; }
      var t = $('#tabs .tab.on'); if (t) { setFocus(t); return; }
    }
    if (stack.length > 1) { stack.pop(); render(true); return; }
    if (S.tab !== 'movie') { S.tab = 'movie'; save('tab', 'movie'); render(); return; }
    // Root: ask TizenBrew/Tizen to exit.
    modal('Exit Nexus TV?', '', [{ label: 'Exit', primary: true, act: function () { if (NXA) { NXA.exit(); return; } try { tizen.application.getCurrentApplication().exit(); } catch (e) { window.close(); } } }, { label: 'Stay', act: closeModal }]);
  }
  var renderSeq = 0, pendingFocus = null;
  function render(restore) {
    var top = stack[stack.length - 1];
    if (!(top.view === 'home' && S.tab === 'live')) stopLive();
    var v = $('#view'); v.innerHTML = ''; F.cur = null; F.scope = null;
    renderTabs(top.view === 'home');
    var seq = ++renderSeq;
    VIEWS[top.view](v, top.params, seq);
    // A redraw of the same page (after a sync, coming back from the player) doesn't fade in again.
    if (!restore) { v.classList.remove('enter'); void v.offsetWidth; v.classList.add('enter'); }
    pendingFocus = restore && top.focusId || null;
    setTimeout(function () {
      if (seq !== renderSeq || F.cur) return;
      var want = pendingFocus && document.getElementById(pendingFocus);
      if (want) { pendingFocus = null; setFocus(want); return; }
      // Home rows load a moment later and take the focus themselves; until then park on the tab.
      var first = focusables()[0];
      if (first) { setFocus(first); if (first.classList.contains('tab')) { first.dataset.auto = '1'; KEYQ.auto = true; } }
    }, 30);
  }
  function renderTabs(show) {
    var TABS = browseTypes().map(function (t) { return [t, typeLabel(t)]; }).concat([['library', 'Library']], S.iptv && S.iptv.on ? [['live', 'Live TV']] : [], [['settings', 'Settings']]);
    var n = $('#tabs'); n.innerHTML = '';
    var top = stack[stack.length - 1];
    var cur = top.view === 'home' ? S.tab : top.view;
    TABS.forEach(function (t) {
      var b = el('div', 'tab' + (t[0] === cur ? ' on' : ''), t[1]);
      b.id = 'tab-' + t[0];
      b.setAttribute('data-f', '');
      b.onclick = function () {
        if (t[0] === 'search' || t[0] === 'settings') { stack = [{ view: 'home', params: {} }]; go(t[0]); }
        else { S.tab = t[0]; save('tab', t[0]); stack = [{ view: 'home', params: {} }]; render(); }
      };
      n.appendChild(b);
    });
  }

  // ---- Cards & rows -----------------------------------------------------------------------------
  function card(m, opts, idx) {
    opts = opts || {};
    var land = !opts.wide && (opts.landHere || opts.big || (S.theme && S.theme.media || {}).cards === 'landscape');
    var c = el('div', 'card' + (opts.wide ? ' wide' : '') + (land ? ' land' : '') + (opts.big ? ' big' : '') + (opts.rank ? ' ranked' : '') + (opts.slot ? ' prog s' + opts.span : ''));
    c.id = (opts.row || 'c') + '_' + (idx || 0);
    c.setAttribute('data-f', ''); c.dataset.row = opts.row || '1';
    var img = opts.wide ? (m.background || m.poster) : land ? artOf(m) : m.poster;
    var p = el('div', 'poster', img ? '' : esc(m.name));
    if (img) { var im = new Image(); im.loading = 'lazy'; im.decoding = 'async'; im.alt = ''; im.onload = function () { im.className = 'in'; }; im.src = img; im.onerror = function () { im.remove(); p.textContent = m.name; }; p.appendChild(im); }
    if (isWatched(m.id)) p.appendChild(el('div', 'tick', '✓'));
    if (land) p.appendChild(el('div', 'ltitle', esc(opts.label || m.name)));
    if (opts.rank) c.appendChild(el('div', 'rank', String(opts.rank)));
    if (opts.slot) p.appendChild(el('div', 'ptime', (opts.slot.getHours() < 10 ? '0' : '') + opts.slot.getHours() + ':' + (opts.slot.getMinutes() < 10 ? '0' : '') + opts.slot.getMinutes()));
    c.appendChild(p);
    c.appendChild(el('div', 'name', esc(opts.label || m.name)));
    if (opts.progress != null) { var b = el('div', 'bar'); b.innerHTML = '<i style="width:' + Math.round(opts.progress * 100) + '%"></i>'; c.appendChild(b); }
    c._m = m;
    c.onclick = opts.onclick || function () { go('detail', { type: m.type, id: m.id, name: m.name, poster: m.poster }); };
    return c;
  }
  // ---- Info panel: what the focused card is, big, top right (with its artwork behind) ----
  var PEEK = { t: 0, id: null };
  // Made here too: the installed TV app only updates its code and styles, not its page.
  if (!$('#peekbg')) { var pbg = document.createElement('div'); pbg.id = 'peekbg'; pbg.innerHTML = '<div class="pa"></div><div class="pb"></div>'; document.body.insertBefore(pbg, $('#app')); }
  if (!$('#peek')) { var pk = document.createElement('div'); pk.id = 'peek'; document.body.insertBefore(pk, $('#app').nextSibling); }
  function peekFor(e) {
    var sh = (S.theme && S.theme.media || {}).shell;
    var on = e && e.classList.contains('card') && e._m && stack.length === 1 && stack[0].view === 'home' && !$('#modal:not(.hidden)') && ['rail', 'coverflow', 'cinema', 'constellation', 'crate', 'terminal', 'comic', 'caseboard', 'marquee', 'screening', 'collection', 'gallery'].indexOf(sh) < 0;
    // Only touch the page's class when it changes (each change restyles the whole page).
    if (!!on !== PEEK.shown) { PEEK.shown = !!on; document.body.classList.toggle('peeking', !!on); }
    clearTimeout(PEEK.t);
    if (!on) { PEEK.id = null; return; }
    var m = e._m;
    if (PEEK.id === m.id) return;
    // Nothing happens while you flick along a row; the picture and name come once you pause on a
    // title, and the full details (description, runtime, cast) a second later.
    PEEK.t = setTimeout(function () {
      showPeek(m);
      PEEK.t = setTimeout(function () { peekDetails(m); }, 900);
    }, 320);
  }
  var PEEK_META = {};
  // Who's in it and who made it. Cinemeta lists them as cast/director, newer metas as links.
  function people(f, cat) {
    var out = [];
    (f.links || []).forEach(function (l) { if (l && l.category === cat && l.name) out.push(l.name); });
    return out;
  }
  function crewLine(f) {
    if (!f) return '';
    var cast = (f.cast && f.cast.length ? f.cast : people(f, 'Cast')).slice(0, 4);
    var dir = (f.director && f.director.length ? f.director : people(f, 'Directors')).slice(0, 2);
    var writers = !dir.length ? (f.writer && f.writer.length ? f.writer : people(f, 'Writers')).slice(0, 2) : [];
    return [cast.length ? 'Starring ' + cast.join(', ') : '', dir.length ? 'Directed by ' + dir.join(', ') : writers.length ? 'Created by ' + writers.join(', ') : ''].filter(Boolean).join('   ·   ');
  }
  function peekDetails(m) {
    if (PEEK.id !== m.id) return;
    var have = PEEK_META[m.type + ':' + m.id];
    (have ? Promise.resolve(have) : meta(m.type, m.id)).then(function (full) {
      PEEK_META[m.type + ':' + m.id] = full;
      if (PEEK.id !== m.id) return;
      var p = $('#peek');
      var bits = [full.releaseInfo || full.year || m.year, full.imdbRating ? '★ ' + full.imdbRating : '', full.runtime, (full.genres || full.genre || []).slice(0, 3).join(' · ')].filter(Boolean);
      $('.pmeta', p).innerHTML = bits.map(esc).join('<span>•</span>');
      var d = $('.pdesc', p) || p.appendChild(el('div', 'pdesc', ''));
      d.textContent = full.description || '';
      var c2 = $('.pcast', p) || p.appendChild(el('div', 'pcast', ''));
      c2.textContent = crewLine(full);
      p.classList.add('full');
    }, function () {});
  }
  function showPeek(m) {
    PEEK.id = m.id;
    var p = $('#peek'), bg = $('#peekbg');
    var a = $('.pa', bg), b = $('.pb', bg), front = a.classList.contains('on') ? b : a, back = front === a ? b : a;
    front.style.backgroundImage = 'linear-gradient(90deg,var(--bg) 0%,rgba(0,0,0,0) 45%),linear-gradient(0deg,var(--bg) 0%,rgba(0,0,0,0) 55%),url("' + artOf(m).replace('/background/large/', '/background/medium/') + '")'; front.classList.add('on'); back.classList.remove('on');
    var logo = /^tt/.test(m.id) ? 'https://images.metahub.space/logo/medium/' + m.id + '/img' : null;
    var bits = [m.releaseInfo || m.year, m.imdbRating ? '★ ' + m.imdbRating : '', m.runtime, (m.genres || m.genre || []).slice(0, 3).join(' · ')].filter(Boolean);
    p.innerHTML = (logo ? '<img class="plogo" src="' + esc(logo) + '">' : '') + '<div class="ptitle"' + (logo ? ' style="display:none"' : '') + '>' + esc(m.name) + '</div>' +
      '<div class="pmeta">' + bits.map(esc).join('<span>•</span>') + '</div>' + (m.description ? '<div class="pdesc">' + esc(m.description) + '</div>' : '');
    p.classList.toggle('full', !!m.description);
    var img = $('.plogo', p);
    if (img) img.onerror = function () { img.remove(); $('.ptitle', p).style.display = ''; };
    p.classList.remove('in'); void p.offsetWidth; p.classList.add('in');
  }

  // ---- Shells: whole different ways to browse movies & TV, chosen by the theme ------------------
  function guideStart() { var d = new Date(); d.setMinutes(d.getMinutes() < 30 ? 0 : 30, 0, 0); return d; }
  function guideTimes() {
    var t = el('div', 'gtimes'), d = guideStart(), h = '';
    for (var i = 0; i < 10; i++) { h += '<span>' + (i === 0 ? 'Now · ' : '') + (d.getHours() < 10 ? '0' : '') + d.getHours() + ':' + (d.getMinutes() < 10 ? '0' : '') + d.getMinutes() + '</span>'; d = new Date(d.getTime() + 30 * 60000); }
    t.innerHTML = h; return t;
  }
  // ---- Shared engine for the round-3 shells ----------------------------------------------------
  var SHELL_FONTS = { 'pv-premiere': 'Cormorant+Garamond:ital,wght@0,600;1,500', 'pv-velvet': 'Cormorant+Garamond:ital,wght@0,700;1,500', 'pv-scope': 'Unbounded:wght@800&family=JetBrains+Mono:wght@500',
    'sh-marq': 'Playfair+Display:wght@800&family=Space+Grotesk:wght@700', 'sh-screen': 'Cormorant+Garamond:wght@600', 'sh-coll': 'Cormorant+Garamond:ital,wght@0,700;1,500&family=JetBrains+Mono:wght@500', 'sh-gall': 'Cormorant+Garamond:wght@700',
    'sh-const': 'Cormorant+Garamond:ital,wght@0,500;0,700;1,500', 'sh-crate': 'Archivo+Black', 'sh-term': 'IBM+Plex+Mono:wght@400;600', 'sh-comic': 'Bangers', 'sh-case': 'Special+Elite&family=Permanent+Marker' };
  function shellFont(cls) {
    var id = 'font-' + cls; if (!SHELL_FONTS[cls] || document.getElementById(id)) return;
    var l = document.createElement('link'); l.id = id; l.rel = 'stylesheet'; l.href = 'https://fonts.googleapis.com/css2?family=' + SHELL_FONTS[cls] + '&display=swap'; document.head.appendChild(l);
  }
  function themedShell(v, sc, defs, cls, spec) {
    sc.remove(); shellFont(cls);
    var root = el('div', 'tsh ' + cls); v.appendChild(root);
    root.innerHTML = spec.frame;
    var stage = el('div', 'cstage'); stage.setAttribute('data-f', ''); stage.id = 'tsh-stage'; root.appendChild(stage);
    var st = { r: 0, i: 0, items: [], cache: {}, defs: defs, root: root, t: 0, dt: 0 };
    function cur() { var m = st.items[st.i]; return m && (m.meta || m); }
    st.cur = cur;
    function details() {
      var m = cur(); if (!m) return;
      clearTimeout(st.dt);
      st.dt = setTimeout(function () {
        var key = m.type + ':' + m.id;
        (PEEK_META[key] ? Promise.resolve(PEEK_META[key]) : meta(m.type, m.id)).then(function (f) { PEEK_META[key] = f; if (cur() && cur().id === m.id && spec.full) spec.full(st, m, f); }, function () {});
      }, 600);
    }
    function paint(rowChanged) {
      spec.paint(st, rowChanged);
      var m = cur(); var key = m && m.type + ':' + m.id;
      if (m && PEEK_META[key] && spec.full) spec.full(st, m, PEEK_META[key]); else details();
    }
    function load(nr) {
      st.r = nr; st.i = 0; st.items = [];
      if (spec.rows) spec.rows(st);
      (st.cache[nr] ? Promise.resolve(st.cache[nr]) : Promise.resolve().then(defs[nr].load)).then(function (list) {
        st.cache[nr] = list || []; if (st.r !== nr) return;
        st.items = st.cache[nr].slice(0, spec.max || 24);
        paint(true);
      }).catch(function () { st.items = []; paint(true); });
    }
    var swap = !!spec.vertical; // Terminal: up/down are titles, left/right are rows
    stage._keys = function (k) {
      var prevT = swap ? 38 : 37, nextT = swap ? 40 : 39, prevR = swap ? 37 : 38, nextR = swap ? 39 : 40;
      if (k === prevT) { if (st.i > 0) { st.i--; paint(false); } else if (swap && k === 38) return false; return true; }
      if (k === nextT) { if (st.i < st.items.length - 1) { st.i++; paint(false); } return true; }
      if (k === nextR) { if (st.r < defs.length - 1) load(st.r + 1); return true; }
      if (k === prevR) { if (st.r > 0) { load(st.r - 1); return true; } return !swap ? false : true; }
      var m = cur(); if (!m) return false;
      if (k === 13) { go('detail', { type: m.type, id: m.id, name: m.name, poster: m.poster }); return true; }
      if (k === 415 || k === 10252) { Promise.resolve().then(function () { return playTitle({ type: m.type, id: m.id }); }).catch(function () { go('detail', { type: m.type, id: m.id, name: m.name, poster: m.poster }); }); return true; }
      if ((k === 405 || k === 406) && spec.jump) { spec.jump(st, paint); return true; }
      return false;
    };
    if (defs.length) { load(0); setTimeout(function () { if (!F.cur || F.cur.classList.contains('tab')) setFocus(stage); }, 40); }
  }
  function q(st, sel) { return st.root.querySelector(sel); }
  function yearOf(m, f) { return (f && (f.releaseInfo || f.year)) || m.releaseInfo || m.year || ''; }
  function genresOf(m, f) { return ((f && f.genres) || m.genres || []).slice(0, 2).join(', '); }
  function setText(st, sel, t) { var e = q(st, sel); if (e) e.textContent = t || ''; }
  function rowNames(st, sel) {
    var box = q(st, sel); if (!box) return;
    box.innerHTML = st.defs.map(function (d, j) { return '<span class="' + (j === st.r ? 'on' : Math.abs(j - st.r) === 1 ? 'near' : 'far') + '">' + esc(d.title) + '</span>'; }).join('');
  }

  // ---- Premium: Marquee, Screening Room, Collection, Gallery ----
  function metaLine(m, f) { return [yearOf(m, f), f && f.runtime, genresOf(m, f), (f && f.imdbRating) || m.imdbRating ? '★ ' + ((f && f.imdbRating) || m.imdbRating) : ''].filter(Boolean).join(' · '); }
  function bgUrl(u) { return u ? 'url("' + String(u).replace(/"/g, '%22') + '")' : ''; }
  // Marquee: an art-deco picture house. The lit board shows what's on; framed posters underneath.
  var MARQ = {
    max: 20,
    frame: '<div class="mq-deco"></div><div class="mq-top"><span>NEXUS PICTURE HOUSE</span><span class="mq-row"></span></div>' +
      '<div class="mq-board"><i class="mq-bulbs t"></i><i class="mq-bulbs b"></i><div class="mq-now">NOW SHOWING</div><div class="mq-l1"></div><div class="mq-l2"></div><div class="mq-l3"></div></div>' +
      '<div class="mq-shelf"><div class="mq-track"></div></div><div class="mq-desc"></div>' +
      '<div class="mq-hint">◀ ▶ programme · ▲ ▼ next showing · OK open · ▶ play</div>',
    rows: function (st) { setText(st, '.mq-row', st.defs[st.r].title.toUpperCase()); },
    paint: function (st, rowChanged) {
      var tr = q(st, '.mq-track');
      if (rowChanged) tr.innerHTML = st.items.map(function (x) { var m = x.meta || x; return '<div class="mq-f"><div class="mq-p" style="background-image:' + esc(bgUrl(m.poster)) + '"></div><span>' + esc(m.name) + '</span></div>'; }).join('');
      var kids = tr.children; for (var k = 0; k < kids.length; k++) kids[k].classList.toggle('on', k === st.i);
      tr.style.transform = 'translate3d(' + (960 - 130 - st.i * 300) + 'px,0,0)';
      var m = st.cur(); if (!m) return;
      var nx = st.items.slice(st.i + 1, st.i + 3).map(function (x) { return (x.meta || x).name; });
      setText(st, '.mq-l1', m.name.toUpperCase()); setText(st, '.mq-l2', (nx[0] || '').toUpperCase()); setText(st, '.mq-l3', (nx[1] || '').toUpperCase());
      setText(st, '.mq-desc', [metaLine(m), m.description].filter(Boolean).join('  —  '));
    },
    full: function (st, m, f) { setText(st, '.mq-desc', [metaLine(m, f), f.description || m.description].filter(Boolean).join('  —  ')); }
  };
  // Screening Room: your own cinema. The title plays on the screen above the seats; the programme is the row.
  var SEATS = (function () { var h = ''; [[700, 11, 150], [810, 10, 172], [930, 9, 200]].forEach(function (r) { for (var i = 0; i < r[1]; i++) h += '<i style="left:' + Math.round(960 - r[1] * r[2] / 2 + i * r[2] + 10) + 'px;top:' + r[0] + 'px;width:' + (r[2] - 20) + 'px"></i>'; }); return h; })();
  var SCREEN = {
    max: 20,
    frame: '<div class="sr-glow"></div><div class="sr-screen"><div class="sr-art a"></div><div class="sr-art b"></div><div class="sr-shade"></div><div class="sr-name"></div><div class="sr-meta"></div></div>' +
      '<div class="sr-left"><b>Nexus</b><div class="sr-rows"></div></div><div class="sr-prog"><small>PROGRAMME</small><div class="sr-list"></div></div><div class="sr-seats">' + SEATS + '</div>' +
      '<div class="sr-desc"></div>',
    rows: function (st) { rowNames(st, '.sr-rows'); },
    paint: function (st) {
      var m = st.cur(); if (!m) return;
      var a = q(st, '.sr-art.a'), b = q(st, '.sr-art.b'), front = a.classList.contains('on') ? b : a;
      front.style.backgroundImage = bgUrl(artOf(m)); front.classList.add('on'); (front === a ? b : a).classList.remove('on');
      setText(st, '.sr-name', m.name); setText(st, '.sr-meta', metaLine(m)); setText(st, '.sr-desc', m.description);
      q(st, '.sr-list').innerHTML = st.items.slice(st.i, st.i + 5).map(function (x, j) { var n = x.meta || x; return '<div class="' + (j ? '' : 'on') + '"><b>' + esc(n.name) + '</b><span>' + esc(j ? yearOf(n) : 'Now showing') + '</span></div>'; }).join('');
    },
    full: function (st, m, f) { setText(st, '.sr-meta', metaLine(m, f)); setText(st, '.sr-desc', f.description || m.description); }
  };
  // Collection: numbered spines on a shelf; the one you're on is pulled out to show its cover.
  function specNo(id) { var h = 0; String(id).split('').forEach(function (c) { h = (h * 31 + c.charCodeAt(0)) % 9000; }); return ('000' + (h + 100)).slice(-4); }
  var COLL = {
    max: 24,
    frame: '<div class="co-top"><b>Nexus <i>Collection</i></b><div class="co-rows"></div></div>' +
      '<div class="co-side"><div class="co-no"></div><div class="co-name"></div><div class="co-desc"></div><div class="co-meta"></div><div class="co-hint">OK  OPEN     ▶  PLAY     ▲ ▼  NEXT SHELF</div></div>' +
      '<div class="co-shelf"><div class="co-track"></div></div><div class="co-plank"></div>',
    rows: function (st) { rowNames(st, '.co-rows'); },
    paint: function (st, rowChanged) {
      var tr = q(st, '.co-track');
      if (rowChanged) tr.innerHTML = st.items.map(function (x) { var m = x.meta || x; return '<div class="co-s" style="background-image:' + esc(bgUrl(m.poster)) + '"><em>' + specNo(m.id) + '</em><span>' + esc(m.name) + '</span><div class="co-card"><div class="co-cov" style="background-image:' + esc(bgUrl(m.poster)) + '"></div><small>No. ' + specNo(m.id) + '</small><b>' + esc(m.name) + '</b></div></div>'; }).join('');
      var kids = tr.children; for (var k = 0; k < kids.length; k++) kids[k].classList.toggle('on', k === st.i);
      tr.style.transform = 'translate3d(' + (-Math.max(0, st.i - 2) * 78) + 'px,0,0)';
      var m = st.cur(); if (!m) return;
      setText(st, '.co-no', 'THE NEXUS COLLECTION · No. ' + specNo(m.id)); setText(st, '.co-name', m.name);
      setText(st, '.co-desc', m.description); setText(st, '.co-meta', metaLine(m).toUpperCase());
    },
    full: function (st, m, f) { setText(st, '.co-desc', f.description || m.description); setText(st, '.co-meta', metaLine(m, f).toUpperCase()); }
  };
  // Gallery: titles hung as framed art under picture lights, with a museum label for the one you're on.
  var GALL = {
    max: 20,
    frame: '<div class="ga-wall"></div><div class="ga-floor"></div><div class="ga-top"><b>NEXUS</b><span class="ga-room"></span></div>' +
      '<div class="ga-track"></div><div class="ga-label"><b class="ga-name"></b><small class="ga-meta"></small><p class="ga-desc"></p><em>OK  OPEN    ▶  PLAY</em></div>' +
      '<div class="ga-hint">◀ ▶ next piece · ▲ ▼ next room</div>',
    rows: function (st) { setText(st, '.ga-room', 'Room ' + (st.r + 1) + ' · ' + st.defs[st.r].title); },
    paint: function (st, rowChanged) {
      var tr = q(st, '.ga-track');
      if (rowChanged) tr.innerHTML = st.items.map(function (x) { var m = x.meta || x; return '<div class="ga-p"><i class="ga-lamp"></i><div class="ga-fr"><div class="ga-mat"><div class="ga-img" style="background-image:' + esc(bgUrl(m.poster)) + '"></div></div></div></div>'; }).join('');
      var kids = tr.children; for (var k = 0; k < kids.length; k++) kids[k].classList.toggle('on', k === st.i);
      tr.style.transform = 'translate3d(' + (960 - 190 - st.i * 380) + 'px,0,0)';
      var m = st.cur(); if (!m) return;
      setText(st, '.ga-name', m.name); setText(st, '.ga-meta', metaLine(m).toUpperCase()); setText(st, '.ga-desc', m.description);
      var lb = q(st, '.ga-label'); lb.classList.remove('in'); void lb.offsetWidth; lb.classList.add('in');
    },
    full: function (st, m, f) { setText(st, '.ga-meta', metaLine(m, f).toUpperCase()); setText(st, '.ga-desc', f.description || m.description); }
  };

  // 1 · Constellation: the row is a constellation of stars; the one you're on blooms into a card.
  var CONST = {
    max: 12,
    frame: '<div class="k-sky"></div><div class="k-title">Tonight\'s sky</div><div class="k-row"></div><div class="k-rows"></div><svg class="k-lines" width="1920" height="1080"></svg><div class="k-stars"></div>' +
      '<div class="k-card"><div class="k-poster"></div><div class="k-txt"><div class="k-in"></div><div class="k-name"></div><div class="k-meta"></div><div class="k-desc"></div><div class="k-crew"></div></div></div>' +
      '<div class="k-hint">◀ ▶ hop between stars · ▲ ▼ next constellation · OK open · ▶ play</div>',
    rows: function (st) { setText(st, '.k-row', st.defs[st.r].title.toUpperCase()); rowNames(st, '.k-rows'); },
    pos: function (j, n) {
      // A gentle zig-zag across the left of the sky, the same shape every time for this many stars.
      var x = 140 + j * (720 / Math.max(1, n - 1)), y = 520 + Math.sin(j * 1.7) * 170 + (j % 2 ? 60 : -40);
      return [Math.round(x), Math.round(y)];
    },
    paint: function (st, rowChanged) {
      var n = st.items.length, stars = q(st, '.k-stars'), lines = q(st, '.k-lines'), self = CONST;
      if (rowChanged) {
        var h = '', l = '';
        st.items.forEach(function (x, j) {
          var m = x.meta || x, p = self.pos(j, n);
          h += '<div class="k-star' + (isWatched(m.id) ? ' bright' : '') + '" style="left:' + p[0] + 'px;top:' + p[1] + 'px"><i></i><span>' + esc(m.name) + '</span></div>';
          if (j) { var a = self.pos(j - 1, n); l += '<line x1="' + a[0] + '" y1="' + a[1] + '" x2="' + p[0] + '" y2="' + p[1] + '"/>'; }
        });
        stars.innerHTML = h; lines.innerHTML = l;
        st.root.classList.remove('fresh'); void st.root.offsetWidth; st.root.classList.add('fresh');
      }
      var kids = stars.children; for (var k = 0; k < kids.length; k++) kids[k].classList.toggle('on', k === st.i);
      var m = st.cur(); if (!m) return;
      q(st, '.k-poster').style.backgroundImage = m.poster ? 'url("' + m.poster + '")' : '';
      setText(st, '.k-in', 'IN THE ' + st.defs[st.r].title.toUpperCase() + ' CONSTELLATION');
      setText(st, '.k-name', m.name); setText(st, '.k-meta', [yearOf(m), genresOf(m)].filter(Boolean).join(' · '));
      setText(st, '.k-desc', m.description); setText(st, '.k-crew', '');
    },
    full: function (st, m, f) { setText(st, '.k-meta', [yearOf(m, f), f.runtime, genresOf(m, f)].filter(Boolean).join(' · ')); setText(st, '.k-desc', f.description || m.description); setText(st, '.k-crew', crewLine(f)); }
  };

  // 2 · Record Crate: flick through sleeves in a crate; the one you're on is pulled out with its liner notes.
  var CRATE = {
    frame: '<div class="r-head"><b>CRATE DIGGING</b><div class="r-tabs"></div></div><div class="r-sleeve"><div class="r-art"></div><div class="r-vinyl"><i>NEXUS<br>33⅓</i></div></div>' +
      '<div class="r-notes"><div class="r-lab">LINER NOTES</div><div class="r-name"></div><div class="r-meta"></div><div class="r-desc"></div><div class="r-crew"></div><div class="r-hint">OK  DROP THE NEEDLE     ▲ ▼  NEXT CRATE</div></div>' +
      '<div class="r-crate"><div class="r-track"></div></div>',
    rows: function (st) { rowNames(st, '.r-tabs'); },
    paint: function (st, rowChanged) {
      var tr = q(st, '.r-track');
      if (rowChanged) tr.innerHTML = st.items.map(function (x) { var m = x.meta || x; return '<div class="r-s' + (isWatched(m.id) ? ' worn' : '') + '" style="background-image:url(&quot;' + esc(m.poster || '') + '&quot;)"><span>' + esc(m.name) + '</span></div>'; }).join('');
      var kids = tr.children; for (var k = 0; k < kids.length; k++) kids[k].className = 'r-s' + (k === st.i ? ' out' : k < st.i ? ' before' : '') + (kids[k].classList.contains('worn') ? ' worn' : '');
      tr.style.transform = 'translate3d(' + (-Math.max(0, st.i - 3) * 96) + 'px,0,0)';
      var m = st.cur(); if (!m) return;
      var art = q(st, '.r-art'); art.style.backgroundImage = m.poster ? 'url("' + m.poster + '")' : '';
      var sl = q(st, '.r-sleeve'); sl.classList.remove('pull'); void sl.offsetWidth; sl.classList.add('pull');
      setText(st, '.r-name', m.name); setText(st, '.r-meta', [yearOf(m), genresOf(m)].filter(Boolean).join(' · '));
      setText(st, '.r-desc', m.description); setText(st, '.r-crew', '');
    },
    full: function (st, m, f) { setText(st, '.r-meta', [yearOf(m, f), f.runtime, genresOf(m, f)].filter(Boolean).join(' · ')); setText(st, '.r-desc', f.description || m.description); setText(st, '.r-crew', crewLine(f)); }
  };

  // 3 · Terminal: rows are folders, titles a file listing, the details print like a text file.
  // ▲ ▼ move through titles (like a list), ◀ ▶ change folder.
  function slug(s) { return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); }
  var TERM = {
    vertical: true, max: 18,
    frame: '<div class="t-scan"></div><div class="t-top"><span>nexus@livingroom:~/movies-and-tv$ ls --by-row</span><span class="t-clock"></span></div>' +
      '<div class="t-dirs"></div><div class="t-files"></div>' +
      '<div class="t-cat"><div class="t-dim t-cmd"></div><div class="t-poster"><span></span></div><div class="t-name"></div><div class="t-dim t-meta"></div><div class="t-desc"></div><div class="t-dim t-crew"></div><div class="t-btns"><span>[ ./play ]</span><span>[ OK: open ]</span></div></div>' +
      '<div class="t-hint">▲ ▼ move the cursor · ◀ ▶ change folder · OK open · ▶ play · watched titles are read-only (r--)</div>',
    rows: function (st) {
      q(st, '.t-dirs').innerHTML = '<div class="t-dim">drwx  rows/</div>' + st.defs.map(function (d, j) { return '<div class="' + (j === st.r ? 'sel' : '') + '">' + (j === st.defs.length - 1 ? '└── ' : '├── ') + esc(slug(d.title)) + '/</div>'; }).join('') + '<div class="t-dim" style="margin-top:28px">$ cd ' + esc(slug(st.defs[st.r].title)) + ' && ls -l</div>';
      var d = new Date(); setText(st, '.t-clock', (d.getHours() < 10 ? '0' : '') + d.getHours() + ':' + (d.getMinutes() < 10 ? '0' : '') + d.getMinutes());
    },
    paint: function (st, rowChanged) {
      var box = q(st, '.t-files');
      if (rowChanged) box.innerHTML = '<div class="t-dim">perm   year  title</div>' + st.items.map(function (x) { var m = x.meta || x; return '<div class="t-f' + (isWatched(m.id) ? ' ro' : '') + '">' + (isWatched(m.id) ? 'r--' : 'rw-') + '    ' + esc(String(m.releaseInfo || m.year || '----').slice(0, 4)) + '  ' + esc(slug(m.name)) + '</div>'; }).join('') + '<div class="t-dim">$ <b class="t-cursor"></b></div>';
      var f = box.querySelectorAll('.t-f'); for (var k = 0; k < f.length; k++) f[k].classList.toggle('sel', k === st.i);
      var m = st.cur(); if (!m) return;
      setText(st, '.t-cmd', '$ cat ' + slug(m.name) + '.nfo');
      var p = q(st, '.t-poster'); p.style.backgroundImage = m.poster ? 'url("' + m.poster + '")' : ''; p.firstChild.textContent = m.name.toUpperCase();
      setText(st, '.t-name', (m.name + (m.year ? ' (' + m.year + ')' : '')).toUpperCase());
      setText(st, '.t-meta', 'genre=' + slug(genresOf(m)).replace(/-/g, ','));
      setText(st, '.t-desc', m.description ? '> ' + m.description : ''); setText(st, '.t-crew', '');
    },
    full: function (st, m, f) {
      setText(st, '.t-meta', ['runtime=' + (f.runtime || '?'), 'genre=' + slug(genresOf(m, f)).replace(/-/g, ',')].join('  '));
      setText(st, '.t-desc', (f.description || m.description) ? '> ' + (f.description || m.description) : '');
      setText(st, '.t-crew', crewLine(f).replace('Starring ', 'cast: ').replace('   ·   Directed by ', '\ndir:  ').replace('   ·   Created by ', '\nby:   '));
    }
  };

  // 4 · Comic Panels: each row is an issue; the title you're on is the big panel, the next ones fill the page.
  var COMIC_SFX = ['KRAK!', 'BANG!', 'WHOOSH', 'POW!', 'ZOOM', 'BLAM!', 'RING!', 'CHOMP!', 'EEK!'];
  var COMIC = {
    frame: '<div class="m-dots"></div><div class="m-mast"><b>NEXUS COMICS</b><span class="m-issue"></span><span class="m-nav"></span></div>' +
      '<div class="m-page"><div class="m-hero"><div class="m-art"></div><div class="m-cap"></div><div class="m-bub"></div><div class="m-big"></div><div class="m-btn">READ IT! ▶</div></div><div class="m-grid"></div></div>' +
      '<div class="m-hint">◀ ▶ next panel · ▲ ▼ previous / next issue · OK open · watched titles get THE END</div>',
    rows: function (st) {
      setText(st, '.m-issue', 'ISSUE #' + (st.r + 1) + ' · ' + st.defs[st.r].title.toUpperCase());
      var p = st.defs[st.r - 1], n = st.defs[st.r + 1];
      setText(st, '.m-nav', (p ? '▲ ' + p.title.toUpperCase() : '') + (p && n ? '   ·   ' : '') + (n ? '▼ ' + n.title.toUpperCase() : ''));
    },
    paint: function (st) {
      var m = st.cur(); if (!m) return;
      q(st, '.m-art').style.backgroundImage = 'url("' + artOf(m) + '")';
      setText(st, '.m-big', m.name.toUpperCase());
      setText(st, '.m-cap', m.description ? m.description.split(/[.!?]\s/)[0].toUpperCase() : (yearOf(m) + '').toUpperCase());
      setText(st, '.m-bub', '');
      var h = q(st, '.m-hero'); h.classList.remove('pop'); void h.offsetWidth; h.classList.add('pop');
      // The next nine titles fill the rest of the page in reading order.
      var g = '';
      for (var k = 1; k <= 9; k++) {
        var x = st.items[st.i + k]; if (!x) break; var mm = x.meta || x;
        g += '<div class="m-p" style="background-image:url(&quot;' + esc(mm.poster || '') + '&quot;)"><em>' + (isWatched(mm.id) ? '<i class="end">THE END</i>' : COMIC_SFX[(st.i + k) % COMIC_SFX.length]) + '</em><span>' + esc(mm.name) + '</span></div>';
      }
      q(st, '.m-grid').innerHTML = g;
    },
    full: function (st, m, f) {
      var crew = crewLine(f);
      setText(st, '.m-bub', crew ? '"' + crew.replace('   ·   ', '! ') + '!"' : '');
      if (f.description) setText(st, '.m-cap', f.description.split(/[.!?]\s/)[0].toUpperCase());
    }
  };

  // 5 · Case Board: photos pinned to cork; red string links titles that share an actor or director.
  var CASE_SLOTS = [[520, 260, -4], [160, 150, 3], [840, 120, 5], [180, 560, -3], [520, 660, 4], [860, 560, -5], [1250, 540, 2]];
  var CASE = {
    max: 30,
    frame: '<div class="c-cork"></div><div class="c-tabs"></div><svg class="c-string" width="1920" height="1080"></svg><div class="c-pics"></div>' +
      '<div class="c-file"><div class="c-no"></div><div class="c-lab">SUBJECT</div><div class="c-name"></div><div class="c-meta"></div><div class="c-desc"></div><div class="c-crew"></div><div class="c-btns"><span>OPEN THE CASE ▶</span><span class="c-follow">YELLOW: FOLLOW THE STRING</span></div></div>' +
      '<div class="c-hint">◀ ▶ next photo · ▲ ▼ next board · OK open the case · yellow follows the string to a title with the same people</div>',
    rows: function (st) { rowNames(st, '.c-tabs'); },
    win: function (st) { return Math.floor(st.i / CASE_SLOTS.length) * CASE_SLOTS.length; },
    paint: function (st) {
      var from = CASE.win(st), pics = '', self = CASE;
      for (var k = 0; k < CASE_SLOTS.length; k++) {
        var x = st.items[from + k]; if (!x) break; var m = x.meta || x, s = CASE_SLOTS[k], on = from + k === st.i;
        pics += '<div class="c-pic' + (on ? ' on' : '') + '" style="left:' + s[0] + 'px;top:' + s[1] + 'px;transform:rotate(' + s[2] + 'deg)"><b></b><div class="c-ph" style="background-image:url(&quot;' + esc(m.poster || '') + '&quot;)"></div><span>' + esc(m.name) + '</span>' + (isWatched(m.id) ? '<i class="solved">SOLVED</i>' : '') + '</div>';
      }
      q(st, '.c-pics').innerHTML = pics;
      var m0 = st.cur(); if (!m0) return;
      setText(st, '.c-no', 'CASE No. ' + (yearOf(m0) || '----') + '-' + String(m0.id || '').slice(-4).toUpperCase());
      setText(st, '.c-name', m0.name.toUpperCase()); setText(st, '.c-meta', [yearOf(m0), genresOf(m0)].filter(Boolean).join(' · '));
      setText(st, '.c-desc', m0.description ? 'FACTS: ' + m0.description : ''); setText(st, '.c-crew', '');
      self.strings(st);
    },
    // String goes from the photo you're on to every photo on the board that shares someone with it.
    strings: function (st) {
      var from = CASE.win(st), here = st.cur(), mine = PEEK_META[here.type + ':' + here.id], out = '';
      var who = function (f) { if (!f) return []; return [].concat(f.cast || people(f, 'Cast'), f.director || people(f, 'Directors')); };
      var mw = who(mine), s0 = CASE_SLOTS[st.i - from];
      for (var k = 0; k < CASE_SLOTS.length; k++) {
        var x = st.items[from + k]; if (!x || from + k === st.i) continue; var m = x.meta || x;
        var f = PEEK_META[m.type + ':' + m.id];
        if (mw.length && who(f).some(function (p) { return mw.indexOf(p) >= 0; })) { var s = CASE_SLOTS[k]; out += '<line x1="' + (s0[0] + 110) + '" y1="' + (s0[1] + 30) + '" x2="' + (s[0] + 110) + '" y2="' + (s[1] + 30) + '"/>'; }
      }
      q(st, '.c-string').innerHTML = out;
    },
    full: function (st, m, f) {
      setText(st, '.c-meta', [yearOf(m, f), f.runtime, genresOf(m, f)].filter(Boolean).join(' · '));
      if (f.description) setText(st, '.c-desc', 'FACTS: ' + f.description);
      setText(st, '.c-crew', crewLine(f).replace('Starring', 'PERSONS OF INTEREST:').replace('Directed by', 'DIRECTED BY:').replace('Created by', 'CREATED BY:'));
      // Fetch the neighbours' people quietly so the string can be drawn.
      var from = CASE.win(st), left = 0;
      for (var k = 0; k < CASE_SLOTS.length; k++) {
        var x = st.items[from + k]; if (!x) break; var mm = x.meta || x, key = mm.type + ':' + mm.id;
        if (!PEEK_META[key]) { left++; meta(mm.type, mm.id).then((function (kk) { return function (ff) { PEEK_META[kk] = ff; if (--left === 0 && st.cur() && st.cur().id === m.id) CASE.strings(st); }; })(key), function () { left--; }); }
      }
      CASE.strings(st);
    },
    // Yellow: jump to the next title on this board that shares someone with this one.
    jump: function (st, paint) {
      var here = st.cur(), mine = PEEK_META[here.type + ':' + here.id]; if (!mine) return;
      var mw = [].concat(mine.cast || people(mine, 'Cast'), mine.director || people(mine, 'Directors'));
      for (var d = 1; d < st.items.length; d++) {
        var j = (st.i + d) % st.items.length, m = st.items[j].meta || st.items[j], f = PEEK_META[m.type + ':' + m.id];
        if (f && [].concat(f.cast || people(f, 'Cast'), f.director || people(f, 'Directors')).some(function (p) { return mw.indexOf(p) >= 0; })) { st.i = j; paint(false); return; }
      }
      toast('No string from this one yet');
    }
  };
  var SHELLS = {
    // Cinema: the selected title fills the screen; its name and details sit just above the only row.
    // Left/right picks, up/down switches rows, OK opens it, Play plays.
    cinema: function (v, sc, inner, defs) {
      sc.remove();
      var md = (S.theme && S.theme.media || {}), centered = md.cinema === 'center', wide = md.cards !== 'poster';
      // Lite themes (media.art false): no full-screen artwork, just the theme's background colour, so it's quicker.
      var noArt = md.art === false;
      // Premium looks (Premiere, Obsidian, Velvet, Scope): the same layout, dressed differently.
      var vr = md.variant ? 'pv-' + md.variant : ''; if (vr) shellFont(vr);
      var cn = el('div', 'cin' + (centered ? ' center' : '') + (wide ? ' wide' : ' tall') + (noArt ? ' noart' : '') + (vr ? ' ' + vr : '')); v.appendChild(cn);
      cn.innerHTML = '<div class="cbg a"></div><div class="cbg b"></div><div class="cshade"></div><div class="cframe"></div>' +
        '<div class="cinfo"><div class="ceyebrow"></div><img class="clogo"><div class="ctitle"></div><div class="cmeta"></div><div class="cdesc"></div><div class="chint">OK  More info     ▶  Play</div></div>' +
        '<div class="crow"><div class="cname"><b></b><span class="cup"></span><span class="cdown"></span></div><div class="ctrack"></div></div>' +
        (md.rowList ? '<div class="clist"></div>' : '');
      var stage = el('div', 'cstage'); stage.setAttribute('data-f', ''); stage.id = 'cin-stage'; cn.appendChild(stage);
      var track = $('.ctrack', cn), r = 0, i = 0, items = [], cache = {}, t1 = 0, t2 = 0, shownId = null;
      var cw = wide ? 300 : 170;
      function cur() { var m = items[i]; return m && (m.meta || m); }
      function info(full) {
        var m = cur(); if (!m) return;
        var f = full || {};
        var bits = [f.releaseInfo || m.releaseInfo || m.year, f.runtime, ((f.genres || m.genres || []).slice(0, 3)).join(' · '), (f.imdbRating || m.imdbRating) ? '★ ' + (f.imdbRating || m.imdbRating) : ''].filter(Boolean);
        $('.cmeta', cn).innerHTML = bits.map(esc).join('<span>•</span>');
        $('.cdesc', cn).textContent = f.description || m.description || '';
        var cc = $('.ccrew', cn) || $('.cdesc', cn).parentNode.insertBefore(el('div', 'ccrew', ''), $('.cdesc', cn).nextSibling);
        cc.textContent = crewLine(full);
      }
      function show() {
        var m = cur(); if (!m || m.id === shownId) return; shownId = m.id;
        var a = $('.cbg.a', cn), b = $('.cbg.b', cn), front = a.classList.contains('on') ? b : a;
        if (!noArt) { front.style.backgroundImage = 'url("' + artOf(m) + '")'; front.classList.add('on'); (front === a ? b : a).classList.remove('on'); }
        var logo = $('.clogo', cn), title = $('.ctitle', cn);
        title.textContent = m.name; title.style.display = 'none'; logo.style.display = 'none';
        if (/^tt/.test(m.id)) { logo.onload = function () { logo.style.display = ''; }; logo.onerror = function () { title.style.display = ''; }; logo.src = 'https://images.metahub.space/logo/medium/' + m.id + '/img'; }
        else title.style.display = '';
        info(PEEK_META[m.type + ':' + m.id]);
        var ci = $('.cinfo', cn); ci.classList.remove('in'); void ci.offsetWidth; ci.classList.add('in');
        clearTimeout(t2);
        t2 = setTimeout(function () {
          var key = m.type + ':' + m.id;
          (PEEK_META[key] ? Promise.resolve(PEEK_META[key]) : meta(m.type, m.id)).then(function (f) { PEEK_META[key] = f; if (cur() && cur().id === m.id) info(f); }, function () {});
        }, 800);
      }
      function paint() {
        var kids = track.children;
        for (var k = 0; k < kids.length; k++) kids[k].classList.toggle('on', k === i);
        // Selected card stays at the left edge (or the middle when centred).
        var x = centered ? 960 - cw / 2 - i * (cw + 22) : -i * (cw + 22);
        track.style.transform = 'translate3d(' + x + 'px,0,0)';
        clearTimeout(t1); t1 = setTimeout(show, shownId ? 260 : 0);
      }
      function load(nr) {
        r = nr; i = 0; shownId = shownId;
        $('.cname b', cn).textContent = defs[r].title;
        $('.ceyebrow', cn).textContent = defs[r].title;
        $('.cup', cn).textContent = defs[r - 1] ? '▲ ' + defs[r - 1].title : '';
        $('.cdown', cn).textContent = defs[r + 1] ? '▼ ' + defs[r + 1].title : '';
        // Row names: the current one always sits in the same spot in white, the rows above and below in
        // grey, nothing else; the list slides to bring the new row into place.
        var lst = $('.clist', cn);
        if (lst) {
          if (!lst.firstChild) lst.innerHTML = '<div class="cl-in">' + defs.map(function (d) { return '<div>' + esc(d.title) + '</div>'; }).join('') + '</div>';
          var lin = lst.firstChild, kids = lin.children;
          for (var q = 0; q < kids.length; q++) kids[q].className = q === r ? 'on' : Math.abs(q - r) === 1 ? 'near' : '';
          lin.style.transform = 'translate3d(0,' + (-(r * 64)) + 'px,0)';
        }
        var row = $('.crow', cn); row.classList.remove('flip'); void row.offsetWidth; row.classList.add('flip');
        (cache[r] ? Promise.resolve(cache[r]) : Promise.resolve().then(defs[r].load)).then(function (list) {
          cache[r] = list || []; if (r !== nr) return;
          items = cache[r].slice(0, 30);
          track.innerHTML = items.map(function (x) {
            var m = x.meta || x, pr = S.progress[m.id], f = pr && pr.dur ? Math.min(1, pr.pos / pr.dur) : 0;
            return '<div class="cc"><img decoding="async" src="' + esc(wide ? artOf(m).replace('/background/large/', '/background/medium/') : (m.poster || '')) + '">' +
              (isWatched(m.id) ? '<i class="tick">✓</i>' : '') + (f > 0.02 && f < 0.95 ? '<u style="width:' + Math.round(f * 100) + '%"></u>' : '') + '</div>';
          }).join('');
          paint();
        });
      }
      stage._keys = function (k) {
        if (k === 37) { if (i > 0) { i--; paint(); } return true; }
        if (k === 39) { if (i < items.length - 1) { i++; paint(); } return true; }
        if (k === 40) { if (r < defs.length - 1) load(r + 1); return true; }
        if (k === 38) { if (r > 0) { load(r - 1); return true; } return false; }
        var m = cur(); if (!m) return false;
        if (k === 13) { go('detail', { type: m.type, id: m.id, name: m.name, poster: m.poster }); return true; }
        if (k === 415 || k === 10252) { Promise.resolve().then(function () { return playTitle({ type: m.type, id: m.id }); }).catch(function () { go('detail', { type: m.type, id: m.id, name: m.name, poster: m.poster }); }); return true; }
        return false;
      };
      if (defs.length) { load(0); setTimeout(function () { if (!F.cur || F.cur.classList.contains('tab')) setFocus(stage); }, 40); }
    },
    // ---- Round 3: five more ways to browse. Each is one focus point that owns the D-pad:
    // ◀ ▶ = titles in the row, ▲ ▼ = the row (Terminal swaps these, like a file list), OK = open, ▶‖ = play.
    constellation: function (v, sc, inner, defs) { themedShell(v, sc, defs, 'sh-const', CONST); },
    marquee: function (v, sc, inner, defs) { themedShell(v, sc, defs, 'sh-marq', MARQ); },
    screening: function (v, sc, inner, defs) { themedShell(v, sc, defs, 'sh-screen', SCREEN); },
    collection: function (v, sc, inner, defs) { themedShell(v, sc, defs, 'sh-coll', COLL); },
    gallery: function (v, sc, inner, defs) { themedShell(v, sc, defs, 'sh-gall', GALL); },
    crate: function (v, sc, inner, defs) { themedShell(v, sc, defs, 'sh-crate', CRATE); },
    terminal: function (v, sc, inner, defs) { themedShell(v, sc, defs, 'sh-term', TERM); },
    comic: function (v, sc, inner, defs) { themedShell(v, sc, defs, 'sh-comic', COMIC); },
    caseboard: function (v, sc, inner, defs) { themedShell(v, sc, defs, 'sh-case', CASE); },
    // A menu rail down the left with every row; the one you're on fills a big poster wall.
    rail: function (v, sc, inner, defs) {
      sc.remove();
      var wrap = el('div', 'railwrap'); v.appendChild(wrap);
      var rail = el('div', 'list rail'), rin = el('div', 'list-inner'); rail.appendChild(rin); wrap.appendChild(rail);
      var main = el('div', 'scroller railmain'), min = el('div'); main.appendChild(min); wrap.appendChild(main);
      var head = el('div', 'railhead', ''); min.appendChild(head);
      var wall = el('div', 'wall'); min.appendChild(wall);
      var cur = -1, t = 0, cache = {};
      function show(i) {
        if (i === cur) return; cur = i;
        head.innerHTML = '<div class="rk">' + String(i + 1).padStart(2, '0') + '</div><div class="rn">' + esc(defs[i].title) + '</div>';
        wall.innerHTML = '<div class="loading">Loading…</div>';
        min._y = 0; min.style.transform = 'translate3d(0,0,0)';
        (cache[i] ? Promise.resolve(cache[i]) : Promise.resolve().then(defs[i].load)).then(function (items) {
          cache[i] = items; if (cur !== i) return;
          wall.innerHTML = ''; var frag = document.createDocumentFragment();
          (items || []).slice(0, 40).forEach(function (m, j) { frag.appendChild(card(m.meta || m, Object.assign({ row: 'wall' }, m.opts || {}), j)); });
          wall.appendChild(frag); wall.classList.remove('in'); void wall.offsetWidth; wall.classList.add('in');
        }).catch(function () { wall.innerHTML = '<div class="empty">Couldn\'t load this row.</div>'; });
      }
      defs.forEach(function (d, i) {
        var it = el('div', 'ritem', '<span>' + String(i + 1).padStart(2, '0') + '</span>' + esc(d.title));
        it.setAttribute('data-f', ''); it.id = 'rail-' + i;
        // Rest on an entry and its wall loads; flick past and nothing does.
        it.onfocusin2 = function () { clearTimeout(t); t = setTimeout(function () { show(i); }, 220); Array.prototype.forEach.call(rin.children, function (x) { x.classList.toggle('sel', x === it); }); };
        it.onclick = function () { show(i); var f = $('.wall .card'); if (f) setFocus(f); };
        rin.appendChild(it);
      });
      if (defs.length) { show(0); setTimeout(function () { if (!F.cur || F.cur.classList.contains('tab')) setFocus($('#rail-0')); }, 40); }
    },
    // One row at a time as a 3D cover-flow; up/down flips between rows. The picture fills the screen.
    coverflow: function (v, sc, inner, defs) {
      sc.remove();
      var cf = el('div', 'cf'); v.appendChild(cf);
      cf.innerHTML = '<div class="cfbg a"></div><div class="cfbg b"></div><div class="cfshade"></div><div class="cfinfo"><div class="cft"></div><div class="cfm"></div><div class="cfd"></div></div><div class="cfrow"><span class="cfn"></span><span class="cfx"></span></div>';
      var stage = el('div', 'cfstage'); stage.setAttribute('data-f', ''); stage.id = 'cf-stage'; cf.appendChild(stage);
      var r = 0, i = 0, items = [], cache = {}, tt = 0;
      function paint() {
        var kids = stage.children;
        for (var k = 0; k < kids.length; k++) {
          var d = k - i, a = Math.abs(d);
          var el2 = kids[k];
          if (a > 5) { el2.style.visibility = 'hidden'; continue; }
          el2.style.visibility = '';
          el2.style.transform = 'translate3d(' + (d === 0 ? 0 : (d < 0 ? -1 : 1) * (190 + a * 130)) + 'px,0,' + (d === 0 ? 160 : -a * 60) + 'px) rotateY(' + (d === 0 ? 0 : d < 0 ? 52 : -52) + 'deg)';
          el2.style.zIndex = String(100 - a);
          el2.classList.toggle('c', d === 0);
        }
        var m = items[i]; if (!m) return;
        m = m.meta || m;
        clearTimeout(tt);
        tt = setTimeout(function () {
          var a1 = $('.cfbg.a', cf), b1 = $('.cfbg.b', cf), front = a1.classList.contains('on') ? b1 : a1;
          front.style.backgroundImage = 'url("' + artOf(m) + '")'; front.classList.add('on'); (front === a1 ? b1 : a1).classList.remove('on');
          $('.cft', cf).textContent = m.name;
          $('.cfm', cf).textContent = [m.releaseInfo || m.year, m.imdbRating ? '★ ' + m.imdbRating : '', (m.genres || []).slice(0, 3).join(' · ')].filter(Boolean).join('   •   ');
          $('.cfd', cf).textContent = m.description || '';
          var cfc = $('.cfc', cf) || $('.cfd', cf).parentNode.insertBefore(el('div', 'cfc', ''), $('.cfd', cf).nextSibling);
          var key = m.type + ':' + m.id; cfc.textContent = crewLine(PEEK_META[key]);
          (PEEK_META[key] ? Promise.resolve(PEEK_META[key]) : meta(m.type, m.id)).then(function (f) { PEEK_META[key] = f; if ((items[i] && (items[i].meta || items[i]).id) === m.id) { if (!m.description) $('.cfd', cf).textContent = f.description || ''; cfc.textContent = crewLine(f); } }, function () {});
        }, 260);
      }
      function load(nr) {
        r = nr; i = 0;
        $('.cfn', cf).textContent = defs[r].title; $('.cfx', cf).textContent = (r + 1) + ' / ' + defs.length + '   ▲ ▼ rows';
        cf.classList.remove('flip'); void cf.offsetWidth; cf.classList.add('flip');
        (cache[r] ? Promise.resolve(cache[r]) : Promise.resolve().then(defs[r].load)).then(function (list) {
          cache[r] = list || []; if (r !== nr) return;
          items = cache[r].slice(0, 30);
          stage.innerHTML = items.map(function (m) { m = m.meta || m; return '<div class="cov"><img src="' + esc(m.poster || '') + '" decoding="async"></div>'; }).join('');
          paint();
        });
      }
      stage._keys = function (k) {
        if (k === 37) { if (i > 0) { i--; paint(); } return true; }
        if (k === 39) { if (i < items.length - 1) { i++; paint(); } return true; }
        if (k === 40) { if (r < defs.length - 1) load(r + 1); return true; }
        if (k === 38) { if (r > 0) { load(r - 1); return true; } return false; }
        if (k === 13) { var m = items[i] && (items[i].meta || items[i]); if (m) go('detail', { type: m.type, id: m.id, name: m.name, poster: m.poster }); return true; }
        return false;
      };
      if (defs.length) { load(0); setTimeout(function () { if (!F.cur || F.cur.classList.contains('tab')) setFocus(stage); }, 40); }
    },
  };

  // ---- Featured banner --------------------------------------------------------------------------
  var HERO = { el: null, items: null, i: 0, t: 0 };
  function artOf(m) { return m.background || (/^tt/.test(m.id) ? 'https://images.metahub.space/background/large/' + m.id + '/img' : m.poster); }
  function fillHero(items) {
    if (!items.length) return;
    HERO.items = items; HERO.i = 0;
    var h = HERO.el;
    h.innerHTML = '<div class="hbg a"></div><div class="hbg b"></div><div class="hshade"></div><div class="hbody"><img class="hlogo"><div class="htitle"></div><div class="hmeta"></div><div class="hbtns"></div><div class="hdots"></div></div>';
    var play = button('▶  Play', true, function () { var m = HERO.items[HERO.i]; go('detail', { type: m.type, id: m.id, name: m.name, poster: m.poster }); });
    var info = button('ⓘ  Details', false, function () { var m = HERO.items[HERO.i]; go('detail', { type: m.type, id: m.id, name: m.name, poster: m.poster }); });
    play.id = 'hero-play'; info.id = 'hero-info';
    $('.hbtns', h).appendChild(play); $('.hbtns', h).appendChild(info);
    $('.hdots', h).innerHTML = items.map(function () { return '<i></i>'; }).join('');
    showHero(0);
    // Start on Play (until you've pressed something yourself).
    setTimeout(function () { if (KEYQ.auto && document.body.contains(play) && (!F.cur || F.cur.classList.contains('card') || F.cur.classList.contains('tab'))) setFocus(play); }, 0);
    clearInterval(HERO.t);
    HERO.t = setInterval(function () { if (!document.body.contains(h)) { clearInterval(HERO.t); return; } if (P.on) return; showHero((HERO.i + 1) % HERO.items.length); }, 8000);
  }
  function showHero(i) {
    var h = HERO.el, m = HERO.items[i]; HERO.i = i;
    // Two layers cross-fade so the picture never flashes.
    var a = $('.hbg.a', h), b = $('.hbg.b', h), front = a.classList.contains('on') ? b : a, back = front === a ? b : a;
    front.style.backgroundImage = 'url("' + artOf(m) + '")'; front.classList.add('on'); back.classList.remove('on');
    var logo = $('.hlogo', h), title = $('.htitle', h);
    title.textContent = m.name; title.style.display = 'none';
    if (/^tt/.test(m.id)) { logo.style.display = ''; logo.onerror = function () { logo.style.display = 'none'; title.style.display = ''; }; logo.src = 'https://images.metahub.space/logo/medium/' + m.id + '/img'; }
    else { logo.style.display = 'none'; title.style.display = ''; }
    $('.hmeta', h).textContent = [m.releaseInfo || m.year, (m.genres || m.genre || []).slice(0, 3).join(' · '), m.imdbRating ? '★ ' + m.imdbRating : ''].filter(Boolean).join('   •   ');
    Array.prototype.forEach.call($('.hdots', h).children, function (d, j) { d.className = j === i ? 'on' : ''; });
  }

  // Rows only fetch and build when they come near the screen (TVs have slow CPUs).
  var rowObserver = typeof IntersectionObserver !== 'undefined' ? new IntersectionObserver(function (entries) {
    entries.forEach(function (en) { if (en.isIntersecting && en.target._load) { var f = en.target._load; en.target._load = null; rowObserver.unobserve(en.target); f(); } });
  }, { rootMargin: '900px 0px' }) : null;
  function row(parent, title, loader, opts) {
    var variant = opts && opts.variant || '';
    var r = el('section', 'row' + (variant ? ' v-' + variant : ''));
    r.innerHTML = variant === 'guide' ? '<h2><b>' + opts.ch + '</b>' + esc(title) + '</h2>' : '<h2>' + (variant === 'top10' ? 'Top 10 · ' : '') + esc(title) + '</h2>';
    var strip = el('div', 'strip'); r.appendChild(strip);
    var track = el('div', 'track'); strip.appendChild(track);
    track.innerHTML = '<div class="loading">Loading…</div>';
    parent.appendChild(r);
    var eager = parent.children.length <= 3;
    if (rowObserver && !eager) { r._load = function () { fill(); }; rowObserver.observe(r); } else fill();
    function fill() {
    Promise.resolve().then(loader).then(function (items) {
      track.innerHTML = '';
      if (!items || !items.length) { r.remove(); return; }
      var rid = 'r_' + title.replace(/[^a-z0-9]/gi, '');
      var frag = document.createDocumentFragment();
      var list = variant === 'top10' ? items.slice(0, 10) : items.slice(0, 30);
      var slot = guideStart();
      list.forEach(function (m, i) {
        var extra = { row: rid };
        if (variant === 'top10') extra.rank = i + 1;
        if (variant === 'feature' && i === 0) extra.big = true;
        if (variant === 'land' || variant === 'guide') extra.landHere = true;
        if (variant === 'guide') { extra.slot = slot; extra.span = [2, 1, 3, 2, 1, 2][i % 6]; slot = new Date(slot.getTime() + extra.span * 30 * 60000); }
        frag.appendChild(card(m.meta || m, Object.assign({}, opts, extra, m.opts || {}), i));
      });
      track.appendChild(frag);
      if (HERO.el && !HERO.items && document.body.contains(HERO.el)) fillHero(items.slice(0, 6).map(function (m) { return m.meta || m; }));
      var want = pendingFocus && document.getElementById(pendingFocus);
      if (want) { pendingFocus = null; setFocus(want); }
      else if (!F.cur || F.cur.classList.contains('tab')) {
        if (!F.cur || !pendingFocus) { var first = focusables().filter(function (e) { return e.classList.contains('card'); })[0]; if (first && (!F.cur || F.cur.dataset.auto)) setFocus(first); else if (!F.cur) setFocus(first || focusables()[0]); }
      }
    }).catch(function () { r.remove(); });
    }
  }
  // Same idea as Stremio's Continue watching: anything part-watched, plus series whose last
  // episode was finished (the next one is up). Newest first; TV progress and account progress merged.
  function continueItems() {
    var seen = {}, out = [];
    var local = Object.keys(S.progress).map(function (k) { var p = S.progress[k]; return { itemId: p.itemId, type: p.type, name: p.name, poster: p.poster, pos: p.pos, dur: p.dur, at: p.at, videoId: k }; });
    var remote = !profMain() ? [] : S.library.filter(function (l) { return (l.pos > 0 || (l.type === 'series' && l.videoId)) && !(l.removed && !l.temp && !l.pos); })
      .map(function (l) { return { itemId: l.id, type: l.type, name: l.name, poster: l.poster, pos: l.pos || 0, dur: l.dur || 0, at: l.at, videoId: l.videoId || l.id }; });
    local.concat(remote).sort(function (a, b) { return b.at - a.at; }).forEach(function (p) {
      if (seen[p.itemId]) return;
      var finished = p.dur && p.pos > p.dur * 0.92;
      if (finished && p.type !== 'series') return;
      if (!p.pos && p.type !== 'series') return;
      seen[p.itemId] = 1;
      var parts = String(p.videoId || '').split(':'), se = parts.length >= 3 ? ' · S' + parts[parts.length - 2] + 'E' + parts[parts.length - 1] : '';
      out.push({
        meta: { id: p.itemId, type: p.type, name: p.name, poster: p.poster },
        opts: { progress: p.dur && !finished ? p.pos / p.dur : null, label: p.name + (finished ? ' · next episode' : se) },
      });
    });
    return out.slice(0, 25);
  }

  // ---- Views ------------------------------------------------------------------------------------
  var VIEWS = {};

  // ---- Rows: everything your Stremio board has, in its order, plus extras; you pick and order them.
  var GENRES = ['Action', 'Adventure', 'Animation', 'Comedy', 'Crime', 'Documentary', 'Drama', 'Family', 'Fantasy', 'History', 'Horror', 'Mystery', 'Romance', 'Sci-Fi', 'Thriller', 'War', 'Western'];
  var GENRES_ON = ['Action', 'Comedy', 'Drama', 'Sci-Fi', 'Thriller', 'Crime', 'Animation', 'Horror'];
  function typeLabel(t) { return t === 'movie' ? 'Movies' : t === 'series' ? 'Series' : t.charAt(0).toUpperCase() + t.slice(1); }
  function browseTypes() {
    var types = ['movie', 'series'];
    S.addons.forEach(function (a) { a.catalogs.forEach(function (c) { if (!c.required && types.indexOf(c.type) < 0) types.push(c.type); }); });
    return types;
  }
  function rowDefs(type) {
    var y = new Date().getFullYear();
    var cm = (type === 'movie' || type === 'series') ? [
      { key: 'cm:top', title: type === 'movie' ? 'Popular movies' : 'Popular series', on: true, load: function () { return catalog(CINEMETA, type, 'top'); } },
      { key: 'cm:imdbRating', title: 'Featured', on: true, load: function () { return catalog(CINEMETA, type, 'imdbRating'); } },
      { key: 'cm:year:' + y, title: 'New in ' + y, on: true, load: function () { return catalog(CINEMETA, type, 'year', { genre: String(y) }); } },
      { key: 'cm:year:' + (y - 1), title: 'From ' + (y - 1), on: false, load: function () { return catalog(CINEMETA, type, 'year', { genre: String(y - 1) }); } },
    ] : [];
    var board = [];
    S.addons.forEach(function (a, i) {
      if (i === S.cinemetaPos) board = board.concat(cm);
      a.catalogs.filter(function (c) { return c.type === type && !c.required; }).forEach(function (c) {
        board.push({ key: 'ad:' + a.url + '|' + c.id, title: a.name + ' · ' + c.name, on: true, load: function () { return catalog(a.url, c.type, c.id); } });
      });
    });
    if (S.cinemetaPos >= S.addons.length) board = board.concat(cm);
    var defs = [{ key: 'continue', title: 'Continue watching', on: true }].concat(board);
    defs.push({ key: 'library', title: 'In your library', on: true, load: function () { return S.library.filter(function (l) { return l.inLibrary && l.type === type; }).sort(function (a, b) { return b.at - a.at; }); } });
    if (type === 'movie' || type === 'series') GENRES.forEach(function (g) {
      defs.push({ key: 'genre:' + g, title: g, on: GENRES_ON.indexOf(g) >= 0, load: function () { return catalog(CINEMETA, type, 'top', { genre: g }); } });
    });
    return defs;
  }
  function rowsFor(type) {
    var defs = rowDefs(type), saved = S.rows[type] || [], byKey = {}, out = [];
    defs.forEach(function (d) { byKey[d.key] = d; });
    saved.forEach(function (sv) { var d = byKey[sv.key]; if (d) { d.on = sv.on; out.push(d); delete byKey[sv.key]; } });
    // New rows (e.g. a newly added addon) slot in where they'd be by default.
    defs.forEach(function (d, i) { if (byKey[d.key]) out.splice(Math.min(i, out.length), 0, d); });
    return out;
  }
  function saveRows(type, list) { S.rows[type] = list.map(function (d) { return { key: d.key, on: d.on }; }); save('rows', S.rows); }

  VIEWS.home = function (v) {
    if (S.tab === 'live') { if (!S.iptv.on) { S.tab = 'movie'; save('tab', 'movie'); } else return liveView(v); }
    var sc = el('div', 'scroller'); var inner = el('div'); sc.appendChild(inner); v.appendChild(sc);
    if (S.tab === 'library') {
      var lib = S.library.filter(function (l) { return l.inLibrary; }).sort(function (a, b) { return b.at - a.at; });
      if (!lib.length) {
        inner.appendChild(el('div', 'empty', S.auth.authKey ? 'Your library is empty.' : 'Log in to your addon account in Settings to see your library and continue watching from your other devices.'));
        return;
      }
      var ldefs = [];
      ['movie', 'series'].forEach(function (t) {
        var items = lib.filter(function (l) { return l.type === t; });
        if (items.length) ldefs.push({ title: t === 'movie' ? 'Movies' : 'Series', load: function () { return items; } });
        lib = lib.filter(function (l) { return l.type !== t; });
      });
      if (lib.length) { var other = lib; ldefs.push({ title: 'Other', load: function () { return other; } }); }
      // Themes with their own way of browsing use it for the library too.
      var lshell = (S.theme && S.theme.media || {}).shell;
      if (lshell && SHELLS[lshell]) { SHELLS[lshell](v, sc, inner, ldefs); return; }
      ldefs.forEach(function (d) { row(inner, d.title, d.load); });
      return;
    }
    var type = S.tab;
    var shell = (S.theme && S.theme.media || {}).shell;
    if (shell && SHELLS[shell] && S.tab !== 'library') {
      var defs = rowsFor(type).filter(function (d) { return d.on; }).map(function (d) {
        if (d.key !== 'continue') return { title: d.title, load: d.load };
        var cont = continueItems().filter(function (c) { return c.meta.type === type; });
        return cont.length ? { title: d.title, load: function () { return cont; }, cont: true } : null;
      }).filter(Boolean);
      SHELLS[shell](v, sc, inner, defs);
      return;
    }
    if (!S.addons.some(function (a) { return a.resources.indexOf('stream') >= 0; })) {
      inner.appendChild(el('div', 'empty', 'Browse all you like, but nothing plays until you have a stream addon. Go to <b>Settings</b> and log in to your addon account (your addons come across), or add an addon URL.'));
    }
    // Featured banner (themes with layout "hero"): fills from the first row that loads.
    if ((S.theme && S.theme.media || {}).layout === 'hero') { var hero = el('section', 'hero'); inner.appendChild(hero); HERO.el = hero; HERO.items = null; }
    else { HERO.el = null; inner.appendChild(el('div', 'peekspace')); } // room for the info panel above the first row
    var mag = (S.theme && S.theme.media || {}).shell === 'magazine', guide = (S.theme && S.theme.media || {}).shell === 'guide', n = 0;
    rowsFor(type).filter(function (d) { return d.on; }).forEach(function (d) {
      // Magazine: every row gets a different page layout. Guide: rows become channels.
      var o = mag ? { variant: d.key === 'continue' ? 'plain' : ['feature', 'top10', 'land', 'plain'][n++ % 4] } : guide ? { variant: 'guide', ch: 101 + n++ } : undefined;
      if (d.key === 'continue') {
        var cont = continueItems().filter(function (c) { return c.meta.type === type; });
        if (cont.length) row(inner, d.title, function () { return cont; }, o);
      } else row(inner, d.title, d.load, o);
    });
    // Late Night Guide: your real Live TV channels sit in the same grid, as the first rows.
    if (guide && S.iptv && S.iptv.on && L.chans && L.chans.length && (S.theme.media || {}).liveChannels !== false) {
      var liveRow = function () {
        return liveShown().slice(0, 24).map(function (c) {
          var nn = nowNext(c), now = nn[0];
          return { meta: { id: 'live:' + c.key, type: 'live', name: (c.num ? c.num + ' · ' : '') + c.name, poster: c.logo || '', description: now ? 'Now: ' + now.title : '' },
            opts: { onclick: function () { livePlay(c, 'full'); } } };
        });
      };
      var first = $('.peekspace', inner) ? $('.peekspace', inner).nextSibling : inner.firstChild;
      var holder = el('div'); inner.insertBefore(holder, first);
      row(holder, 'Live now', liveRow, { variant: 'guide', ch: 'LIVE' });
    }
    if (guide) inner.insertBefore(guideTimes(), $('.peekspace', inner) ? $('.peekspace', inner).nextSibling : inner.firstChild);
  };

  // Resume anywhere: the newer of this TV's own position and the one in your Stremio account (which
  // the phone and PC update too), so stopping on one screen and starting on another carries on.
  function resumeFrom(pr, lib) {
    var ok = function (pos, dur) { return pos > 60 && (!dur || pos < dur * 0.94); };
    var a = pr && ok(pr.pos, pr.dur) ? pr : null, b = profMain() && lib && ok(lib.pos, lib.dur) ? lib : null;
    if (a && b) return (b.at || 0) > (a.at || 0) + 5000 ? b.pos : a.pos;
    return a ? a.pos : b ? b.pos : 0;
  }
  // Opening a title fetches its latest position from Stremio, so it's fresh by the time you press play.
  function refreshItem(id) {
    if (!S.auth.authKey || !id) return;
    api('datastoreGet', { authKey: S.auth.authKey, collection: 'libraryItem', all: false, ids: [id] }).then(function (items) {
      (items || []).forEach(function (o) {
        if (!o._id) return;
        var st = o.state || {}, at = Date.parse(st.lastWatched || o._mtime || 0) || 0;
        var e = S.library.filter(function (l) { return l.id === o._id; })[0];
        if (!e) { e = { id: o._id, type: o.type, name: o.name, poster: o.poster || null, inLibrary: !o.removed && !o.temp, removed: !!o.removed, temp: !!o.temp }; S.library.push(e); }
        if (at >= (e.at || 0)) { e.pos = (st.timeOffset || 0) / 1000; e.dur = (st.duration || 0) / 1000; e.videoId = st.video_id || null; e.at = at; }
        if (RAWLIB) RAWLIB[o._id] = o;
      });
      save('library', S.library);
    }).catch(function () {});
  }
  VIEWS.detail = function (v, p, seq) {
    refreshItem(p.id);
    var d = el('div', 'detail'); v.appendChild(d);
    d.innerHTML = '<div class="backdrop"></div><div class="dcontent"><div class="dleft"><div class="dtitle">' + esc(p.name || '') + '</div><div class="loading">Loading…</div></div><div class="dright"></div></div>';
    meta(p.type, p.id).then(function (m) {
      if (seq !== renderSeq) return;
      p.meta = m;
      if (m.background) $('.backdrop', d).style.backgroundImage = 'url("' + m.background + '")';
      var left = $('.dleft', d); left.innerHTML = '';
      if (m.logo) { var lg = el('img', 'dlogo'); lg.src = m.logo; lg.onerror = function () { lg.replaceWith(el('div', 'dtitle', esc(m.name))); }; left.appendChild(lg); }
      else left.appendChild(el('div', 'dtitle', esc(m.name)));
      var bits = [];
      if (m.imdbRating) bits.push('<b>★ ' + esc(m.imdbRating) + '</b>');
      if (p.type === 'series') { if (m.releaseInfo || m.year) bits.push(esc(m.releaseInfo || m.year)); }
      else if (m.released) bits.push((isFuture(m.released) ? 'Coming ' : 'Released ') + esc(fmtDate(m.released, true)));
      else if (m.releaseInfo || m.year) bits.push(esc(m.releaseInfo || m.year));
      if (m.runtime) bits.push(esc(m.runtime));
      if (m.genres || m.genre) bits.push(esc((m.genres || m.genre).slice(0, 3).join(' · ')));
      left.appendChild(el('div', 'dmeta', bits.join('<span>·</span>')));
      left.appendChild(el('div', 'ddesc', esc(m.description || '')));
      var crew = crewLine(m);
      if (crew) left.appendChild(el('div', 'dcrew', esc(crew)));
      var btns = el('div', 'dbtns'); left.appendChild(btns);
      var eps = (m.videos || []).filter(function (x) { return x.season != null && (x.episode != null || x.number != null); });
      eps.forEach(function (x) { x.episode = x.episode != null ? x.episode : x.number; });
      eps.sort(function (a, b) { return ((a.season || 999) - (b.season || 999)) || (a.episode - b.episode); });
      syncWatchedFor(m);
      if (p.type === 'series' && eps.length) {
        var next = nextEpisode(m.id, eps);
        var pb = button((next.resume ? 'Resume ' : 'Play ') + 'S' + next.ep.season + ' E' + next.ep.episode, true, function () { openSources(m, next.ep); });
        pb.id = 'play'; btns.appendChild(pb);
        btns.appendChild(button('Sources', false, function () { openSources(m, next.ep, true); }));
        btns.appendChild(libButton(m));
        renderSeasons($('.dright', d), m, eps, next.ep.season);
      } else {
        var pr = S.progress[m.id];
        var lb = S.library.filter(function (l) { return l.id === m.id; })[0];
        var at = pr && lb ? (pr.at > lb.at ? pr.pos : lb.pos) : pr ? pr.pos : lb ? lb.pos : 0;
        var pb2 = button(at > 60 ? 'Resume ' + fmt(at) : 'Play', true, function () { openSources(m, null); });
        pb2.id = 'play'; btns.appendChild(pb2);
        btns.appendChild(libButton(m));
        renderSourcesInto($('.dright', d), m, null, true);
      }
      setFocus($('#play'));
    }).catch(function () {
      if (seq !== renderSeq) return;
      $('.dleft', d).innerHTML = '<div class="dtitle">' + esc(p.name || '') + '</div><div class="empty" style="margin:0">Couldn\'t load details for this title.</div>';
    });
  };
  // Add to / remove from the Stremio library, straight from the title page.
  function libButton(m) {
    var inLib = function () { return S.library.some(function (l) { return l.id === m.id && l.inLibrary; }); };
    var b = button(inLib() ? '✓ In your library' : '+ Add to library', false, function () {
      if (!S.auth) { toast('Sign in to your addon account first (Settings › Addon account)'); return; }
      var on = !inLib(), now = new Date().toISOString();
      var o = RAWLIB[m.id] || { _id: m.id, name: m.name, type: m.type || 'movie', poster: m.poster || '', posterShape: 'poster', _ctime: now, state: {}, behaviorHints: {} };
      o.removed = !on; o.temp = false; o._mtime = now; RAWLIB[m.id] = o;
      var l = S.library.filter(function (x) { return x.id === m.id; })[0];
      if (!l) { l = { id: m.id, type: o.type, name: m.name, poster: m.poster, at: Date.now() }; S.library.push(l); }
      l.inLibrary = on; save('library', S.library);
      b.textContent = on ? '✓ In your library' : '+ Add to library';
      toast(on ? 'Added to your library' : 'Removed from your library');
      api('datastorePut', { authKey: S.auth.authKey, collection: 'libraryItem', changes: [o] }).catch(function (e) { report('stremio', 'Couldn\'t update the library: ' + e.message); });
    });
    return b;
  }
  function button(label, primary, act) {
    var b = el('div', 'btn' + (primary ? ' primary' : ''), esc(label));
    b.setAttribute('data-f', ''); b.onclick = act; return b;
  }
  function nextEpisode(itemId, eps) {
    var best = null;
    eps.forEach(function (e) { var pr = S.progress[e.id]; if (pr && (!best || pr.at > best.pr.at)) best = { e: e, pr: pr }; });
    var lib = S.library.filter(function (l) { return l.id === itemId; })[0];
    if (!best && lib && lib.videoId) { var le = eps.filter(function (e) { return e.id === lib.videoId; })[0]; if (le) best = { e: le, pr: { pos: lib.pos, dur: lib.dur, at: lib.at } }; }
    if (!best) return { ep: eps.filter(function (e) { return e.season > 0; })[0] || eps[0], resume: false };
    if (best.pr.dur && best.pr.pos > best.pr.dur * 0.92) {
      var i = eps.indexOf(best.e); return { ep: eps[i + 1] || best.e, resume: false };
    }
    return { ep: best.e, resume: true };
  }
  function renderSeasons(right, m, eps, season) {
    right.innerHTML = '';
    var seasons = [];
    eps.forEach(function (e) { if (seasons.indexOf(e.season) < 0) seasons.push(e.season); });
    seasons.sort(function (a, b) { return (a || 999) - (b || 999); });
    var bar = el('div', 'seasons'); right.appendChild(bar);
    seasons.forEach(function (s) {
      var c = el('div', 'chip' + (s === season ? ' on' : ''), s === 0 ? 'Specials' : 'Season ' + s);
      c.setAttribute('data-f', ''); c.id = 'season-' + s;
      c.onclick = function () { renderSeasons(right, m, eps, s); setFocus($('#season-' + s)); };
      bar.appendChild(c);
    });
    var list = el('div', 'list'); var inner = el('div', 'list-inner'); list.appendChild(inner); right.appendChild(list);
    eps.filter(function (e) { return e.season === season; }).forEach(function (e) {
      var pr = S.progress[e.id];
      var watched = isWatched(e.id) || (pr && pr.dur && pr.pos > pr.dur * 0.9);
      var r = el('div', 'ep' + (watched ? ' done' : ''));
      r.dataset.vid = e.id;
      r.id = 'ep-' + e.id.replace(/[^a-z0-9]/gi, '_');
      r.setAttribute('data-f', '');
      var rel = e.released || e.firstAired;
      var date = rel ? (isFuture(rel) ? '<span class="soon">Airs ' + esc(fmtDate(rel)) + '</span>' : 'Aired ' + esc(fmtDate(rel))) : '';
      var pct = !watched && pr && pr.dur ? Math.min(100, Math.round(pr.pos / pr.dur * 100)) : 0;
      r.innerHTML = '<div class="thumb"><img loading="lazy" src="' + esc(e.thumbnail || m.background || '') + '" onerror="this.style.visibility=\'hidden\'">' +
        (watched ? '<i class="tick">✓</i>' : '') + (pct > 1 ? '<i class="pbar"><b style="width:' + pct + '%"></b></i>' : '') + '</div><div><div class="t">' + e.episode + '. ' + esc(e.name || e.title || 'Episode ' + e.episode) + '</div><div class="d">' + date + '</div><div class="s">' + esc(e.overview || e.description || '') + '</div></div><div class="w">' + (watched ? '✓ Watched' : pr && pr.pos > 60 ? fmt(pr.pos) : '') + '</div>';
      r.onclick = function () { openSources(m, e); };
      inner.appendChild(r);
    });
  }

  // Sources (streams) list -- inline for movies, in a modal for episodes.
  // The source you picked for a show, so the next episode can use the same one (Stremio's "binge group").
  S.lastSrc = load('lastSrc', {});
  S.autoSource = load('autoSource', false);
  function rememberSource(m, s) {
    S.lastSrc[m.id] = { addon: s.addon, group: s.group, name: s.name, res: s.res, at: Date.now() };
    var keys = Object.keys(S.lastSrc); if (keys.length > 300) { keys.sort(function (a, b) { return S.lastSrc[a].at - S.lastSrc[b].at; }); delete S.lastSrc[keys[0]]; }
    save('lastSrc', S.lastSrc);
  }
  function sameSource(prev, s) {
    if (!prev || !s.url) return false;
    if (prev.group && s.group) return prev.group === s.group;
    return s.addon === prev.addon && s.name === prev.name && s.res === prev.res;
  }
  // Settings › Play automatically: skip the list and start the same source as last time for this show,
  // or the first playable one. Off unless you switch it on.
  function autoPlaySource(m, ep) {
    var type = m.type || 'movie', id = ep ? ep.id : m.id, prev = S.lastSrc[m.id], done = false;
    var title = m.name + (ep ? ' · S' + ep.season + 'E' + ep.episode + ' ' + (ep.name || ep.title || '') : '');
    toast('Starting ' + title + '…', 4000);
    streams(type, id, function (all, finished) {
      if (done) return;
      var pick = prev && all.filter(function (s) { return sameSource(prev, s); })[0];
      // Wait for every addon before falling back to the first source, so the order is Stremio's.
      if (!pick && finished) pick = all.filter(function (s) { return s.url; })[0];
      if (pick) {
        done = true; rememberSource(m, pick);
        play({ videoIds: videoIdsOf(m), url: pick.url, item: m, ep: ep, title: title });
      } else if (finished) { done = true; toast('No source played automatically: pick one', 3500); openSources(m, ep, true); }
    });
  }
  function openSources(m, ep, noAuto) {
    if (S.autoSource && !noAuto) { autoPlaySource(m, ep); return; }
    var d = el('div', 'dialog');
    d.innerHTML = '<h3>' + esc(m.name) + (ep ? ' · S' + ep.season + ' E' + ep.episode : '') + '</h3><p>Pick a source</p>';
    var box = el('div', 'list'); box.style.height = '640px'; d.appendChild(box);
    showModal(d);
    renderSourcesInto(box, m, ep, false);
  }
  function renderSourcesInto(container, m, ep, inline) {
    var type = m.type || 'movie';
    var id = ep ? ep.id : m.id;
    container.innerHTML = '';
    var list = inline ? el('div', 'list') : container;
    if (inline) { list.style.flex = '1'; container.appendChild(el('div', 'chip on', 'Sources')); container.lastChild.style.alignSelf = 'flex-start'; container.lastChild.style.marginBottom = '14px'; container.appendChild(list); }
    var inner = el('div', 'list-inner'); list.appendChild(inner);
    inner.innerHTML = '<div class="loading" style="margin:10px">Finding sources…</div>';
    streams(type, id, function (all, done, failed) {
      inner.innerHTML = '';
      if (!all.length) {
        inner.innerHTML = '<div class="empty" style="margin:10px">' + (done ? (S.addons.some(function (a) { return a.resources.indexOf('stream') >= 0; }) ? 'No sources found' + (failed.length ? ' (' + esc(failed.join(', ')) + ' didn\'t answer)' : '') + '.' : 'No stream addons yet: log in to your addon account in Settings.') : 'Finding sources…') + '</div>';
        return;
      }
      all.slice(0, 60).forEach(function (s, i) {
        var playable = !!s.url;
        var r = el('div', 'item' + (playable ? '' : ' bad'));
        r.id = 'src-' + i;
        r.setAttribute('data-f', '');
        var lastUsed = sameSource(S.lastSrc[m.id], s);
        var lg = (s.langs || []).length ? s.langs.map(function (c) { return '<span class="lang' + (c === 'MULTI' ? ' multi' : '') + '">' + c + '</span>'; }).join('') : '<span class="lang guess">EN?</span>';
        r.innerHTML = '<div class="res' + (s.res === '4K' ? ' k4' : '') + '">' + (s.res || '—') + '</div><div class="info"><div class="langs">' + lg + '</div><div class="t">' + esc(s.title) + '</div><div class="a">' + esc(s.addon) + (lastUsed ? ' · ✓ used last time' : '') + (playable ? '' : ' · torrent: needs a debrid service to play on the TV') + '</div></div>';
        r.onclick = function () {
          if (!playable) { toast('Torrent sources can\'t play on the TV. Use a debrid-enabled addon (e.g. Torrentio + Real-Debrid).', 4500); return; }
          closeModal(); rememberSource(m, s);
          play({ videoIds: videoIdsOf(m), url: s.url, item: m, ep: ep, title: m.name + (ep ? ' · S' + ep.season + 'E' + ep.episode + ' ' + (ep.name || ep.title || '') : '') });
        };
        inner.appendChild(r);
      });
      // In the pop-up, put the cursor on the best source as soon as the first ones arrive.
      if (!inline && (!F.cur || !container.contains(F.cur))) setFocus($('#src-0'));
    });
  }

  VIEWS.search = function (v) {
    var sc = el('div', 'scroller'); var inner = el('div'); sc.appendChild(inner); v.appendChild(sc);
    var p = el('div', 'panel'); inner.appendChild(p);
    p.innerHTML = '<h3>Search</h3>';
    var input = el('input'); input.type = 'text'; input.placeholder = 'Movie or show name'; input.setAttribute('data-f', ''); input.id = 'q';
    input.value = load('lastSearch', '');
    p.appendChild(input);
    var go1 = button('Search', true, function () { run(); }); p.appendChild(go1);
    var results = el('div'); inner.appendChild(results);
    input.onclick = function () { input.focus(); };
    input.onkeydown = function (e) { if (e.keyCode === 13 || e.keyCode === 65376) { e.preventDefault(); input.blur(); run(); } };
    function run() {
      var q = input.value.trim(); if (!q) return;
      save('lastSearch', q);
      results.innerHTML = '';
      row(results, 'Movies', function () { return catalog(CINEMETA, 'movie', 'top', { search: q }); });
      row(results, 'Series', function () { return catalog(CINEMETA, 'series', 'top', { search: q }); });
      S.addons.forEach(function (a) {
        a.catalogs.filter(function (c) { return c.searchable; }).forEach(function (c) {
          row(results, a.name + ' · ' + c.name, function () { return catalog(a.url, c.type, c.id, { search: q }); });
        });
      });
    }
    setTimeout(function () { setFocus(input); }, 40);
  };

  VIEWS.settings = function (v) {
    // A kids profile with a PIN: Settings stays locked until the PIN is entered.
    if (PROF.on && profNow().kids && PROF.pin && !(S.pinOk && Date.now() - S.pinOk < 600000)) {
      var lk = el('div', 'helpview'); lk.innerHTML = '<div class="hi">🔒</div><h2>Settings are locked</h2><p>Ask a grown-up to enter the PIN.</p>';
      var lr = el('div', 'dbtns'); lr.appendChild(button('Enter PIN', true, function () { askPin('Unlock Settings.', function () { render(true); }); }));
      lr.appendChild(button('Back', false, function () { back(); })); lk.appendChild(lr); v.appendChild(lk);
      setTimeout(function () { setFocus(lr.firstChild); }, 50);
      return;
    }
    var sc = el('div', 'scroller'); var inner = el('div'); sc.appendChild(inner); v.appendChild(sc);
    var acc = el('div', 'panel'); inner.appendChild(acc);
    if (S.auth.authKey) {
      acc.innerHTML = '<h3>Addon account</h3><p>Logged in as <b>' + esc(S.auth.email) + '</b>. Your addons, library and watch progress come from this account.</p>';
      acc.appendChild(button('Sync now', true, function () { toast('Syncing…'); sync().then(function () { toast('Synced'); render(); }).catch(function (e) { toast('Sync failed: ' + e.message); }); }));
      acc.appendChild(document.createTextNode(' '));
      acc.appendChild(button('Log out', false, function () { S.auth = { authKey: '', email: '' }; save('auth', S.auth); render(); }));
    } else {
      acc.innerHTML = '<h3>Addon account</h3><p>Log in to bring across your addons, library and continue watching. Only a login key is saved on the TV; your password never is.</p>';
      var em = el('input'); em.type = 'email'; em.placeholder = 'Email'; em.setAttribute('data-f', '');
      var pw = el('input'); pw.type = 'password'; pw.placeholder = 'Password'; pw.setAttribute('data-f', '');
      [em, pw].forEach(function (i) { i.onclick = function () { i.focus(); }; i.onkeydown = function (e) { if (e.keyCode === 13 || e.keyCode === 65376) { e.preventDefault(); i.blur(); } }; });
      acc.appendChild(em); acc.appendChild(pw);
      acc.appendChild(button('Log in', true, function () {
        toast('Logging in…');
        api('login', { type: 'Login', email: em.value.trim(), password: pw.value, facebook: false }).then(function (r) {
          pw.value = '';
          S.auth = { authKey: r.authKey, email: em.value.trim() }; save('auth', S.auth);
          return sync();
        }).then(function () { toast('Logged in and synced'); render(); }).catch(function (e) { pw.value = ''; toast('Login failed: ' + e.message, 4000); });
      }));
    }

    iptvSettings(inner);
    profilesPanel(inner);
    diagPanel(inner);
    var ad = el('div', 'panel'); inner.appendChild(ad);
    ad.innerHTML = '<h3>Addons</h3><p>Add an addon by its URL (the …/manifest.json link), or log in above to bring yours across.</p>';
    var url = el('input'); url.type = 'url'; url.placeholder = 'https://…/manifest.json'; url.setAttribute('data-f', '');
    url.onclick = function () { url.focus(); };
    url.onkeydown = function (e) { if (e.keyCode === 13 || e.keyCode === 65376) { e.preventDefault(); url.blur(); } };
    ad.appendChild(url);
    ad.appendChild(button('Add', true, function () {
      var u = base(url.value); if (!u) return;
      getJson(u + '/manifest.json', 10000).then(function (m) {
        var a = parseManifest(m, u); a.manual = true;
        S.addons = S.addons.filter(function (x) { return x.url !== a.url; }).concat([a]); save('addons', S.addons);
        toast('Added ' + a.name); render();
      }).catch(function () { toast('Couldn\'t read that addon'); });
    }));
    if (!S.addons.length) ad.appendChild(el('p', '', 'No addons yet. Cinemeta (catalogs and details) is built in.'));
    S.addons.forEach(function (a, i) {
      var r = el('div', 'addon');
      r.innerHTML = '<img src="' + esc(a.logo || '') + '" onerror="this.style.visibility=\'hidden\'"><div class="n">' + esc(a.name) + '</div><div class="r">' + esc(a.resources.join(' · ')) + '</div>';
      var rm = button('Remove', false, function () { S.addons.splice(i, 1); save('addons', S.addons); render(); });
      r.appendChild(rm); ad.appendChild(r);
    });

    // Version + update now (the TV normally updates itself on the next start).
    var up = el('div', 'panel'); inner.appendChild(up);
    up.innerHTML = '<h3>Nexus TV ' + esc(VERSION) + (updChannel() === 'beta' ? ' (beta)' : '') + '</h3><p>Updates download by themselves and are used the next time Nexus TV starts.</p>';
    if (window.NX_UPDATE) up.appendChild(button('Check for updates now', true, function () {
      toast('Checking…');
      window.NX_UPDATE(true).then(function (msg) { toast(msg, 4000); }, function (e) { toast('Couldn\'t check: ' + e.message, 4000); });
    }));
    // Stable or beta updates.
    var chp = el('div', 'panel'); inner.appendChild(chp);
    chp.innerHTML = '<h3>Update channel</h3><p>' + (updChannel() === 'beta'
      ? 'Beta: you get every new version as soon as it\'s made. Newer features, more chance of bugs.'
      : 'Stable: you only get versions that were tested on the beta first.') + '</p>';
    var chr = el('div', 'chrow'); chp.appendChild(chr);
    [['stable', 'Stable'], ['beta', 'Beta']].forEach(function (o) {
      chr.appendChild(button(o[1] + (updChannel() === o[0] ? ' ✓' : ''), updChannel() === o[0], function () {
        if (updChannel() === o[0]) return;
        setUpdChannel(o[0]);
        toast(o[0] === 'beta' ? 'Beta on: checking for the newest version…' : 'Stable: you\'ll move to stable when it catches up with this version.', 5000);
        if (o[0] === 'beta' && window.NX_UPDATE) window.NX_UPDATE(true).then(function (m) { toast(m, 4000); }, function () {});
        render(true);
      }));
    });

    // Theme: the same community themes as the PC and phone apps.
    var tp = el('div', 'panel'); inner.appendChild(tp);
    tp.innerHTML = '<h3>Theme</h3><p>The same six themes as on the PC and phone. Current: <b>' + esc(S.theme && S.theme.name || 'Nexus') + '</b></p>';
    var tg = el('div', 'themes'); tp.appendChild(tg);
    function themeBtn(t, label) {
      var b = el('div', 'theme' + ((S.theme && S.theme.folder) === (t && t.folder) ? ' on' : ''));
      b.setAttribute('data-f', ''); b.id = 'th-' + (t ? t.folder.replace(/[^a-z0-9]/gi, '_') : 'default');
      var c = t ? t.colors : { bg: '#060810', accent: '#40e0ff', accent2: '#b06bff' };
      b.innerHTML = '<div class="tp" style="background:' + (t && t.preview ? 'url(\'' + esc(t.preview) + '\') center/cover,' : '') + 'linear-gradient(135deg,' + c.accent + ',' + c.accent2 + ')"></div>' +
        '<div class="tn" style="background:' + c.bg + '">' + esc(label) + '<span><i style="background:' + c.accent + '"></i><i style="background:' + c.accent2 + '"></i></span></div>';
      b.onclick = function () { setTheme(t); toast('Theme: ' + label); var id = b.id; render(); setTimeout(function () { var e = $('#' + id); if (e) setFocus(e); }, 60); };
      tg.appendChild(b);
    }
    themeBtn(NEXUS_THEME, 'Nexus (default)');
    themeList().then(function (list) {
      list.filter(function (t) { return t.folder !== 'Nexus' && (t.platforms || ['samsung']).indexOf('samsung') >= 0; })
        .sort(function (a, b) { return (b.category === 'media') - (a.category === 'media'); })
        .forEach(function (t) { themeBtn(t, t.name + (t.author && t.author !== 'Nexus' ? ' · ' + t.author : '')); });
    },
      function () { tg.appendChild(el('p', '', 'Couldn\'t load community themes.')); });

    // Tune the theme in use: its own variants, then colour, layout, cards, font and more.
    var base = load('themeBase', null);
    if (S.theme && base && base.folder === S.theme.folder) {
      var cp = el('div', 'panel'); inner.appendChild(cp);
      cp.innerHTML = '<h3>Customise ' + esc(base.name) + '</h3><p>Anything you don\'t pick stays as the theme made it.</p>';
      var picks = S.themeChoices[base.folder] || {};
      themeOptions(base).forEach(function (o) {
        var line = el('div', 'optrow'); line.appendChild(el('div', 'ol', esc(o.label)));
        var chips = el('div', 'seasons');
        [{ label: 'Theme\'s own', def: true }].concat(o.choices).forEach(function (c, i) {
          var idx = c.def ? undefined : i - 1, on = picks[o.id] === idx;
          var ch = el('div', 'chip' + (on ? ' on' : ''), (c.swatch ? '<i class="sw" style="background:' + c.swatch + '"></i>' : '') + esc(c.label));
          ch.setAttribute('data-f', ''); ch.id = 'opt-' + o.id + '-' + i;
          ch.onclick = function () {
            var all = S.themeChoices[base.folder] = S.themeChoices[base.folder] || {};
            if (idx === undefined) delete all[o.id]; else all[o.id] = idx;
            save('themeChoices', S.themeChoices);
            setTheme(base);
            var id = ch.id; render(); setTimeout(function () { var e2 = $('#' + id); if (e2) setFocus(e2); }, 60);
          };
          chips.appendChild(ch);
        });
        line.appendChild(chips); cp.appendChild(line);
      });
      cp.appendChild(button('Reset to how the theme comes', false, function () { delete S.themeChoices[base.folder]; save('themeChoices', S.themeChoices); setTheme(base); render(); }));
    }

    // Pair a phone: control this TV from Nexus on your phone (play, pause, seek, send shows/movies).
    var pp = el('div', 'panel'); inner.appendChild(pp);
    pp.innerHTML = '<h3>Control from your phone</h3><p>In Nexus on your phone, open <b>TV remote</b>, choose <b>Pair a TV</b> and type the code shown here.</p>';
    var codeBox = el('div', 'paircode', ''); pp.appendChild(codeBox);
    var pb = button('Show a pairing code', true, function () {
      codeBox.textContent = '…';
      pairCode().then(function (j) { codeBox.textContent = j.code.slice(0, 3) + ' ' + j.code.slice(3); toast('Code works for 10 minutes'); }, function (e) {
        codeBox.textContent = '';
        var why = /fetch|network|load/i.test(e.message || '') ? 'Can\'t reach the Nexus server (support.clashpointgames.com). Check the TV\'s internet; if that\'s fine, the server is down.' : 'Couldn\'t get a code: ' + e.message;
        report('support', why); toast(why, 6000);
      });
    });
    pp.appendChild(pb);

    // Home rows: turn rows on/off and change their order, per tab.
    var rp = el('div', 'panel'); inner.appendChild(rp);
    var et = S.rowsEditType || 'movie';
    rp.innerHTML = '<h3>Home rows</h3><p>Pick which rows each tab shows and their order. They start in your addon account\'s order.</p>';
    var tb = el('div', 'seasons'); rp.appendChild(tb);
    browseTypes().forEach(function (t) {
      var c = el('div', 'chip' + (t === et ? ' on' : ''), typeLabel(t)); c.setAttribute('data-f', ''); c.id = 'rt-' + t;
      c.onclick = function () { S.rowsEditType = t; render(); setTimeout(function () { setFocus($('#rt-' + t)); }, 40); };
      tb.appendChild(c);
    });
    var list = rowsFor(et);
    list.forEach(function (d, i) {
      var line = el('div', 'rowcfg' + (d.on ? '' : ' off'));
      line.appendChild(el('div', 'n', esc(d.title)));
      function again(id) { saveRows(et, list); render(); setTimeout(function () { var e = $('#' + id); if (e) setFocus(e); }, 40); }
      var on = button(d.on ? 'Shown' : 'Hidden', d.on, function () { d.on = !d.on; again('rc-on-' + i); }); on.id = 'rc-on-' + i;
      var up = button('▲', false, function () { if (i > 0) { list.splice(i - 1, 0, list.splice(i, 1)[0]); again('rc-up-' + (i - 1)); } }); up.id = 'rc-up-' + i;
      var dn = button('▼', false, function () { if (i < list.length - 1) { list.splice(i + 1, 0, list.splice(i, 1)[0]); again('rc-dn-' + (i + 1)); } }); dn.id = 'rc-dn-' + i;
      line.appendChild(on); line.appendChild(up); line.appendChild(dn);
      rp.appendChild(line);
    });
    var rs = button('Back to the account order', false, function () { delete S.rows[et]; save('rows', S.rows); render(); }); rs.style.marginTop = '14px'; rp.appendChild(rs);

    var pl = el('div', 'panel'); inner.appendChild(pl);
    pl.innerHTML = '<h3>Playback</h3><p>Subtitle language: <b id="sl">' + esc(S.subLang) + '</b></p>';
    [['eng', 'English'], ['off', 'Off'], ['spa', 'Spanish'], ['fre', 'French'], ['ger', 'German'], ['pol', 'Polish'], ['por', 'Portuguese']].forEach(function (l) {
      var b = button(l[1], l[0] === S.subLang, function () { S.subLang = l[0]; save('subLang', l[0]); render(); });
      b.style.margin = '0 12px 12px 0'; pl.appendChild(b);
    });
    var ap = el('p', '', 'Play automatically: skip the list of sources and start the one you used last time for that show, or the first one (in your addon order).');
    pl.appendChild(ap);
    pl.appendChild(button(S.autoSource ? 'Play automatically: On' : 'Play automatically: Off', S.autoSource, function () { S.autoSource = !S.autoSource; save('autoSource', S.autoSource); render(true); }));
    var anp = el('p', '', 'Next episode: when an episode ends, the next one starts after a 10 second countdown (OK to start it now, BACK to stay).');
    anp.style.marginTop = '18px'; pl.appendChild(anp);
    pl.appendChild(button(S.autoNext ? 'Next episode by itself: On' : 'Next episode by itself: Off', S.autoNext, function () { S.autoNext = !S.autoNext; save('autoNext', S.autoNext); render(true); }));
    var svp = el('p', '', 'Screensaver: when nothing is playing and the remote hasn\'t been touched for a while, show a dimmed clock and artwork (it also protects OLED screens).');
    svp.style.marginTop = '18px'; pl.appendChild(svp);
    [[0, 'Off'], [5, '5 min'], [10, '10 min'], [20, '20 min']].forEach(function (o) {
      var b = button(o[1], S.saverMin === o[0], function () { S.saverMin = o[0]; save('saverMin', o[0]); render(true); });
      b.style.margin = '0 12px 12px 0'; pl.appendChild(b);
    });
    var hp = el('div', 'panel'); inner.appendChild(hp);
    hp.innerHTML = '<h3>Help</h3><p>Something not working? Ask for help and Eoin gets a message. He can look at this TV and fix it from his phone. Nothing is sent from this TV unless you ask.</p>' +
      '<p class="supstate">' + ((Sup.okAt && Date.now() - Sup.okAt < 70000) ? '● Connected: Eoin can reach this TV' : (Sup.fails ? '○ Can\'t reach Eoin\'s server right now (check the internet)' : '○ Connecting…')) + '</p>';
    hp.appendChild(button(Sup.help ? 'Help is on the way' : 'Ask for help', true, function () { go('help'); }));
    var ab = el('div', 'panel'); inner.appendChild(ab);
    ab.innerHTML = '<h3>About</h3><p>Nexus TV ' + VERSION + ' for Samsung (TizenBrew). It updates itself: new versions load automatically from GitHub.</p>';
    var clr = button('Clear watch progress', false, function () { S.progress = {}; save('progress', {}); toast('Cleared'); });
    ab.appendChild(clr);
    settingsSidebar(v, sc, inner);
  };
  // Settings: categories down the left (like the PC and phone), only the chosen one on the right.
  var SET_CATS = [['Look & themes', /^(Theme|Customise|Home rows)/], ['Addon account', /^(Addon account|Addons)/], ['Live TV', /^Live TV/],
    ['Playback', /^Playback/], ['Remote & phone', /^Control from your phone/], ['Profiles', /^Profiles/], ['Help', /^(Help|This TV)/], ['About', /^(Nexus TV|About)/]];
  function settingsSidebar(v, sc, inner) {
    var panels = Array.prototype.slice.call(inner.children);
    panels.forEach(function (pn) {
      var h = pn.querySelector('h3'), t = h ? h.textContent : '';
      pn._cat = 0; SET_CATS.forEach(function (c, i) { if (c[1].test(t)) pn._cat = i; });
    });
    var wrap = el('div', 'set-wrap'), nav = el('div', 'set-nav');
    v.removeChild(sc); wrap.appendChild(nav); wrap.appendChild(sc); v.appendChild(wrap);
    var items = [];
    function show(i) {
      S.setCat = i;
      panels.forEach(function (pn) { pn.style.display = pn._cat === i ? '' : 'none'; });
      items.forEach(function (it, j) { it.classList.toggle('on', j === i); });
      inner._y = 0; inner.style.transform = '';
    }
    SET_CATS.forEach(function (c, i) {
      var it = el('div', 'set-item', c[0]); it.setAttribute('data-f', ''); it.id = 'set-cat-' + i;
      it.onfocusin2 = function () { if (S.setCat !== i) show(i); };
      it.onclick = function () { show(i); var f = Array.prototype.filter.call(inner.querySelectorAll('[data-f]'), function (x) { return x.offsetParent !== null; })[0]; if (f) setFocus(f); };
      nav.appendChild(it); items.push(it);
    });
    show(S.setCat || 0);
  }
  // Help: what someone at the TV sees after asking. The request goes straight to Eoin's phone.
  VIEWS.help = function (v) {
    askHelp('Asked for help on the TV');
    var t = new Date(Sup.help.at), hh = (t.getHours() < 10 ? '0' : '') + t.getHours() + ':' + (t.getMinutes() < 10 ? '0' : '') + t.getMinutes();
    var h = el('div', 'helpview');
    h.innerHTML = '<div class="hi">?</div><h2>Help is on the way</h2><p>Eoin has been sent a message. He can look at this TV and fix it from his phone. You don\'t need to do anything else.</p>' +
      '<div class="state"><i></i>' + (Sup.help.sent ? 'Eoin has been told · asked at ' + hh : 'Sending to Eoin… (asked at ' + hh + ')') + '</div>';
    var row = el('div', 'dbtns');
    row.appendChild(button('Back to what I was watching', true, function () { back(); }));
    row.appendChild(button('Cancel the request', false, function () { cancelHelp(); toast('Request cancelled'); back(); }));
    h.appendChild(row); v.appendChild(h);
    setTimeout(function () { setFocus(row.firstChild); }, 60);
  };
  // Blue button: a quick panel from anywhere (help is always one press away).
  function quickPanel() {
    if ($('.qpanel')) return;
    var d = el('div', 'dialog qpanel');
    d.appendChild(el('h3', '', 'NEXUS'));
    [['Home', function () { stack = [{ view: 'home', params: {} }]; render(); }],
     ['Search', function () { stack = [{ view: 'home', params: {} }]; go('search'); }]]
      .concat(S.iptv && S.iptv.on ? [['Live TV', function () { S.tab = 'live'; save('tab', 'live'); stack = [{ view: 'home', params: {} }]; render(); }]] : [])
      .concat([['Settings', function () { stack = [{ view: 'home', params: {} }]; go('settings'); }]])
      .forEach(function (o) { d.appendChild(button(o[0], false, function () { closeModal(); o[1](); })); });
    var help = button(Sup.help ? 'Help is on the way' : 'Something not working? Ask for help', true, function () { closeModal(); go('help'); });
    help.classList.add('help'); d.appendChild(help);
    showModal(d);
  }

  // ---- Modal ------------------------------------------------------------------------------------
  var modalPrevFocus = null;
  function showModal(node) {
    var m = $('#modal'); m.innerHTML = ''; m.appendChild(node); m.classList.remove('hidden');
    modalPrevFocus = F.cur; F.scope = m;
    setTimeout(function () { if (F.scope === m && (!F.cur || !m.contains(F.cur))) setFocus(focusables()[0]); }, 20);
  }
  function modal(title, text, opts) {
    var d = el('div', 'dialog'); d.innerHTML = '<h3>' + esc(title) + '</h3>' + (text ? '<p>' + esc(text) + '</p>' : '');
    var o = el('div', 'opts'); d.appendChild(o);
    opts.forEach(function (x) { o.appendChild(button(x.label, x.primary, x.act)); });
    showModal(d);
  }
  function closeModal() {
    var m = $('#modal'); m.classList.add('hidden'); m.innerHTML = ''; F.scope = null;
    if (!$('#player').classList.contains('hidden') && (P.on || L.full)) { F.scope = $('#player'); return; }
    if (modalPrevFocus && document.body.contains(modalPrevFocus)) setFocus(modalPrevFocus); else setFocus(focusables()[0]);
  }

  // ---- Profiles -----------------------------------------------------------------------------------
  // Optional (Settings › Profiles). Each profile has its own Continue Watching, theme and searches.
  // Kids profiles keep Settings behind the PIN, and need it to switch to a grown-up profile.
  var PROF_COLOURS = ['#E50914', '#2F7BFF', '#1DB954', '#FFB020', '#B06BFF', '#FF5A8A'];
  function profAvatar(p, big) {
    return '<i class="pf-av' + (big ? ' big' : '') + '" style="background:' + esc(p.color || '#E50914') + '">' + esc((p.name || '?').charAt(0).toUpperCase()) + '</i>';
  }
  function askPin(why, then) {
    if (!PROF.pin) { then(); return; }
    var d = el('div', 'dialog'); d.innerHTML = '<h3>Enter the PIN</h3><p>' + esc(why) + '</p>';
    var i = el('input'); i.type = 'password'; i.inputMode = 'numeric'; i.placeholder = 'PIN'; i.setAttribute('data-f', ''); i.maxLength = 8;
    i.onclick = function () { i.focus(); };
    function check() { if (i.value === PROF.pin) { closeModal(); S.pinOk = Date.now(); then(); } else { i.value = ''; toast('That PIN isn\'t right'); } }
    i.onkeydown = function (e) { if (e.keyCode === 13 || e.keyCode === 65376) { e.preventDefault(); i.blur(); check(); } };
    d.appendChild(i);
    var o = el('div', 'opts'); o.appendChild(button('OK', true, check)); o.appendChild(button('Cancel', false, closeModal)); d.appendChild(o);
    showModal(d);
  }
  function switchProfile(id) {
    if (id === PROF.cur) return;
    var from = profNow(), to = PROF.list.filter(function (x) { return x.id === id; })[0]; if (!to) return;
    function go2() {
      PROF.cur = id; try { localStorage.setItem('nx.profLast', id); } catch (e) {}
      S.progress = load('progress', {}); S.themeChoices = load('themeChoices', {}); S.intro = load('intro', {}); S.pinOk = 0;
      var tb = load('themeBase', null);
      setTheme(tb && tb.folder ? tb : NEXUS_THEME);
      paintProfPill();
      if (P.on) stopPlayer(); if (L.cur) stopLive();
      stack = [{ view: 'home', params: {} }]; render();
      toast('Hi ' + to.name);
    }
    if (from && from.kids && !to.kids && !(S.pinOk && Date.now() - S.pinOk < 600000)) askPin('Switching to ' + to.name + ' needs the PIN.', go2); else go2();
  }
  function profilePicker() {
    if (!PROF.on || PROF.list.length < 2) return;
    var d = el('div', 'dialog profpick'); d.innerHTML = '<h3>Who\'s watching?</h3>';
    var row = el('div', 'pf-row'); d.appendChild(row);
    PROF.list.forEach(function (p) {
      var b = el('div', 'pf-pick' + (p.id === PROF.cur ? ' on' : ''), profAvatar(p, true) + '<span>' + esc(p.name) + (p.kids && !/kid/i.test(p.name) ? ' · Kids' : '') + '</span>');
      b.setAttribute('data-f', ''); b.id = 'pf-' + p.id;
      b.onclick = function () { closeModal(); switchProfile(p.id); };
      row.appendChild(b);
    });
    showModal(d);
    setTimeout(function () { var cur = $('#pf-' + PROF.cur); if (cur) setFocus(cur); }, 40);
  }
  function paintProfPill() {
    var pill = $('.syspill'), b = $('#sp-prof');
    if (!PROF.on) { if (b) b.remove(); return; }
    if (!b && pill) { b = el('span', 'sp-search sp-prof'); b.id = 'sp-prof'; b.setAttribute('data-f', ''); b.onclick = function () { profilePicker(); }; pill.insertBefore(b, pill.firstChild); }
    if (b) b.innerHTML = profAvatar(profNow()) + esc(profNow().name);
  }
  function profilesPanel(inner) {
    var pp = el('div', 'panel'); inner.appendChild(pp);
    pp.innerHTML = '<h3>Profiles</h3><p>Give each person their own Continue Watching, theme and searches. Off: everyone shares one, like now. The first profile is the one that uses your addon account\'s watch progress.</p>';
    pp.appendChild(button(PROF.on ? 'Profiles: On' : 'Profiles: Off', PROF.on, function () {
      PROF.on = !PROF.on; if (!PROF.on && PROF.cur !== 'main') { switchProfile('main'); }
      saveProf(); paintProfPill(); render(true);
    }));
    if (!PROF.on) return;
    PROF.list.forEach(function (p, i) {
      var line = el('div', 'rowcfg pf-line'); line.appendChild(el('div', 'n', profAvatar(p) + esc(p.name) + (p.id === PROF.cur ? '  (watching now)' : '')));
      var kid = button(p.kids ? 'Kids: On' : 'Kids: Off', !!p.kids, function () { if (p.id === 'main') { toast('The first profile can\'t be a kids profile'); return; } p.kids = !p.kids; saveProf(); render(true); }); kid.id = 'pf-kid-' + i;
      line.appendChild(kid);
      if (p.id !== 'main') {
        var rm = button('Remove', false, function () {
          modal('Remove ' + p.name + '?', 'Their Continue Watching and theme on this TV are deleted.', [{ label: 'Remove', primary: true, act: function () {
            closeModal(); if (PROF.cur === p.id) switchProfile('main');
            Object.keys(localStorage).forEach(function (k) { if (k.indexOf('nx.p.' + p.id + '.') === 0) localStorage.removeItem(k); });
            PROF.list = PROF.list.filter(function (x) { return x.id !== p.id; }); saveProf(); render(true);
          } }, { label: 'Keep', act: closeModal }]);
        }); rm.id = 'pf-rm-' + i; line.appendChild(rm);
      }
      pp.appendChild(line);
    });
    if (PROF.list.length < 6) {
      var nm = el('input'); nm.type = 'text'; nm.placeholder = 'New profile name'; nm.setAttribute('data-f', ''); nm.maxLength = 20;
      nm.onclick = function () { nm.focus(); }; nm.onkeydown = function (e) { if (e.keyCode === 13 || e.keyCode === 65376) { e.preventDefault(); nm.blur(); } };
      nm.style.marginTop = '16px'; pp.appendChild(nm);
      pp.appendChild(button('Add profile', true, function () {
        var n = nm.value.trim(); if (!n) { toast('Type a name first'); return; }
        PROF.list.push({ id: 'p' + Date.now().toString(36), name: n, color: PROF_COLOURS[PROF.list.length % PROF_COLOURS.length] });
        saveProf(); toast('Added ' + n); render(true);
      }));
    }
    var pin = el('p', '', 'PIN for kids profiles: ' + (PROF.pin ? 'set. Kids need it for Settings and to switch to a grown-up profile.' : 'not set (kids profiles aren\'t locked).'));
    pin.style.marginTop = '20px'; pp.appendChild(pin);
    var pi = el('input'); pi.type = 'password'; pi.inputMode = 'numeric'; pi.placeholder = 'New PIN (4 to 8 digits)'; pi.setAttribute('data-f', ''); pi.maxLength = 8;
    pi.onclick = function () { pi.focus(); }; pi.onkeydown = function (e) { if (e.keyCode === 13 || e.keyCode === 65376) { e.preventDefault(); pi.blur(); } };
    pp.appendChild(pi);
    pp.appendChild(button(PROF.pin ? 'Change PIN' : 'Set PIN', false, function () {
      if (!/^\d{4,8}$/.test(pi.value)) { toast('Use 4 to 8 digits'); return; }
      PROF.pin = pi.value; saveProf(); toast('PIN saved'); render(true);
    }));
    if (PROF.pin) pp.appendChild(button('Remove PIN', false, function () { PROF.pin = ''; saveProf(); toast('PIN removed'); render(true); }));
  }

  // ---- Live TV (IPTV) ----------------------------------------------------------------------------
  // Optional: your own M3U links become a Live TV tab with a TV-box guide. The guide plays the channel
  // you're on in a little preview window; OK takes it full screen, BACK drops back to the guide.
  S.iptv = load('iptv', { on: false, lists: [], favs: [] });
  var L = { chans: [], guide: {}, loading: false, err: '', at: 0, row: 0, t: 0, win: 0, group: null, cur: null, mini: false, full: false, digits: '', pv: 0, bt: 0 };
  var LPX = 1380 / 120;          // guide scale: two hours across
  var LROWS = 6;
  function saveIptv() { save('iptv', S.iptv); }
  function hhmm(t) { var d = new Date(t); return (d.getHours() < 10 ? '0' : '') + d.getHours() + ':' + (d.getMinutes() < 10 ? '0' : '') + d.getMinutes(); }
  function xdec(s) { return String(s || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;|&#39;/g, "'").replace(/&amp;/g, '&').trim(); }
  function norm(s) { return String(s || '').toLowerCase().replace(/[^a-z0-9]/g, ''); }
  function parseM3u(list, text, start) {
    var out = [], epg = [], info = null, grp = null, i = 0, attr = /([\w-]+)="([^"]*)"/g, m;
    text.split(/\r?\n/).forEach(function (raw) {
      var line = raw.trim(); if (!line) return;
      if (line.indexOf('#EXTM3U') === 0) { while ((m = attr.exec(line))) if (/^(url-tvg|x-tvg-url|tvg-url)$/.test(m[1])) epg = epg.concat(m[2].split(',').map(function (x) { return x.trim(); }).filter(Boolean)); return; }
      if (line.indexOf('#EXTINF') === 0) { info = line; return; }
      if (line.indexOf('#EXTGRP:') === 0) { grp = line.slice(8).trim(); return; }
      if (line.charAt(0) === '#') return;
      var a = {}, inf = info || ''; attr.lastIndex = 0;
      while ((m = attr.exec(inf))) a[m[1].toLowerCase()] = m[2];
      var q = inf.lastIndexOf('",'), name = (q >= 0 ? inf.slice(q + 2) : inf.slice(inf.indexOf(',') + 1)).trim() || a['tvg-name'] || 'Channel ' + (i + 1);
      out.push({ key: list.id + '|' + i, num: +a['tvg-chno'] || 0, name: name, logo: a['tvg-logo'] || '', group: a['group-title'] || grp || 'Other', url: line, tvg: a['tvg-id'] || a['tvg-name'] || name });
      i++; info = null; grp = null;
    });
    // Your choices from the channel picker: groups to bring in (none set = all) and single channels left out.
    var gs = list.groups ? {} : null; (list.groups || []).forEach(function (g) { gs[g] = 1; });
    var hid = {}; (list.hidden || []).forEach(function (h) { hid[h] = 1; });
    var all = out;
    out = out.filter(function (c) { return (!gs || gs[c.group]) && !hid[c.group + '\u0001' + c.name]; });
    out.forEach(function (c, j) { if (!c.num) c.num = start + j + 1; });
    return { chans: out, epg: epg, all: all };
  }
  function fetchText(url) {
    return fetch(url).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.arrayBuffer();
    }).then(function (b) {
      var u = new Uint8Array(b);
      if (u[0] === 0x1f && u[1] === 0x8b) {
        if (typeof DecompressionStream === 'undefined') throw new Error('this TV can\'t unzip .gz guides; use a plain .xml link');
        return new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
      }
      return new TextDecoder('utf-8').decode(u);
    });
  }
  function xmltvTime(s) {
    var m = /^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)?\s*([+-]\d{4})?/.exec(String(s).trim()); if (!m) return 0;
    var t = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0));
    if (m[7]) { var sg = m[7].charAt(0) === '-' ? -1 : 1; t -= sg * (+m[7].slice(1, 3) * 60 + +m[7].slice(3, 5)) * 60000; }
    return t;
  }
  // Big guides are scanned a slice at a time so the TV stays responsive.
  function parseXmltv(text, chans, done) {
    var by = {}; chans.forEach(function (c) { (by[c.tvg.toLowerCase()] = by[c.tvg.toLowerCase()] || []).push(c); var n = norm(c.name); (by[n] = by[n] || []).push(c); });
    var ids = {}, out = {}, from = Date.now() - 3 * 3600000, to = Date.now() + 26 * 3600000;
    var reC = /<channel\s+id="([^"]*)"[^>]*>([\s\S]*?)<\/channel>/g, m;
    while ((m = reC.exec(text))) {
      var hit = by[m[1].toLowerCase()], dn = /<display-name[^>]*>([^<]*)</g, d;
      while (!hit && (d = dn.exec(m[2]))) hit = by[norm(xdec(d[1]))] || by[xdec(d[1]).toLowerCase()];
      if (hit) ids[m[1]] = hit;
    }
    var reP = /<programme\s([^>]*)>([\s\S]*?)<\/programme>/g;
    (function slice() {
      var n = 0;
      while (n++ < 1500 && (m = reP.exec(text))) {
        var at = m[1], ch = (/channel="([^"]*)"/.exec(at) || [])[1] || '';
        var ours = ids[ch] || by[ch.toLowerCase()]; if (!ours) continue;
        var s = xmltvTime((/start="([^"]*)"/.exec(at) || [])[1] || ''), e = xmltvTime((/stop="([^"]*)"/.exec(at) || [])[1] || '') || s + 1800000;
        if (!s || s > to || e < from) continue;
        var p = { s: s, e: e, title: xdec((/<title[^>]*>([\s\S]*?)<\/title>/.exec(m[2]) || [])[1]), desc: xdec((/<desc[^>]*>([\s\S]*?)<\/desc>/.exec(m[2]) || [])[1]), cat: xdec((/<category[^>]*>([\s\S]*?)<\/category>/.exec(m[2]) || [])[1]) };
        ours.forEach(function (c) { (out[c.key] = out[c.key] || []).push(p); });
      }
      if (m) return setTimeout(slice, 0);
      Object.keys(out).forEach(function (k) { out[k].sort(function (a, b) { return a.s - b.s; }); });
      done(out);
    })();
  }
  function liveLoad(force) {
    if (L.loading || (!force && L.at && Date.now() - L.at < 3 * 3600000 && L.chans.length)) return;
    var lists = S.iptv.lists.slice(); if (!lists.length) { L.chans = []; L.guide = {}; return; }
    L.loading = true; L.err = ''; liveRefresh();
    var chans = [], guideJobs = [];
    lists.reduce(function (pr, l) {
      return pr.then(function () {
        return fetchText(l.url).then(function (t) {
          L.raw = L.raw || {}; L.raw[l.id] = t;
          var r = parseM3u(l, t, chans.length); chans = chans.concat(r.chans);
          var g = l.epg ? [l.epg] : r.epg; if (g.length) guideJobs.push({ urls: g, chans: r.chans, name: l.name });
        }).catch(function (e) { L.err = l.name + ': ' + e.message; report('iptv', 'Playlist ' + l.name + ' failed: ' + e.message); });
      });
    }, Promise.resolve()).then(function () {
      L.chans = chans; L.at = Date.now(); liveRefresh();
      var guide = {};
      return guideJobs.reduce(function (pr, j) {
        return pr.then(function () {
          return j.urls.reduce(function (p2, u) { return p2.catch(function () { return fetchText(u); }); }, Promise.reject())
            .then(function (t) { return new Promise(function (res) { parseXmltv(t, j.chans, function (g) { Object.keys(g).forEach(function (k) { guide[k] = g[k]; }); res(); }); }); })
            .catch(function (e) { L.err = j.name + ' guide: ' + e.message; });
        });
      }, Promise.resolve()).then(function () { L.guide = guide; });
    }).then(function () { L.loading = false; liveRefresh(); });
  }
  function nowNext(c, at) {
    var g = L.guide[c.key] || [], t = at || Date.now();
    for (var i = 0; i < g.length; i++) if (t >= g[i].s && t < g[i].e) return [g[i], g[i + 1]];
    for (i = 0; i < g.length; i++) if (g[i].s > t) return [null, g[i]];
    return [null, null];
  }
  function liveShown() {
    var g = L.group || (S.iptv.favs.length ? 'fav' : 'all');
    if (g === 'fav') return L.chans.filter(function (c) { return S.iptv.favs.indexOf(c.key) >= 0; });
    if (g === 'all') return L.chans;
    return L.chans.filter(function (c) { return c.group === g; });
  }
  // Redraw the guide in place: build the new one off-screen and swap it in, with no page fade and no
  // blank frame (re-rendering the whole page on every press made the screen flash black).
  function liveRefresh() {
    var t = stack[stack.length - 1];
    if (!(t && t.view === 'home' && S.tab === 'live' && !L.full)) return;
    var v = $('#view'), old = v && $('.lv', v);
    if (!old) { var f0 = F.cur && !F.cur.dataset.auto && F.cur.id; render(); if (f0 && document.getElementById(f0)) setFocus(document.getElementById(f0)); return; }
    var f = F.cur && F.cur.id;
    var tmp = el('div'); liveView(tmp);
    var fresh = $('.lv', tmp); if (!fresh) return;
    v.replaceChild(fresh, old);
    var want = f && document.getElementById(f);
    if (want) setFocus(want, true);
  }

  // The preview window and full screen share the one video player.
  function livePlay(c, mode) {
    if (!c) return;
    if (NXA) {
      // Fire TV: no little preview (the web view can't play most streams); full screen goes to the shell's player.
      L.cur = c; S.iptv.last = c.key; saveIptv();
      if (mode !== 'full') return;
      L.full = true; L.native = true;
      NXA.play(JSON.stringify({ url: c.url, title: (c.num ? c.num + '  ' : '') + c.name, start: 0, live: true }));
      return;
    }
    if (P.on) { video.pause(); P.on = false; clearInterval(P.saveTimer); }
    var pl = $('#player');
    if (!L.cur || L.cur.key !== c.key) {
      if (L.cur) L.prev = L.cur.key; // for flipping back
      L.cur = c; S.iptv.last = c.key; saveIptv();
      $('#playerMsg').classList.add('hidden'); $('#spinner').classList.remove('hidden');
      Array.prototype.slice.call(video.querySelectorAll('track')).forEach(function (t) { t.remove(); });
      video.src = c.url; video.play().catch(function () {});
      slog('Live: ' + c.name);
    }
    pl.classList.remove('hidden'); pl.classList.add('live');
    L.mini = mode === 'mini'; L.full = mode === 'full';
    pl.classList.toggle('mini', L.mini);
    var pm = $('#playerMsg'); if (!pm.classList.contains('hidden')) pm.innerHTML = L.mini ? 'Channel not available' : 'This channel isn\'t working right now.<br>▲ ▼ to change channel · BACK for the guide';
    if (L.mini) {
      var box = $('#lv-prev');
      if (box) { var r = box.getBoundingClientRect(); pl.style.left = r.left + 'px'; pl.style.top = r.top + 'px'; pl.style.width = r.width + 'px'; pl.style.height = r.height + 'px'; }
    } else { pl.style.left = pl.style.top = pl.style.width = pl.style.height = ''; F.scope = pl; if (F.cur) F.cur.classList.remove('focus'); liveBanner(); }
  }
  function liveFull() { var c = liveShown()[L.row]; if (c) livePlay(c, 'full'); }
  function liveMini() {
    L.full = false; F.scope = null;
    var sh = liveShown(), i = L.cur ? sh.map(function (c) { return c.key; }).indexOf(L.cur.key) : -1; if (i >= 0) L.row = i;
    render(); var g = $('#lv-grid'); if (g) setFocus(g);
    if (L.cur) livePlay(L.cur, 'mini');
  }
  function stopLive() {
    if (!L.cur && !L.mini && !L.full) return;
    clearTimeout(L.pv);
    var pl = $('#player'); pl.classList.remove('live', 'mini'); pl.style.left = pl.style.top = pl.style.width = pl.style.height = '';
    if (!P.on) { video.pause(); video.removeAttribute('src'); video.load(); pl.classList.add('hidden'); }
    L.cur = null; L.mini = L.full = false; F.scope = null;
  }
  function liveStep(d) {
    var sh = liveShown(); if (!sh.length) return;
    var i = L.cur ? sh.map(function (c) { return c.key; }).indexOf(L.cur.key) : L.row;
    i = ((i < 0 ? 0 : i) + d + sh.length) % sh.length; L.row = i;
    livePlay(sh[i], 'full');
  }
  function liveBanner() {
    var pl = $('#player'), b = $('#lv-banner');
    if (!b) { b = el('div'); b.id = 'lv-banner'; pl.appendChild(b); }
    var c = L.cur; if (!c) return;
    var nn = nowNext(c), cur = nn[0], nx = nn[1], fav = S.iptv.favs.indexOf(c.key) >= 0, now = Date.now();
    b.innerHTML = '<div class="num">' + c.num + '</div><div class="logo">' + (c.logo ? '<img src="' + esc(c.logo) + '">' : esc(c.name.slice(0, 3))) + '</div>' +
      '<div class="txt"><div class="ch">' + (fav ? '★ ' : '') + esc(c.name) + ' · ' + esc(c.group) + '</div><div class="ti">' + esc(cur ? cur.title : 'Live') + '</div>' +
      (cur ? '<div class="pr"><span>' + hhmm(cur.s) + '</span><i><b style="width:' + Math.min(100, (now - cur.s) / (cur.e - cur.s) * 100) + '%"></b></i><span>' + hhmm(cur.e) + '</span></div>' : '') +
      (nx ? '<div class="nx">Next  ' + hhmm(nx.s) + '  ' + esc(nx.title) + '</div>' : '') + '</div><div class="clk">' + hhmm(now) + '<small>▲▼ channels · OK info · MENU favourite · BACK guide</small></div>';
    b.classList.add('on'); clearTimeout(L.bt); L.bt = setTimeout(function () { b.classList.remove('on'); }, 5000);
  }
  function liveKey(k) {
    if (k >= 48 && k <= 57) { liveDigit(k - 48); return true; }
    switch (k) {
      case 38: case 427: liveStep(1); return true;
      case 40: case 428: liveStep(-1); return true;
      case 13: case 457: case 37: case 39: liveBanner(); return true;
      case 10190: if (L.prev) { var p = L.chans.filter(function (c) { return c.key === L.prev; })[0]; L.prev = L.cur && L.cur.key; if (p) livePlay(p, 'full'); } return true;
      case 10252: case 19: case 415: if (video.paused) video.play(); else video.pause(); return true;
      case 406: liveMenu(); return true;
    }
    return false;
  }
  // MENU while watching a channel: favourite it, or flip back to the last one.
  function liveMenu() {
    var c = L.cur; if (!c) return;
    var fav = S.iptv.favs.indexOf(c.key) >= 0, pc = L.prev && L.chans.filter(function (x) { return x.key === L.prev; })[0];
    var opts = [{ label: fav ? 'Remove ' + c.name + ' from favourites' : '★ Add ' + c.name + ' to favourites', act: function () { closeModal(); favToggle(c); liveBanner(); } }];
    if (pc) opts.push({ label: 'Back to ' + pc.name, act: function () { closeModal(); livePlay(pc, 'full'); } });
    opts.push({ label: 'Sleep timer' + (P.sleepAt ? ' (' + sleepLabel() + ')' : ''), act: function () { closeModal(); sleepMenu(); } });
    opts.push({ label: 'Close', act: function () { closeModal(); } });
    modal(c.num + '  ' + c.name, 'Tip: press BACK twice quickly to flip back to the last channel.', opts);
  }
  function liveDigit(d) {
    L.digits = (L.digits + d).slice(-4);
    var o = $('#lv-digits'); if (!o) { o = el('div'); o.id = 'lv-digits'; document.body.appendChild(o); }
    o.textContent = L.digits; o.className = 'on';
    clearTimeout(L.dt); L.dt = setTimeout(function () {
      var n = +L.digits; L.digits = ''; o.className = '';
      var sh = liveShown(), i = -1; sh.forEach(function (c, j) { if (c.num === n && i < 0) i = j; });
      if (i < 0) { sh = L.chans; L.group = 'all'; sh.forEach(function (c, j) { if (c.num === n && i < 0) i = j; }); }
      if (i < 0) { toast('No channel ' + n); return; }
      L.prev = L.cur && L.cur.key; L.row = i;
      if (L.full) livePlay(sh[i], 'full'); else { liveRefresh(); schedulePreview(); }
    }, 1400);
  }
  function schedulePreview() {
    clearTimeout(L.pv);
    L.pv = setTimeout(function () { var c = liveShown()[L.row]; var t = stack[stack.length - 1]; if (c && !L.full && t.view === 'home' && S.tab === 'live') livePlay(c, 'mini'); }, 900);
  }

  function liveView(v) {
    var lv = el('div', 'lv'); v.appendChild(lv);
    if (!S.iptv.lists.length) {
      lv.appendChild(el('div', 'empty', 'No IPTV playlists yet. Add your M3U link in Settings › Live TV, or on your phone in Nexus › Movies & TV › Live TV and press Send to TV.'));
      var b = button('Open Settings', true, function () { stack = [{ view: 'home', params: {} }]; go('settings'); }); b.style.margin = '20px 80px'; lv.appendChild(b);
      return;
    }
    liveLoad(false);
    if (!L.chans.length) { lv.appendChild(el('div', 'empty', L.loading ? 'Loading channels…' : (L.err || 'No channels in your playlists.'))); return; }
    var sh = liveShown(); if (L.row >= sh.length) L.row = Math.max(0, sh.length - 1);
    var now = Date.now();
    if (!L.t || L.t < now - 6 * 3600000) L.t = now;
    var half = 1800000, w0 = Math.floor(now / half) * half;
    if (!L.win || L.win < w0 - 6 * 3600000) L.win = w0;
    if (L.t < L.win) L.win = Math.floor(L.t / half) * half;
    if (L.t >= L.win + 7200000 - 15 * 60000) L.win = Math.floor(L.t / half) * half - half;
    if (L.win < w0 - 3 * 3600000) L.win = w0 - 3 * 3600000;

    // Top: what's selected, with the live preview on the right.
    var c = sh[L.row], sel = c && selProg(c);
    var info = el('div', 'lv-info'); lv.appendChild(info);
    if (c) {
      var fav = S.iptv.favs.indexOf(c.key) >= 0;
      info.innerHTML = '<div class="lv-l"><div class="lv-ch">' + (c.logo ? '<img src="' + esc(c.logo) + '">' : '') + '<span>' + c.num + '  ' + (fav ? '★ ' : '') + esc(c.name) + '</span></div>' +
        '<div class="lv-ti">' + esc(sel ? sel.title : 'No guide info') + '</div>' +
        (sel ? '<div class="lv-tm">' + hhmm(sel.s) + ' – ' + hhmm(sel.e) + (sel.cat ? ' · ' + esc(sel.cat) : '') + (sel.s > now ? ' · starts in ' + Math.round((sel.s - now) / 60000) + ' min' : '') + '</div>' +
          (now >= sel.s && now < sel.e ? '<div class="lv-pg"><b style="width:' + ((now - sel.s) / (sel.e - sel.s) * 100) + '%"></b></div>' : '') + '<div class="lv-ds">' + esc(sel.desc || '') + '</div>' : '') +
        '<div class="lv-hint">OK watch · ▲▼ channels · ◀▶ guide · ' + 'yellow or ▶‖ ★ ' + (fav ? 'unfavourite' : 'favourite') + ' · 0-9 channel number</div></div>' +
        '<div class="lv-prev" id="lv-prev"><span>' + (L.cur && L.cur.key === c.key ? '' : 'Preview') + '</span></div>';
    }

    // Groups
    var gw = el('div', 'lv-groups'); lv.appendChild(gw); var gs = el('div', 'track'); gw.appendChild(gs);
    var groups = []; if (S.iptv.favs.length) groups.push(['fav', '★ Favourites']); groups.push(['all', 'All']);
    var seen = {}; L.chans.forEach(function (x) { if (!seen[x.group]) { seen[x.group] = 1; groups.push([x.group, x.group]); } });
    var curG = L.group || (S.iptv.favs.length ? 'fav' : 'all');
    groups.slice(0, 40).forEach(function (g, i) {
      var t = el('div', 'lv-g' + (g[0] === curG ? ' on' : ''), esc(g[1])); t.setAttribute('data-f', ''); t.id = 'lvg-' + i;
      t.onclick = function () { L.group = g[0]; L.row = 0; liveRefresh(); var gr = $('#lv-grid'); if (gr) setFocus(gr); schedulePreview(); };
      gs.appendChild(t);
    });
    if (L.loading) gw.appendChild(el('div', 'lv-load', 'Updating…'));

    // Guide grid: a few rows around the selected channel; drawn fresh on each press (cheap).
    var grid = el('div', 'lv-grid'); grid.id = 'lv-grid'; grid.setAttribute('data-f', ''); lv.appendChild(grid);
    var times = '<div class="lv-times"><div class="lv-date">' + new Date(L.win).toDateString().slice(0, 10) + '</div><div class="lv-tl">';
    for (var i = 0; i < 4; i++) times += '<span style="left:' + (i * 30 * LPX) + 'px">' + hhmm(L.win + i * half) + '</span>';
    grid.innerHTML = times + '</div></div>';
    var first = Math.max(0, Math.min(L.row - 2, sh.length - LROWS)), end = L.win + 7200000;
    for (var r = first; r < Math.min(sh.length, first + LROWS); r++) {
      var ch = sh[r], row = el('div', 'lv-row' + (r === L.row ? ' sel' : ''));
      var h = '<div class="lv-cc"><b>' + ch.num + '</b>' + (ch.logo ? '<img src="' + esc(ch.logo) + '">' : '') + '<span>' + (S.iptv.favs.indexOf(ch.key) >= 0 ? '★ ' : '') + esc(ch.name) + '</span></div><div class="lv-tl">';
      var progs = (L.guide[ch.key] || []).filter(function (p) { return p.e > L.win && p.s < end; });
      if (!progs.length) h += '<div class="lv-p' + (r === L.row ? ' on' : '') + '" style="left:0;width:1376px">' + esc(ch.name) + '</div>';
      progs.forEach(function (p) {
        var x = Math.max(0, (p.s - L.win) / 60000 * LPX), x2 = Math.min(1380, (p.e - L.win) / 60000 * LPX);
        var live = now >= p.s && now < p.e, on = r === L.row && sel === p;
        h += '<div class="lv-p' + (live ? ' live' : '') + (on ? ' on' : '') + '" style="left:' + x + 'px;width:' + Math.max(4, x2 - x - 4) + 'px">' + esc(p.title) + (live ? '<i style="width:' + ((now - p.s) / (p.e - p.s) * 100) + '%"></i>' : '') + '</div>';
      });
      row.innerHTML = h + '</div>';
      grid.appendChild(row);
    }
    var nx = (now - L.win) / 60000 * LPX; if (nx > 0 && nx < 1380) { var nl = el('div', 'lv-now'); nl.style.left = (380 + nx) + 'px'; grid.appendChild(nl); }

    grid._keys = function (k) {
      var list = liveShown(), cc = list[L.row];
      if (k >= 48 && k <= 57) { liveDigit(k - 48); return true; }
      if (k === 38 || k === 427) { if (L.row === 0 && k === 38) return false; L.row = Math.max(0, L.row - (k === 427 ? LROWS : 1)); }
      else if (k === 40 || k === 428) L.row = Math.min(list.length - 1, L.row + (k === 428 ? LROWS : 1));
      else if (k === 37 || k === 39) {
        var g = (L.guide[cc.key] || []), p = selProg(cc), i = g.indexOf(p);
        if (k === 39) { if (i >= 0 && g[i + 1]) L.t = g[i + 1].s; else L.t = Math.min(L.t + 1800000, now + 24 * 3600000); }
        else { L.t = i > 0 ? g[i - 1].s : L.t - 1800000; if (L.t < now - 3 * 3600000) L.t = now - 3 * 3600000; }
        liveRefresh(); return true;
      }
      else if (k === 13) {
        var sp = selProg(cc);
        if (sp && sp.s > now) { toast(sp.title + ' starts at ' + hhmm(sp.s)); return true; }
        L.prev = L.cur && L.cur.key; L.t = now; livePlay(cc, 'full'); return true;
      }
      else if (k === 403 || k === 405 || k === 10252) { favToggle(cc); return true; }
      else return false;
      liveRefresh(); schedulePreview(); return true;
    };
    grid.onclick = function () {};
    if (L.cur && !L.full) setTimeout(function () { if (L.cur && !L.full) livePlay(L.cur, 'mini'); }, 0);
    setTimeout(function () { if (!F.cur || F.cur.dataset.auto) { if (F.cur) delete F.cur.dataset.auto; setFocus(grid); if (!L.cur) schedulePreview(); } }, 45);
  }
  function selProg(c) {
    var g = L.guide[c.key] || [], t = L.t || Date.now();
    for (var i = 0; i < g.length; i++) if (t >= g[i].s && t < g[i].e) return g[i];
    for (i = 0; i < g.length; i++) if (g[i].s > t) return g[i];
    return null;
  }
  function favToggle(c) {
    var i = S.iptv.favs.indexOf(c.key);
    if (i >= 0) S.iptv.favs.splice(i, 1); else S.iptv.favs.push(c.key);
    saveIptv(); toast(i >= 0 ? 'Removed from favourites' : '★ Added ' + c.name + ' to favourites'); liveRefresh();
  }
  // This TV: what it's running and how its connection is doing. Shown here only; nothing is sent
  // anywhere unless you ask for help, or Eoin's support app asks this TV for it.
  function diagPanel(inner) {
    var d = el('div', 'panel'); inner.appendChild(d);
    var ago = function (t) { if (!t) return 'not yet'; var m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : Math.round(m / 60) + ' h ago'; };
    var lines = [
      ['Nexus TV', 'v' + VERSION + (NXA ? ' (Fire TV app)' : window.NX_BUNDLED ? ' (installed app, came with v' + window.NX_BUNDLED + ')' : ' (TizenBrew)')],
      ['TV', navigator.userAgent.replace(/.*(Tizen [\d.]+).*/, '$1').slice(0, 60) + ' · ' + window.screen.width + '×' + window.screen.height],
      ['Internet', navigator.onLine ? 'Connected' : 'No connection'],
      ['Addon account', S.auth.authKey ? 'Signed in' + (S.auth.email ? ' as ' + S.auth.email : '') + ' · synced ' + ago(S.lastSync) : 'Not signed in'],
      ['Addons', S.addons.length + ' (' + S.addons.map(function (a) { return a.name; }).slice(0, 4).join(', ') + (S.addons.length > 4 ? '…' : '') + ')'],
      ['Live TV', S.iptv && S.iptv.on ? (L.chans.length + ' channels from ' + S.iptv.lists.length + ' playlist' + (S.iptv.lists.length === 1 ? '' : 's')) : 'Off'],
      ['Theme', (S.theme && S.theme.name) || 'Nexus'],
      ['Saved for instant start', Object.keys(CC.map).length + ' rows'],
      ['Problems this session', Sup.errors.length ? Sup.errors.length + ' (last: ' + Sup.errors[Sup.errors.length - 1].message.slice(0, 80) + ')' : 'None'],
    ];
    d.innerHTML = '<h3>This TV</h3>' + lines.map(function (l) { return '<p class="diag"><span>' + esc(l[0]) + '</span><b>' + esc(l[1]) + '</b></p>'; }).join('') +
      '<p class="diag"><span>Connection speed</span><b id="dgSpeed">Not tested</b></p>' +
      '<p style="margin-top:14px">Nothing here is sent anywhere unless you ask for help, or Eoin\'s support app asks this TV for it.</p>';
    d.appendChild(button('Test connection speed', false, function () {
      var out = $('#dgSpeed'); out.textContent = 'Testing…';
      var t0 = Date.now(), url = 'https://raw.githubusercontent.com/Eoinknd16/NexusTV/main/app/app.js?t=' + t0;
      fetch(url, { cache: 'no-store' }).then(function (r) { return r.arrayBuffer(); }).then(function (b) {
        var sec = Math.max(0.05, (Date.now() - t0) / 1000), mbps = b.byteLength * 8 / sec / 1e6;
        out.textContent = 'about ' + mbps.toFixed(1) + ' Mbit/s' + (mbps < 8 ? ' (slow for HD; 4K needs about 25)' : mbps < 25 ? ' (fine for HD, low for 4K)' : ' (good for 4K)');
      }, function () { out.textContent = 'Couldn\'t reach the internet'; });
    }));
  }
  function iptvSettings(inner) {
    var lp = el('div', 'panel'); inner.appendChild(lp);
    lp.innerHTML = '<h3>Live TV (IPTV)</h3><p>Add your own M3U playlist link to get a Live TV tab with channels and a TV guide. A guide (XMLTV) link is optional; many playlists include one. Easiest: add it on your phone in Nexus › Movies & TV › Live TV and press <b>Send to TV</b>.</p>';
    lp.appendChild(button(S.iptv.on ? 'Live TV tab: On' : 'Live TV tab: Off', S.iptv.on, function () { S.iptv.on = !S.iptv.on; saveIptv(); render(true); }));
    S.iptv.lists.forEach(function (l) {
      var r = el('div', 'addon'); r.innerHTML = '<div><b>' + esc(l.name) + '</b><br><small>' + esc(l.url.replace(/(username|password|user|pass)=[^&]*/gi, '$1=…')) + '</small></div>';
      r.appendChild(button('Choose channels', false, function () { iptvPicker(l); }));
      r.appendChild(button('Remove', false, function () { S.iptv.lists = S.iptv.lists.filter(function (x) { return x.id !== l.id; }); saveIptv(); L.at = 0; render(true); }));
      lp.appendChild(r);
    });
    function inp(ph) { var i = el('input'); i.type = 'url'; i.placeholder = ph; i.setAttribute('data-f', ''); i.onclick = function () { i.focus(); }; i.onkeydown = function (e) { if (e.keyCode === 13 || e.keyCode === 65376) { e.preventDefault(); i.blur(); } }; lp.appendChild(i); return i; }
    var nm = inp('Name (optional)'); nm.type = 'text';
    var u = inp('M3U link  https://…'), g = inp('Guide link (optional)  https://…xml');
    lp.appendChild(button('Add playlist', true, function () {
      if (!/^https?:\/\//.test(u.value.trim())) { toast('That link should start with http'); return; }
      iptvAdd(nm.value, u.value, g.value); render(true);
    }));
    if (S.iptv.lists.length) lp.appendChild(button('Reload channels & guide', false, function () { L.at = 0; liveLoad(true); toast('Reloading…'); }));
  }
  function iptvAdd(name, url, epg, groups, hidden) {
    url = String(url || '').trim();
    var ex = S.iptv.lists.filter(function (x) { return x.url === url; })[0];
    var l = ex || { id: Date.now().toString(36) };
    l.name = String(name || '').trim() || l.name || 'Playlist ' + (S.iptv.lists.length + 1);
    l.url = url; l.epg = String(epg || '').trim();
    l.groups = groups || null; l.hidden = hidden || [];
    if (!ex) S.iptv.lists.push(l);
    S.iptv.on = true; saveIptv(); L.at = 0;
    toast((ex ? 'Updated ' : 'Added ') + l.name + '. Find it in the Live TV tab.');
  }
  // Pick which groups a playlist brings in. (Single channels can be picked on the phone.)
  function iptvPicker(l) {
    var d = el('div', 'dialog picker'); d.innerHTML = '<h3>Choose channels · ' + esc(l.name) + '</h3><p>Loading the playlist…</p>';
    showModal(d);
    var go = function (text) {
      var r = parseM3u({ id: l.id }, text, 0), by = {}, order = [];
      r.all.forEach(function (c) { if (!by[c.group]) { by[c.group] = []; order.push(c.group); } by[c.group].push(c); });
      order.sort(function (a, b) { return a.toLowerCase() < b.toLowerCase() ? -1 : 1; });
      var on = {}; order.forEach(function (g) { on[g] = !l.groups || l.groups.indexOf(g) >= 0; });
      function count() { var n = 0; order.forEach(function (g) { if (on[g]) n += by[g].length; }); return n; }
      d.innerHTML = ''; var h = el('h3', '', 'Choose channels · ' + esc(l.name)); d.appendChild(h);
      var info = el('p', '', ''); d.appendChild(info);
      function upd() { info.textContent = count() + ' of ' + r.all.length + ' channels · ' + order.filter(function (g) { return on[g]; }).length + ' of ' + order.length + ' groups'; }
      var top = el('div', 'row'); d.appendChild(top);
      top.appendChild(button('Save', true, function () {
        var all = order.every(function (g) { return on[g]; });
        l.groups = all ? null : order.filter(function (g) { return on[g]; });
        if (l.groups) l.hidden = (l.hidden || []).filter(function (x) { return on[x.split('\u0001')[0]]; });
        saveIptv(); L.at = 0; closeModal(); toast('Saved. Live TV is reloading.'); liveLoad(true); render(true);
      }));
      top.appendChild(button('Everything', false, function () { order.forEach(function (g) { on[g] = true; }); paint(); }));
      top.appendChild(button('Nothing', false, function () { order.forEach(function (g) { on[g] = false; }); paint(); }));
      var box = el('div', 'list pick-list'), inner = el('div'); box.appendChild(inner); d.appendChild(box);
      var rows = order.map(function (g) {
        var b = el('div', 'btn pick-g'); b.setAttribute('data-f', '');
        b.onclick = function () { on[g] = !on[g]; paint(); };
        inner.appendChild(b); return [g, b];
      });
      function paint() { rows.forEach(function (x) { var g = x[0]; x[1].innerHTML = '<span class="ck">' + (on[g] ? '✓' : '') + '</span>' + esc(g) + '<small>' + by[g].length + '</small>'; x[1].classList.toggle('on', on[g]); }); upd(); }
      paint(); setFocus(rows.length ? rows[0][1] : top.firstChild);
    };
    var t = L.raw && L.raw[l.id];
    if (t) go(t); else fetchText(l.url).then(function (x) { L.raw = L.raw || {}; L.raw[l.id] = x; go(x); }).catch(function (e) { d.querySelector('p').textContent = 'Couldn\'t load it: ' + e.message; });
  }

  // ---- Player -----------------------------------------------------------------------------------
  var P = { on: false, ctx: null, osdTimer: 0, saveTimer: 0, seekAcc: 0, seekTimer: 0 };
  var video = $('#video');
  function play(ctx) {
    if (NXA) return playNative(ctx);
    stopLive();
    $('#player').classList.remove('live', 'mini');
    P.ctx = ctx; P.on = true;
    $('#player').classList.remove('hidden');
    $('#playerMsg').classList.add('hidden');
    $('#spinner').classList.remove('hidden');
    $('#osdTitle').textContent = ctx.title;
    F.scope = $('#player'); if (F.cur) F.cur.classList.remove('focus');
    Array.prototype.slice.call(video.querySelectorAll('track')).forEach(function (t) { t.remove(); });
    video.src = ctx.url;
    slog('Playing ' + ctx.title + ' from ' + String(ctx.url).replace(/^https?:\/\/([^/]+).*/, '$1'));
    var key = ctx.ep ? ctx.ep.id : ctx.item.id;
    var pr = S.progress[key];
    var lib = S.library.filter(function (l) { return l.id === ctx.item.id && (l.videoId || l.id) === key; })[0];
    var resumeAt = resumeFrom(pr, lib);
    video.onloadedmetadata = function () { if (resumeAt) { video.currentTime = resumeAt; toast('Resumed at ' + fmt(resumeAt)); } };
    video.play().catch(function () {});
    showOsd();
    loadSubs(ctx);
    clearInterval(P.saveTimer); P.saveTimer = setInterval(saveProgress, 5000);
  }
  // Fire TV: the shell's own player (ExoPlayer) plays far more formats than the web view.
  function playNative(ctx) {
    stopLive();
    var key = ctx.ep ? ctx.ep.id : ctx.item.id;
    var pr = S.progress[key];
    var lib = S.library.filter(function (l) { return l.id === ctx.item.id && (l.videoId || l.id) === key; })[0];
    var resumeAt = resumeFrom(pr, lib);
    P.ctx = ctx; P.native = true;
    slog('Playing ' + ctx.title + ' (Fire TV player) from ' + String(ctx.url).replace(/^https?:\/\/([^/]+).*/, '$1'));
    NXA.play(JSON.stringify({ url: ctx.url, title: ctx.title, start: resumeAt || 0, live: false }));
  }
  // Called by the shell when its player closes: position and length in seconds.
  window.NX_nativeDone = function (pos, dur, ended, step) {
    if (L.native) {
      L.native = false;
      if (step) { liveStep(step); return; }
      stopLive(); render(true); return;
    }
    if (!P.native || !P.ctx) return;
    P.native = false;
    var c = P.ctx, key = c.ep ? c.ep.id : c.item.id;
    if (dur > 0 && !c.temp) {
      if (ended || pos >= dur * 0.9) markWatched([key]);
      S.progress[key] = { pos: pos, dur: dur, at: Date.now(), itemId: c.item.id, type: c.item.type, name: c.item.name, poster: c.item.poster, season: c.ep && c.ep.season, episode: c.ep && c.ep.episode };
      pushProgress(c, pos, dur);
      save('progress', S.progress);
    }
    if (!ended || dur <= 0) { render(true); return; }
    // Finished an episode: offer the next one like the web player does.
    var nx = typeof nextEpOf === 'function' ? nextEpOf(c) : null;
    render(true);
    if (P.sleepAt === 'end') { sleepNow(); return; }
    if (nx && S.autoNext) startAutoNext(c, nx);
    else if (nx) toast('Up next: ' + (nx.title || nx.name || 'next episode'), 4000);
  };
  window.NX_updateDone = function (ok, msg) { var u = window.__nxUpd; window.__nxUpd = null; if (u) { if (ok) u.res(msg); else u.rej(new Error(msg)); } };

  video.addEventListener('playing', function () { $('#spinner').classList.add('hidden'); });
  video.addEventListener('waiting', function () { $('#spinner').classList.remove('hidden'); });
  video.addEventListener('timeupdate', updateOsd);
  video.addEventListener('ended', function () {
    if (L.cur) return;
    saveProgress(true);
    var c = P.ctx, nx = c && c.ep ? nextEpOf(c) : null;
    if (P.sleepAt === 'end') { stopPlayer(); sleepNow(); return; }
    if (nx && S.autoNext) { video.pause(); startAutoNext(c, nx, function () { stopPlayer(); }); return; }
    stopPlayer();
  });
  video.addEventListener('error', function () {
    $('#spinner').classList.add('hidden');
    if (L.cur) { var lm = $('#playerMsg'); lm.classList.remove('hidden'); lm.innerHTML = L.full ? 'This channel isn\'t working right now.<br>▲ ▼ to change channel · BACK for the guide' : 'Channel not available'; report('iptv', 'Channel ' + L.cur.name + ' failed: ' + (video.error ? video.error.code : '?')); return; }
    report('playback', (P.ctx ? P.ctx.title : '?') + ': video error ' + (video.error ? video.error.code : ''), 'Source host: ' + String(P.ctx && P.ctx.url).replace(/^https?:\/\/([^/]+).*/, '$1') + (video.error && video.error.message ? '\n' + video.error.message : ''));
    var m = $('#playerMsg'); m.classList.remove('hidden');
    m.innerHTML = 'This source won\'t play on the TV (format or link problem).<br>Press <b>BACK</b> and try another source.';
  });
  function saveProgress(force) {
    if (!P.on || !P.ctx || P.ctx.temp || !video.duration || !isFinite(video.duration)) return;
    var c = P.ctx, key = c.ep ? c.ep.id : c.item.id;
    if (video.duration > 0 && video.currentTime >= video.duration * 0.9) markWatched([key]);
    S.progress[key] = { pos: video.currentTime, dur: video.duration, at: Date.now(), itemId: c.item.id, type: c.item.type, name: c.item.name, poster: c.item.poster, season: c.ep && c.ep.season, episode: c.ep && c.ep.episode };
    // To the Stremio account every 30s while playing (and when stopping).
    if (force || !P.lastPush || Date.now() - P.lastPush > 30000) { P.lastPush = Date.now(); pushProgress(c, video.currentTime, video.duration); }
    // Keep it small.
    var keys = Object.keys(S.progress).sort(function (a, b) { return S.progress[b].at - S.progress[a].at; });
    keys.slice(200).forEach(function (k) { delete S.progress[k]; });
    save('progress', S.progress);
  }
  function stopPlayer() {
    saveProgress(true);
    clearInterval(P.saveTimer);
    video.pause(); video.removeAttribute('src'); video.load();
    P.on = false; $('#player').classList.add('hidden'); F.scope = null; paintSkip();
    render(true);
  }
  function showOsd() { $('#osd').classList.remove('off'); clearTimeout(P.osdTimer); P.osdTimer = setTimeout(function () { if (!video.paused) $('#osd').classList.add('off'); }, 4000); updateOsd(); }
  function updateOsd() {
    var d = video.duration || 0, t = video.currentTime || 0;
    if (P.seekAcc) t = Math.max(0, Math.min(d, t + P.seekAcc));
    $('#osdFill').style.width = d ? (t / d * 100) + '%' : '0';
    try { if (video.buffered.length && d) $('#osdBuf').style.width = (video.buffered.end(video.buffered.length - 1) / d * 100) + '%'; } catch (e) {}
    $('#osdTime').textContent = fmt(t) + (P.seekAcc ? '  (' + (P.seekAcc > 0 ? '+' : '−') + fmt(Math.abs(P.seekAcc)) + ')' : '');
    $('#osdDur').textContent = d && isFinite(d) ? '-' + fmt(d - t) : '';
  }
  function seek(dir) {
    // Hold to accelerate: 10s steps, growing the longer you hold.
    var step = Math.abs(P.seekAcc) >= 120 ? 60 : Math.abs(P.seekAcc) >= 30 ? 30 : 10;
    P.seekAcc += dir * step; showOsd();
    clearTimeout(P.seekTimer);
    P.seekTimer = setTimeout(function () { video.currentTime = Math.max(0, Math.min((video.duration || 1e9) - 2, video.currentTime + P.seekAcc)); P.seekAcc = 0; updateOsd(); }, 700);
  }
  function togglePause() { if (video.paused) video.play(); else video.pause(); showOsd(); }
  function playerKey(k) {
    switch (k) {
      case 13: if (skipVisible()) { video.currentTime = introEnd(); toast('Skipped the intro'); paintSkip(); break; } togglePause(); break;
      case 10252: togglePause(); break;
      case 415: video.play(); showOsd(); break;
      case 19: video.pause(); showOsd(); break;
      case 37: case 412: seek(-1); break;
      case 39: case 417: seek(1); break;
      case 38: subsMenu(); break;
      case 40: showOsd(); break;
      case 406: guidePanel(); break;
      case 413: stopPlayer(); break;
      default: return false;
    }
    return true;
  }

  // The Guide panel while watching (blue button): the same panel as on the PC, built for a remote.
  function nextEpOf(ctx) {
    var vids = ((ctx.item && ctx.item.videos) || []).filter(function (x) { return x.season != null && (x.episode != null || x.number != null); })
      .map(function (x) { if (x.episode == null) x.episode = x.number; return x; })
      .sort(function (a, b) { return ((a.season || 999) - (b.season || 999)) || (a.episode - b.episode); });
    if (!ctx.ep) return null;
    var i = -1; vids.forEach(function (x, j) { if (x.id === ctx.ep.id) i = j; });
    return i >= 0 ? vids[i + 1] || null : null;
  }
  function subTimingMenu() {
    modal('Subtitle timing', 'Move the subtitles if they show up too early or too late. Now: ' + (P.subShift ? (P.subShift > 0 ? '+' : '') + P.subShift.toFixed(1) + 's' : 'in sync'), [
      { label: 'Earlier by 0.5s', act: function () { shiftSubs(-0.5); } },
      { label: 'Later by 0.5s', act: function () { shiftSubs(0.5); } },
      { label: 'Earlier by 2s', act: function () { shiftSubs(-2); } },
      { label: 'Later by 2s', act: function () { shiftSubs(2); } },
      { label: 'Back to how it was', act: function () { if (P.subShift) shiftSubs(-P.subShift); closeModal(); } },
      { label: 'Done', act: function () { closeModal(); } }
    ]);
  }
  // Sleep timer: stops playback after a while, or at the end of this episode/film.
  function sleepLabel() {
    if (P.sleepAt === 'end') return 'End of this one';
    var m = Math.max(0, Math.round((P.sleepAt - Date.now()) / 60000)); return m + ' min left';
  }
  function setSleep(v) {
    clearTimeout(P.sleepTimer); P.sleepAt = null;
    if (v === 'end') { P.sleepAt = 'end'; toast('Stopping at the end of this one'); return; }
    if (!v) { toast('Sleep timer off'); return; }
    P.sleepAt = Date.now() + v * 60000;
    P.sleepTimer = setTimeout(sleepNow, v * 60000);
    toast('Stopping in ' + v + ' minutes');
  }
  function sleepNow() {
    P.sleepAt = null; clearTimeout(P.sleepTimer); cancelAutoNext();
    if (P.on) { video.pause(); stopPlayer(); }
    if (L.cur) stopLive();
    toast('Sleep timer: playback stopped', 8000);
  }
  function sleepMenu() {
    modal('Sleep timer', P.sleepAt ? 'Now: ' + sleepLabel() : 'Stop playing after:', [
      { label: '15 minutes', act: function () { closeModal(); setSleep(15); } },
      { label: '30 minutes', act: function () { closeModal(); setSleep(30); } },
      { label: '1 hour', act: function () { closeModal(); setSleep(60); } },
      { label: '2 hours', act: function () { closeModal(); setSleep(120); } },
      { label: 'End of this episode or film', act: function () { closeModal(); setSleep('end'); } },
      { label: 'Off', act: function () { closeModal(); setSleep(0); } }
    ]);
  }
  // Skip intro: you mark where a show's intro ends once; after that every episode offers to skip to it.
  function introMenu(c) {
    var id = c.item.id, t = video.currentTime || 0, cur = S.intro[id];
    var opts = [];
    if (t > 5 && t < 900) opts.push({ label: 'The intro ends here (' + fmt(t) + ')', act: function () { closeModal(); S.intro[id] = Math.round(t); save('intro', S.intro); toast('Saved: Skip intro will jump to ' + fmt(t) + ' in every episode'); } });
    if (cur) opts.push({ label: 'Forget it (was ' + fmt(cur) + ')', act: function () { closeModal(); delete S.intro[id]; save('intro', S.intro); toast('Skip intro removed for this show'); } });
    opts.push({ label: 'Close', act: function () { closeModal(); } });
    modal('Skip intro', 'Pause right where the intro ends, then pick "The intro ends here". Every episode of ' + c.item.name + ' will then show a Skip intro button.', opts);
  }
  function introEnd() { var c = P.ctx; return c && c.ep && S.intro[c.item.id] || 0; }
  function skipVisible() { var e = introEnd(); return !!(e && P.on && !P.native && video.currentTime > 2 && video.currentTime < e - 3); }
  function paintSkip() {
    var b = $('#skipIntro');
    if (!b) { b = el('div', 'skip-intro hidden', 'Skip intro <small>OK</small>'); b.id = 'skipIntro'; $('#player').appendChild(b); }
    b.classList.toggle('hidden', !skipVisible());
  }
  video.addEventListener('timeupdate', paintSkip);
  // Autoplay: when an episode ends, the next one starts after a 10 second countdown (OK now, BACK to stay).
  var AN = { timer: 0, left: 0, box: null, go: null };
  function cancelAutoNext() { clearInterval(AN.timer); AN.timer = 0; if (AN.box) { AN.box.remove(); AN.box = null; } AN.go = null; }
  function startAutoNext(c, nx, onCancel) {
    cancelAutoNext();
    AN.left = 10;
    AN.go = function () { cancelAutoNext(); playTitle({ type: 'series', id: c.item.id, videoId: nx.id }).catch(function (e) { toast(e.message || 'Couldn\'t start the next episode'); render(true); }); };
    AN.cancel = function () { cancelAutoNext(); if (onCancel) onCancel(); };
    var b = el('div', 'auto-next');
    b.innerHTML = '<small>UP NEXT</small><b>' + esc('S' + nx.season + ' E' + nx.episode + (nx.name || nx.title ? ' · ' + (nx.name || nx.title) : '')) + '</b><span class="an-count">Playing in 10</span><div class="an-bar"><i></i></div><em>OK play now · BACK cancel</em>';
    document.body.appendChild(b); AN.box = b;
    AN.timer = setInterval(function () {
      AN.left--; var cn = $('.an-count', b); if (cn) cn.textContent = 'Playing in ' + AN.left;
      if (AN.left <= 0) AN.go();
    }, 1000);
  }
  function autoNextKey(k) {
    if (!AN.box) return false;
    if (k === 13 || k === 415 || k === 10252) { AN.go(); return true; }
    if (k === 10009 || k === 8 || k === 27 || k === 413) { AN.cancel(); return true; }
    return true; // everything else waits for the countdown
  }
  function guidePanel() {
    var c = P.ctx; if (!c) return;
    var d = el('div', 'dialog qpanel gpanel');
    d.appendChild(el('h3', '', 'NEXUS'));
    var tiles = el('div', 'gtiles'); d.appendChild(tiles);
    var tracks = video.audioTracks && video.audioTracks.length > 1 ? video.audioTracks : null;
    var nx = nextEpOf(c);
    var curSub = (video.textTracks[0] && video.textTracks[0].mode === 'showing') ? (video.textTracks[0].label || 'On') : 'Off';
    function tile(name, value, act) {
      var t = el('div', 'gtile'); t.setAttribute('data-f', ''); t.innerHTML = '<b>' + esc(name) + '</b><span>' + esc(value) + '</span>';
      t.onclick = act; tiles.appendChild(t);
    }
    tile('Subtitles', curSub, function () { closeModal(); subsMenu(); });
    tile('Audio', tracks ? (tracks.length + ' tracks') : 'Default', function () {
      if (!tracks) { toast('Only one audio track'); return; }
      var on = 0; for (var i = 0; i < tracks.length; i++) if (tracks[i].enabled) on = i;
      var next = (on + 1) % tracks.length; for (var j = 0; j < tracks.length; j++) tracks[j].enabled = j === next;
      toast('Audio: ' + (tracks[next].label || tracks[next].language || 'track ' + (next + 1)));
    });
    tile('Next episode', nx ? 'S' + nx.season + ' E' + nx.episode : 'None', function () {
      if (!nx) { toast('This is the last episode'); return; }
      closeModal(); saveProgress(true); var m = c.item; stopPlayer(); openSources(m, nx);
    });
    tile('Episodes', c.ep ? 'Season ' + c.ep.season : 'Title page', function () { closeModal(); stopPlayer(); });
    if (S.iptv && S.iptv.on) tile('Live TV', 'Channel guide', function () { closeModal(); stopPlayer(); S.tab = 'live'; save('tab', 'live'); stack = [{ view: 'home', params: {} }]; render(); });
    tile('Subtitle size', { S: 'Small', M: 'Medium', L: 'Large', XL: 'Extra large' }[S.subSize] || 'Medium', function () {
      var order = ['S', 'M', 'L', 'XL']; S.subSize = order[(order.indexOf(S.subSize) + 1) % order.length]; save('subSize', S.subSize); applySubSize();
      this.querySelector('span').textContent = { S: 'Small', M: 'Medium', L: 'Large', XL: 'Extra large' }[S.subSize];
    });
    tile('Subtitle timing', P.subShift ? (P.subShift > 0 ? '+' : '') + P.subShift.toFixed(1) + 's' : 'In sync', function () { closeModal(); subTimingMenu(); });
    tile('Sleep timer', P.sleepAt ? sleepLabel() : 'Off', function () { closeModal(); sleepMenu(); });
    if (c.ep) tile('Skip intro', S.intro[c.item.id] ? 'Ends at ' + fmt(S.intro[c.item.id]) : 'Not set', function () { closeModal(); introMenu(c); });
    tile('Picture', video.style.objectFit === 'cover' ? 'Fill screen' : 'Fit to screen', function () {
      video.style.objectFit = video.style.objectFit === 'cover' ? 'contain' : 'cover';
      toast(video.style.objectFit === 'cover' ? 'Filling the screen' : 'Fitting the screen'); closeModal();
    });
    var src = el('div', 'gsrc'); src.innerHTML = '<small>SOURCE · SAME AS LAST TIME IF IT CAN</small>'; d.appendChild(src);
    src.appendChild(button('Change source', false, function () { closeModal(); var m = c.item, ep = c.ep; saveProgress(true); stopPlayer(); openSources(m, ep, true); }));
    var help = button(Sup.help ? 'Help is on the way' : 'Something not working? Ask for help', true, function () {
      closeModal();
      askHelp('Asked for help while watching ' + c.title);
      toast('Asking Eoin for help…', 4000);
    });
    help.classList.add('help'); d.appendChild(help);
    d.appendChild(el('div', 'ghint', 'BACK to close'));
    showModal(d);
  }

  // Subtitles: OpenSubtitles v3 (SRT -> WebVTT blob).
  P.subs = [];
  function loadSubs(ctx) {
    P.subs = [];
    var type = ctx.item.type, id = ctx.ep ? ctx.ep.id : ctx.item.id;
    if (id.indexOf('tt') !== 0) return;
    getJson(OPENSUBS + '/subtitles/' + type + '/' + encId(id) + '.json', 10000).then(function (j) {
      P.subs = (j.subtitles || []).filter(function (s) { return s.url; });
      if (S.subLang !== 'off') { var s = P.subs.filter(function (x) { return x.lang === S.subLang; })[0]; if (s) useSub(s); }
    }).catch(function () {});
  }
  function srtToVtt(t) {
    return 'WEBVTT\n\n' + t.replace(/\r/g, '').replace(/^\d+\n(?=\d\d:)/gm, '').replace(/(\d\d:\d\d:\d\d),(\d\d\d)/g, '$1.$2');
  }
  function useSub(s) {
    Array.prototype.slice.call(video.querySelectorAll('track')).forEach(function (t) { t.remove(); });
    if (!s) { toast('Subtitles off'); return; }
    fetch(s.url).then(function (r) { return r.text(); }).then(function (txt) {
      var tr = document.createElement('track');
      tr.kind = 'subtitles'; tr.srclang = s.lang; tr.label = s.lang; tr.default = true;
      tr.src = URL.createObjectURL(new Blob([/^WEBVTT/.test(txt) ? txt : srtToVtt(txt)], { type: 'text/vtt' }));
      P.subShift = 0;
      video.appendChild(tr);
      setTimeout(function () { if (video.textTracks[0]) video.textTracks[0].mode = 'showing'; }, 50);
      toast('Subtitles: ' + s.lang);
    }).catch(function () { toast('Couldn\'t load those subtitles'); });
  }
  // Subtitle size (the menu while watching) and timing (shift every line earlier or later).
  var SUB_SIZES = { S: 34, M: 44, L: 56, XL: 70 };
  function applySubSize() {
    var st = $('#subSizeCss'); if (!st) { st = document.createElement('style'); st.id = 'subSizeCss'; document.head.appendChild(st); }
    st.textContent = 'video::cue{font-size:' + (SUB_SIZES[S.subSize] || 44) + 'px}';
  }
  applySubSize();
  P.subShift = 0;
  function shiftSubs(d) {
    var tt = video.textTracks[0]; if (!tt || !tt.cues || !tt.cues.length) { toast('Turn subtitles on first'); return false; }
    var mode = tt.mode; tt.mode = 'hidden';
    for (var i = 0; i < tt.cues.length; i++) { var c = tt.cues[i]; c.startTime = Math.max(0, c.startTime + d); c.endTime = Math.max(0, c.endTime + d); }
    tt.mode = mode; P.subShift += d;
    toast('Subtitles ' + (P.subShift === 0 ? 'back in time' : (P.subShift > 0 ? 'later' : 'earlier') + ' by ' + Math.abs(P.subShift).toFixed(1) + 's'));
    return true;
  }
  function subsMenu() {
    var langs = {}; P.subs.forEach(function (s) { (langs[s.lang] = langs[s.lang] || []).push(s); });
    var opts = [{ label: 'Off', act: function () { closeModal(); useSub(null); } }];
    var order = Object.keys(langs).sort(function (a, b) { return (b === S.subLang) - (a === S.subLang) || (b === 'eng') - (a === 'eng') || a.localeCompare(b); });
    order.slice(0, 12).forEach(function (l) {
      langs[l].slice(0, 3).forEach(function (s, i) { opts.push({ label: l + (i ? ' (' + (i + 1) + ')' : ''), act: function () { closeModal(); useSub(s); } }); });
    });
    if (opts.length === 1) { toast('No subtitles found for this one'); return; }
    modal('Subtitles', '', opts.slice(0, 14));
  }


  // ---- Remote support -----------------------------------------------------------------------------
  // Private by default: while the app is on screen it keeps one quiet "anything for me?" request open
  // to Eoin's server (sending only its ID), so a paired phone or Eoin's support screen can reach it
  // instantly. It sends data (screen, what's playing, Stremio login, addons, problems, logs) only
  // when asked, and runs what it's sent: remote control, play this, fixes. Nothing when closed.
  var SUPPORT = 'https://support.clashpointgames.com';
  var Sup = { logs: [], errors: [], results: [], wantLogs: false, wantStatus: false, wake: false, sup: load('sup', {}) };
  function slog(line) { var d = new Date(); Sup.logs.push(d.toTimeString().slice(0, 8) + ' ' + line); if (Sup.logs.length > 400) Sup.logs.shift(); }
  function report(kind, message, detail) {
    slog('ERROR [' + kind + '] ' + message);
    if (Sup.errors.length >= 50) Sup.errors.shift();
    Sup.errors.push({ kind: kind, message: String(message).slice(0, 500), detail: detail ? String(detail).slice(0, 4000) : undefined });
  }
  window.addEventListener('error', function (e) { report('script', e.message || 'Script error', (e.filename || '') + ':' + (e.lineno || '') + (e.error && e.error.stack ? '\n' + e.error.stack : '')); });
  window.addEventListener('unhandledrejection', function (e) { var r = e.reason || {}; report('script', 'Unhandled: ' + (r.message || r), r.stack); });
  // The text box the phone would type into: the one being edited, the focused one, or Search's.
  function typeTarget(any) {
    var a = document.activeElement;
    if (a && a.tagName === 'INPUT' && a.type !== 'password') return a;
    if (F.cur && F.cur.tagName === 'INPUT' && F.cur.type !== 'password') return F.cur;
    var top = stack[stack.length - 1] || {};
    if (any || top.view === 'search') { var q = $('#q'); if (q) return q; }
    return null;
  }
  function supStatus() {
    var top = stack[stack.length - 1] || {};
    var st = {
      version: VERSION, model: navigator.userAgent.replace(/.*(Tizen [\d.]+).*/, '$1') + ' · ' + (window.screen.width + 'x' + window.screen.height),
      screen: (top.view === 'home' ? S.tab : top.view) + (top.params && top.params.name ? ' · ' + top.params.name : ''),
      stremio: { linked: !!S.auth.authKey, email: S.auth.email || '' },
      addons: S.addons.map(function (a) { return { name: a.name, url: a.url }; }),
      network: navigator.onLine ? 'Online' : 'No internet',
      lastInputAt: Sup.lastInput || 0,
    };
    // A text box is open (search, a link...): the phone remote offers its keyboard. Never for passwords.
    var ti = typeTarget(false);
    if (ti || top.view === 'search') st.input = { open: true, label: ti ? ti.placeholder || 'Text' : 'Movie or show name', value: ti ? ti.value : '' };
    if (P.on && P.ctx) st.playing = {
      title: P.ctx.title, pos: video.currentTime || 0, dur: isFinite(video.duration) ? video.duration : 0, paused: video.paused,
      poster: P.ctx.item && P.ctx.item.poster, source: (P.ctx.url || '').replace(/^https?:\/\/([^/]+).*/, '$1'),
      subs: P.subs.map(function (x) { return x.lang; }).filter(function (l, i, a) { return a.indexOf(l) === i; }).slice(0, 20),
      error: video.error ? 'Video error ' + video.error.code : undefined,
    };
    return st;
  }
  // Every request gives up after a while: a connection that died quietly (wifi blip, router) would
  // otherwise leave the TV waiting forever and deaf to Eoin until the app was reopened.
  function supPost(path, body, token, ms) {
    var ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var req = fetch(SUPPORT + path, { method: 'POST', signal: ctl ? ctl.signal : undefined, headers: Object.assign({ 'Content-Type': 'application/json' }, token ? { Authorization: 'Bearer ' + token } : {}), body: JSON.stringify(body) })
      .then(function (r) { if (!r.ok) { var e = new Error('HTTP ' + r.status); e.code = r.status; throw e; } return r.json(); });
    var timer;
    var limit = new Promise(function (_, reject) { timer = setTimeout(function () { if (ctl) ctl.abort(); reject(new Error('timed out')); }, ms || 15000); });
    return Promise.race([req, limit]).then(function (v) { clearTimeout(timer); return v; }, function (e) { clearTimeout(timer); throw e; });
  }
  // "Ask for help": straight to Eoin's phone; if the server can't be reached, it goes with the next check-in.
  function askHelp(note) {
    if (Sup.help) return;
    Sup.help = { at: Date.now(), sent: false }; slog(note);
    supHello().then(function (token) { return supPost('/api/device/help', { note: note, status: supStatus() }, token); })
      .then(function () {
        if (!Sup.help) return; Sup.help.sent = true;
        toast('Eoin has been told. He can fix this TV from his phone.', 6000);
        if ((stack[stack.length - 1] || {}).view === 'help') render(true);
      }, function (e) {
        Sup.helpSend = true; Sup.wake = true; slog('Help request failed: ' + e.message);
        toast('Couldn\'t reach Eoin\'s server just now. It will keep trying while Nexus is open.', 7000);
      });
  }
  function cancelHelp() {
    Sup.help = null; Sup.helpSend = false;
    supHello().then(function (token) { return supPost('/api/device/help', { cancel: true }, token); })
      .catch(function () { Sup.helpCancel = true; Sup.wake = true; });
  }
  function supHello() {
    if (!Sup.sup.id) { Sup.sup.id = 'tz-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10); save('sup', Sup.sup); }
    if (Sup.sup.token) return Promise.resolve(Sup.sup.token);
    return supPost('/api/device/hello', { deviceId: Sup.sup.id, platform: 'Samsung TV' }, null)
      .then(function (j) { Sup.sup.token = j.token; save('sup', Sup.sup); return j.token; })
      .catch(function (e) { if (e.code === 403) { Sup.sup = {}; save('sup', Sup.sup); } throw e; });
  }
  function supBeat() {
    return supHello().then(function (token) {
      // Data goes out only when Eoin asked for it (a status/logs request, or a fix's result).
      var sendStatus = Sup.wantStatus; Sup.wantStatus = false;
      var errors = sendStatus ? Sup.errors.splice(0) : [], results = Sup.results.splice(0);
      var logs = Sup.wantLogs ? ['---- Nexus TV log ----'].concat(Sup.logs) : [];
      Sup.wantLogs = false;
      var body = {};
      if (sendStatus) body.status = supStatus();
      if (errors.length) body.errors = errors;
      if (results.length) body.results = results;
      if (logs.length) body.logs = logs;
      // Someone pressed "Ask for help": say so, with what the TV is doing so Eoin can see straight away.
      if (Sup.helpSend) { Sup.helpSend = false; body.help = { note: 'Asked for help on the TV' }; body.status = supStatus(); if (Sup.help) Sup.help.sent = true; }
      if (Sup.helpCancel) { Sup.helpCancel = false; body.helpCancel = true; }
      Sup.lastTry = Date.now();
      return supPost('/api/device/wait', body, token, 40000)
        .catch(function (e) { Sup.errors = errors.concat(Sup.errors); Sup.results = results.concat(Sup.results); if (sendStatus) Sup.wantStatus = true; if (e.code === 401) { delete Sup.sup.token; save('sup', Sup.sup); } throw e; });
    }).then(function (j) {
      var after = null;
      return (j.commands || []).reduce(function (chain, c) {
        return chain.then(function () {
          slog('Fix from Eoin: ' + c.type);
          return Promise.resolve().then(function () { return runFix(c.type, c.payload || {}, function (fn) { after = fn; }); })
            .then(function (msg) { Sup.results.push({ id: c.id, ok: true, message: msg || 'Done' }); Sup.wantStatus = true; },
                  function (e) { Sup.results.push({ id: c.id, ok: false, message: (e && e.message) || String(e) }); slog('Fix ' + c.type + ' failed: ' + (e && e.message)); });
        });
      }, Promise.resolve()).then(function () {
        if ((j.commands || []).length) Sup.wake = true;
        if (after) return supBeat().catch(function () {}).then(after);
        return 0;
      });
    });
  }
  function supLoop() {
    // Nothing at all while the app isn't on screen.
    if (document.hidden) { setTimeout(supLoop, 2000); return; }
    // The server holds each request open until there's something to do, so this loops straight away.
    supBeat().then(function () { Sup.fails = 0; Sup.okAt = Date.now(); setTimeout(supLoop, 50); }, function (e) {
      Sup.fails = (Sup.fails || 0) + 1;
      slog('Support connection failed: ' + e.message);
      wait(e.message === 'timed out' && Sup.fails < 3 ? 500 : Math.min(60000, 5000 * Sup.fails));
    });
    function wait(ms) {
      var waited = 0;
      var t = setInterval(function () { waited += 500; if (waited >= ms || Sup.wake) { clearInterval(t); Sup.wake = false; supLoop(); } }, 500);
    }
  }
  // "Play this on the TV" from a phone: the TV finds the sources itself (its own addons) and starts the
  // best playable one, or the exact link the phone picked. Episodes by id ("tt123:1:4").
  function playTitle(p) {
    // A video link sent from the phone's share menu: play it as it is (not saved to Continue Watching).
    if (p.url && !p.id) {
      if (!/^https?:\/\//.test(String(p.url))) return Promise.reject(new Error('Not a link'));
      if (P.on) stopPlayer(); if (L.cur) stopLive(); closeModal();
      var nm = String(p.title || 'Video').slice(0, 120);
      play({ url: String(p.url), item: { id: 'link', type: 'movie', name: nm }, ep: null, title: nm, temp: true });
      return Promise.resolve('Playing ' + nm);
    }
    var type = p.type || 'movie', id = String(p.id || ''), vid = p.videoId || id;
    if (!id) throw new Error('No title');
    return meta(type, id).then(function (m) {
      var ep = null;
      if (type === 'series') {
        ep = (m.videos || []).filter(function (x) { return x.id === vid; })[0];
        if (!ep) throw new Error('Episode not found');
        if (ep.episode == null) ep.episode = ep.number;
      }
      var item = { id: m.id || id, type: type, name: m.name, poster: m.poster };
      var title = m.name + (ep ? ' · S' + ep.season + 'E' + ep.episode + ' ' + (ep.name || ep.title || '') : '');
      if (P.on) stopPlayer();
      closeModal();
      if (p.url) { play({ videoIds: videoIdsOf(m), url: p.url, item: item, ep: ep, title: title }); return 'Playing ' + title; }
      return new Promise(function (resolve, reject) {
        var done = false;
        toast('Finding a source for ' + m.name + '…', 5000);
        streams(type, vid, function (all, finished) {
          if (done) return;
          var prev = S.lastSrc[item.id];
          var same = prev && all.filter(function (x) { return sameSource(prev, x); })[0];
          var best = same || (finished && all.filter(function (x) { return x.url; })[0]);
          if (best) {
            done = true; rememberSource(item, best);
            play({ videoIds: videoIdsOf(m), url: best.url, item: item, ep: ep, title: title });
            resolve('Playing ' + title + ' (' + best.addon + (best.res ? ' · ' + best.res : '') + ')');
          } else if (finished) { done = true; reject(new Error('No playable source for ' + title)); }
        });
      });
    });
  }
  function pairCode() {
    return supHello().then(function (token) { return supPost('/api/device/paircode', {}, token); });
  }
  function accountAddons(update) {
    return api('addonCollectionGet', { type: 'AddonCollectionGet', authKey: S.auth.authKey, update: true }).then(function (r) {
      var list = update(r.addons || []);
      return list ? api('addonCollectionSet', { type: 'AddonCollectionSet', authKey: S.auth.authKey, addons: list }) : null;
    });
  }
  function runFix(type, p, setAfter) {
    switch (type) {
      case 'status': Sup.wantStatus = true; return 'Status coming';
      case 'setTheme':
        if (p.folder === 'Nexus' || !p.folder) { setTheme(NEXUS_THEME); if (stack.length === 1 && !P.on) render(true); return 'Theme: Nexus'; }
        return themeList().then(function (list) {
          var t = list.filter(function (x) { return x.folder === p.folder; })[0];
          if (!t) throw new Error('No theme called ' + p.folder);
          setTheme(t); if (stack.length === 1 && !P.on && !L.full) render(true);
          return 'Theme: ' + t.name;
        });
      case 'iptvAdd': if (!/^https?:\/\//.test(String(p.url || ''))) throw new Error('Not a link'); iptvAdd(p.name, p.url, p.epg, p.groups ? JSON.parse(p.groups) : null, p.hidden ? JSON.parse(p.hidden) : []); if (stack.length === 1 && !P.on && !L.full) render(true); return 'Added ' + (p.name || 'playlist') + ' to Live TV';
      case 'play': if (!P.on) throw new Error('Nothing is playing'); video.play(); showOsd(); return 'Playing';
      case 'pause': if (!P.on) throw new Error('Nothing is playing'); video.pause(); showOsd(); return 'Paused';
      case 'togglePause': if (!P.on) throw new Error('Nothing is playing'); togglePause(); return video.paused ? 'Paused' : 'Playing';
      case 'stop': if (P.on) stopPlayer(); return 'Stopped';
      case 'seek': {
        if (!P.on) throw new Error('Nothing is playing');
        var to = p.to != null ? +p.to : (video.currentTime || 0) + (+p.by || 0);
        video.currentTime = Math.max(0, Math.min((video.duration || 1e9) - 2, to)); showOsd(); return 'At ' + fmt(video.currentTime);
      }
      case 'subtitles': {
        if (!P.on) throw new Error('Nothing is playing');
        if (p.lang === 'off') { useSub(null); return 'Subtitles off'; }
        var sub = P.subs.filter(function (x) { return x.lang === p.lang; })[0];
        if (!sub) throw new Error('No ' + p.lang + ' subtitles for this'); useSub(sub); return 'Subtitles ' + p.lang;
      }
      case 'playTitle': return playTitle(p);
      case 'message':
        if (p.pairedOk) { toast(p.text, 6000); if (stack[stack.length - 1].view === 'settings') render(true); return 'Shown'; }
        // Several at once (sent while the TV was off): show them all in one box, not one over another.
        var open = $('#modal .dialog.eoinmsg');
        if (open) { open.insertBefore(el('p', '', p.text || ''), open.querySelector('.opts')); return 'Shown'; }
        modal('Message from Eoin', p.text || '', [{ label: 'OK', primary: true, act: closeModal }]);
        var md = $('#modal .dialog'); if (md) md.classList.add('eoinmsg');
        return 'Shown';
      case 'resync': if (!S.auth.authKey) throw new Error('Not logged in to an addon account'); return sync().then(function () { render(true); return 'Synced: ' + S.addons.length + ' addons'; });
      case 'addAddon': {
        var u = base(p.url || '');
        return getJson(u + '/manifest.json', 12000).then(function (m) {
          var a = parseManifest(m, u); a.manual = !S.auth.authKey;
          S.addons = S.addons.filter(function (x) { return x.url !== a.url; }).concat([a]); save('addons', S.addons);
          if (!S.auth.authKey) { render(true); return 'Added ' + a.name + ' (TV only: not logged in to an addon account)'; }
          return accountAddons(function (list) {
            return list.filter(function (e) { return base(e.transportUrl || '') !== u; }).concat([{ transportUrl: u + '/manifest.json', transportName: '', manifest: m, flags: {} }]);
          }).then(sync).then(function () { render(true); return 'Added ' + a.name + ' to their addon account and TV'; });
        });
      }
      case 'removeAddon': {
        var r = base(p.url || ''), fromAcct = false;
        S.addons = S.addons.filter(function (x) { return x.url !== r; }); save('addons', S.addons);
        var chain = S.auth.authKey ? accountAddons(function (list) {
          var keep = list.filter(function (e) { var hit = base(e.transportUrl || '') === r && !(e.flags && e.flags.protected); if (hit) fromAcct = true; return !hit; });
          return fromAcct ? keep : null;
        }).then(sync) : Promise.resolve();
        return chain.then(function () { render(true); return fromAcct ? 'Removed from their addon account and TV' : 'Removed from the TV'; });
      }
      case 'clearCache': try { sessionStorage.clear(); } catch (e) {} setAfter(function () { location.reload(); }); return 'Cleared, reloading';
      case 'resetApp': {
        var keep = { auth: S.auth, sup: Sup.sup };
        Object.keys(localStorage).forEach(function (k) { if (k.indexOf('nx.') === 0) localStorage.removeItem(k); });
        save('auth', keep.auth); save('sup', keep.sup);
        setAfter(function () { location.reload(); }); return 'Reset, reloading';
      }
      case 'restart': setAfter(function () { location.reload(); }); return 'Restarting';
      case 'checkUpdate':
        // Installed app: download the newest version from GitHub and restart into it.
        if (window.NX_UPDATE) return window.NX_UPDATE(true);
        setAfter(function () { location.reload(); }); return 'Reloading the newest version from GitHub';
      case 'type': {
        var tgt = typeTarget(true);
        if (!tgt) {
          // Nothing to type into: open Search and type there.
          if (P.on) stopPlayer(); closeModal(); stack = [{ view: 'home', params: {} }]; go('search'); tgt = $('#q');
        }
        if (!tgt) throw new Error('Nothing to type into');
        if (tgt.type === 'password') throw new Error('Type passwords on the TV itself');
        tgt.value = String(p.text == null ? '' : p.text).slice(0, 300);
        try { tgt.dispatchEvent(new Event('input', { bubbles: true })); } catch (e) {}
        if (F.cur !== tgt) setFocus(tgt);
        if (p.submit === 'true' || p.submit === true) {
          if (tgt.onkeydown) tgt.onkeydown({ keyCode: 13, preventDefault: function () {} }); else tgt.blur();
          return 'Sent "' + tgt.value + '"';
        }
        return 'Typed';
      }
      case 'key': {
        var codes = { up: 38, down: 40, left: 37, right: 39, ok: 13, back: 10009, playpause: 10252 };
        var kc = codes[p.key]; if (!kc) throw new Error('Unknown key');
        var ev = document.createEvent('Event'); ev.initEvent('keydown', true, true); ev.keyCode = kc; ev.which = kc;
        try { Object.defineProperty(ev, 'keyCode', { get: function () { return kc; } }); } catch (e) {}
        document.dispatchEvent(ev); return 'Pressed ' + p.key;
      }
      case 'sendLogs': Sup.wantLogs = true; Sup.wake = true; return 'Logs coming in the next check-in';
      case 'setSetting': if (p.key === 'subLang') { S.subLang = String(p.value); save('subLang', S.subLang); return 'Subtitles: ' + S.subLang; } throw new Error('Unknown setting');
      case 'openTitle': {
        var id = String(p.id || '').trim();
        return meta('movie', id).then(function (m) { return ['movie', m]; }, function () { return meta('series', id).then(function (m) { return ['series', m]; }); })
          .then(function (r) { if (P.on) stopPlayer(); closeModal(); go('detail', { type: r[0], id: id, name: r[1].name }); return 'Opened ' + r[1].name; });
      }
    }
    throw new Error('Unknown fix: ' + type);
  }

  // ---- Keys -------------------------------------------------------------------------------------
  try {
    ['MediaPlayPause', 'MediaPlay', 'MediaPause', 'MediaFastForward', 'MediaRewind', 'MediaStop'].forEach(function (k) { tizen.tvinputdevice.registerKey(k); });
    ['ChannelUp', 'ChannelDown', 'Info', 'PreviousChannel', 'ColorF0Red', 'ColorF1Green', 'ColorF2Yellow', 'ColorF3Blue', '0', '1', '2', '3', '4', '5', '6', '7', '8', '9'].forEach(function (k) { try { tizen.tvinputdevice.registerKey(k); } catch (e) {} });
  } catch (e) {}
  var KEYQ = { dir: null, raf: 0, auto: true };
  var raf = window.requestAnimationFrame ? window.requestAnimationFrame.bind(window) : function (f) { return setTimeout(f, 16); };
  // ---- Screensaver ------------------------------------------------------------------------------
  // After a few idle minutes with nothing playing: a dimmed clock over slowly drifting artwork from
  // your rows, in the theme's colours. It moves a little every minute so nothing burns into the screen.
  var SV = { box: null, last: Date.now(), timer: 0, art: [], i: 0 };
  function saverArt() {
    if (S.theme && S.theme.media && S.theme.media.art === false) return []; // Lite themes: clock only
    var out = [], seen = {};
    Object.keys(CC.map).forEach(function (u) { (CC.map[u].m || []).forEach(function (m) { if (m.background && !seen[m.id] && out.length < 40) { seen[m.id] = 1; out.push({ art: m.background, name: m.name }); } }); });
    return out;
  }
  function saverPaint() {
    if (!SV.box) return;
    var d = new Date(), hh = (d.getHours() < 10 ? '0' : '') + d.getHours() + ':' + (d.getMinutes() < 10 ? '0' : '') + d.getMinutes();
    var c = $('.sv-clock', SV.box); c.innerHTML = '<b>' + hh + '</b><span>' + ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][d.getDay()] + ' ' + d.getDate() + ' ' + MONTHS[d.getMonth()] + '</span>';
    // Drift the clock around the lower part of the screen.
    var m = d.getMinutes(); c.style.left = (120 + (m * 37) % 900) + 'px'; c.style.top = (520 + (m * 53) % 260) + 'px';
    if (SV.art.length) {
      var a = SV.art[SV.i++ % SV.art.length], imgs = SV.box.querySelectorAll('.sv-art'), front = imgs[0].classList.contains('on') ? imgs[1] : imgs[0];
      front.style.backgroundImage = 'url("' + a.art + '")'; front.classList.add('on'); (front === imgs[0] ? imgs[1] : imgs[0]).classList.remove('on');
      $('.sv-name', SV.box).textContent = a.name || '';
    }
  }
  function saverShow() {
    if (SV.box || !S.saverMin || P.on || P.native || L.full || L.native || L.mini || !$('#modal').classList.contains('hidden') || document.hidden) return;
    SV.art = saverArt(); SV.i = Math.floor(Math.random() * 40);
    var b = el('div', 'saver'); b.innerHTML = '<div class="sv-art"></div><div class="sv-art"></div><div class="sv-shade"></div><div class="sv-name"></div><div class="sv-clock"></div><i class="sv-mark"></i>';
    document.body.appendChild(b); SV.box = b; saverPaint();
    void b.offsetWidth; b.classList.add('on');
    SV.timer = setInterval(saverPaint, 60000);
  }
  function saverHide() { if (!SV.box) return false; clearInterval(SV.timer); var b = SV.box; SV.box = null; b.classList.remove('on'); setTimeout(function () { b.remove(); }, 400); return true; }
  setInterval(function () { if (S.saverMin && Date.now() - SV.last > S.saverMin * 60000) saverShow(); }, 15000);
  document.addEventListener('keydown', function (e) {
    SV.last = Date.now();
    if (SV.box) { e.preventDefault(); e.stopImmediatePropagation(); saverHide(); }
  }, true);
  document.addEventListener('mousemove', function () { SV.last = Date.now(); saverHide(); }, true);

  document.addEventListener('keydown', function (e) {
    var k = e.keyCode;
    if (e.isTrusted) Sup.lastInput = Date.now(); // the phone uses this to tell which screen is in use
    var inInput = document.activeElement && document.activeElement.tagName === 'INPUT';
    if (AN.box && !inInput && autoNextKey(k)) { e.preventDefault(); return; }
    if (k === 10009 || k === 27 || (k === 8 && !inInput)) {
      e.preventDefault();
      if (inInput) { document.activeElement.blur(); return; }
      if (L.full && $('#modal').classList.contains('hidden')) { L.backAt = Date.now(); liveMini(); return; }
      // BACK twice quickly from a channel: straight back to the channel you were on before it.
      if (L.mini && L.prev && Date.now() - (L.backAt || 0) < 700 && $('#modal').classList.contains('hidden')) { L.backAt = 0; var pc = L.chans.filter(function (x) { return x.key === L.prev; })[0]; if (pc) { livePlay(pc, 'full'); toast('Back to ' + pc.name); return; } }
      if (P.on && $('#modal').classList.contains('hidden')) { stopPlayer(); return; }
      if (L.mini && stack.length === 1 && F.cur && F.cur.id === 'lv-grid') { stopLive(); var lt = $('#lv-prev span'); if (lt) lt.textContent = 'Preview'; }
      back(); return;
    }
    if (inInput) return; // let the TV keyboard work
    if (L.full && $('#modal').classList.contains('hidden')) { if (liveKey(k)) e.preventDefault(); return; }
    if (P.on && $('#modal').classList.contains('hidden')) { if (playerKey(k)) e.preventDefault(); return; }
    var dirs = { 37: 'left', 38: 'up', 39: 'right', 40: 'down' };
    if (F.cur && F.cur._keys && F.cur._keys(k)) { e.preventDefault(); return; }
    if (dirs[k]) {
      e.preventDefault();
      if (KEYQ.auto) { KEYQ.auto = false; Array.prototype.forEach.call(document.querySelectorAll('[data-auto]'), function (x) { delete x.dataset.auto; }); }
      // Holding a direction fires keys faster than a TV can draw: handle at most one per frame.
      KEYQ.dir = dirs[k];
      if (!KEYQ.raf) KEYQ.raf = raf(function () { KEYQ.raf = 0; var d = KEYQ.dir; KEYQ.dir = null; if (d) move(d); });
      return;
    }
    if (k === 13) { e.preventDefault(); if (F.cur) F.cur.click(); return; }
    if (k === 406 && $('#modal').classList.contains('hidden')) { e.preventDefault(); quickPanel(); return; }
    if (k === 405 && $('#modal').classList.contains('hidden')) { e.preventDefault(); stack = [{ view: 'home', params: {} }]; go('search'); }
  });
  // Mouse / pointer remotes: hover focuses, click activates.
  document.addEventListener('mouseover', function (e) { var t = e.target.closest && e.target.closest('[data-f]'); if (t && t !== F.cur) setFocus(t, true); });

  // ---- Background & clock -----------------------------------------------------------------------
  (function stars() {
    var c = $('#stars'), g = c.getContext('2d'); c.width = 1920; c.height = 1080;
    var grd = g.createRadialGradient(1500, 100, 50, 1200, 400, 1400);
    grd.addColorStop(0, '#101a33'); grd.addColorStop(1, '#05070d'); g.fillStyle = grd; g.fillRect(0, 0, 1920, 1080);
    for (var i = 0; i < 520; i++) {
      var b = Math.pow(Math.random(), 4), x = Math.random() * 1920, y = Math.random() * 1080;
      var tint = Math.random();
      g.fillStyle = (tint < 0.18 ? 'rgba(180,205,255,' : tint < 0.3 ? 'rgba(255,220,180,' : 'rgba(245,248,255,') + (0.25 + b * 0.75).toFixed(2) + ')';
      g.beginPath(); g.arc(x, y, 0.6 + b * 1.8, 0, 6.283); g.fill();
    }
  })();
  function tick() { var d = new Date(); $('#clock').textContent = (d.getHours() < 10 ? '0' : '') + d.getHours() + ':' + (d.getMinutes() < 10 ? '0' : '') + d.getMinutes(); }
  tick(); setInterval(tick, 10000);
  $('#sp-search').onclick = function () { stack = [{ view: 'home', params: {} }]; go('search'); };
  $('#sp-menu').onclick = function () { quickPanel(); };

  // ---- Start ------------------------------------------------------------------------------------
  // Six themes now. Nexus is the default; a TV still on a theme that was removed moves to Nexus.
  var KEPT_THEMES = ['Nexus', 'Classic', 'Crimson-Cinema', 'Crimson-Spotlight', 'Crimson-Channels', 'Crimson-Cinema-Lite', 'Crimson-Spotlight-Lite', 'Crimson-Channels-Lite', 'Premiere', 'Obsidian', 'Velvet', 'Scope', 'Marquee', 'Screening-Room', 'Collection', 'Gallery', 'Record-Crate', 'Late-Night-Guide', 'Holo-Deck', 'The-Weekly', 'Constellation'];
  if (!S.theme || (S.theme.folder && KEPT_THEMES.indexOf(S.theme.folder) < 0)) setTheme(NEXUS_THEME);
  else applyTheme(S.theme);
  // Pick up changes to the theme you use (its author may have improved it).
  if (S.theme && S.theme.folder) setTimeout(function () {
    themeList().then(function (list) {
      var t = list.filter(function (x) { return x.folder === S.theme.folder; })[0];
      var b = S.themeBase || {};
      // Only if its author actually changed it (re-applying an unchanged theme made the page blink).
      if (t && JSON.stringify([t.colors, t.hero, t.backdrop, t.media, t.font, t.options]) !== JSON.stringify([b.colors, b.hero, b.backdrop, b.media, b.font, b.options])) setTheme(t);
    }, function () {});
  }, 4000);
  // Loading screen: shown by index.html from the first moment; fades once Home has something to show.
  (function () {
    var sp = document.getElementById('splash'); if (!sp) return;
    var ver = document.getElementById('splashVer'); if (ver) ver.textContent = 'v' + VERSION;
    // Inside the Fire TV app the whole page is scaled, so the loading screen mustn't be scaled twice.
    if (NXA) sp.style.transform = '';
    var t0 = Date.now(), done = false, mo = null;
    function hide() {
      if (done) return; done = true; if (mo) mo.disconnect();
      setTimeout(function () { sp.classList.add('out'); setTimeout(function () { if (sp.parentNode) sp.parentNode.removeChild(sp); }, 500); }, Math.max(0, 700 - (Date.now() - t0)));
    }
    function ready() {
      var v = document.getElementById('view'); if (!v) return false;
      // Signed in: wait for the first sync too (up to 4s), so Home doesn't redraw itself right after.
      if (S.auth.authKey && !window.NX_SYNCED && Date.now() - t0 < 4000) return false;
      // A poster or picture has arrived, or the page has rows but no pictures (offline, empty library).
      var img = v.querySelector('img'); if (img && img.complete && img.naturalWidth) return true;
      // Rows are on screen and their pictures are on the way: good enough after a moment.
      if (v.querySelectorAll('img').length > 3 && Date.now() - t0 > 1500) return true;
      // Theme layouts that draw pictures as backgrounds: their stage is up.
      if (v.querySelector('.tsh .cstage') && Date.now() - t0 > 1500) return true;
      return v.querySelectorAll('[data-f]').length > 6 && Date.now() - t0 > 2500;
    }
    if (window.MutationObserver) {
      mo = new MutationObserver(function () { if (ready()) hide(); });
      mo.observe(document.getElementById('view'), { childList: true, subtree: true });
    }
    document.addEventListener('load', function (e) { if (e.target && e.target.tagName === 'IMG' && ready()) hide(); }, true);
    var poll = setInterval(function () { if (done) return clearInterval(poll); if (ready()) hide(); }, 250);
    setTimeout(hide, 8000); // never keep anyone waiting longer than this
    window.NX_SPLASH_HIDE = hide;
  })();
  stack = [{ view: 'home', params: {} }];
  render();
  paintProfPill();
  if (PROF.on && PROF.list.length > 1) setTimeout(profilePicker, 60);
  if (S.auth.authKey) sync().then(function () { window.NX_SYNCED = 1; if (stack.length === 1 && stack[0].view === 'home' && !P.on && !L.full) render(true); }, function (e) { window.NX_SYNCED = 1; throw e; }).catch(function (e) { report('stremio', 'Addon account sync failed: ' + e.message); });
  slog('Nexus TV ' + VERSION + ' started');
  // Pick up progress from other devices now and then (not while playing).
  setInterval(function () { if (S.auth.authKey && !P.on && !document.hidden) sync().catch(function () {}); }, 10 * 60 * 1000);
  setTimeout(supLoop, 3000);
  // TVs keep apps paused in the background instead of closing them, so check for updates whenever
  // Nexus TV comes back to the screen, and switch to a newer version straight away if one's ready.
  document.addEventListener('visibilitychange', function () {
    if (document.hidden || !window.NX_UPDATE || P.on) return;
    window.NX_UPDATE(false).then(function () {
      var c = null; try { c = JSON.parse(localStorage.getItem('nx.code') || 'null'); } catch (e) {}
      var newer = c && c.version && c.version.split('.').map(Number).reduce(function (d, n, i) { return d || (n - (+VERSION.split('.')[i] || 0)); }, 0) > 0;
      if (newer && !P.on) location.reload();
    }, function () {});
  });
  window.NexusTV = { version: VERSION };
})();
