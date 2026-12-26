// Prüft „Hilfe bei Problemen“ in den Einstellungen in allen drei Designs, Hell und Dunkel. Braucht Playwright, greift nicht aufs Internet zu.
// Aufruf: PLAYWRIGHT=/pfad/node_modules/playwright-core/index.mjs node test/diagnose-browser.mjs
// Mit BILDER=/ordner werden zusätzlich Bildschirmfotos abgelegt.
import { pathToFileURL } from 'node:url';
import { starte, PASSWORT } from './hilfe.mjs';
const { chromium } = await import(process.env.PLAYWRIGHT ? pathToFileURL(process.env.PLAYWRIGHT).href : 'playwright');
const s = await starte(), browser = await chromium.launch(); let fehler = 0;
const ist = (a, b, was) => { if (a !== b) throw new Error(`${was}: ${JSON.stringify(a)} statt ${JSON.stringify(b)}`); };
const CHROME = 'AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';
// Ein Auto, das sich nicht zu erkennen gibt und wie ein PC aussieht: Der Knopf startet normales Vollbild, der Umweg muss trotzdem erreichbar sein
const UNERKANNT = `Mozilla/5.0 (Windows NT 10.0; Win64; x64) ${CHROME}`, TESLA = `Mozilla/5.0 (X11; GNU/Linux) ${CHROME} Tesla/2026.1.1`;
async function fall(name, extra, lauf) {
  const c = await browser.newContext(extra); c.setDefaultTimeout(8000);
  try {
    const p = await c.newPage(), anfragen = []; let youtube = null; p.on('pageerror', e => { fehler++; console.log(`FEHLER ${name}: Skript ${e.message}`); });
    await c.route('https://www.youtube.com/**', r => { youtube = r.request().url(); return r.fulfill({ contentType: 'text/html', body: 'YouTube' }); });
    await p.goto(s.url); await p.fill('#pw', PASSWORT); await p.click('#login button'); await p.waitForSelector('#app:not([hidden])');
    p.on('request', r => anfragen.push(`${r.method()} ${new URL(r.url()).pathname} ${r.postData() || ''}`));
    await lauf(p, () => youtube, anfragen); console.log('ok     ' + name);
  } catch (e) { fehler++; console.log(`FEHLER ${name}: ${e.message.split('\n')[0]}`); }
  await c.close();
}
const setze = (p, werte) => p.evaluate(async werte => { const k = await (await fetch('/api/config')).json(); await fetch('/api/config', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...k, ...werte }) }); }, werte);
const oeffne = async p => { await p.click('#edit'); await p.click('#settings'); ist(await p.isVisible('#h-kennung'), false, 'zugeklappt'); await p.click('#hilfe summary'); await p.waitForFunction(() => document.getElementById('h-weg').textContent); };
// Kontrast jeder Beschriftung zum Hintergrund des Dialogs
const kontrast = p => p.evaluate(() => {
  const x = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const hell = f => { x.clearRect(0, 0, 1, 1); x.fillStyle = f; x.fillRect(0, 0, 1, 1); const [r, g, b] = [...x.getImageData(0, 0, 1, 1).data].map(v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b; };
  const grund = hell(getComputedStyle(document.getElementById('d-set')).backgroundColor);
  return Math.min(...[...document.querySelectorAll('#hilfe summary,#hilfe p,#hilfe dt,#hilfe dd')].map(e => { const v = hell(getComputedStyle(e).color); return (Math.max(v, grund) + .05) / (Math.min(v, grund) + .05); }));
});

for (const design of ['nachtfahrt', 'polarlicht', 'lounge']) for (const theme of ['light', 'dark']) for (const [form, viewport] of [['quer', { width: 1200, height: 800 }], ['hoch', { width: 390, height: 844 }]])
  await fall(`${design} ${theme} ${form}: Angaben lesbar, nichts wird verschickt`, { viewport, userAgent: TESLA, hasTouch: true }, async (p, yt, anfragen) => {
    await setze(p, { design, theme, redirect: 'auto' }); await p.reload(); await p.waitForSelector('#app:not([hidden])'); anfragen.length = 0;
    await oeffne(p);
    ist(await p.innerText('#h-kennung'), TESLA, 'Kennung'); ist(await p.innerText('#h-touch'), 'ja', 'Touch'); ist(await p.innerText('#h-fenster'), `${viewport.width} × ${viewport.height}`, 'Fenster');
    ist(/^\d+ × \d+ \(Faktor [\d.]+\)$/.test(await p.innerText('#h-schirm')), true, 'Bildschirm'); ist(await p.innerText('#h-voll'), 'ja', 'Vollbild verfügbar'); ist(await p.innerText('#h-weg'), 'Umweg über YouTube', 'Weg');
    ist(await p.evaluate(() => { const d = document.getElementById('d-set'); return d.scrollWidth <= d.clientWidth; }), true, 'kein Querrollen');
    const k = await kontrast(p); if (k < 4.5) throw new Error('Kontrast ' + k.toFixed(2));
    for (const id of ['#hilfe summary', '#h-umweg']) if ((await p.locator(id).boundingBox()).height < 48) throw new Error(id + ' zu klein');
    ist(anfragen.filter(a => !a.startsWith('GET ') || a.includes('Tesla')).join(), '', 'Anfragen');
    if (process.env.BILDER) { await p.locator('#h-umweg').scrollIntoViewIfNeeded(); await p.screenshot({ path: `${process.env.BILDER}/hilfe-${design}-${theme}-${form}.png` }); }
  });
await fall('Nicht erkanntes Auto: normales Vollbild startet, der Umweg bleibt erreichbar', { userAgent: UNERKANNT, hasTouch: true }, async (p, yt) => {
  await setze(p, { redirect: 'auto' }); await p.reload(); await p.waitForSelector('#app:not([hidden])');
  await p.click('#full'); await p.waitForFunction(() => !!document.fullscreenElement); ist(await p.isVisible('#d-voll'), false, 'keine Rückfrage');
  await oeffne(p); ist(await p.innerText('#h-weg'), 'Vollbild beenden', 'Weg im Vollbild');
  await p.click('#h-umweg'); await p.waitForURL(/youtube/); ist(new URL(yt()).searchParams.get('q'), s.url + '/', 'Rückweg');
});
for (const [redirect, soll] of [['never', 'Normales Vollbild'], ['always', 'Umweg über YouTube']])
  await fall(`Umweg-Einstellung „${redirect}“: Anzeige folgt sofort, Knopf in der Hilfe bleibt`, { userAgent: TESLA, hasTouch: true }, async p => {
    await setze(p, { redirect: 'auto' }); await p.reload(); await p.waitForSelector('#app:not([hidden])'); await oeffne(p);
    await p.selectOption('#redirect', redirect); ist(await p.innerText('#h-weg'), soll, 'Weg'); ist(await p.isVisible('#h-umweg'), true, 'Knopf');
  });
await browser.close(); await s.ende(); console.log(fehler ? `${fehler} Fehler` : 'Alles in Ordnung'); process.exit(fehler ? 1 : 0);
