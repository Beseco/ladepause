// Speicherung des Designs auf Server-Ebene. Aufruf: node --test test/design.test.mjs (keine Pakete nötig)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { starte, PASSWORT } from './hilfe.mjs';
async function mit(t) {
  const s = await starte(); t.after(s.ende); let cookie = '';
  const ruf = async (method, pfad, body) => {
    const r = await fetch(s.url + pfad, { method, headers: { cookie, ...(body && { 'content-type': 'application/json' }) }, body: body && JSON.stringify(body) });
    cookie = r.headers.get('set-cookie')?.split(';')[0] || cookie; return { status: r.status, ...await r.json() };
  };
  await ruf('POST', '/api/login', { password: PASSWORT }); return { s, ruf };
}
test('Neue Installation startet mit Nachtfahrt', async t => { const { ruf } = await mit(t); assert.equal((await ruf('GET', '/api/config')).design, 'nachtfahrt'); });
test('Auswahl übersteht einen Neustart', async t => {
  const { s, ruf } = await mit(t);
  for (const design of ['polarlicht', 'lounge']) {
    const c = await ruf('GET', '/api/config'); assert.equal((await ruf('PUT', '/api/config', { ...c, design })).design, design);
    await s.aus(); await s.an(); assert.equal((await ruf('GET', '/api/config')).design, design);
  }
});
test('Fehlende oder unbekannte Angabe ergibt Nachtfahrt', async t => {
  const { ruf } = await mit(t);
  for (const design of ['lounge', undefined, 'lounge', 'gibtsnicht', 'lounge', ['lounge'], 'lounge', null]) {
    const { rev } = await ruf('GET', '/api/config'), r = await ruf('PUT', '/api/config', { rev, theme: 'dark', sections: [], design });
    assert.equal(r.status, 200); assert.equal(r.design, design === 'lounge' ? 'lounge' : 'nachtfahrt'); assert.equal(r.theme, 'dark');
  }
});
test('Daten einer älteren Fassung ohne Design werden weiter gelesen', async t => {
  const { s, ruf } = await mit(t); await s.aus();
  writeFileSync(join(s.data, 'config.json'), JSON.stringify({ rev: 7, theme: 'light', redirect: 'never', sections: [{ id: 'x', name: 'Alt', apps: [] }] }));
  await s.an(); const c = await ruf('GET', '/api/config');
  assert.deepEqual([c.design, c.theme, c.rev, c.sections[0].name], ['nachtfahrt', 'light', 7, 'Alt']);
});
test('Alle eingebundenen Dateien werden ausgeliefert, mit Versionsangabe', async t => {
  const { s } = await mit(t), html = await (await fetch(s.url)).text(), dateien = [...html.matchAll(/(?:src|href)="(\/[^"]+)"/g)].map(m => m[1]);
  for (const f of ['style.css', 'nachtfahrt.css', 'polarlicht.css', 'lounge.css', 'design.js', 'app.js']) assert.ok(dateien.some(d => d.startsWith(`/${f}?v=`)), f);
  for (const d of dateien) assert.equal((await fetch(s.url + d)).status, 200, d);
  assert.doesNotMatch(html, /\sstyle="/, 'style-Attribute blockiert die CSP');
  assert.doesNotMatch(readFileSync(new URL('../public/app.js', import.meta.url), 'utf8'), /https?:\/\/(?!www\.youtube\.com)[a-z]/);
});
