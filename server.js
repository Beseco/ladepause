'use strict';
// Ladepause – selbst gehosteter App-Launcher. Nur Node-Bordmittel, keine Pakete.
const http = require('node:http'), https = require('node:https'), fs = require('node:fs'), path = require('node:path');
const crypto = require('node:crypto'), dns = require('node:dns'), net = require('node:net'), zlib = require('node:zlib');

const PORT = Number(process.env.PORT || 8080);
const DATA = process.env.DATA_DIR || path.join(__dirname, 'data');
const PASSWORD = process.env.APP_PASSWORD || '';
const PUBLIC_URL = process.env.PUBLIC_URL ? new URL(process.env.PUBLIC_URL) : null;
const ALLOW_PRIVATE = process.env.ICONS_ALLOW_PRIVATE === '1';
const SESSION_DAYS = 400;
const TRUST_CF_IP = process.env.TRUST_CF_IP === '1';
// Grenzen für neue Geräte: je Absender und darüber eine Gesamtgrenze (gegen Passwort-Raten von vielen Adressen).
const FAILS_SENDER = 10, FAILS_TOTAL = 30, PAIRS_SENDER = 20, PAIRS_TOTAL = 50;
if (PASSWORD.length < 12) { console.error('APP_PASSWORD fehlt oder ist kürzer als 12 Zeichen.'); process.exit(1); }

const ICONS = path.join(DATA, 'icons');
fs.mkdirSync(ICONS, { recursive: true });
const F_CONFIG = path.join(DATA, 'config.json'), F_SESSIONS = path.join(DATA, 'sessions.json');
function readJson(f, fallback) {
  if (!fs.existsSync(f)) return fallback;
  return JSON.parse(fs.readFileSync(f, 'utf8')); // defekte Datei: lieber Abbruch als stilles Überschreiben
}
function writeJson(f, v) { fs.writeFileSync(f + '.tmp', JSON.stringify(v, null, 2), { mode: 0o600 }); fs.renameSync(f + '.tmp', f); }
const DESIGNS = ['nachtfahrt', 'polarlicht', 'lounge']; // das erste gilt, wenn nichts oder Unbekanntes gespeichert ist
let config = { design: DESIGNS[0], ...readJson(F_CONFIG, { rev: 0, theme: 'auto', redirect: 'auto', sections: [] }) };
let sessions = readJson(F_SESSIONS, {});

const sha = s => crypto.createHash('sha256').update(s).digest('hex');
const token = () => crypto.randomBytes(32).toString('base64url');
class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }

/* ---------- Konfiguration prüfen ---------- */
const ICON_RE = /^[a-f0-9]{32}\.(png|jpg|gif|webp|ico|svg)$/;
function cleanUrl(u) {
  let x; try { x = new URL(String(u)); } catch { throw new HttpError(400, 'Ungültige Adresse'); }
  if (!/^https?:$/.test(x.protocol)) throw new HttpError(400, 'Nur http- und https-Adressen sind erlaubt');
  return x.href.slice(0, 2000);
}
function cleanConfig(c) {
  if (!c || !Array.isArray(c.sections) || c.sections.length > 60) throw new HttpError(400, 'Ungültige Konfiguration');
  const str = (s, n) => String(s ?? '').trim().slice(0, n);
  return {
    design: DESIGNS.includes(c.design) ? c.design : DESIGNS[0],
    theme: ['auto', 'light', 'dark'].includes(c.theme) ? c.theme : 'auto',
    redirect: ['auto', 'always', 'never'].includes(c.redirect) ? c.redirect : 'auto',
    sections: c.sections.map(s => {
      if (!s || !Array.isArray(s.apps) || s.apps.length > 300) throw new HttpError(400, 'Ungültiger Bereich');
      return {
        id: str(s.id, 40) || crypto.randomUUID(), name: str(s.name, 60) || 'Ohne Namen',
        apps: s.apps.map(a => ({
          id: str(a?.id, 40) || crypto.randomUUID(), url: cleanUrl(a?.url),
          name: str(a?.name, 80) || new URL(a.url).hostname, icon: ICON_RE.test(a?.icon) ? a.icon : null
        }))
      };
    })
  };
}
function pruneIcons() {
  const used = new Set(config.sections.flatMap(s => s.apps.map(a => a.icon)));
  for (const f of fs.readdirSync(ICONS)) {
    const p = path.join(ICONS, f);
    if (!used.has(f) && Date.now() - fs.statSync(p).mtimeMs > 864e5) fs.unlinkSync(p);
  }
}

/* ---------- Symbole laden (gegen Zugriffe ins interne Netz geschützt) ---------- */
const blocked = new net.BlockList();
for (const [a, p] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12],
  ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 3]]) blocked.addSubnet(a, p, 'ipv4');
const global6 = new net.BlockList(); global6.addSubnet('2000::', 3, 'ipv6');
const tunnel6 = new net.BlockList(); tunnel6.addSubnet('2002::', 16, 'ipv6'); tunnel6.addSubnet('2001::', 32, 'ipv6');
function ipAllowed(ip) {
  if (ALLOW_PRIVATE) return true;
  if (net.isIPv4(ip)) return !blocked.check(ip, 'ipv4');
  return global6.check(ip, 'ipv6') && !tunnel6.check(ip, 'ipv6');
}
// Prüft genau die Adresse, zu der auch verbunden wird (kein DNS-Rebinding möglich).
function safeLookup(host, opts, cb) {
  dns.lookup(host, { ...opts, all: true }, (err, list) => {
    if (err) return cb(err);
    const ok = list.filter(x => ipAllowed(x.address));
    if (!ok.length) return cb(new Error('Interne Adresse gesperrt'));
    opts.all ? cb(null, ok) : cb(null, ok[0].address, ok[0].family);
  });
}
function fetchLimited(url, max, accept, hops = 0) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    if (!/^https?:$/.test(u.protocol)) return reject(new Error('Protokoll'));
    const literal = u.hostname.replace(/^\[|\]$/g, '');
    if (net.isIP(literal) && !ipAllowed(literal)) return reject(new Error('Interne Adresse gesperrt'));
    const req = (u.protocol === 'https:' ? https : http).get(u, {
      lookup: safeLookup, signal: AbortSignal.timeout(8000),
      headers: { 'user-agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36', accept, 'accept-encoding': 'gzip, identity', 'accept-language': 'de,en;q=0.7' }
    }, res => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        res.destroy();
        if (hops >= 5) return reject(new Error('Zu viele Weiterleitungen'));
        let next; try { next = new URL(res.headers.location, u).href; } catch (e) { return reject(e); }
        return resolve(fetchLimited(next, max, accept, hops + 1));
      }
      if (res.statusCode !== 200) { res.destroy(); return reject(new Error('HTTP ' + res.statusCode)); }
      const chunks = []; let n = 0, done = false;
      const finish = () => {
        if (done) return; done = true;
        let body = Buffer.concat(chunks);
        try { if (res.headers['content-encoding'] === 'gzip') body = zlib.gunzipSync(body, { finishFlush: zlib.constants.Z_SYNC_FLUSH, maxOutputLength: 8e6 }); }
        catch (e) { return reject(e); }
        resolve({ body, url: u.href, truncated: n > max });
      };
      res.on('data', c => { chunks.push(c); n += c.length; if (n > max) { finish(); res.destroy(); } });
      res.on('end', finish); res.on('error', reject);
    });
    req.on('error', reject);
  });
}
function imageType(b) {
  if (b.length < 16) return null;
  if (b.readUInt32BE(0) === 0x89504e47) return 'png';
  if (b[0] === 0xff && b[1] === 0xd8) return 'jpg';
  if (b.toString('latin1', 0, 3) === 'GIF') return 'gif';
  if (b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') return 'webp';
  if (b.readUInt32BE(0) === 0x00000100) return 'ico';
  if (/^\s*(<\?xml[\s\S]{0,500}?)?(<!--[\s\S]{0,1000}?-->\s*)?(<!DOCTYPE svg[\s\S]{0,500}?>\s*)?<svg[\s>]/i.test(b.toString('utf8', 0, 3000))) return 'svg';
  return null;
}
const unescapeHtml = s => s.replace(/&(amp|lt|gt|quot|apos|#\d+|#x[\da-f]+);/gi, (m, e) => {
  if (e[0] !== '#') return { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }[e.toLowerCase()];
  const n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : +e.slice(1);
  return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : m;
});
async function resolveSite(url) {
  let title = null, base = url; const cands = [];
  try {
    const page = await fetchLimited(url, 1.5e6, 'text/html,*/*;q=0.5');
    base = page.url;
    // Fremde Seiten: Menge begrenzen, und kein Ausdruck darf über das nächste „<“ hinauslaufen – sonst wächst die Laufzeit quadratisch.
    const html = page.body.subarray(0, 3e6).toString('utf8');
    const attr = (t, a) => { const m = t.match(new RegExp('\\s' + a + '\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\'|([^\\s>]+))', 'i')); return m ? unescapeHtml(m[1] ?? m[2] ?? m[3]) : ''; };
    for (const t of (html.match(/<meta\s[^<>]{1,2000}>/gi) || []).slice(0, 2000)) if (attr(t, 'property') === 'og:site_name') title = attr(t, 'content');
    title = (title || unescapeHtml(html.match(/<title[^<>]{0,300}>([^<]{1,300})/i)?.[1] || '')).replace(/\s+/g, ' ').trim().slice(0, 80) || null;
    for (const t of (html.match(/<link\s[^<>]{1,3000}>/gi) || []).slice(0, 2000)) {
      const rel = attr(t, 'rel').toLowerCase(), href = attr(t, 'href');
      if (!href || !/icon/.test(rel) || /mask-icon/.test(rel)) continue;
      const size = parseInt(attr(t, 'sizes')) || (/svg/.test(attr(t, 'type') + href) ? 150 : /apple/.test(rel) ? 180 : 16);
      cands.push({ href, score: Math.min(size, 256) + (/apple/.test(rel) ? 100 : 0) });
    }
  } catch { /* Seite nicht lesbar: trotzdem Standardpfade probieren */ }
  cands.sort((a, b) => b.score - a.score);
  const list = [...cands.slice(0, 4).map(c => c.href), '/apple-touch-icon.png', '/favicon.ico'];
  for (const href of list) {
    try {
      const abs = new URL(href, base).href;
      let body;
      if (abs.startsWith('data:image/')) body = Buffer.from(await (await fetch(abs)).arrayBuffer());
      else { const r = await fetchLimited(abs, 1e6, 'image/*'); if (r.truncated) continue; body = r.body; }
      const ext = imageType(body); if (!ext) continue;
      const name = sha(body).slice(0, 32) + '.' + ext;
      fs.writeFileSync(path.join(ICONS, name), body);
      return { icon: name, title };
    } catch { /* nächster Kandidat */ }
  }
  return { icon: null, title };
}

/* ---------- Anmeldung und Gerätekopplung ---------- */
let fails = []; const pairs = new Map();
// Wer fragt? Hinter dem Cloudflare Tunnel kommt alles von derselben Adresse; der Kopf zählt nur, wenn er eingeschaltet ist, denn sonst kann ihn jeder erfinden.
function sender(req) {
  const ip = (TRUST_CF_IP && req.headers['cf-connecting-ip']) || req.socket.remoteAddress || '';
  if (!net.isIPv6(ip) || ip.includes('.')) return ip;
  // IPv6: Ein Anschluss hat ein ganzes /64-Netz, das zählt als ein Absender.
  const [head, tail] = ip.split('::').map(t => t ? t.split(':') : []);
  const full = tail ? [...head, ...Array(8 - head.length - tail.length).fill('0'), ...tail] : head;
  return full.slice(0, 4).map(h => parseInt(h, 16)).join(':');
}
function deviceName(req) {
  const ua = req.headers['user-agent'] || '';
  for (const [r, n] of [[/Tesla|QtCarBrowser/i, 'Tesla'], [/iPhone/, 'iPhone'], [/iPad/, 'iPad'], [/Android/, 'Android'], [/Windows/, 'Windows-PC'], [/Macintosh/, 'Mac'], [/Linux/, 'Linux']]) if (r.test(ua)) return n;
  return 'Unbekanntes Gerät';
}
function setSession(req, res, name) {
  const t = token();
  sessions[sha(t)] = { id: crypto.randomUUID(), name, created: Date.now(), seen: Date.now() };
  writeJson(F_SESSIONS, sessions);
  setCookie(req, res, t); return t;
}
function setCookie(req, res, t) {
  const secure = PUBLIC_URL?.protocol === 'https:' && req.headers.host === PUBLIC_URL.host;
  res.setHeader('set-cookie', `ladepause=${t}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_DAYS * 86400}${secure ? '; Secure' : ''}`);
}
function auth(req) {
  // Alle Cookies prüfen: Ein altes aus einer früheren Installation (teslamon, bordstart) steht oft vor dem gültigen.
  const keys = [...(req.headers.cookie || '').matchAll(/(?<![^;\s])(?:ladepause|teslamon|bordstart)=([\w-]{43})(?=;|$)/g)].map(m => sha(m[1]));
  const key = keys.find(k => Object.hasOwn(sessions, k)), s = key && sessions[key];
  if (!s) return null;
  if (Date.now() - s.created > SESSION_DAYS * 864e5) { delete sessions[key]; writeJson(F_SESSIONS, sessions); return null; }
  if (Date.now() - s.seen > 36e5) { s.seen = Date.now(); writeJson(F_SESSIONS, sessions); }
  return { key, ...s };
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    if (!/^application\/json/.test(req.headers['content-type'] || '')) return reject(new HttpError(415, 'JSON erwartet')); // schützt zugleich vor CSRF
    const c = []; let n = 0;
    req.on('data', d => { n += d.length; if (n > 1e6) { reject(new HttpError(413, 'Zu groß')); req.destroy(); } else c.push(d); });
    req.on('end', () => { try { resolve(JSON.parse(Buffer.concat(c).toString() || '{}') ?? {}); } catch { reject(new HttpError(400, 'Ungültiges JSON')); } });
    req.on('error', reject);
  });
}
const open = {
  'POST /api/login': async (req, res, b) => {
    const who = sender(req);
    fails = fails.filter(f => Date.now() - f.t < 9e5);
    if (fails.length >= FAILS_TOTAL || fails.filter(f => f.who === who).length >= FAILS_SENDER) throw new HttpError(429, 'Zu viele Fehlversuche. Bitte in 15 Minuten erneut versuchen.');
    if (!crypto.timingSafeEqual(Buffer.from(sha(String(b.password ?? ''))), Buffer.from(sha(PASSWORD)))) { fails.push({ t: Date.now(), who }); throw new HttpError(401, 'Passwort stimmt nicht'); }
    setSession(req, res, deviceName(req)); return { ok: true };
  },
  'POST /api/pair/start': async req => {
    for (const [k, p] of pairs) if (Date.now() > p.expires) pairs.delete(k);
    const who = sender(req);
    if (pairs.size >= PAIRS_TOTAL || [...pairs.values()].filter(p => p.who === who).length >= PAIRS_SENDER) throw new HttpError(429, 'Gerade warten zu viele Geräte auf eine Kopplung. Bitte in 10 Minuten erneut versuchen oder das Passwort benutzen.');
    let code; do code = String(crypto.randomInt(1e6)).padStart(6, '0'); while (pairs.has(code));
    const secret = token();
    pairs.set(code, { secret: sha(secret), expires: Date.now() + 6e5, approved: false, name: deviceName(req), who });
    return { code, secret, https: PUBLIC_URL?.protocol === 'https:' && req.headers.host === PUBLIC_URL.host };
  },
  'POST /api/pair/poll': async (req, res, b) => {
    const h = sha(String(b.secret ?? ''));
    for (const [k, p] of pairs) if (p.secret === h) {
      if (Date.now() > p.expires) break;
      if (!p.approved) return { state: 'waiting' };
      // Bis zum Ablauf merken: Ging die Antwort unterwegs verloren, bekommt das Gerät beim nächsten Nachfragen dieselbe Anmeldung.
      if (!p.token) p.token = setSession(req, res, p.name);
      else if (Object.hasOwn(sessions, sha(p.token))) setCookie(req, res, p.token);
      else break; // inzwischen in den Einstellungen abgemeldet
      return { state: 'ok' };
    }
    return { state: 'expired' };
  }
};
const secured = {
  'GET /api/config': async () => config,
  'GET /api/version': async () => ({ nummer: NUMMER, stand: STAND }),
  'PUT /api/config': async (req, res, b) => {
    if (b.rev !== config.rev) throw new HttpError(409, 'Auf einem anderen Gerät geändert. Der aktuelle Stand wurde geladen.');
    const next = { rev: config.rev + 1, ...cleanConfig(b) };
    writeJson(F_CONFIG, next); config = next; pruneIcons(); return config;
  },
  'POST /api/resolve': async (req, res, b) => resolveSite(cleanUrl(b.url)),
  'POST /api/pair/approve': async (req, res, b) => {
    const code = String(b.code ?? '').replace(/\D/g, ''), p = pairs.get(code);
    if (code.length !== 6) throw new HttpError(400, 'Der Code hat sechs Ziffern. Er steht auf dem neuen Gerät.');
    if (!p || Date.now() > p.expires) throw new HttpError(404, 'Diesen Code gibt es nicht oder er ist abgelaufen. Gib den Code ein, der jetzt auf dem neuen Gerät steht. Beide Geräte müssen dieselbe Adresse geöffnet haben.');
    if (!p.approved) { p.approved = true; p.expires = Date.now() + 6e5; } // Zeit, falls das neue Gerät gerade gesperrt ist
    return { name: p.name };
  },
  'GET /api/devices': async (req, res, b, me) => Object.entries(sessions).map(([k, s]) => ({ id: s.id, name: s.name, created: s.created, seen: s.seen, current: k === me.key })).sort((a, b) => b.seen - a.seen),
  'POST /api/devices/remove': async (req, res, b) => {
    for (const [k, s] of Object.entries(sessions)) if (s.id === b.id) delete sessions[k];
    writeJson(F_SESSIONS, sessions); return { ok: true };
  }
};

/* ---------- Server ---------- */
const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', svg: 'image/svg+xml', webmanifest: 'application/manifest+json', png: 'image/png', jpg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', ico: 'image/x-icon' };
const PUB = new Set(fs.readdirSync(path.join(__dirname, 'public')));
// Kennung des laufenden Stands (Oberfläche und Server): frischt Browser-Zwischenspeicher auf und macht Änderungen ohne neue Nummer sichtbar
const STAND = sha([path.join(__dirname, 'server.js'), ...[...PUB].sort().map(f => path.join(__dirname, 'public', f))].map(f => fs.readFileSync(f, 'latin1')).join('')).slice(0, 10);
// Versionsnummer aus der Datei VERSION (bei jedem Meilenstein anpassen). Fehlt sie, läuft Ladepause trotzdem.
let NUMMER = '';
try { NUMMER = fs.readFileSync(path.join(__dirname, 'VERSION'), 'utf8').trim().slice(0, 20); } catch { console.warn('Datei VERSION fehlt, angezeigt wird nur die Kennung.'); }
function publicFile(f) {
  const b = fs.readFileSync(path.join(__dirname, 'public', f));
  return /^(index\.html|app\.js)$/.test(f) ? b.toString().replace(/\/([\w-]+\.(?:js|css))(?=["'])/g, `/$1?v=${STAND}`) : b;
}
const server = http.createServer(async (req, res) => {
  res.setHeader('x-content-type-options', 'nosniff');
  res.setHeader('x-frame-options', 'DENY');
  res.setHeader('content-security-policy', "default-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'");
  const json = (s, v) => { res.writeHead(s, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(v)); };
  try {
    const p = req.url.split('?')[0], route = req.method + ' ' + p;
    if (route === 'GET /healthz') return json(200, { ok: true });
    if (p.startsWith('/api/')) {
      const me = auth(req), h = Object.hasOwn(open, route) ? open[route] : Object.hasOwn(secured, route) ? secured[route] : null;
      if (!h) throw new HttpError(404, 'Nicht gefunden');
      if (secured[route] && !me) throw new HttpError(401, 'Nicht angemeldet');
      return json(200, await h(req, res, req.method === 'GET' ? {} : await readBody(req), me));
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') throw new HttpError(405, 'Nicht erlaubt');
    if (p.startsWith('/icons/')) {
      const f = p.slice(7);
      if (!auth(req) || !ICON_RE.test(f) || !fs.existsSync(path.join(ICONS, f))) throw new HttpError(404, 'Nicht gefunden');
      res.setHeader('content-security-policy', "default-src 'none'; style-src 'unsafe-inline'; sandbox");
      res.writeHead(200, { 'content-type': TYPES[f.split('.')[1]], 'cache-control': 'private, max-age=31536000, immutable' });
      return res.end(fs.readFileSync(path.join(ICONS, f)));
    }
    const f = p === '/' ? 'index.html' : p.slice(1);
    if (!PUB.has(f)) throw new HttpError(404, 'Nicht gefunden');
    res.writeHead(200, { 'content-type': TYPES[f.split('.').pop()] || 'application/octet-stream', 'cache-control': 'no-cache' });
    res.end(publicFile(f));
  } catch (e) {
    if (!e.status) console.error(e);
    if (!res.headersSent) json(e.status || 500, { error: e.status ? e.message : 'Interner Fehler' }); else res.end();
  }
});
server.listen(PORT, () => console.log(`Ladepause läuft auf Port ${PORT}`));
for (const s of ['SIGTERM', 'SIGINT']) process.on(s, () => { server.close(() => process.exit(0)); server.closeAllConnections(); });
