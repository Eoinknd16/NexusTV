// Nexus Support: lets Eoin see and fix the family's TV apps (Fire TV + Samsung) remotely.
// While Nexus is open a TV keeps one request waiting here (sending only its ID), so fixes reach it
// at once; it sends data only when Eoin asks. Eoin's phone also keeps one request waiting, so a
// "help" press reaches it at once. Plain Node, no dependencies, JSON file storage.
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = +process.env.PORT || 3460;
const ADMIN_KEY = process.env.ADMIN_KEY || '';
const DATA = process.env.DATA_DIR || path.join(__dirname, 'data');
const FILE = path.join(DATA, 'db.json');
fs.mkdirSync(DATA, { recursive: true });
if (ADMIN_KEY.length < 16) { console.error('ADMIN_KEY missing or too short (set it in .env)'); process.exit(1); }

let db = { devices: {}, pairCodes: {} };
try { db = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch (_) {}
db.pairCodes = db.pairCodes || {};
let saveTimer = null;
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    const tmp = FILE + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(db));
    fs.renameSync(tmp, FILE);
  }, 300);
}

const now = () => Date.now();
const rid = (n = 12) => crypto.randomBytes(n).toString('base64url');
// Phone remote control (paired phones) may only send these.
const CONTROL = new Set(['status', 'key', 'openTitle', 'playTitle', 'play', 'pause', 'togglePause', 'seek', 'stop', 'subtitles', 'iptvAdd', 'setTheme', 'type']);
const COMMANDS = new Set(['play', 'pause', 'togglePause', 'seek', 'stop', 'playTitle', 'subtitles', 'status', 'message', 'resync', 'addAddon', 'removeAddon', 'setSetting', 'clearCache', 'resetApp', 'restart', 'checkUpdate', 'key', 'sendLogs', 'openTitle', 'iptvAdd', 'setTheme', 'type']);

function send(res, code, body, type = 'application/json') {
  const data = type === 'application/json' ? JSON.stringify(body) : body;
  res.writeHead(code, {
    'Content-Type': type, 'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Authorization, Content-Type',
    'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
  });
  res.end(data);
}
function body(req) {
  return new Promise((resolve) => {
    let s = '';
    req.on('data', (c) => { s += c; if (s.length > 2e6) req.destroy(); });
    req.on('end', () => { try { resolve(s ? JSON.parse(s) : {}); } catch (_) { resolve({}); } });
  });
}
function bearer(req) { const h = req.headers.authorization || ''; return h.startsWith('Bearer ') ? h.slice(7) : ''; }
function safeEq(a, b) { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); }
const trim = (arr, n) => (arr.length > n ? arr.slice(arr.length - n) : arr);

// Long-poll: a TV with Nexus open waits here (up to 25s) and gets commands the moment they're queued.
const waiters = new Map(); // deviceId -> { res, timer }
// Not yet sent, or sent but never answered (the connection it went down died): send again.
function pending(d) { return d.commands.filter((c) => !c.sentAt || (!c.doneAt && now() - c.sentAt > 20_000)); }
function deliver(d, res) {
  // A dead connection would swallow the fixes: leave them queued for the TV's next request.
  if (res.destroyed || res.writableEnded) return;
  const out = d.approved || (d.controllers || []).length ? pending(d) : [];
  out.forEach((c) => { c.sentAt = now(); });
  save();
  send(res, 200, { commands: out.map(({ id, type, payload }) => ({ id, type, payload })), pollMs: d.liveUntil > now() ? 2000 : 120000, approved: d.approved });
}
function wakeDevice(d) {
  const w = waiters.get(d.id);
  if (w) { waiters.delete(d.id); clearTimeout(w.timer); deliver(d, w.res); }
}
function queue(d, type, payload, from) {
  const c = { id: rid(8), type, payload: payload || {}, createdAt: now(), from: from || 'admin' };
  d.commands.push(c);
  d.commands = trim(d.commands, 80);
  save(); wakeDevice(d);
  return c;
}

// Eoin's phone waiting for "help" presses (long-poll, like the TVs).
const admins = new Set(); // { res, since, timer }
function helps(since) {
  return Object.values(db.devices).filter((d) => d.helpAt > since && !d.helpDone).map((d) => ({ id: d.id, name: d.name, at: d.helpAt, note: d.helpNote || '' }));
}
function wakeAdmins() {
  for (const a of [...admins]) { const h = helps(a.since); if (h.length) { admins.delete(a); clearTimeout(a.timer); send(a.res, 200, { helps: h, now: now() }); } }
}
// Connected = Nexus is open on that TV right now with a request waiting (fixes arrive at once).
const connected = (d) => waiters.has(d.id) || now() - d.lastSeen < 35_000;

// What the admin sees (never the device token).
function view(d) {
  const { token, ...rest } = d;
  const on = connected(d);
  return { ...rest, controllers: (d.controllers || []).map((c) => ({ name: c.name, createdAt: c.createdAt })), online: on, connected: on, live: on, now: now() };
}

async function handle(req, res) {
  const url = new URL(req.url, 'http://x');
  const p = url.pathname;
  if (req.method === 'OPTIONS') return send(res, 204, '');

  // ---- Device side ----
  if (p === '/api/device/hello' && req.method === 'POST') {
    const b = await body(req);
    const id = String(b.deviceId || '').slice(0, 64);
    if (!id) return send(res, 400, { error: 'deviceId' });
    let d = db.devices[id];
    if (d && !safeEq(bearer(req), d.token)) return send(res, 403, { error: 'This device id is taken; make a new one' });
    if (!d) {
      d = db.devices[id] = {
        id, token: rid(24), name: b.name || (b.platform || 'TV') + ' ' + id.slice(0, 4).toUpperCase(),
        approved: false, platform: b.platform || '?', firstSeen: now(), lastSeen: now(),
        status: {}, errors: [], logs: [], commands: [], liveUntil: 0, notes: '',
      };
      console.log('New device', id, b.platform);
    }
    d.platform = b.platform || d.platform;
    d.lastSeen = now(); save();
    return send(res, 200, { token: d.token, approved: d.approved, name: d.name });
  }
  if ((p === '/api/device/beat' || p === '/api/device/wait') && req.method === 'POST') {
    const token = bearer(req);
    const d = Object.values(db.devices).find((x) => safeEq(token, x.token));
    if (!d) return send(res, 401, { error: 'hello first' });
    const b = await body(req);
    d.lastSeen = now();
    // TVs send nothing but their token unless Eoin asked for something; only then is there data here.
    if (b.status && typeof b.status === 'object') { d.status = b.status; d.statusAt = now(); d.version = b.status.version || d.version; }
    if (Array.isArray(b.errors) && b.errors.length) d.errors = trim(d.errors.concat(b.errors.slice(0, 50).map((e) => ({ at: now(), ...e }))), 100);
    if (Array.isArray(b.logs) && b.logs.length) d.logs = trim(d.logs.concat(b.logs.slice(0, 500)), 600);
    // "Ask for help", pressed by someone at the TV: the one time a TV speaks up on its own.
    if (b.help && typeof b.help === 'object') { d.helpAt = now(); d.helpNote = String(b.help.note || '').slice(0, 300); d.helpDone = false; wakeAdmins(); }
    if (b.helpCancel) d.helpDone = true;
    (b.results || []).forEach((r) => {
      const c = d.commands.find((x) => x.id === r.id);
      if (c) { c.doneAt = now(); c.ok = !!r.ok; c.result = String(r.message || '').slice(0, 500); }
    });
    d.commands = trim(d.commands, 80);
    const allowed = d.approved || (d.controllers || []).length;
    if (p === '/api/device/wait' && !(allowed && pending(d).length) && !(b.results || []).length) {
      // Nothing to do yet: hold the request open until something is queued (or 25s pass).
      const prev = waiters.get(d.id); if (prev) { clearTimeout(prev.timer); send(prev.res, 200, { commands: [] }); }
      const timer = setTimeout(() => { if (waiters.get(d.id)?.res === res) { waiters.delete(d.id); deliver(d, res); } }, 25_000);
      waiters.set(d.id, { res, timer });
      req.on('close', () => { if (waiters.get(d.id)?.res === res) { clearTimeout(timer); waiters.delete(d.id); } });
      save();
      return;
    }
    return deliver(d, res);
  }

  // "Ask for help" straight away (not waiting for the TV's next check-in).
  if (p === '/api/device/help' && req.method === 'POST') {
    const d = Object.values(db.devices).find((x) => safeEq(bearer(req), x.token));
    if (!d) return send(res, 401, { error: 'hello first' });
    const b = await body(req);
    d.lastSeen = now();
    if (b.cancel) d.helpDone = true;
    else { d.helpAt = now(); d.helpNote = String(b.note || 'Asked for help on the TV').slice(0, 300); d.helpDone = false; }
    if (b.status && typeof b.status === 'object') { d.status = b.status; d.statusAt = now(); d.version = b.status.version || d.version; }
    save(); wakeAdmins();
    return send(res, 200, { ok: true });
  }

  // ---- Pairing a phone with a TV: the TV shows a 6-digit code, the phone types it in. ----
  if (p === '/api/device/paircode' && req.method === 'POST') {
    const d = Object.values(db.devices).find((x) => safeEq(bearer(req), x.token));
    if (!d) return send(res, 401, { error: 'hello first' });
    for (const [k, v] of Object.entries(db.pairCodes)) if (v.exp < now() || v.deviceId === d.id) delete db.pairCodes[k];
    let code; do { code = String(crypto.randomInt(100000, 1000000)); } while (db.pairCodes[code]);
    db.pairCodes[code] = { deviceId: d.id, exp: now() + 10 * 60_000 };
    save();
    return send(res, 200, { code, expiresIn: 600 });
  }
  if (p === '/api/pair' && req.method === 'POST') {
    const b = await body(req);
    const entry = db.pairCodes[String(b.code || '').trim()];
    if (!entry || entry.exp < now()) return send(res, 404, { error: 'That code is wrong or has expired. Open Pair a phone on the TV for a new one.' });
    const d = db.devices[entry.deviceId];
    if (!d) return send(res, 404, { error: 'That TV is gone' });
    delete db.pairCodes[String(b.code).trim()];
    const token = rid(24);
    d.controllers = (d.controllers || []).concat([{ token, name: String(b.name || 'Phone').slice(0, 40), createdAt: now() }]);
    queue(d, 'message', { text: 'Paired with ' + String(b.name || 'a phone').slice(0, 40) + '. It can now control Nexus on this TV.', pairedOk: true }, 'pair');
    save();
    return send(res, 200, { deviceId: d.id, token, name: d.name, platform: d.platform });
  }
  // Paired phones: see the TV's status and send it remote-control commands.
  if (p.startsWith('/api/control/')) {
    const id = p.split('/')[3];
    const d = db.devices[id];
    const tok = bearer(req);
    const isAdmin = safeEq(tok, ADMIN_KEY);
    if (!d || !(isAdmin || (d.controllers || []).some((c) => safeEq(tok, c.token)))) return send(res, 401, { error: 'Not paired with this TV' });
    if (p.endsWith('/state') && req.method === 'GET') {
      const st = d.status || {};
      return send(res, 200, {
        name: d.name, platform: d.platform, online: now() - d.lastSeen < 60_000 || waiters.has(d.id), statusAt: d.statusAt || 0,
        screen: st.screen || '', playing: st.playing || null, version: d.version, lastInputAt: st.lastInputAt || 0,
        results: d.commands.filter((c) => c.doneAt && now() - c.doneAt < 30_000).map((c) => ({ id: c.id, type: c.type, ok: c.ok, result: c.result })),
      });
    }
    if (p.endsWith('/commands') && req.method === 'POST') {
      const b = await body(req);
      if (!(isAdmin ? COMMANDS : CONTROL).has(b.type)) return send(res, 400, { error: 'Not allowed' });
      return send(res, 200, queue(d, b.type, b.payload, isAdmin ? 'admin' : 'phone'));
    }
    if (p.endsWith('/unpair') && req.method === 'POST') {
      d.controllers = (d.controllers || []).filter((c) => !safeEq(tok, c.token)); save();
      return send(res, 200, { ok: true });
    }
    return send(res, 404, { error: 'Not found' });
  }

  // ---- Admin side ----
  if (p === '/admin' || p === '/') {
    return send(res, 200, fs.readFileSync(path.join(__dirname, 'public', 'admin.html'), 'utf8'), 'text/html; charset=utf-8');
  }
  if (p.startsWith('/api/admin/')) {
    if (!safeEq(bearer(req), ADMIN_KEY)) return send(res, 401, { error: 'Wrong admin key' });
    const parts = p.split('/').slice(3); // devices, :id, action
    // Eoin's phone waits here for help requests (up to 25s), so they show up the moment they're made.
    if (parts[0] === 'events' && req.method === 'GET') {
      const since = +url.searchParams.get('since') || 0;
      const h = helps(since);
      if (h.length) return send(res, 200, { helps: h, now: now() });
      const a = { res, since };
      a.timer = setTimeout(() => { if (admins.delete(a)) send(res, 200, { helps: [], now: now() }); }, 25_000);
      admins.add(a);
      req.on('close', () => { if (admins.delete(a)) clearTimeout(a.timer); });
      return;
    }
    if (parts[0] === 'devices' && !parts[1] && req.method === 'GET') {
      return send(res, 200, Object.values(db.devices).sort((a, b) => b.lastSeen - a.lastSeen).map(view));
    }
    const d = db.devices[parts[1]];
    if (parts[0] === 'devices' && d) {
      if (!parts[2] && req.method === 'GET') return send(res, 200, view(d));
      if (!parts[2] && req.method === 'DELETE') { delete db.devices[d.id]; save(); return send(res, 200, { ok: true }); }
      if (!parts[2] && req.method === 'POST') {
        const b = await body(req);
        if (typeof b.name === 'string') d.name = b.name.slice(0, 60);
        if (typeof b.notes === 'string') d.notes = b.notes.slice(0, 2000);
        if (typeof b.approved === 'boolean') { d.approved = b.approved; if (b.approved) wakeDevice(d); }
        if (b.helpDone === true) d.helpDone = true;
        save(); return send(res, 200, view(d));
      }
      if (parts[2] === 'live' && req.method === 'POST') {
        const b = await body(req);
        d.liveUntil = b.off ? 0 : now() + 10 * 60_000;
        if (!b.off) queue(d, 'status', {}, 'admin'); else save();
        return send(res, 200, view(d));
      }
      if (parts[2] === 'commands' && req.method === 'POST') {
        const b = await body(req);
        if (!COMMANDS.has(b.type)) return send(res, 400, { error: 'Unknown command' });
        const c = queue(d, b.type, b.payload, 'admin');
        return send(res, 200, { ...c, connected: connected(d), approved: !!d.approved });
      }
      if (parts[2] === 'clear' && req.method === 'POST') { d.errors = []; d.logs = []; d.commands = d.commands.filter((c) => !c.doneAt); save(); return send(res, 200, view(d)); }
    }
    return send(res, 404, { error: 'Not found' });
  }
  if (p === '/health') return send(res, 200, { ok: true, devices: Object.keys(db.devices).length });
  send(res, 404, { error: 'Not found' });
}

http.createServer((req, res) => handle(req, res).catch((e) => { console.error(e); send(res, 500, { error: 'Server error' }); }))
  .listen(PORT, () => console.log('Nexus Support on port ' + PORT));
