// Prüft die Versionsanzeige in allen drei Designs, hell und dunkel, quer und am Handy, samt Hinweis nach einem Update. Braucht Playwright.
// Aufruf: PLAYWRIGHT=/pfad/node_modules/playwright-core/index.mjs node test/version-browser.mjs [Ordner für Bilder]
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { beispiel } from './beispiel.mjs';
import { starte, PASSWORT } from './hilfe.mjs';
const { chromium } = await import(process.env.PLAYWRIGHT ? pathToFileURL(process.env.PLAYWRIGHT).href : 'playwright');
const NUMMER = readFileSync(new URL('../VERSION', import.meta.url), 'utf8').trim(), bilder = process.argv[2]; if (bilder) mkdirSync(bilder, { recursive: true });
const s = await starte(), muster = beispiel(s.data), browser = await chromium.launch(); let fehler = 0;
const ist = (a, b, was) => { if (a !== b) throw new Error(`${was}: ${JSON.stringify(a)} statt ${JSON.stringify(b)}`); };
async function fall(name, lauf) { try { await lauf(); console.log('ok     ' + name); } catch (e) { fehler++; console.log(`FEHLER ${name}: ${e.message.split('\n')[0]}`); } }
async function geraet(viewport) {
  const c = await browser.newContext({ viewport }); c.setDefaultTimeout(8000); const p = await c.newPage();
  p.on('pageerror', e => { fehler++; console.log('FEHLER Skript ' + e.message); });
  await p.goto(s.url); return p;
}
const anmelden = async p => { await p.fill('#pw', PASSWORT); await p.click('#login button'); await p.waitForSelector('#app:not([hidden])'); await p.waitForFunction(() => document.querySelector('main .version').textContent); };
const setze = (p, neu) => p.evaluate(async neu => { const k = await (await fetch('/api/config')).json(); await fetch('/api/config', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...k, ...neu }) }); }, neu);
// Liegt das Element ganz im Fenster, und nichts darüber?
const frei = (p, sel) => p.evaluate(sel => { const e = document.querySelector(sel), r = e.getBoundingClientRect(); return r.top >= 0 && r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight && [[r.left + 4, r.top + r.height / 2], [r.right - 4, r.top + r.height / 2], [r.left + r.width / 2, r.bottom - 2]].every(([x, y]) => e.contains(document.elementFromPoint(x, y))); }, sel);
const text = new RegExp(`^Version ${NUMMER.replaceAll('.', '\\.')} · [a-f0-9]{6}$`);

const pc = await geraet({ width: 1200, height: 800 }); await anmelden(pc);
for (const design of ['nachtfahrt', 'polarlicht', 'lounge']) for (const theme of ['light', 'dark']) for (const [format, viewport] of [['quer', { width: 1200, height: 800 }], ['handy', { width: 390, height: 844 }]]) {
  const name = `${design}-${theme}-${format}`;
  await fall(name, async () => {
    for (const [fuelle, sections] of [['voll', muster.sections], ['leer', []]]) {
      await setze(pc, { design, theme, sections });
      const p = await geraet(viewport); await anmelden(p);
      if (!text.test(await p.innerText('main .version'))) throw new Error('Anzeige: ' + await p.innerText('main .version'));
      await p.evaluate(() => scrollTo(0, 1e5)); ist(await frei(p, 'main .version'), true, fuelle + ': unten sichtbar');
      ist(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'nicht zu breit');
      if (bilder && fuelle === 'voll') await p.screenshot({ path: join(bilder, name + '.png') });
      await p.evaluate(() => scrollTo(0, 0));
      await p.click('#edit'); await p.click('#settings'); await p.locator('#d-set .version').scrollIntoViewIfNeeded();
      ist(await p.innerText('#d-set .version'), await p.innerText('main .version'), 'Einstellungen'); ist(await p.isVisible('#d-set .neuladen'), false, 'kein Hinweis');
      await p.context().close();
    }
  });
}
await fall('Anmeldeseite zeigt keine Version', async () => {
  const p = await geraet({ width: 1200, height: 800 }); await p.waitForSelector('#gate:not([hidden])'); ist((await p.content()).includes(NUMMER), false, 'Nummer'); ist(await p.isVisible('.fuss'), false, 'Fußzeile'); await p.context().close();
});
await fall('Neuer Stand auf dem Server: Hinweis, alte Kennung bleibt, kein automatisches Neuladen', async () => {
  for (const design of ['nachtfahrt', 'polarlicht', 'lounge']) {
    await setze(pc, { design, theme: 'light', sections: muster.sections });
    const p = await geraet({ width: 390, height: 844 }); await anmelden(p); const vorher = await p.innerText('main .version');
    let geladen = 0; p.on('load', () => geladen++);
    await p.route('**/api/version', r => r.fulfill({ json: { nummer: '9.9.9', stand: 'ffffffffff' } }));
    await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await p.waitForSelector('main .neuladen:not([hidden])');
    ist(await p.innerText('#toast'), 'Neue Version, bitte neu laden', 'Meldung'); ist(await p.innerText('main .version'), vorher, 'Anzeige passt zur geladenen Oberfläche'); ist(geladen, 0, 'kein Neuladen');
    await p.evaluate(() => scrollTo(0, 1e5)); ist(await frei(p, 'main .neuladen'), true, design + ': Knopf frei');
    if (bilder) await p.screenshot({ path: join(bilder, design + '-hinweis.png') });
    await p.unroute('**/api/version'); await p.click('main .neuladen'); await p.waitForFunction(() => document.querySelector('main .version')?.textContent && document.querySelector('main .neuladen').hidden); ist(geladen, 1, 'neu geladen'); await p.context().close();
  }
});
await fall('Seite schon vor dem Update geladen: nur die alte Kennung, keine fremde Nummer', async () => {
  const p = await geraet({ width: 1200, height: 800 });
  await p.route('**/api/version', r => r.fulfill({ json: { nummer: '9.9.9', stand: 'ffffffffff' } }));
  await anmelden(p); if (!/^Stand [a-f0-9]{6}$/.test(await p.innerText('main .version'))) throw new Error(await p.innerText('main .version')); await p.context().close();
});
await browser.close(); await s.ende(); console.log(fehler ? `${fehler} Fehler` : 'Alles in Ordnung'); process.exit(fehler ? 1 : 0);
