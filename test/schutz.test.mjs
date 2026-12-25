// Schutz vor bösartigen Seiten und vor Sperren durch Fremde. Aufruf: node --test test/schutz.test.mjs (keine Pakete nötig)
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { gzipSync } from 'node:zlib';
import { starte, PASSWORT } from './hilfe.mjs';

async function mit(t, env) { const s = await starte({ env }); t.after(s.ende); return s; }
async function ruf(s, pfad, body, kopf = {}) {
  const r = await fetch(s.url + pfad, { method: 'POST', headers: { 'content-type': 'application/json', ...kopf }, body: JSON.stringify(body) });
  return { status: r.status, cookie: r.headers.get('set-cookie')?.split(';')[0], ...await r.json() };
}
const von = ip => ({ 'cf-connecting-ip': ip });
const falsch = (s, kopf) => ruf(s, '/api/login', { password: 'falsch' }, kopf);
const richtig = (s, kopf) => ruf(s, '/api/login', { password: PASSWORT }, kopf);
const code = (s, kopf) => ruf(s, '/api/pair/start', {}, kopf);

test('Bösartige Seiten halten den Server nicht auf, normale Titel werden erkannt', async t => {
  const fuellen = (teil, laenge) => teil.repeat(Math.ceil(laenge / teil.length)).slice(0, laenge);
  const seiten = {
    '/normal': '<html><head><title data-x="1">\n  Meine &amp; Seite </title></head></html>',
    '/name': '<meta property="og:site_name" content="Kurzname"><title>Langer Titel</title>',
    '/title': fuellen('<title', 1.5e6), '/meta': fuellen('<meta ', 1.5e6), '/link': fuellen('<link ', 1.5e6),
    '/gross': fuellen('<title', 7.9e6), '/viele': fuellen('<link rel=icon href=x>', 7.9e6)
  };
  const web = createServer((req, res) => {
    if (!(req.url in seiten)) { res.writeHead(404); return res.end(); }
    const gz = seiten[req.url].length > 2e6;
    res.writeHead(200, { 'content-type': 'text/html', ...(gz && { 'content-encoding': 'gzip' }) });
    res.end(gz ? gzipSync(seiten[req.url]) : seiten[req.url]);
  });
  await new Promise(r => web.listen(0, '127.0.0.1', r)); t.after(() => { web.close(); web.closeAllConnections(); });
  const s = await mit(t, { ICONS_ALLOW_PRIVATE: '1' }), { cookie } = await richtig(s);
  const lade = pfad => ruf(s, '/api/resolve', { url: `http://127.0.0.1:${web.address().port}${pfad}` }, { cookie });
  assert.equal((await lade('/normal')).title, 'Meine & Seite');
  assert.equal((await lade('/name')).title, 'Kurzname');
  for (const pfad of ['/title', '/meta', '/link', '/gross', '/viele']) {
    const start = performance.now(), r = await lade(pfad), ms = Math.round(performance.now() - start);
    t.diagnostic(`${pfad}: ${ms} ms`); assert.equal(r.status, 200); assert.ok(ms < 1000, `${pfad} brauchte ${ms} ms`);
  }
});
test('Fehlversuche eines Fremden sperren nur ihn', async t => {
  const s = await mit(t, { TRUST_CF_IP: '1' });
  for (let i = 0; i < 10; i++) assert.equal((await falsch(s, von('203.0.113.1'))).status, 401);
  assert.equal((await richtig(s, von('203.0.113.1'))).status, 429);
  assert.equal((await richtig(s, von('198.51.100.7'))).status, 200);
  await s.vorspulen(16); assert.equal((await richtig(s, von('203.0.113.1'))).status, 200);
});
test('Gesamtgrenze gegen Passwort-Raten von vielen Adressen bleibt', async t => {
  const s = await mit(t, { TRUST_CF_IP: '1' });
  for (let i = 0; i < 30; i++) assert.equal((await falsch(s, von(`203.0.113.${i}`))).status, 401);
  assert.equal((await richtig(s, von('198.51.100.7'))).status, 429);
});
test('IPv6: ein /64-Netz zählt als ein Absender', async t => {
  const s = await mit(t, { TRUST_CF_IP: '1' });
  for (let i = 1; i <= 10; i++) await falsch(s, von(`2001:db8:1:2::${i}`));
  assert.equal((await falsch(s, von('2001:0db8:0001:0002:ffff::1'))).status, 429);
  assert.equal((await falsch(s, von('2001:db8:1:3::1'))).status, 401);
});
test('Ohne Einstellung zählt der mitgeschickte Absender nicht', async t => {
  const s = await mit(t);
  for (let i = 0; i < 10; i++) await falsch(s, von(`203.0.113.${i}`));
  assert.equal((await falsch(s, von('198.51.100.7'))).status, 429);
});
test('Offene Kopplungen: je Absender und insgesamt begrenzt', async t => {
  const s = await mit(t, { TRUST_CF_IP: '1' });
  for (let i = 0; i < 20; i++) assert.equal((await code(s, von('203.0.113.1'))).status, 200);
  assert.equal((await code(s, von('203.0.113.1'))).status, 429);
  assert.equal((await code(s, von('198.51.100.7'))).status, 200);
  for (let i = 0; i < 29; i++) assert.equal((await code(s, von(`192.0.2.${i}`))).status, 200);
  assert.equal((await code(s, von('198.51.100.8'))).status, 429);
  await s.vorspulen(11); assert.equal((await code(s, von('203.0.113.1'))).status, 200);
});
