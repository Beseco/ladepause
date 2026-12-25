// Prüft den Knopf „Vollbild“ im Browser auf nachgestellten Geräten. Braucht Playwright, greift nicht aufs Internet zu.
// Aufruf: PLAYWRIGHT=/pfad/node_modules/playwright-core/index.mjs node test/vollbild-browser.mjs
// Mit SICHTBAR=1 (braucht einen Bildschirm, z. B. xvfb-run) zusätzlich: Vollbild des Browsers (F11) bleibt beim Öffnen einer App an.
import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';
import { starte, PASSWORT } from './hilfe.mjs';
const { chromium } = await import(process.env.PLAYWRIGHT ? pathToFileURL(process.env.PLAYWRIGHT).href : 'playwright');
const s = await starte(), app = createServer((q, r) => r.setHeader('content-type', 'text/html').end('<title>App</title>App')).listen(0, '127.0.0.1'); await new Promise(r => app.once('listening', r));
const APP = `http://127.0.0.1:${app.address().port}/`, sichtbar = !!process.env.SICHTBAR, browser = await chromium.launch({ headless: !sichtbar }); let fehler = 0;
const ist = (a, b, was) => { if (a !== b) throw new Error(`${was}: ${JSON.stringify(a)} statt ${JSON.stringify(b)}`); };
const CHROME = 'AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';
const UA = {
  windows: `Mozilla/5.0 (Windows NT 10.0; Win64; x64) ${CHROME}`, android: `Mozilla/5.0 (Linux; Android 10; K) ${CHROME}`, tesla: `Mozilla/5.0 (X11; GNU/Linux) ${CHROME} Tesla/2026.1.1`, unklar: `Mozilla/5.0 (X11; Linux x86_64) ${CHROME}`,
  iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1'
};
// vorher: läuft vor der Seite und nimmt dem Browser Fähigkeiten weg, die das echte Gerät nicht hat
async function fall(name, geraet, extra, vorher, lauf) {
  const c = await browser.newContext({ userAgent: UA[geraet], ...extra }); c.setDefaultTimeout(8000);
  try {
    const p = await c.newPage(); let youtube = null; p.on('pageerror', e => { fehler++; console.log(`FEHLER ${name}: Skript ${e.message}`); });
    await c.route('https://www.youtube.com/**', r => { youtube = r.request().url(); return r.fulfill({ contentType: 'text/html', body: 'YouTube' }); });
    if (vorher) await p.addInitScript(vorher);
    await p.goto(s.url); await p.fill('#pw', PASSWORT); await p.click('#login button'); await p.waitForSelector('#app:not([hidden])');
    await p.evaluate(async APP => { const k = await (await fetch('/api/config')).json(); await fetch('/api/config', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...k, sections: [{ id: 'a', name: 'A', apps: [{ id: 'b', name: 'App', url: APP }] }] }) }); }, APP);
    await p.reload(); await p.waitForSelector('.tile'); await lauf(p, () => youtube); console.log('ok     ' + name);
  } catch (e) { fehler++; console.log(`FEHLER ${name}: ${e.message.split('\n')[0]}`); }
  await c.close();
}
const an = p => p.evaluate(() => !!document.fullscreenElement), wird = (p, soll) => p.waitForFunction(x => !!document.fullscreenElement === x, soll);
const ohne = () => { delete Element.prototype.requestFullscreen; delete Element.prototype.webkitRequestFullscreen; delete Element.prototype.webkitRequestFullScreen; };
const zurueck = q => new URL(q).searchParams.get('q');

await fall('Windows-PC: Knopf startet und beendet Vollbild, App öffnen beendet es, Hinweis nennt F11', 'windows', {}, null, async p => {
  ist(await p.innerText('#full'), 'Vollbild', 'Knopf vorher');
  await p.click('#full'); await wird(p, true); await p.waitForFunction(() => document.getElementById('full-text').textContent === 'Beenden'); ist(await p.getAttribute('#full', 'aria-label'), 'Vollbild beenden', 'Vorlesetext');
  ist(/endet, sobald du eine App öffnest.*F11/.test(await p.innerText('#toast')), true, 'Hinweis');
  await p.click('#full'); await wird(p, false); await p.waitForFunction(() => document.getElementById('full-text').textContent === 'Vollbild'); ist(await p.getAttribute('#full', 'aria-label'), null, 'Vorlesetext danach');
  await p.click('#full'); await wird(p, true); await p.click('.tile'); await p.waitForURL(APP); ist(await an(p), false, 'Vollbild in der App');
});
await fall('Android: Vollbild an und aus, Hinweis ohne Tastenkürzel', 'android', { hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } }, null, async p => {
  await p.tap('#full'); await wird(p, true); await p.waitForSelector('#toast.on'); ist(/F11|Cmd/.test(await p.innerText('#toast')), false, 'Tastenkürzel im Hinweis'); await p.tap('#full'); await wird(p, false);
});
await fall('iPhone: Anleitung für den Home-Bildschirm statt kurzer Meldung', 'iphone', { hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } }, ohne, async (p, yt) => {
  await p.tap('#full'); await p.waitForSelector('#d-voll[open]'); ist(await p.isVisible('text=Zum Home-Bildschirm'), true, 'Anleitung'); ist(await p.isVisible('#v-umweg'), false, 'Umweg'); await p.tap('#d-voll [data-close]'); ist(yt(), null, 'YouTube');
});
await fall('iPhone vom Home-Bildschirm: läuft schon ohne Leiste', 'iphone', { hasTouch: true, isMobile: true }, `(${ohne})(); Object.defineProperty(navigator, 'standalone', { value: true })`, async p => {
  await p.tap('#full'); await p.waitForSelector('#toast.on'); ist(await p.innerText('#toast'), 'Ladepause läuft hier schon ohne Browserleiste.', 'Meldung'); ist(await p.isVisible('#d-voll'), false, 'Dialog');
});
await fall('Tesla: direkt zum YouTube-Umweg', 'tesla', { hasTouch: true }, null, async (p, yt) => { await p.click('#full'); await p.waitForURL(/youtube/); ist(zurueck(yt()), s.url + '/', 'Rückweg'); });
await fall('Vielleicht ein Tesla: beide Wege zur Auswahl', 'unklar', { hasTouch: true }, null, async (p, yt) => {
  await p.click('#full'); await p.waitForSelector('#d-voll[open]'); ist(await an(p), false, 'noch nichts gestartet'); await p.click('#v-normal'); await wird(p, true); ist(await p.isVisible('#d-voll'), false, 'Dialog zu'); await p.click('#full'); await wird(p, false);
  await p.click('#full'); await p.click('#v-umweg'); await p.waitForURL(/youtube/); ist(zurueck(yt()), s.url + '/', 'Rückweg');
});
for (const [was, skript] of [['lehnt ab', () => { Element.prototype.requestFullscreen = () => Promise.reject(new TypeError('nein')); }], ['tut nichts', () => { Element.prototype.requestFullscreen = () => new Promise(() => {}); }]])
  await fall(`Browser ${was}: Erklärung statt Stille`, 'windows', {}, skript, async p => {
    await p.click('#full'); await p.waitForSelector('#d-voll[open]'); ist(await p.innerText('#v-kuerzel'), 'F11', 'Tastenkürzel'); ist(await p.isVisible('#v-umweg'), true, 'Umweg angeboten'); ist(await p.isVisible('#v-normal'), false, 'normales Vollbild nicht noch einmal');
  });
if (sichtbar) await fall('Vollbild des Browsers (F11) bleibt beim Öffnen einer App an', 'windows', { viewport: null }, null, async p => {
  const c = await p.context().newCDPSession(p), { windowId } = await c.send('Browser.getWindowForTarget'); await c.send('Browser.setWindowBounds', { windowId, bounds: { windowState: 'fullscreen' } });
  const voll = () => p.waitForFunction(() => matchMedia('(display-mode: fullscreen)').matches); await voll();
  await p.click('#full'); await p.waitForSelector('#toast.on'); ist(await p.innerText('#toast'), 'Vollbild ist schon an. Beenden kannst du es mit F11.', 'Meldung');
  await p.click('.tile'); await p.waitForURL(APP); await voll(); ist((await c.send('Browser.getWindowBounds', { windowId })).bounds.windowState, 'fullscreen', 'Fenster in der App');
});
await browser.close(); app.close(); await s.ende(); console.log(fehler ? `${fehler} Fehler` : 'Alles in Ordnung'); process.exit(fehler ? 1 : 0);
