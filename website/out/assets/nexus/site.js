// Setup page: tick devices, show only their downloads. Themes page: filter chips.
(function () {
  var devs = document.querySelectorAll('.dev');
  if (devs.length) {
    var saved = [];
    try { saved = JSON.parse(localStorage.getItem('nexus.devs') || '[]'); } catch (e) {}
    var q = new URLSearchParams(location.search).get('d');
    if (q) saved = q.split(',');
    function paint() {
      var on = [];
      devs.forEach(function (d) { if (d.classList.contains('on')) on.push(d.dataset.k); d.setAttribute('aria-pressed', d.classList.contains('on')); });
      document.querySelectorAll('.plan').forEach(function (p) { p.hidden = on.indexOf(p.dataset.k) < 0; });
      document.getElementById('plan-empty').hidden = on.length > 0;
      document.getElementById('plan-head').hidden = on.length === 0;
      document.getElementById('plan-count').textContent = '· ' + on.length + (on.length === 1 ? ' file' : ' files');
      try { localStorage.setItem('nexus.devs', JSON.stringify(on)); } catch (e) {}
    }
    devs.forEach(function (d) {
      if (saved.indexOf(d.dataset.k) >= 0) d.classList.add('on');
      d.addEventListener('click', function () { d.classList.toggle('on'); paint(); });
    });
    paint();
  }
  var chips = document.querySelectorAll('.chip');
  chips.forEach(function (c) {
    c.addEventListener('click', function () {
      chips.forEach(function (x) { x.classList.toggle('on', x === c); });
      var f = c.dataset.f;
      document.querySelectorAll('.theme').forEach(function (t) { t.hidden = f !== 'all' && t.dataset.cat !== f; });
    });
  });
  document.querySelectorAll('.drawer a').forEach(function (a) { a.addEventListener('click', function () { document.body.classList.remove('nav-open'); }); });
})();
