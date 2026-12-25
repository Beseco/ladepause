// Kopplung mit zwei getrennten Browser-Profilen (PC und Handy). Braucht Playwright und openssl.
// Aufruf: PLAYWRIGHT=/pfad/node_modules/playwright-core/index.mjs node test/koppeln-browser.mjs [Ordner für Bilder]
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { request } from 'node:http';
import { createServer } from 'node:https';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { starte, warte, PASSWORT } from './hilfe.mjs';
const { chromium } = await import(process.env.PLAYWRIGHT ? pathToFileURL(process.env.PLAYWRIGHT).href : 'playwright');
const bilder = process.argv[2], browser = await chromium.launch({ args: ['--host-resolver-rules=MAP *.test 127.0.0.1'] });
let fehler = 0;

// Die Fälle warten meist nur und haben je einen eigenen Server: bis zu vier laufen gleichzeitig.
const laufend = [], schlange = []; let frei = 4;
const fall = (name, opt, lauf) => { const p = pruefe(name, opt, lauf); laufend.push(p); return p; };
async function pruefe(name, opt, lauf) {
  if (frei) frei--; else await new Promise(r => schlange.push(r));
  const s = await starte(opt), zu = [];
  const profil = async (handy, url = opt.url || s.url) => {
    const c = await browser.newContext({ ignoreHTTPSErrors: true, viewport: handy ? { width: 390, height: 844 } : { width: 1200, height: 800 } }); zu.push(c); c.setDefaultTimeout(12000);
    if (opt.cookies) await c.addCookies(['bordstart', 'teslamon'].map(n => ({ name: n, value: 'x'.repeat(43), url })));
    const p = await c.newPage(); p.on('pageerror', e => { fehler++; console.log(`FEHLER ${name}: Skript: ${e.message}`); });
    p.adresse = url; if (!opt.spaeter) await p.goto(url); return p;
  };
  try { const pc = await profil(false), handy = await profil(true); await lauf({ s, pc, handy }); console.log('ok     ' + name); }
  catch (e) { fehler++; console.log(`FEHLER ${name}: ${e.message.split('\n')[0]}`); }
  for (const c of zu) await c.close(); await s.ende();
  schlange.length ? schlange.shift()() : frei++;
}
const anmelden = async p => { await p.fill('#pw', PASSWORT); await p.click('#login button'); await p.waitForSelector('#app:not([hidden])'); };
const code = async (p, nicht) => { await p.waitForFunction(n => /^\d{3} \d{3}$/.test(document.getElementById('paircode').textContent) && document.getElementById('paircode').textContent !== n, nicht); return p.textContent('#paircode'); };
const eingeben = async (p, c) => { if (!await p.isVisible('#d-pair')) await p.click('#pair'); await p.fill('#code', c); await p.click('#f-pair button.primary'); await p.waitForFunction(() => document.getElementById('pairmsg').textContent); return p.textContent('#pairmsg'); };
const offen = async p => { await p.waitForSelector('#app:not([hidden])'); await warte(6000); if (!await p.isVisible('#app')) throw new Error('Gerät ist nach dem Koppeln wieder auf der Code-Seite gelandet'); };
const erwarte = (text, muster) => { if (!muster.test(text)) throw new Error('Unerwartete Meldung: ' + text); };
const normal = async ({ pc, handy }) => { await anmelden(pc); erwarte(await eingeben(pc, await code(handy)), /freigegeben|Gekoppelt/); await offen(handy); };

fall('Normalfall, PUBLIC_URL leer, http', {}, async x => {
  await anmelden(x.pc); const c = await code(x.handy);
  if (bilder) { await x.handy.screenshot({ path: join(bilder, 'handy-code.png') }); await x.pc.setViewportSize({ width: 390, height: 844 }); await x.pc.screenshot({ path: join(bilder, 'handy-start.png') }); await x.pc.setViewportSize({ width: 1200, height: 800 }); }
  const m = await eingeben(x.pc, c); if (bilder) await x.pc.screenshot({ path: join(bilder, 'pc-eingabe.png') });
  erwarte(m, /freigegeben|Gekoppelt/); await offen(x.handy);
});
fall('PUBLIC_URL weicht ab, Zugriff über http', { PUBLIC_URL: 'https://woanders.test' }, normal);
fall('Alte Cookies einer früheren Installation im Browser', { cookies: true }, normal);
fall('Langsames Netz: Antworten brauchen länger als der Abfragetakt', {}, async x => {
  await x.handy.route('**/api/pair/poll', async r => { const a = await r.fetch(); await warte(4000); await r.fulfill({ response: a }).catch(() => {}); });
  await normal(x);
});
fall('Verbindung reißt ab, während die Freigabe ankommt', {}, async x => {
  let verloren = false;
  await x.handy.route('**/api/pair/poll', async r => { const a = await r.fetch(); if (!verloren && (await a.json()).state === 'ok') { verloren = true; return r.abort(); } await r.fulfill({ response: a }).catch(() => {}); });
  await normal(x); if (!verloren) throw new Error('Abbruch wurde nicht ausgelöst');
});
fall('Handy lädt die Seite neu: Code bleibt gültig', {}, async x => {
  await anmelden(x.pc); const c = await code(x.handy); await x.handy.goto('about:blank'); erwarte(await eingeben(x.pc, c), /freigegeben|Gekoppelt/); await x.handy.goto(x.handy.adresse); await offen(x.handy);
});
fall('Handy im Hintergrund eingefroren und ohne Netz', {}, async x => {
  await anmelden(x.pc); const c = await code(x.handy), cdp = await x.handy.context().newCDPSession(x.handy);
  await cdp.send('Page.setWebLifecycleState', { state: 'frozen' }); await x.handy.context().setOffline(true);
  erwarte(await eingeben(x.pc, c), /freigegeben|Gekoppelt/); await warte(5000);
  await x.handy.context().setOffline(false); await cdp.send('Page.setWebLifecycleState', { state: 'active' }); await offen(x.handy);
});
fall('Code abgelaufen: Meldung am PC, neuer Code am Handy', {}, async x => {
  await anmelden(x.pc); const c = await code(x.handy); await x.s.vorspulen(11);
  erwarte(await eingeben(x.pc, c), /neuen Gerät/); const n = await code(x.handy, c); await x.pc.fill('#code', n); await x.pc.click('#f-pair button.primary'); await offen(x.handy);
});
fall('Server startet zwischendurch neu', {}, async x => {
  await anmelden(x.pc); const c = await code(x.handy); await x.s.aus(); await warte(4000); await x.s.an(); const n = await code(x.handy, c); erwarte(await eingeben(x.pc, n), /freigegeben|Gekoppelt/); await offen(x.handy);
});
fall('Server beim Öffnen der Code-Seite kurz gestört', { spaeter: true }, async x => {
  let n = 0; await x.handy.route('**/api/pair/start', r => n++ ? r.continue() : r.abort());
  await x.pc.goto(x.pc.adresse); await x.handy.goto(x.handy.adresse); await normal(x);
});
fall('Code ins Passwortfeld getippt: Hinweis statt Fehlversuch', {}, async x => {
  await x.handy.fill('#pw', await code(x.handy)); await x.handy.click('#login button'); erwarte(await x.handy.textContent('#loginerr'), /schon angemeldet/);
});

await Promise.all(laufend);

// https wie hinter einem Tunnel: TLS endet davor, Ladepause selbst spricht http
const dir = mkdtempSync(join(tmpdir(), 'ladepause-tls-'));
execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1', '-subj', '/CN=pause.test', '-keyout', join(dir, 'k'), '-out', join(dir, 'c')], { stdio: 'ignore' });
let ziel; const tls = createServer({ key: readFileSync(join(dir, 'k')), cert: readFileSync(join(dir, 'c')) }, (q, a) => {
  const w = request({ port: ziel, path: q.url, method: q.method, headers: q.headers }, r => { a.writeHead(r.statusCode, r.headers); r.pipe(a); }); w.on('error', () => a.writeHead(502).end()); q.pipe(w);
});
await new Promise(r => tls.listen(0, r)); const url = `https://pause.test:${tls.address().port}`;
await fall('https, PUBLIC_URL passend', { PUBLIC_URL: url, url, spaeter: true }, async x => {
  ziel = x.s.port; await x.pc.goto(url); await x.handy.goto(url); await normal(x);
  const c = (await x.handy.context().cookies()).find(c => c.name === 'ladepause'); if (!c?.secure) throw new Error('Cookie nicht auf https beschränkt');
});
await fall('https, PUBLIC_URL leer', { url, spaeter: true }, async x => { ziel = x.s.port; await x.pc.goto(url); await x.handy.goto(url); await normal(x); });
// Gleicher Host über http geöffnet: Seite muss selbst auf https wechseln
await fall('http geöffnet, obwohl PUBLIC_URL https verlangt: wechselt selbst', { PUBLIC_URL: url, url, spaeter: true }, async x => {
  ziel = x.s.port; const http = url.replace('https', 'http');
  await x.handy.route(http + '/**', async r => { const u = new URL(r.request().url()); await r.fulfill({ response: await r.fetch({ url: x.s.url + u.pathname + u.search, headers: { ...r.request().headers(), host: u.host } }) }); });
  await x.pc.goto(url); await x.handy.goto(http); await x.handy.waitForURL(url + '/'); await normal(x);
});
tls.close(); tls.closeAllConnections(); rmSync(dir, { recursive: true }); await browser.close();
console.log(fehler ? `${fehler} Fehler` : 'Alles in Ordnung'); process.exit(fehler ? 1 : 0);
