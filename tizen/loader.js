/* Nexus TV (installed app) loader. The app ships with a copy of Nexus TV inside it, and keeps itself
 * up to date: it checks GitHub for a newer version in the background, saves it on the TV, and uses
 * it from the next launch (or straight away when Eoin sends "Check for update"). If anything about
 * a downloaded version is broken, the built-in copy is always there to fall back to. */
(function () {
  var RAW = 'https://raw.githubusercontent.com/Eoinknd16/NexusTV/main/app/';
  var BUNDLED = window.NX_BUNDLED || '0.0.0';
  function cmp(a, b) {
    a = String(a).split('.'); b = String(b).split('.');
    for (var i = 0; i < 3; i++) { var x = +a[i] || 0, y = +b[i] || 0; if (x !== y) return x - y; }
    return 0;
  }
  var cached = null;
  try { cached = JSON.parse(localStorage.getItem('nx.code') || 'null'); } catch (e) {}
  // A downloaded version that crashed on its last start is skipped.
  var bad = localStorage.getItem('nx.codeBad');
  var use = cached && cached.js && cmp(cached.version, BUNDLED) > 0 && bad !== cached.version ? cached : null;
  if (use) {
    var st = document.createElement('style'); st.textContent = use.css; document.head.appendChild(st);
    localStorage.setItem('nx.codeTrying', use.version);
    var sc = document.createElement('script'); sc.text = use.js + '\n;window.NX_STARTED=1;'; document.body.appendChild(sc);
    setTimeout(function () {
      if (!window.NexusTV) { localStorage.setItem('nx.codeBad', use.version); location.reload(); }
    }, 8000);
  } else {
    var ln = document.createElement('link'); ln.rel = 'stylesheet'; ln.href = 'style.css'; document.head.appendChild(ln);
    var s2 = document.createElement('script'); s2.src = 'app.js'; document.body.appendChild(s2);
  }
  window.NX_CODE_VERSION = use ? use.version : BUNDLED;
  window.NX_UPDATE = function (applyNow) {
    var have = window.NX_CODE_VERSION;
    return fetch(RAW + 'version.json?t=' + Date.now(), { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (v) {
      if (cmp(v.version, have) <= 0) return 'Already up to date (' + have + ')';
      return Promise.all([
        fetch(RAW + 'app.js?t=' + Date.now(), { cache: 'no-store' }).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); }),
        fetch(RAW + 'style.css?t=' + Date.now(), { cache: 'no-store' }).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); }),
      ]).then(function (parts) {
        if (parts[0].indexOf('NexusTV') < 0) throw new Error('Download looked wrong');
        localStorage.setItem('nx.code', JSON.stringify({ version: v.version, js: parts[0], css: parts[1] }));
        localStorage.removeItem('nx.codeBad');
        if (applyNow) setTimeout(function () { location.reload(); }, 800);
        return 'Updated to ' + v.version + (applyNow ? ', restarting' : ' (used from the next start)');
      });
    });
  };
  setTimeout(function () { window.NX_UPDATE(false).catch(function () {}); }, 20000);
})();
