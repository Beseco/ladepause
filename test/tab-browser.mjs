// Prüft die Einstellung „Apps öffnen“ (selber oder neuer Tab) in allen drei Designs. Braucht Playwright, greift nicht aufs Internet zu.
// Aufruf: PLAYWRIGHT=/pfad/node_modules/playwright-core/index.mjs node test/tab-browser.mjs
// Mit SICHTBAR=1 (braucht einen Bildschirm, z. B. xvfb-run) zusätzlich: Was mit dem Vollbild passiert, wenn ein neuer Tab aufgeht.
import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';
import { starte, PASSWORT } from './hilfe.mjs';
const { chromium } = await import(process.env.PLAYWRIGHT ? pathToFileURL(process.env.PLAYWRIGHT).href : 'playwright');
const s = await starte(), app = createServer((q, r) => r.setHeader('content-type', 'text/html').end('<title>App</title>App')).listen(0, '127.0.0.1'); await new Promise(r => app.once('listening', r));
const APP = `http://127.0.0.1:${app.address().port}/`, sichtbar = !!process.env.SICHTBAR, browser = await chromium.launch({ headless: !sichtbar }); let fehler = 0;
const ist = (a, b, was) => { if (a !== b) throw new Error(`${was}: ${JSON.stringify(a)} statt ${JSON.stringify(b)}`); };
async function geraet(extra = {}, vorher) {
  const c = await browser.newContext(extra); c.setDefaultTimeout(8000);
  if (vorher) await c.addInitScript(vorher);
  const p = await c.newPage(); p.on('pageerror', e => { fehler++; console.log('FEHLER Skript ' + e.message); });
  await p.goto(s.url); await p.fill('#pw', PASSWORT); await p.click('#login button'); await p.waitForSelector('#app:not([hidden])'); return p;
}
const w_neu = wert => wert === 'neu';
async function fall(name, lauf) { try { await lauf(); console.log('ok     ' + name); } catch (e) { fehler++; console.log(`FEHLER ${name}: ${e.message.split('\n')[0]}`); } }
const setze = (p, design) => p.evaluate(async ([APP, design]) => { const k = await (await fetch('/api/config')).json(); await fetch('/api/config', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...k, design, sections: [{ id: 'a', name: 'A', apps: [{ id: 'b', name: 'App', url: APP }] }] }) }); }, [APP, design]);
const attr = async p => [await p.getAttribute('.tile', 'target'), await p.getAttribute('.tile', 'rel')].join();
const waehle = async (p, wert) => { await p.click('#edit'); await p.click('#settings'); await p.selectOption('#oeffnen', wert); await p.click('#d-set [data-close]'); await p.click('#done'); };
const selberTab = async p => { const vorher = p.context().pages().length; await p.click('.tile'); await p.waitForURL(APP); ist(p.context().pages().length, vorher, 'Anzahl Tabs'); await p.goBack(); await p.waitForSelector('.tile'); };
const neuerTab = async p => { const [t] = await Promise.all([p.context().waitForEvent('page'), p.click('.tile')]); await t.waitForURL(APP); ist(await t.evaluate(() => window.opener), null, 'opener'); ist(p.url(), s.url + '/', 'Ladepause bleibt offen'); await t.close(); };

const pc = await geraet(), handy = await geraet({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
for (const design of ['nachtfahrt', 'polarlicht', 'lounge']) await fall(`${design}: Standard, Umschalten, Neuladen, Bearbeiten, zweites Gerät`, async () => {
  await setze(pc, design); await pc.evaluate(() => localStorage.removeItem('oeffnen')); await pc.reload(); await pc.waitForSelector('.tile'); await handy.reload(); await handy.waitForSelector('.tile');
  ist(await attr(pc), ',', 'Standard'); ist(await pc.inputValue('#oeffnen'), 'selbst', 'Auswahl Standard'); await selberTab(pc);
  let geladen = 0; const zaehle = () => geladen++; pc.on('load', zaehle);
  await waehle(pc, 'neu'); ist(await attr(pc), '_blank,noopener', 'sofort'); ist(geladen, 0, 'Neuladen'); pc.off('load', zaehle);
  await neuerTab(pc); await pc.reload(); await pc.waitForSelector('.tile'); ist(await attr(pc), '_blank,noopener', 'nach Neuladen'); ist(await pc.inputValue('#oeffnen'), 'neu', 'Auswahl nach Neuladen');
  await pc.click('#edit'); await pc.click('.tile'); await pc.waitForSelector('#d-app[open]'); await pc.waitForTimeout(300); ist(pc.context().pages().length, 1, 'Bearbeiten öffnet keinen Tab'); ist(pc.url(), s.url + '/', 'Bearbeiten bleibt hier'); await pc.click('#d-app [data-close]'); await pc.click('#done');
  await handy.reload(); await handy.waitForSelector('.tile'); ist(await attr(handy), ',', 'zweites Gerät'); ist(await handy.inputValue('#oeffnen'), 'selbst', 'Auswahl zweites Gerät');
  ist(await pc.evaluate(async () => Object.keys(await (await fetch('/api/config')).json()).includes('oeffnen')), false, 'nicht in der gemeinsamen Einstellung');
  await waehle(pc, 'selbst'); ist(await attr(pc), ',', 'zurück'); await selberTab(pc);
});
await fall('Gesperrter Speicher: Standard gilt, Hinweis beim Umschalten', async () => {
  const p = await geraet({}, () => Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('gesperrt', 'SecurityError'); } }));
  ist(await attr(p), ',', 'Standard'); await p.click('#edit'); await p.click('#settings'); await p.selectOption('#oeffnen', 'neu'); await p.waitForSelector('#toast.on'); ist(await p.inputValue('#oeffnen'), 'selbst', 'Auswahl'); await p.context().close();
});
if (sichtbar) for (const wert of ['selbst', 'neu']) await fall(`Vollbild des Knopfs beim Öffnen (${wert})`, async () => {
  const p = await geraet({ viewport: null }); await p.evaluate(w => localStorage.setItem('oeffnen', w), wert); await p.reload(); await p.waitForSelector('.tile');
  await p.click('#full'); await p.waitForFunction(() => !!document.fullscreenElement); await p.waitForSelector('#toast.on');
  ist(/neuen Tab/.test(await p.innerText('#toast')), w_neu(wert), 'Hinweis passt zur Einstellung');
  const warte = p.context().waitForEvent('page', { timeout: 3000 }).catch(() => null); await p.click('.tile'); const t = await warte;
  if (t) { await t.waitForURL(APP); await p.waitForTimeout(1000); console.log('       Ladepause noch im Vollbild:', await p.evaluate(() => !!document.fullscreenElement), '· neuer Tab im Vollbild:', await t.evaluate(() => !!document.fullscreenElement || matchMedia('(display-mode: fullscreen)').matches)); }
  else { await p.waitForURL(APP); console.log('       App im Vollbild:', await p.evaluate(() => !!document.fullscreenElement)); }
  await p.context().close();
});
if (sichtbar) await fall('Vollbild des Browsers (F11) und neuer Tab', async () => {
  const p = await geraet({ viewport: null }); await p.evaluate(() => localStorage.setItem('oeffnen', 'neu')); await p.reload(); await p.waitForSelector('.tile');
  const c = await p.context().newCDPSession(p), { windowId } = await c.send('Browser.getWindowForTarget'); await c.send('Browser.setWindowBounds', { windowId, bounds: { windowState: 'fullscreen' } });
  await p.waitForFunction(() => matchMedia('(display-mode: fullscreen)').matches);
  const [t] = await Promise.all([p.context().waitForEvent('page'), p.click('.tile')]); await t.waitForURL(APP); await p.waitForTimeout(1000);
  const tc = await p.context().newCDPSession(t), w = await tc.send('Browser.getWindowForTarget'); console.log('       selbes Fenster:', w.windowId === windowId, '· Fenster des neuen Tabs:', w.bounds.windowState); await p.context().close();
});
await browser.close(); app.close(); await s.ende(); console.log(fehler ? `${fehler} Fehler` : 'Alles in Ordnung'); process.exit(fehler ? 1 : 0);
