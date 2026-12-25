// Logo-Dateien: werden ausgeliefert, haben die angegebene Größe und stehen in Startseite und Manifest. Aufruf: node --test test/logo.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { inflateSync } from 'node:zlib';
import { starte } from './hilfe.mjs';

// Liest ein PNG (8 Bit, RGB oder RGBA) und liefert Größe und Farbe je Punkt
function png(b) {
  assert.equal(b.toString('latin1', 1, 4), 'PNG');
  const w = b.readUInt32BE(16), h = b.readUInt32BE(20), k = { 2: 3, 6: 4 }[b[25]], teile = []; assert.ok(k && b[24] === 8 && !b[28], 'unerwartetes PNG-Format');
  for (let o = 8; o < b.length;) { const n = b.readUInt32BE(o); if (b.toString('latin1', o + 4, o + 8) === 'IDAT') teile.push(b.subarray(o + 8, o + 8 + n)); o += n + 12; }
  const roh = inflateSync(Buffer.concat(teile)), z = w * k, d = Buffer.alloc(z * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < z; x++) {
    const a = x >= k ? d[y * z + x - k] : 0, o = y ? d[(y - 1) * z + x] : 0, c = x >= k && y ? d[(y - 1) * z + x - k] : 0, p = a + o - c, pa = Math.abs(p - a), po = Math.abs(p - o), pc = Math.abs(p - c);
    d[y * z + x] = roh[y * (z + 1) + 1 + x] + [0, a, o, (a + o) >> 1, pa <= po && pa <= pc ? a : po <= pc ? o : c][roh[y * (z + 1)]];
  }
  return { w, h, punkt: (x, y) => { const i = y * z + x * k; return [d[i], d[i + 1], d[i + 2], k === 4 ? d[i + 3] : 255]; } };
}
async function mit(t) {
  const s = await starte(); t.after(s.ende);
  return async (pfad, art) => { const r = await fetch(s.url + pfad); assert.equal(r.status, 200, pfad); assert.equal(r.headers.get('content-type'), art, pfad); return Buffer.from(await r.arrayBuffer()); };
}
test('Startseite nennt Tab-Symbol und Handy-Symbol, Logo steht in Kopfzeile und Anmeldung', async t => {
  const hole = await mit(t), html = (await hole('/', 'text/html; charset=utf-8')).toString();
  assert.match(html, /<link rel="icon" href="\/favicon\.svg"/); assert.match(html, /<link rel="apple-touch-icon" href="\/apple-touch-icon\.png">/);
  await hole('/favicon.svg', 'image/svg+xml');
  assert.equal(html.match(/<use href="#logo"\/>/g).length, 2); assert.equal(html.match(/aria-label="Ladepause"><use href="#wort"\/>/g).length, 2);
  const b = png(await hole('/apple-touch-icon.png', 'image/png')); assert.deepEqual([b.w, b.h], [180, 180]);
  assert.equal(b.punkt(0, 0)[3], 255, 'iPhone-Symbol braucht volle Ecken, sonst werden sie schwarz');
});
test('Manifest: alle Symbole vorhanden und in der angegebenen Größe', async t => {
  const hole = await mit(t), { icons } = JSON.parse(await hole('/app.webmanifest', 'application/manifest+json'));
  for (const zweck of ['any', 'maskable']) for (const n of [192, 512]) assert.ok(icons.some(i => i.purpose === zweck && i.sizes === `${n}x${n}`), `${zweck} ${n}`);
  for (const i of icons) {
    const b = await hole(i.src, i.type); if (i.type !== 'image/png') continue;
    const p = png(b); assert.equal(`${p.w}x${p.h}`, i.sizes, i.src);
    assert.equal(p.punkt(0, 0)[3], i.purpose === 'maskable' ? 255 : 0, i.src + ': Ecke');
    if (i.purpose !== 'maskable') continue;
    // Android darf bis auf einen Kreis mit 80 % Durchmesser zuschneiden: außerhalb darf nur Hintergrund liegen
    let gelb = 0;
    for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) if (p.punkt(x, y)[0] > 60) { gelb++; assert.ok(Math.hypot(x + .5 - p.w / 2, y + .5 - p.h / 2) <= p.w * .4, `${i.src}: Zeichen ragt bei ${x},${y} aus der sicheren Zone`); }
    assert.ok(gelb > p.w * p.h * .1, i.src + ': Zeichen fehlt');
  }
});
