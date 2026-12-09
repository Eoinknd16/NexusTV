/* Nexus TV for Samsung (Tizen) via TizenBrew.
 * A remote-driven Stremio-addon client in plain JS (no build step), mirroring the Fire TV app:
 * Movies / Series / Library tabs, catalog rows, details with seasons & episodes, sources from your
 * stream addons, an HTML5 player with resume and subtitles, search, and Stremio account sync.
 * Only Stremio's auth key is stored (localStorage on the TV) -- never the password. */
(function () {
  'use strict';

  var VERSION = '0.2.0';
  var CINEMETA = 'https://v3-cinemeta.strem.io';
  var OPENSUBS = 'https://opensubtitles-v3.strem.io';
  var API = 'https://api.strem.io/api';

  // ---- Storage ----------------------------------------------------------------------------------
  function load(k, d) { try { var v = localStorage.getItem('nx.' + k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }
  function save(k, v) { try { localStorage.setItem('nx.' + k, JSON.stringify(v)); } catch (e) {} }

  var S = {
    auth: load('auth', { authKey: '', email: '' }),
    addons: load('addons', []),          // [{name,url,resources,catalogs,types,idPrefixes,rules,logo}]
    library: load('library', []),        // Stremio library items [{id,type,name,poster,inLibrary}]
    progress: load('progress', {}),      // videoId -> {pos,dur,at,itemId,type,name,poster,season,episode,epName}
    subLang: load('subLang', 'eng'),
    tab: load('tab', 'movie'),
  };

  // ---- Small helpers ----------------------------------------------------------------------------
  function $(s, r) { return (r || document).querySelector(s); }
  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function base(u) { return String(u).trim().replace(/^stremio:\/\//, 'https://').replace(/\/manifest\.json$/, '').replace(/\/$/, ''); }
  function encId(id) { return id.split(':').map(encodeURIComponent).join(':'); }
  function fmt(t) { t = Math.max(0, Math.floor(t || 0)); var h = Math.floor(t / 3600), m = Math.floor(t % 3600 / 60), s = t % 60; return (h ? h + ':' + (m < 10 ? '0' : '') : '') + m + ':' + (s < 10 ? '0' : '') + s; }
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
      .then(function (j) { if (j.error) throw new Error(j.error.message || 'Stremio error'); return j.result; });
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
    return getJson(u).then(function (j) { return (j.metas || []).filter(function (m) { return m.id && m.name; }).map(function (m) { m.type = m.type || type; return m; }); });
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
    var list = S.addons.filter(function (a) { return supports(a, 'stream', type, id); });
    var all = [], pending = list.length, failed = [];
    if (!pending) { onUpdate([], true, []); return; }
    list.forEach(function (a) {
      getJson(a.url + '/stream/' + type + '/' + encId(id) + '.json', 15000).then(function (j) {
        (j.streams || []).forEach(function (s) {
          var title = [s.name, s.title || s.description].filter(Boolean).join('\n') || 'Stream';
          var hints = s.behaviorHints || {};
          all.push({
            addon: a.name, title: title, url: s.url || null, infoHash: s.infoHash || null,
            res: resOf(title), needsHeaders: !!(hints.proxyHeaders && hints.proxyHeaders.request),
            external: s.externalUrl || null,
          });
        });
      }).catch(function () { failed.push(a.name); }).then(function () {
        pending--;
        all.sort(function (x, y) { return (!!y.url - !!x.url) || (RES_RANK[y.res] - RES_RANK[x.res]); });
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
          if (/v3-cinemeta\.strem\.io/.test(e.transportUrl)) return; // built in
          out.push(parseManifest(e.manifest, e.transportUrl));
        });
        // Keep hand-added ones too.
        S.addons.forEach(function (a) { if (a.manual && !out.some(function (b) { return b.url === a.url; })) out.push(a); });
        S.addons = out; save('addons', out);
      }),
      api('datastoreGet', { authKey: S.auth.authKey, collection: 'libraryItem', all: true, ids: [] }).then(function (items) {
        var lib = [];
        (items || []).forEach(function (o) {
          if (!o._id || !o.type || !o.name) return;
          var st = o.state || {};
          lib.push({
            id: o._id, type: o.type, name: o.name, poster: o.poster || null,
            inLibrary: !o.removed && !o.temp,
            pos: (st.timeOffset || 0) / 1000, dur: (st.duration || 0) / 1000, videoId: st.video_id || null,
            at: Date.parse(st.lastWatched || o._mtime || 0) || 0,
          });
        });
        S.library = lib; save('library', lib);
      }),
    ]);
  }

  // ---- Focus engine (D-pad spatial navigation) ---------------------------------------------------
  var F = { cur: null, scope: null };
  function focusables() {
    var root = F.scope || document;
    return Array.prototype.filter.call(root.querySelectorAll('[data-f]'), function (e) {
      return e.offsetParent !== null || e === document.activeElement;
    });
  }
  function setFocus(e, noScroll) {
    if (!e) return;
    if (F.cur) F.cur.classList.remove('focus');
    F.cur = e; e.classList.add('focus');
    if (e.tagName === 'INPUT') { /* keyboard only on OK */ } else if (document.activeElement && document.activeElement.tagName === 'INPUT') document.activeElement.blur();
    if (!noScroll) reveal(e);
    if (e.onfocusin2) e.onfocusin2();
  }
  function reveal(e) {
    // Horizontal strips scroll themselves; vertical scrollers are moved by transform.
    var strip = e.closest('.strip');
    if (strip) {
      strip.scrollLeft = Math.max(0, e.offsetLeft - 80);
    }
    var sc = e.closest('.scroller, .list');
    if (sc) {
      var inner = sc.firstElementChild;
      var top = offsetWithin(e, inner);
      var target = Math.max(0, top - sc.clientHeight * 0.3);
      var max = Math.max(0, inner.scrollHeight - sc.clientHeight + 40);
      inner.style.transform = 'translateY(' + (-Math.min(target, max)) + 'px)';
    }
  }
  function offsetWithin(e, ancestor) {
    var y = 0, n = e;
    while (n && n !== ancestor) { y += n.offsetTop; n = n.offsetParent; }
    return y;
  }
  function move(dir) {
    var list = focusables();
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
    else if (dir === 'up' && !F.scope) { var t = $('#tabs .tab.on'); if (t && F.cur !== t) setFocus(t); }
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
    if (stack.length > 1) { stack.pop(); render(true); return; }
    if (S.tab !== 'movie') { S.tab = 'movie'; save('tab', 'movie'); render(); return; }
    // Root: ask TizenBrew/Tizen to exit.
    modal('Exit Nexus TV?', '', [{ label: 'Exit', primary: true, act: function () { try { tizen.application.getCurrentApplication().exit(); } catch (e) { window.close(); } } }, { label: 'Stay', act: closeModal }]);
  }
  var renderSeq = 0, pendingFocus = null;
  function render(restore) {
    var top = stack[stack.length - 1];
    var v = $('#view'); v.innerHTML = ''; F.cur = null; F.scope = null;
    renderTabs(top.view === 'home');
    var seq = ++renderSeq;
    VIEWS[top.view](v, top.params, seq);
    pendingFocus = restore && top.focusId || null;
    setTimeout(function () {
      if (seq !== renderSeq || F.cur) return;
      var want = pendingFocus && document.getElementById(pendingFocus);
      if (want) { pendingFocus = null; setFocus(want); return; }
      // Home rows load a moment later and take the focus themselves; until then park on the tab.
      var first = focusables()[0];
      if (first) { setFocus(first); if (first.classList.contains('tab')) first.dataset.auto = '1'; }
    }, 30);
  }
  var TABS = [['movie', 'Movies'], ['series', 'Series'], ['library', 'Library'], ['search', 'Search'], ['settings', 'Settings']];
  function renderTabs(show) {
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
    var c = el('div', 'card' + (opts.wide ? ' wide' : ''));
    c.id = (opts.row || 'c') + '_' + (idx || 0);
    c.setAttribute('data-f', ''); c.dataset.row = opts.row || '1';
    var img = opts.wide ? (m.background || m.poster) : m.poster;
    var p = el('div', 'poster', img ? '' : esc(m.name));
    if (img) p.style.backgroundImage = 'url("' + img.replace(/"/g, '%22') + '")';
    c.appendChild(p);
    c.appendChild(el('div', 'name', esc(opts.label || m.name)));
    if (opts.progress != null) { var b = el('div', 'bar'); b.innerHTML = '<i style="width:' + Math.round(opts.progress * 100) + '%"></i>'; c.appendChild(b); }
    c.onclick = opts.onclick || function () { go('detail', { type: m.type, id: m.id, name: m.name, poster: m.poster }); };
    return c;
  }
  function row(parent, title, loader, opts) {
    var r = el('section', 'row');
    r.innerHTML = '<h2>' + esc(title) + '</h2>';
    var strip = el('div', 'strip'); r.appendChild(strip);
    strip.innerHTML = '<div class="loading">Loading…</div>';
    parent.appendChild(r);
    Promise.resolve().then(loader).then(function (items) {
      strip.innerHTML = '';
      if (!items || !items.length) { r.remove(); return; }
      var rid = 'r_' + title.replace(/[^a-z0-9]/gi, '');
      items.slice(0, 40).forEach(function (m, i) { strip.appendChild(card(m.meta || m, Object.assign({ row: rid }, opts, m.opts || {}), i)); });
      var want = pendingFocus && document.getElementById(pendingFocus);
      if (want) { pendingFocus = null; setFocus(want); }
      else if (!F.cur || F.cur.classList.contains('tab')) {
        if (!F.cur || !pendingFocus) { var first = focusables().filter(function (e) { return e.classList.contains('card'); })[0]; if (first && (!F.cur || F.cur.dataset.auto)) setFocus(first); else if (!F.cur) setFocus(first || focusables()[0]); }
      }
    }).catch(function () { r.remove(); });
  }
  function continueItems() {
    var seen = {}, out = [];
    var local = Object.keys(S.progress).map(function (k) { var p = S.progress[k]; p.videoId = k; return p; });
    var remote = S.library.filter(function (l) { return l.pos > 30 && l.dur && l.pos < l.dur * 0.94; })
      .map(function (l) { return { itemId: l.id, type: l.type, name: l.name, poster: l.poster, pos: l.pos, dur: l.dur, at: l.at, videoId: l.videoId || l.id }; });
    local.concat(remote).sort(function (a, b) { return b.at - a.at; }).forEach(function (p) {
      if (seen[p.itemId] || !p.dur || p.pos > p.dur * 0.94) return; seen[p.itemId] = 1;
      out.push({
        meta: { id: p.itemId, type: p.type, name: p.name, poster: p.poster },
        opts: { progress: p.pos / p.dur, label: p.name + (p.season ? ' · S' + p.season + 'E' + p.episode : '') },
      });
    });
    return out.slice(0, 20);
  }

  // ---- Views ------------------------------------------------------------------------------------
  var VIEWS = {};

  VIEWS.home = function (v) {
    var sc = el('div', 'scroller'); var inner = el('div'); sc.appendChild(inner); v.appendChild(sc);
    if (S.tab === 'library') {
      var lib = S.library.filter(function (l) { return l.inLibrary; }).sort(function (a, b) { return b.at - a.at; });
      if (!lib.length) {
        inner.appendChild(el('div', 'empty', S.auth.authKey ? 'Your Stremio library is empty.' : 'Log in to Stremio in Settings to see your library and continue watching from your other devices.'));
        return;
      }
      ['movie', 'series'].forEach(function (t) {
        var items = lib.filter(function (l) { return l.type === t; });
        if (items.length) row(inner, t === 'movie' ? 'Movies' : 'Series', function () { return items; });
        lib = lib.filter(function (l) { return l.type !== t; });
      });
      if (lib.length) row(inner, 'Other', function () { return lib; });
      return;
    }
    var type = S.tab;
    var cont = continueItems().filter(function (c) { return c.meta.type === type; });
    if (cont.length) row(inner, 'Continue watching', function () { return cont; });
    if (!S.addons.some(function (a) { return a.resources.indexOf('stream') >= 0; })) {
      inner.appendChild(el('div', 'empty', 'Browse all you like, but nothing plays until you have a stream addon. Go to <b>Settings</b> and log in to Stremio (your addons come across), or add an addon URL.'));
    }
    row(inner, type === 'movie' ? 'Popular movies' : 'Popular series', function () { return catalog(CINEMETA, type, 'top'); });
    row(inner, 'Featured', function () { return catalog(CINEMETA, type, 'imdbRating'); });
    S.addons.forEach(function (a) {
      a.catalogs.filter(function (c) { return c.type === type && !c.required; }).forEach(function (c) {
        row(inner, a.name + ' · ' + c.name, function () { return catalog(a.url, c.type, c.id); });
      });
    });
    ['Action', 'Comedy', 'Drama', 'Sci-Fi', 'Thriller', 'Animation', 'Horror', 'Documentary'].forEach(function (g) {
      row(inner, g, function () { return catalog(CINEMETA, type, 'top', { genre: g }); });
    });
  };

  VIEWS.detail = function (v, p, seq) {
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
      if (m.releaseInfo || m.year) bits.push(esc(m.releaseInfo || m.year));
      if (m.runtime) bits.push(esc(m.runtime));
      if (m.genres || m.genre) bits.push(esc((m.genres || m.genre).slice(0, 3).join(' · ')));
      left.appendChild(el('div', 'dmeta', bits.join('<span>·</span>')));
      left.appendChild(el('div', 'ddesc', esc(m.description || '')));
      var btns = el('div', 'dbtns'); left.appendChild(btns);
      var eps = (m.videos || []).filter(function (x) { return x.season != null && (x.episode != null || x.number != null); });
      eps.forEach(function (x) { x.episode = x.episode != null ? x.episode : x.number; });
      eps.sort(function (a, b) { return ((a.season || 999) - (b.season || 999)) || (a.episode - b.episode); });
      if (p.type === 'series' && eps.length) {
        var next = nextEpisode(m.id, eps);
        var pb = button((next.resume ? 'Resume ' : 'Play ') + 'S' + next.ep.season + ' E' + next.ep.episode, true, function () { openSources(m, next.ep); });
        pb.id = 'play'; btns.appendChild(pb);
        renderSeasons($('.dright', d), m, eps, next.ep.season);
      } else {
        var pr = S.progress[m.id];
        var pb2 = button(pr && pr.pos > 60 ? 'Resume ' + fmt(pr.pos) : 'Play', true, function () { openSources(m, null); });
        pb2.id = 'play'; btns.appendChild(pb2);
        renderSourcesInto($('.dright', d), m, null, true);
      }
      setFocus($('#play'));
    }).catch(function () {
      if (seq !== renderSeq) return;
      $('.dleft', d).innerHTML = '<div class="dtitle">' + esc(p.name || '') + '</div><div class="empty" style="margin:0">Couldn\'t load details for this title.</div>';
    });
  };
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
      var watched = pr && pr.dur && pr.pos > pr.dur * 0.92;
      var r = el('div', 'ep');
      r.id = 'ep-' + e.id.replace(/[^a-z0-9]/gi, '_');
      r.setAttribute('data-f', '');
      r.innerHTML = '<img src="' + esc(e.thumbnail || m.background || '') + '" onerror="this.style.visibility=\'hidden\'"><div><div class="t">' + e.episode + '. ' + esc(e.name || e.title || 'Episode ' + e.episode) + '</div><div class="s">' + esc(e.overview || e.description || '') + '</div></div><div class="w">' + (watched ? '✓ Watched' : pr && pr.pos > 60 ? fmt(pr.pos) : '') + '</div>';
      r.onclick = function () { openSources(m, e); };
      inner.appendChild(r);
    });
  }

  // Sources (streams) list -- inline for movies, in a modal for episodes.
  function openSources(m, ep) {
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
        inner.innerHTML = '<div class="empty" style="margin:10px">' + (done ? (S.addons.some(function (a) { return a.resources.indexOf('stream') >= 0; }) ? 'No sources found' + (failed.length ? ' (' + esc(failed.join(', ')) + ' didn\'t answer)' : '') + '.' : 'No stream addons yet: log in to Stremio in Settings.') : 'Finding sources…') + '</div>';
        return;
      }
      all.slice(0, 60).forEach(function (s, i) {
        var playable = !!s.url;
        var r = el('div', 'item' + (playable ? '' : ' bad'));
        r.id = 'src-' + i;
        r.setAttribute('data-f', '');
        r.innerHTML = '<div class="res' + (s.res === '4K' ? ' k4' : '') + '">' + (s.res || '—') + '</div><div class="info"><div class="t">' + esc(s.title) + '</div><div class="a">' + esc(s.addon) + (playable ? '' : ' · torrent: needs a debrid service to play on the TV') + '</div></div>';
        r.onclick = function () {
          if (!playable) { toast('Torrent sources can\'t play on the TV. Use a debrid-enabled addon (e.g. Torrentio + Real-Debrid).', 4500); return; }
          closeModal();
          play({ url: s.url, item: m, ep: ep, title: m.name + (ep ? ' · S' + ep.season + 'E' + ep.episode + ' ' + (ep.name || ep.title || '') : '') });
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
    var sc = el('div', 'scroller'); var inner = el('div'); sc.appendChild(inner); v.appendChild(sc);
    var acc = el('div', 'panel'); inner.appendChild(acc);
    if (S.auth.authKey) {
      acc.innerHTML = '<h3>Stremio account</h3><p>Logged in as <b>' + esc(S.auth.email) + '</b>. Your addons, library and watch progress come from Stremio.</p>';
      acc.appendChild(button('Sync now', true, function () { toast('Syncing…'); sync().then(function () { toast('Synced'); render(); }).catch(function (e) { toast('Sync failed: ' + e.message); }); }));
      acc.appendChild(document.createTextNode(' '));
      acc.appendChild(button('Log out', false, function () { S.auth = { authKey: '', email: '' }; save('auth', S.auth); render(); }));
    } else {
      acc.innerHTML = '<h3>Stremio account</h3><p>Log in to bring across your addons, library and continue watching. Only Stremio\'s login key is saved on the TV; your password never is.</p>';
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

    var pl = el('div', 'panel'); inner.appendChild(pl);
    pl.innerHTML = '<h3>Playback</h3><p>Subtitle language: <b id="sl">' + esc(S.subLang) + '</b></p>';
    [['eng', 'English'], ['off', 'Off'], ['spa', 'Spanish'], ['fre', 'French'], ['ger', 'German'], ['pol', 'Polish'], ['por', 'Portuguese']].forEach(function (l) {
      var b = button(l[1], l[0] === S.subLang, function () { S.subLang = l[0]; save('subLang', l[0]); render(); });
      b.style.margin = '0 12px 12px 0'; pl.appendChild(b);
    });
    var ab = el('div', 'panel'); inner.appendChild(ab);
    ab.innerHTML = '<h3>About</h3><p>Nexus TV ' + VERSION + ' for Samsung (TizenBrew). It updates itself: new versions load automatically from GitHub.</p>';
    var clr = button('Clear watch progress', false, function () { S.progress = {}; save('progress', {}); toast('Cleared'); });
    ab.appendChild(clr);
  };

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
    if (!$('#player').classList.contains('hidden')) { F.scope = $('#player'); return; }
    if (modalPrevFocus && document.body.contains(modalPrevFocus)) setFocus(modalPrevFocus); else setFocus(focusables()[0]);
  }

  // ---- Player -----------------------------------------------------------------------------------
  var P = { on: false, ctx: null, osdTimer: 0, saveTimer: 0, seekAcc: 0, seekTimer: 0 };
  var video = $('#video');
  function play(ctx) {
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
    var resumeAt = pr && pr.pos > 60 && pr.dur && pr.pos < pr.dur * 0.94 ? pr.pos : lib && lib.pos > 60 && lib.pos < lib.dur * 0.94 ? lib.pos : 0;
    video.onloadedmetadata = function () { if (resumeAt) { video.currentTime = resumeAt; toast('Resumed at ' + fmt(resumeAt)); } };
    video.play().catch(function () {});
    showOsd();
    loadSubs(ctx);
    clearInterval(P.saveTimer); P.saveTimer = setInterval(saveProgress, 5000);
  }
  video.addEventListener('playing', function () { $('#spinner').classList.add('hidden'); });
  video.addEventListener('waiting', function () { $('#spinner').classList.remove('hidden'); });
  video.addEventListener('timeupdate', updateOsd);
  video.addEventListener('ended', function () { saveProgress(); stopPlayer(); });
  video.addEventListener('error', function () {
    $('#spinner').classList.add('hidden');
    report('playback', (P.ctx ? P.ctx.title : '?') + ': video error ' + (video.error ? video.error.code : ''), 'Source host: ' + String(P.ctx && P.ctx.url).replace(/^https?:\/\/([^/]+).*/, '$1') + (video.error && video.error.message ? '\n' + video.error.message : ''));
    var m = $('#playerMsg'); m.classList.remove('hidden');
    m.innerHTML = 'This source won\'t play on the TV (format or link problem).<br>Press <b>BACK</b> and try another source.';
  });
  function saveProgress() {
    if (!P.ctx || !video.duration || !isFinite(video.duration)) return;
    var c = P.ctx, key = c.ep ? c.ep.id : c.item.id;
    S.progress[key] = { pos: video.currentTime, dur: video.duration, at: Date.now(), itemId: c.item.id, type: c.item.type, name: c.item.name, poster: c.item.poster, season: c.ep && c.ep.season, episode: c.ep && c.ep.episode };
    // Keep it small.
    var keys = Object.keys(S.progress).sort(function (a, b) { return S.progress[b].at - S.progress[a].at; });
    keys.slice(200).forEach(function (k) { delete S.progress[k]; });
    save('progress', S.progress);
  }
  function stopPlayer() {
    saveProgress();
    clearInterval(P.saveTimer);
    video.pause(); video.removeAttribute('src'); video.load();
    P.on = false; $('#player').classList.add('hidden'); F.scope = null;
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
      case 13: case 10252: togglePause(); break;
      case 415: video.play(); showOsd(); break;
      case 19: video.pause(); showOsd(); break;
      case 37: case 412: seek(-1); break;
      case 39: case 417: seek(1); break;
      case 38: subsMenu(); break;
      case 40: showOsd(); break;
      case 413: stopPlayer(); break;
      default: return false;
    }
    return true;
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
      video.appendChild(tr);
      setTimeout(function () { if (video.textTracks[0]) video.textTracks[0].mode = 'showing'; }, 50);
      toast('Subtitles: ' + s.lang);
    }).catch(function () { toast('Couldn\'t load those subtitles'); });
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
  // Private by default: while the app is on screen it asks Eoin's support server "anything for me?"
  // every couple of minutes (every 2s while he's "live" on it), sending only its ID. It sends data
  // (screen, playing, Stremio login, addons, problems, logs) only when he asks, and runs the fixes
  // he sends. Problems stay on the TV until he asks. The family never has to do anything.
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
  function supStatus() {
    var top = stack[stack.length - 1] || {};
    var st = {
      version: VERSION, model: navigator.userAgent.replace(/.*(Tizen [\d.]+).*/, '$1') + ' · ' + (window.screen.width + 'x' + window.screen.height),
      screen: (top.view === 'home' ? S.tab : top.view) + (top.params && top.params.name ? ' · ' + top.params.name : ''),
      stremio: { linked: !!S.auth.authKey, email: S.auth.email || '' },
      addons: S.addons.map(function (a) { return { name: a.name, url: a.url }; }),
      network: navigator.onLine ? 'Online' : 'No internet',
    };
    if (P.on && P.ctx) st.playing = { title: P.ctx.title, pos: video.currentTime || 0, dur: isFinite(video.duration) ? video.duration : 0, source: (P.ctx.url || '').replace(/^https?:\/\/([^/]+).*/, '$1'), error: video.error ? 'Video error ' + video.error.code : undefined };
    return st;
  }
  function supPost(path, body, token) {
    return fetch(SUPPORT + path, { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, token ? { Authorization: 'Bearer ' + token } : {}), body: JSON.stringify(body) })
      .then(function (r) { if (!r.ok) { var e = new Error('HTTP ' + r.status); e.code = r.status; throw e; } return r.json(); });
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
      return supPost('/api/device/beat', body, token)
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
        return j.pollMs || 120000;
      });
    });
  }
  function supLoop() {
    // Nothing at all while the app isn't on screen.
    if (document.hidden) { setTimeout(supLoop, 2000); return; }
    supBeat().then(function (ms) { wait(ms || 120000); }, function (e) { slog('Support check-in failed: ' + e.message); wait(120000); });
    function wait(ms) {
      var waited = 0;
      var t = setInterval(function () { waited += 500; if (waited >= ms || Sup.wake) { clearInterval(t); Sup.wake = false; supLoop(); } }, 500);
    }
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
      case 'message': modal('Message from Eoin', p.text || '', [{ label: 'OK', primary: true, act: closeModal }]); return 'Shown';
      case 'resync': if (!S.auth.authKey) throw new Error('Not logged in to Stremio'); return sync().then(function () { render(true); return 'Synced: ' + S.addons.length + ' addons'; });
      case 'addAddon': {
        var u = base(p.url || '');
        return getJson(u + '/manifest.json', 12000).then(function (m) {
          var a = parseManifest(m, u); a.manual = !S.auth.authKey;
          S.addons = S.addons.filter(function (x) { return x.url !== a.url; }).concat([a]); save('addons', S.addons);
          if (!S.auth.authKey) { render(true); return 'Added ' + a.name + ' (TV only: not logged in to Stremio)'; }
          return accountAddons(function (list) {
            return list.filter(function (e) { return base(e.transportUrl || '') !== u; }).concat([{ transportUrl: u + '/manifest.json', transportName: '', manifest: m, flags: {} }]);
          }).then(sync).then(function () { render(true); return 'Added ' + a.name + ' to their Stremio account and TV'; });
        });
      }
      case 'removeAddon': {
        var r = base(p.url || ''), fromAcct = false;
        S.addons = S.addons.filter(function (x) { return x.url !== r; }); save('addons', S.addons);
        var chain = S.auth.authKey ? accountAddons(function (list) {
          var keep = list.filter(function (e) { var hit = base(e.transportUrl || '') === r && !(e.flags && e.flags.protected); if (hit) fromAcct = true; return !hit; });
          return fromAcct ? keep : null;
        }).then(sync) : Promise.resolve();
        return chain.then(function () { render(true); return fromAcct ? 'Removed from their Stremio account and TV' : 'Removed from the TV'; });
      }
      case 'clearCache': try { sessionStorage.clear(); } catch (e) {} setAfter(function () { location.reload(); }); return 'Cleared, reloading';
      case 'resetApp': {
        var keep = { auth: S.auth, sup: Sup.sup };
        Object.keys(localStorage).forEach(function (k) { if (k.indexOf('nx.') === 0) localStorage.removeItem(k); });
        save('auth', keep.auth); save('sup', keep.sup);
        setAfter(function () { location.reload(); }); return 'Reset, reloading';
      }
      case 'restart': case 'checkUpdate': setAfter(function () { location.reload(); }); return type === 'restart' ? 'Restarting' : 'Reloading the newest version from GitHub';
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
  } catch (e) {}
  document.addEventListener('keydown', function (e) {
    var k = e.keyCode;
    var inInput = document.activeElement && document.activeElement.tagName === 'INPUT';
    if (k === 10009 || k === 27 || (k === 8 && !inInput)) {
      e.preventDefault();
      if (inInput) { document.activeElement.blur(); return; }
      if (P.on && $('#modal').classList.contains('hidden')) { stopPlayer(); return; }
      back(); return;
    }
    if (inInput) return; // let the TV keyboard work
    if (P.on && $('#modal').classList.contains('hidden')) { if (playerKey(k)) e.preventDefault(); return; }
    var dirs = { 37: 'left', 38: 'up', 39: 'right', 40: 'down' };
    if (dirs[k]) { e.preventDefault(); Array.prototype.forEach.call(document.querySelectorAll('[data-auto]'), function (x) { delete x.dataset.auto; }); move(dirs[k]); return; }
    if (k === 13) { e.preventDefault(); if (F.cur) F.cur.click(); }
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

  // ---- Start ------------------------------------------------------------------------------------
  stack = [{ view: 'home', params: {} }];
  render();
  if (S.auth.authKey) sync().then(function () { if (stack.length === 1 && stack[0].view === 'home') render(true); }).catch(function (e) { report('stremio', 'Stremio sync failed: ' + e.message); });
  slog('Nexus TV ' + VERSION + ' started');
  setTimeout(supLoop, 3000);
  window.NexusTV = { version: VERSION };
})();
