// Nexus Support: lets Eoin see and fix the family's TV apps (Fire TV + Samsung) remotely.
// TVs check in every minute (every 2s while you're "live" on one); you queue fixes, they
// pick them up and report back. Plain Node, no dependencies, JSON file storage.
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

let db = { devices: {} };
try { db = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch (_) {}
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
const COMMANDS = new Set(['status', 'message', 'resync', 'addAddon', 'removeAddon', 'setSetting', 'clearCache', 'resetApp', 'restart', 'checkUpdate', 'key', 'sendLogs', 'openTitle']);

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

// What the admin sees (never the device token).
function view(d) {
  const { token, ...rest } = d;
  return { ...rest, online: now() - d.lastSeen < 270_000, live: d.liveUntil > now() };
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
  if (p === '/api/device/beat' && req.method === 'POST') {
    const token = bearer(req);
    const d = Object.values(db.devices).find((x) => safeEq(token, x.token));
    if (!d) return send(res, 401, { error: 'hello first' });
    const b = await body(req);
    d.lastSeen = now();
    // TVs send nothing but their token unless Eoin asked for something; only then is there data here.
    if (b.status && typeof b.status === 'object') { d.status = b.status; d.statusAt = now(); d.version = b.status.version || d.version; }
    if (Array.isArray(b.errors) && b.errors.length) d.errors = trim(d.errors.concat(b.errors.slice(0, 50).map((e) => ({ at: now(), ...e }))), 100);
    if (Array.isArray(b.logs) && b.logs.length) d.logs = trim(d.logs.concat(b.logs.slice(0, 500)), 600);
    (b.results || []).forEach((r) => {
      const c = d.commands.find((x) => x.id === r.id);
      if (c) { c.doneAt = now(); c.ok = !!r.ok; c.result = String(r.message || '').slice(0, 500); }
    });
    let out = [];
    if (d.approved) {
      out = d.commands.filter((c) => !c.sentAt || (!c.doneAt && now() - c.sentAt > 120_000));
      out.forEach((c) => { c.sentAt = now(); });
    }
    d.commands = trim(d.commands, 60);
    save();
    return send(res, 200, { commands: out.map(({ id, type, payload }) => ({ id, type, payload })), pollMs: d.liveUntil > now() ? 2000 : 120000, approved: d.approved });
  }

  // ---- Admin side ----
  if (p === '/admin' || p === '/') {
    return send(res, 200, fs.readFileSync(path.join(__dirname, 'public', 'admin.html'), 'utf8'), 'text/html; charset=utf-8');
  }
  if (p.startsWith('/api/admin/')) {
    if (!safeEq(bearer(req), ADMIN_KEY)) return send(res, 401, { error: 'Wrong admin key' });
    const parts = p.split('/').slice(3); // devices, :id, action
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
        if (typeof b.approved === 'boolean') d.approved = b.approved;
        save(); return send(res, 200, view(d));
      }
      if (parts[2] === 'live' && req.method === 'POST') {
        const b = await body(req);
        d.liveUntil = b.off ? 0 : now() + 10 * 60_000;
        if (!b.off) d.commands.push({ id: rid(8), type: 'status', payload: {}, createdAt: now() });
        save();
        return send(res, 200, view(d));
      }
      if (parts[2] === 'commands' && req.method === 'POST') {
        const b = await body(req);
        if (!COMMANDS.has(b.type)) return send(res, 400, { error: 'Unknown command' });
        const c = { id: rid(8), type: b.type, payload: b.payload || {}, createdAt: now() };
        d.commands.push(c); save();
        return send(res, 200, c);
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
