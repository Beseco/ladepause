// Abnahme an einer frisch aufgesetzten, LEEREN Installation: alle Dateien abrufbar und der ganze Ablauf
// mit zwei getrennten Browser-Profilen, das angemeldete Gerät einmal quer und einmal als Handy.
// Braucht Playwright. Verändert die Daten der Installation, deshalb bricht er ab, wenn dort schon Apps liegen.
// Aufruf: URL=http://… PASSWORT=… PLAYWRIGHT=/pfad/node_modules/playwright-core/index.mjs node test/abnahme-browser.mjs [Ordner für Bilder]
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
const { chromium } = await import(process.env.PLAYWRIGHT ? pathToFileURL(process.env.PLAYWRIGHT).href : 'playwright');
const { URL: adresse, PASSWORT } = process.env, bilder = process.argv[2];
if (!adresse || !PASSWORT) throw new Error('URL und PASSWORT angeben');
if (bilder) mkdirSync(bilder, { recursive: true });
let fehler = 0;
const melde = was => { fehler++; console.log('FEHLER ' + was); };
const ist = (a, b, was) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${was}: ${JSON.stringify(a)} statt ${JSON.stringify(b)}`); };

/* ---------- Dateien: alles, was Startseite und Manifest nennen ---------- */
const hole = async pfad => { const r = await fetch(new URL(pfad, adresse)); if (r.status !== 200) melde(`${pfad}: Status ${r.status}`); return r.text(); };
const verweise = [...(await hole('/')).matchAll(/(?:href|src)="([^"#:]+)"/g)].map(m => m[1]);
const manifest = verweise.find(v => v.endsWith('.webmanifest'));
if (!manifest) melde('Kein Manifest auf der Startseite'); else verweise.push(...JSON.parse(await hole(manifest)).icons.map(i => i.src));
for (const v of new Set(verweise)) await hole(v);
await hole('/healthz');
console.log(`Dateien geprüft: ${[...new Set(verweise)].join(', ')}`);

/* ---------- Ablauf ---------- */
const browser = await chromium.launch(), ordner = mkdtempSync(join(tmpdir(), 'ladepause-abnahme-'));
async function geraet(viewport) {
  const c = await browser.newContext({ viewport, acceptDownloads: true }); c.setDefaultTimeout(10000);
  const p = await c.newPage(); p.on('pageerror', e => melde('Skript: ' + e.message)); p.on('dialog', d => d.accept());
  await p.goto(adresse); return p;
}
const stand = p => p.evaluate(async () => (await fetch('/api/config')).json());
const leere = p => p.evaluate(async () => { const c = await (await fetch('/api/config')).json(); await fetch('/api/config', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...c, sections: [], design: 'nachtfahrt', theme: 'auto' }) }); });
const gestalt = p => p.evaluate(() => [document.documentElement.dataset.design, document.documentElement.dataset.theme]);
const quer = { width: 1200, height: 800 }, handy = { width: 390, height: 844 };
let erster = true;
for (const [name, a, b] of [['quer', quer, handy], ['handy', handy, quer]]) {
  const eins = await geraet(a), zwei = await geraet(b);
  const foto = async (p, n) => { if (bilder) await p.screenshot({ path: join(bilder, `${name}-${n}.png`) }); };
  const schritt = async (was, lauf) => { await lauf(); console.log(`ok     ${name}: ${was}`); };
  try {
    await schritt('Anmeldung mit Passwort', async () => {
      await eins.fill('#pw', PASSWORT); await eins.click('#login button'); await eins.waitForSelector('#app:not([hidden])');
      if (erster && (await stand(eins)).sections.some(s => s.apps.length)) throw new Error('Installation ist nicht leer, Abbruch ohne Änderungen');
      erster = false; await leere(eins); await eins.reload(); await eins.waitForSelector('.empty');
    });
    await schritt('Koppeln per Code', async () => {
      await zwei.waitForFunction(() => /\d{3} \d{3}/.test(document.getElementById('paircode').textContent)); await foto(zwei, 'code');
      await eins.click('#pair'); await eins.fill('#code', await zwei.textContent('#paircode')); await eins.click('#f-pair button.primary');
      await zwei.waitForSelector('#app:not([hidden])'); await eins.click('#d-pair [data-close]');
    });
    await schritt('App hinzufügen, auf beiden Geräten sichtbar', async () => {
      await eins.click('#edit'); await eins.click('#addsec'); await eins.fill('#s-name', 'Test'); await eins.click('#f-sec .primary');
      await eins.click('#add'); await eins.fill('#q', 'windy'); await eins.click('#catalog button'); await eins.click('#d-add [data-close]'); await eins.click('#done');
      await eins.waitForFunction(async () => (await (await fetch('/api/config')).json()).sections[0]?.apps.length === 1);
      await zwei.reload(); await zwei.waitForSelector('.tile'); ist(await zwei.locator('.name').allTextContents(), ['Windy'], 'Apps auf dem zweiten Gerät');
    });
    await schritt('drei Designs in Hell und Dunkel, bleiben nach Neuladen', async () => {
      for (const design of ['polarlicht', 'lounge', 'nachtfahrt']) for (const farbe of ['light', 'dark']) {
        await eins.click('#edit'); await eins.click('#settings'); await eins.click(`.wahl:has([value=${design}])`); await eins.selectOption('#theme', farbe);
        await eins.waitForFunction(async ([d, t]) => { const c = await (await fetch('/api/config')).json(); return c.design === d && c.theme === t; }, [design, farbe]);
        await eins.reload(); await eins.waitForSelector('.tile'); ist(await gestalt(eins), [design, farbe], 'nach Neuladen'); await foto(eins, `${design}-${farbe}`);
        await zwei.reload(); await zwei.waitForSelector('.tile'); ist(await gestalt(zwei), [design, farbe], 'auf dem zweiten Gerät');
      }
    });
    await schritt('Export und Import, auch alte Sicherung ohne Design', async () => {
      await eins.click('#edit'); await eins.click('#settings'); await eins.click('.wahl:has([value=lounge])');
      const [dl] = await Promise.all([eins.waitForEvent('download'), eins.click('#export')]), datei = join(ordner, name + '.json'); await dl.saveAs(datei);
      const inhalt = JSON.parse(readFileSync(datei, 'utf8')); ist(inhalt.design, 'lounge', 'Design in der Sicherung');
      await eins.click('.wahl:has([value=polarlicht])'); await eins.setInputFiles('#file', datei); await eins.waitForFunction(() => document.documentElement.dataset.design === 'lounge');
      delete inhalt.design; inhalt.sections[0].name = 'Alt'; writeFileSync(datei, JSON.stringify(inhalt)); await eins.setInputFiles('#file', datei);
      await eins.waitForFunction(async () => { const c = await (await fetch('/api/config')).json(); return c.design === 'nachtfahrt' && c.sections[0].name === 'Alt'; });
      await eins.reload(); await eins.waitForSelector('.tile'); ist(await eins.locator('.name').allTextContents(), ['Windy'], 'Apps nach dem Import');
    });
  } catch (e) { melde(`${name}: ${e.message.split('\n')[0]}`); }
  if (erster) break; // nicht leer oder Anmeldung gescheitert: nichts weiter anfassen
  await eins.context().close(); await zwei.context().close();
}
await browser.close(); rmSync(ordner, { recursive: true, force: true });
console.log(fehler ? `${fehler} Fehler` : 'Alles in Ordnung'); process.exit(fehler ? 1 : 0);
