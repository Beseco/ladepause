// Kopplung auf Server-Ebene. Aufruf: node --test test/koppeln.test.mjs (keine Pakete nötig)
import test from 'node:test';
import assert from 'node:assert/strict';
import { request } from 'node:http';
import { starte, PASSWORT } from './hilfe.mjs';

// Ein Gerät mit eigenem Cookie-Speicher. http.request statt fetch, weil nur so der Host-Kopf setzbar ist.
function geraet(s, { host, cookies = [] } = {}) {
  const jar = new Map(cookies);
  const ruf = (method, pfad, body) => new Promise((ok, nein) => {
    const r = request(s.url + pfad, { method, headers: { ...(host && { host }), ...(body && { 'content-type': 'application/json' }), cookie: [...jar].map(x => x.join('=')).join('; ') } }, res => {
      let t = ''; res.on('data', d => t += d); res.on('end', () => {
        const c = res.headers['set-cookie']?.[0]; if (c) { const [n, v] = c.split(';')[0].split('='); jar.set(n, v); }
        ok({ status: res.statusCode, cookie: c, ...JSON.parse(t) });
      });
    });
    r.on('error', nein); r.end(body && JSON.stringify(body));
  });
  return { ruf, anmelden: () => ruf('POST', '/api/login', { password: PASSWORT }), code: () => ruf('POST', '/api/pair/start', {}),
    frage: secret => ruf('POST', '/api/pair/poll', { secret }), freigeben: code => ruf('POST', '/api/pair/approve', { code }), apps: () => ruf('GET', '/api/config') };
}
async function mit(t, opt) { const s = await starte(opt); t.after(s.ende); return s; }

for (const [name, PUBLIC_URL, host, secure] of [
  ['leer', '', undefined, false], ['passend (https)', 'https://pause.test', 'pause.test', true],
  ['abweichend (Zugriff über Heimnetz-Adresse)', 'https://pause.test', '192.168.1.5:8080', false], ['passend (http)', 'http://pause.test', 'pause.test', false]
]) test('Koppeln klappt, PUBLIC_URL ' + name, async t => {
  const s = await mit(t, { PUBLIC_URL }), pc = geraet(s, { host }), handy = geraet(s, { host });
  await pc.anmelden(); const { code, secret } = await handy.code();
  assert.match(code, /^\d{6}$/);
  assert.equal((await handy.frage(secret)).state, 'waiting');
  assert.equal((await handy.apps()).status, 401);
  assert.equal((await pc.freigeben(code.slice(0, 3) + ' ' + code.slice(3))).status, 200);
  const r = await handy.frage(secret);
  assert.equal(r.state, 'ok'); assert.equal(/; Secure/.test(r.cookie), secure);
  assert.equal((await handy.apps()).status, 200);
});
test('Alte Cookies einer früheren Installation verdecken die neue Anmeldung nicht', async t => {
  const s = await mit(t), alt = [['bordstart', 'x'.repeat(43)], ['teslamon', 'y'.repeat(43)]];
  const pc = geraet(s, { cookies: alt }), handy = geraet(s, { cookies: alt });
  await pc.anmelden(); assert.equal((await pc.apps()).status, 200, 'Anmeldung mit Passwort');
  const { code, secret } = await handy.code(); await pc.freigeben(code); await handy.frage(secret);
  assert.equal((await handy.apps()).status, 200, 'Anmeldung mit Code');
});
test('Verlorene Antwort: erneutes Nachfragen meldet dasselbe Gerät an, ohne es doppelt anzulegen', async t => {
  const s = await mit(t), pc = geraet(s), handy = geraet(s), neu = geraet(s);
  await pc.anmelden(); const { code, secret } = await handy.code(); await pc.freigeben(code);
  assert.equal((await handy.frage(secret)).state, 'ok'); assert.equal((await neu.frage(secret)).state, 'ok');
  assert.equal((await neu.apps()).status, 200);
  const liste = Object.values(await pc.ruf('GET', '/api/devices')).filter(d => d?.id); assert.equal(liste.length, 2);
  await pc.ruf('POST', '/api/devices/remove', { id: liste.find(d => !d.current).id });
  assert.equal((await neu.frage(secret)).state, 'expired', 'abgemeldetes Gerät kommt mit altem Code nicht zurück');
  assert.equal((await neu.apps()).status, 401);
});
test('Abgelaufener Code: Meldung sagt, was zu tun ist', async t => {
  const s = await mit(t), pc = geraet(s), handy = geraet(s);
  await pc.anmelden(); const { code, secret } = await handy.code(); await s.vorspulen(11);
  const r = await pc.freigeben(code); assert.equal(r.status, 404); assert.match(r.error, /neuen Gerät/);
  assert.equal((await handy.frage(secret)).state, 'expired');
});
test('Kurz vor Ablauf freigegeben: gesperrtes Handy hat noch Zeit, sich zu melden', async t => {
  const s = await mit(t), pc = geraet(s), handy = geraet(s);
  await pc.anmelden(); const { code, secret } = await handy.code(); await s.vorspulen(9); await pc.freigeben(code); await s.vorspulen(5);
  assert.equal((await handy.frage(secret)).state, 'ok');
  await s.vorspulen(6); assert.equal((await handy.frage(secret)).state, 'expired');
});
test('Server-Neustart: alter Code verfällt, neuer klappt, angemeldete Geräte bleiben', async t => {
  const s = await mit(t), pc = geraet(s), handy = geraet(s);
  await pc.anmelden(); const a = await handy.code(); await s.aus(); await s.an();
  assert.equal((await handy.frage(a.secret)).state, 'expired');
  const b = await handy.code(); assert.equal((await pc.freigeben(b.code)).status, 200); assert.equal((await handy.frage(b.secret)).state, 'ok');
});
test('Falsche Eingaben und fehlende Rechte', async t => {
  const s = await mit(t), pc = geraet(s), fremd = geraet(s);
  await pc.anmelden(); const { code } = await fremd.code();
  assert.equal((await fremd.freigeben(code)).status, 401, 'ohne Anmeldung keine Freigabe');
  assert.match((await pc.freigeben('12345')).error, /sechs Ziffern/);
  assert.equal((await fremd.frage('falsch')).state, 'expired');
});
