// Versionsanzeige: nur angemeldet, passend zur Datei VERSION, Kennung folgt jeder Änderung. Aufruf: node --test test/version.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { appendFileSync, cpSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { starte, PASSWORT } from './hilfe.mjs';

const wurzel = fileURLToPath(new URL('..', import.meta.url)), NUMMER = readFileSync(join(wurzel, 'VERSION'), 'utf8').trim();
const anmelden = async s => (await fetch(s.url + '/api/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ password: PASSWORT }) })).headers.get('set-cookie').split(';')[0];
const version = async s => (await fetch(s.url + '/api/version', { headers: { cookie: await anmelden(s) } })).json();

test('Version nur angemeldet, nicht auf der Anmeldeseite oder in /healthz', async t => {
  const s = await starte(); t.after(s.ende);
  const ohne = await fetch(s.url + '/api/version'); assert.equal(ohne.status, 401); assert.ok(!(await ohne.text()).includes(NUMMER));
  for (const p of ['/', '/app.js', '/healthz']) assert.ok(!(await (await fetch(s.url + p)).text()).includes(NUMMER), p);
  assert.equal((await fetch(s.url + '/VERSION')).status, 404);
  const v = await version(s); assert.equal(v.nummer, NUMMER); assert.match(v.stand, /^[a-f0-9]{10}$/);
  assert.ok((await (await fetch(s.url + '/')).text()).includes(`/app.js?v=${v.stand}`), 'Oberfläche trägt dieselbe Kennung');
});

test('Kennung ändert sich mit Oberfläche und Server, ohne VERSION startet Ladepause trotzdem', async t => {
  const ordner = mkdtempSync(join(tmpdir(), 'ladepause-version-')); t.after(() => rmSync(ordner, { recursive: true, force: true }));
  for (const f of ['server.js', 'VERSION', 'public']) cpSync(join(wurzel, f), join(ordner, f), { recursive: true });
  // hilfe.mjs liest den Pfad zum Server beim Laden, deshalb hier ein eigener Start
  const lauf = async () => {
    const data = mkdtempSync(join(ordner, 'data-')), port = 20000 + Math.floor(Math.random() * 20000);
    const kind = spawn(process.execPath, [join(ordner, 'server.js')], { env: { PATH: process.env.PATH, PORT: port, DATA_DIR: data, APP_PASSWORD: PASSWORT }, stdio: ['ignore', 'pipe', 'ignore'] });
    try {
      await new Promise((ok, nein) => { kind.stdout.once('data', ok); kind.once('exit', c => nein(new Error('Server beendet: ' + c))); });
      return await version({ url: `http://127.0.0.1:${port}` });
    } finally { kind.kill(); }
  };
  const a = await lauf();
  appendFileSync(join(ordner, 'public', 'style.css'), '/* neu */\n'); const b = await lauf();
  appendFileSync(join(ordner, 'server.js'), '// neu\n'); const c = await lauf();
  assert.equal(new Set([a.stand, b.stand, c.stand]).size, 3);
  rmSync(join(ordner, 'VERSION')); const d = await lauf();
  assert.equal(d.nummer, ''); assert.equal(d.stand, c.stand);
});

test('Das Container-Abbild enthält die Datei VERSION', () => {
  assert.match(readFileSync(join(wurzel, 'Dockerfile'), 'utf8'), /^COPY .*\bVERSION\b/m);
});
