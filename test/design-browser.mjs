// Prüft die drei Designs im Browser: Aussehen (Kontrast, Größe der Knöpfe, nichts ragt heraus) und alle Funktionen. Braucht Playwright.
// Aufruf: PLAYWRIGHT=/pfad/node_modules/playwright-core/index.mjs node test/design-browser.mjs [Teil] [Ordner für Bilder]
// Teil: nachtfahrt-hell, nachtfahrt-dunkel, polarlicht-hell … (Aussehen) oder funktionen; ohne Angabe alles. Jeder Teil hat seinen eigenen Server, sie dürfen gleichzeitig laufen.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { beispiel } from './beispiel.mjs';
import { starte, PASSWORT } from './hilfe.mjs';
const { chromium } = await import(process.env.PLAYWRIGHT ? pathToFileURL(process.env.PLAYWRIGHT).href : 'playwright');
const TEILE = ['nachtfahrt', 'polarlicht', 'lounge'].flatMap(d => [d + '-hell', d + '-dunkel']).concat('funktionen'), teil = TEILE.includes(process.argv[2]) ? process.argv[2] : null;
const bilder = process.argv[teil ? 3 : 2]; if (bilder) mkdirSync(bilder, { recursive: true });
const browser = await chromium.launch(), rechner = await browser.newPage(); let fehler = 0, ansichten = 0;
const melde = (wo, was) => { fehler++; console.log(`FEHLER ${wo}: ${was}`); };
const DESIGNS = ['nachtfahrt', 'polarlicht', 'lounge'];
const FORMATE = { quer: [1200, 800], handy: [390, 844], schmal: [340, 700], tablet: [820, 1100], flach: [1180, 620], handyquer: [844, 390] }; // Bilder von quer, handy und tablet

const s = await starte();
async function geraet(viewport = { width: 1200, height: 800 }, extra = {}) {
  const c = await browser.newContext({ viewport, acceptDownloads: true, ...extra }); c.setDefaultTimeout(8000);
  const p = await c.newPage();
  p.on('pageerror', e => melde('Skript', e.message)); p.on('console', m => { if (m.type() === 'error' && !/401|Failed to load resource/.test(m.text())) melde('Konsole', m.text()); });
  p.on('request', r => { if (!r.url().startsWith(s.url) && !/^(data|blob):/.test(r.url())) melde('Netz', 'fremde Adresse ' + r.url()); });
  // Kein Zugriff ins Internet im Test: Symbolsuche des Servers beantworten
  await p.route('**/api/resolve', r => r.fulfill({ json: { icon: null, title: null } }));
  await p.route('**/pruef.css', r => r.fulfill({ contentType: 'text/css', body: '*{color:transparent!important}.z,.ico,.logo{visibility:hidden}' })); // blendet Text für die Kontrastmessung aus
  await p.goto(s.url); return p;
}
const anmelden = async p => { await p.fill('#pw', PASSWORT); await p.click('#login button'); await p.waitForSelector('#app:not([hidden])'); };
const ruf = (p, method, url, body) => p.evaluate(async ([method, url, body]) => (await fetch(url, { method, headers: body ? { 'content-type': 'application/json' } : {}, body: body && JSON.stringify(body) })).json(), [method, url, body]);
const setze = async (p, neu) => { const c = await ruf(p, 'GET', '/api/config'); return ruf(p, 'PUT', '/api/config', { ...c, ...neu, rev: c.rev }); };
const ist = (a, b, was) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${was}: ${JSON.stringify(a)} statt ${JSON.stringify(b)}`); };
const design = p => p.evaluate(() => document.documentElement.dataset.design);
async function fall(name, lauf) { try { await lauf(); console.log('ok     ' + name); } catch (e) { melde(name, e.message.split('\n')[0]); } }

async function schluss() { await browser.close(); await s.ende(); console.log(fehler ? `${fehler} Fehler` : 'Alles in Ordnung'); process.exit(fehler ? 1 : 0); }

/* ---------- Aussehen ---------- */
async function pruefe(p, name) {
  ansichten++;
  const { breit, klein, raus, texte } = await p.evaluate(() => {
    const dlg = [...document.querySelectorAll('dialog[open]')].pop(), wurzel = dlg || document.body, sichtbar = x => x.checkVisibility() && x.getBoundingClientRect().width, texte = [];
    const flaechen = [...wurzel.querySelectorAll('button,input:not([type=radio],[type=file]),select,.tile,.wahl')].filter(sichtbar);
    for (const x of wurzel.querySelectorAll('h1,h2,h3,p,li,label,legend,output,button,small,b,.name,.uhr,.tesla-status,.version')) {
      if (!sichtbar(x) || !x.textContent.trim()) continue;
      const st = getComputedStyle(x); if (parseFloat(st.fontSize) < 1) continue;
      for (const k of x.childNodes) {
        if (k.nodeType !== 3 || !k.textContent.trim()) continue;
        const r = document.createRange(); r.selectNodeContents(k); const q = r.getBoundingClientRect();
        // nur den sichtbaren Teil messen: lange Namen und scrollende Dialoge schneiden Text ab
        const e = x.classList.contains('name') ? x.getBoundingClientRect() : q, g = dlg?.getBoundingClientRect() || { left: 0, top: 0, right: innerWidth, bottom: innerHeight };
        const b = new DOMRect(Math.max(q.left, e.left), Math.max(q.top, e.top)); b.width = Math.min(q.right, e.right) - b.x; b.height = Math.min(q.bottom, e.bottom) - b.y; if (b.top < g.top || b.bottom > g.bottom) continue;
        const o = document.elementFromPoint((b.left + b.right) / 2, (b.top + b.bottom) / 2); if (!o || !x.contains(o) && !o.contains(x)) continue; // verdeckt
        texte.push({ t: k.textContent.trim().slice(0, 30), x: b.x, y: b.y, w: b.width, h: b.height, c: st.color, gross: parseFloat(st.fontSize) >= 24 || (parseFloat(st.fontSize) >= 18.66 && st.fontWeight >= 700) });
      }
    }
    // Der Schriftzug ist eine Zeichnung in Textfarbe, er zählt beim Kontrast wie große Schrift
    for (const x of wurzel.querySelectorAll('.wort')) if (sichtbar(x)) {
      const b = x.getBoundingClientRect(), o = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2); if (!o || !x.parentNode.contains(o) && !o.contains(x)) continue;
      texte.push({ t: 'Schriftzug', x: b.x, y: b.y, w: b.width, h: b.height, c: getComputedStyle(x).color, gross: true });
    }
    const kasten = dlg?.getBoundingClientRect() || { left: 0, right: innerWidth };
    return { texte, breit: Math.max(document.documentElement.scrollWidth - innerWidth, dlg ? dlg.scrollWidth - dlg.clientWidth : 0),
      klein: flaechen.filter(x => { const b = x.getBoundingClientRect(); return b.height < 51.9 || b.width < 51.9; }).map(x => x.textContent || x.id),
      raus: flaechen.filter(x => { const b = x.getBoundingClientRect(); return b.left < kasten.left - 1 || b.right > kasten.right + 1 || (x.tagName === 'BUTTON' && x.scrollWidth > x.clientWidth + 1) || (!dlg && x.closest('.tools') && scrollY === 0 && (b.top < 0 || b.bottom > innerHeight)); }).map(x => x.textContent || x.id) };
  });
  if (breit > 0) melde(name, `${breit}px zu breit`); if (klein.length) melde(name, 'zu kleine Bedienfläche: ' + klein); if (raus.length) melde(name, 'ragt heraus: ' + raus);
  const st = await p.addStyleTag({ url: s.url + '/pruef.css' });
  const bild = (await p.screenshot()).toString('base64'); await st.evaluate(e => e.remove());
  const schlecht = await rechner.evaluate(async ({ bild, texte }) => {
    const i = new Image(); i.src = 'data:image/png;base64,' + bild; await i.decode();
    const k = Object.assign(document.createElement('canvas'), { width: i.width, height: i.height }).getContext('2d', { willReadFrequently: true }); k.drawImage(i, 0, 0);
    const L = (r, g, b) => { const f = v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; return .2126 * f(r) + .7152 * f(g) + .0722 * f(b); }, aus = [];
    for (const t of texte) {
      const l = L(...t.c.match(/[\d.]+/g).map(Number)), d = k.getImageData(t.x, t.y, Math.max(1, t.w), Math.max(1, t.h)).data, w = [];
      for (let q = 0; q < d.length; q += 16) { const m = L(d[q], d[q + 1], d[q + 2]); w.push((Math.max(l, m) + .05) / (Math.min(l, m) + .05)); }
      w.sort((a, b) => a - b); const c = w[Math.floor(w.length * .02)]; if (c < (t.gross ? 3 : 4.5)) aus.push(`„${t.t}“ ${c.toFixed(1)}`);
    }
    return aus;
  }, { bild, texte });
  if (schlecht.length) melde(name, 'Kontrast zu gering: ' + schlecht.join(', '));
}
const foto = async (p, format, name) => { if (bilder && ['quer', 'handy', 'tablet'].includes(format)) await p.screenshot({ path: join(bilder, name + '.png') }); };
const pc = await geraet(); await anmelden(pc);
if (!teil || teil === 'funktionen') await fall('Leere Startseite und Startpaket', async () => {
  for (const d of DESIGNS) { await setze(pc, { design: d }); await pc.reload(); await pc.waitForSelector('.empty'); await pruefe(pc, d + ' leer'); }
  await pc.click('.empty .primary'); await pc.waitForSelector('.tile'); ist(await pc.locator('.tile').count(), 8, 'Apps im Startpaket');
});
const muster = beispiel(s.data);
const lang = { id: 'l', name: 'Ein ziemlich langer Bereichsname für unterwegs', apps: [{ id: 'l1', name: 'Donaudampfschifffahrtsgesellschaftskapitän', url: 'https://a.example/' }] };
for (const d of DESIGNS) for (const farbe of ['light', 'dark']) {
  if (teil && teil !== `${d}-${farbe === 'light' ? 'hell' : 'dunkel'}`) continue;
  await setze(pc, { design: d, theme: farbe, sections: muster.sections });
  for (const [f, [width, height]] of Object.entries(FORMATE)) {
    const name = `${d}-${farbe === 'light' ? 'hell' : 'dunkel'}-${f}`, stunde = farbe === 'light' ? '13:20' : '22:10';
    const p = await geraet({ width, height });
    await p.clock.setFixedTime(new Date(`2026-12-24T${stunde}:00`)); await p.evaluate(([d, t]) => localStorage.setItem('gestalt', d + ' ' + t), [d, farbe]); await p.reload();
    await p.waitForFunction(() => /\d{3} \d{3}/.test(document.getElementById('paircode').textContent)); await p.evaluate(() => { document.getElementById('paircode').textContent = '482 913'; });
    await pruefe(p, name + '-anmeldung'); await foto(p, f, name + '-anmeldung'); await anmelden(p); await p.waitForTimeout(150);
    await pruefe(p, name + '-start'); await foto(p, f, name + '-start');
    await p.evaluate(() => scrollTo(0, 1e5)); await pruefe(p, name + '-unten'); await p.evaluate(() => scrollTo(0, 0));
    if (d === 'lounge') for (const [z, t] of [['08:10', 'morgen'], ['13:20', 'tag'], ['18:45', 'abend'], ['22:10', 'nacht']]) {
      await p.clock.setFixedTime(new Date(`2026-12-24T${z}:00`)); await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
      ist(await p.evaluate(() => document.documentElement.dataset.tageszeit), t, 'Tageszeit'); await pruefe(p, `${name}-${t}`); await foto(p, f, `${name}-${t}`);
    }
    await p.clock.setFixedTime(new Date(`2026-12-24T${stunde}:00`)); await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await p.click('#edit'); await pruefe(p, name + '-bearbeiten'); await foto(p, f, name + '-bearbeiten');
    const dialog = async (oeffnen, id, zusatz) => { await oeffnen(); await p.waitForSelector(`#${id}[open]`); await p.waitForTimeout(100); await pruefe(p, `${name}-${zusatz}`); await foto(p, f, `${name}-${zusatz}`); await p.click(`#${id} [data-close]`); };
    await dialog(() => p.click('#settings'), 'd-set', 'einstellungen'); await dialog(() => p.click('#add'), 'd-add', 'katalog');
    await dialog(async () => {
      await p.click('#add');
      ist(await p.locator('#catalog button').filter({ hasText: 'MagentaTV' }).locator('.tesla-status').innerText(), 'Im Tesla: läuft nicht', 'MagentaTV');
      await p.fill('#q', 'MagentaTV');
    }, 'd-add', 'tesla-status');
    await dialog(() => p.click('.tile >> nth=0'), 'd-app', 'app');
    await dialog(() => p.click('.sechead button >> nth=0'), 'd-sec', 'bereich');
    await p.click('#done'); await dialog(() => p.click('#pair'), 'd-pair', 'koppeln');
    for (const art of ['iphone', 'auswahl', 'hinweis']) await dialog(() => p.evaluate(a => { for (const x of document.querySelectorAll('#d-voll [data-weg]')) x.hidden = !x.dataset.weg.split(' ').includes(a); document.getElementById('v-kuerzel').textContent = 'Ctrl + Cmd + F'; document.getElementById('d-voll').showModal(); }, art), 'd-voll', 'vollbild-' + art);
    await p.evaluate(() => { document.getElementById('full-text').textContent = 'Beenden'; document.getElementById('full-bild').setAttribute('href', '#z-voll-aus'); }); await pruefe(p, name + '-vollbild-an'); await foto(p, f, name + '-vollbild-an'); await p.context().close();
  }
  await setze(pc, { sections: [lang, ...muster.sections, { id: 'leer', name: 'Leer', apps: [] }] });
  for (const f of ['quer', 'handy', 'schmal']) { const [width, height] = FORMATE[f]; await pc.setViewportSize({ width, height }); await pc.reload(); await pc.waitForSelector('.tile'); await pruefe(pc, `${d}-${farbe}-${f}-lange Namen`); await pc.click('#edit'); await pruefe(pc, `${d}-${farbe}-${f}-lange Namen, bearbeiten`); }
}
console.log(`${ansichten} Ansichten geprüft`);
if (teil && teil !== 'funktionen') await schluss();

/* ---------- Funktionen ---------- */
await pc.setViewportSize({ width: 1200, height: 800 });
await setze(pc, { design: 'nachtfahrt', theme: 'auto', sections: muster.sections }); await pc.reload(); await pc.waitForSelector('.tile');
const zweites = await geraet({ width: 390, height: 844 }); await anmelden(zweites);
await fall('Umschalten wirkt sofort ohne Neuladen, bleibt nach Neuladen, gilt auf dem zweiten Gerät', async () => {
  let geladen = 0; pc.on('load', () => geladen++);
  for (const d of ['polarlicht', 'lounge', 'nachtfahrt', 'lounge']) {
    await pc.click('#edit'); await pc.click('#settings'); await pc.click(`.wahl:has([value=${d}])`); ist(await design(pc), d, 'sofort'); ist(await pc.isVisible('#d-set'), true, 'Dialog bleibt offen');
    await pc.waitForFunction(async d => (await (await fetch('/api/config')).json()).design === d, d); ist(geladen, 0, 'Neuladen'); await pc.reload(); geladen = 0; await pc.waitForSelector('.tile'); ist(await design(pc), d, 'nach Neuladen');
    await zweites.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await zweites.waitForFunction(d => document.documentElement.dataset.design === d, d);
  }
});
await fall('Auswahl mit der Tastatur', async () => {
  await pc.click('#edit'); await pc.click('#settings'); await pc.focus('[name=design]:checked'); await pc.keyboard.press('ArrowLeft'); ist(await design(pc), 'polarlicht', 'Pfeiltaste');
  await pc.click('.wahl:has([value=lounge])'); await pc.click('#d-set [data-close]'); await pc.click('#done');
});
await fall('Automatisch folgt dem Gerät, Hell und Dunkel gelten fest', async () => {
  const thema = () => pc.evaluate(() => document.documentElement.dataset.theme);
  await pc.emulateMedia({ colorScheme: 'dark' }); await pc.waitForFunction(() => document.documentElement.dataset.theme === 'dark'); await pc.emulateMedia({ colorScheme: 'light' }); await pc.waitForFunction(() => document.documentElement.dataset.theme === 'light');
  await pc.click('#edit'); await pc.click('#settings'); await pc.selectOption('#theme', 'dark'); ist(await thema(), 'dark', 'Dunkel gewählt'); await pc.selectOption('#theme', 'auto'); ist(await thema(), 'light', 'wieder automatisch'); await pc.click('#d-set [data-close]'); await pc.click('#done');
});
await fall('Anmeldeseite: zuletzt genutztes Design, auf neuen Geräten Nachtfahrt', async () => {
  await pc.context().clearCookies(); await pc.reload(); await pc.waitForSelector('#gate:not([hidden])'); ist(await design(pc), 'lounge', 'bekanntes Gerät'); await anmelden(pc);
  const neu = await geraet(); ist(await design(neu), 'nachtfahrt', 'neues Gerät'); await neu.evaluate(() => localStorage.setItem('gestalt', 'quatsch egal')); await neu.reload(); ist(await design(neu), 'nachtfahrt', 'unbekannter Wert'); await neu.context().close();
});
for (const d of DESIGNS) for (const finger of [false, true]) await fall(`Ziehen, ${d}, ${finger ? 'Finger' : 'Maus'}`, async () => {
  await setze(pc, { design: d, sections: muster.sections });
  const p = await geraet(finger ? { width: 390, height: 844 } : undefined, { hasTouch: finger }); await anmelden(p); await p.click('#edit');
  const mitte = async sel => { const b = await p.locator(sel).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
  const von = await mitte('.tile >> nth=0'), nach = await mitte('.tile >> nth=2');
  if (finger) { const c = await p.context().newCDPSession(p), t = (type, q) => c.send('Input.dispatchTouchEvent', { type, touchPoints: q ? [{ x: q[0], y: q[1] }] : [] }); await t('touchStart', von); await t('touchMove', [von[0] + 15, von[1] + 5]); await t('touchMove', nach); await t('touchEnd'); }
  else { await p.mouse.move(...von); await p.mouse.down(); await p.mouse.move(von[0] + 15, von[1]); await p.mouse.move(...nach, { steps: 5 }); await p.mouse.up(); }
  await p.waitForFunction(async () => (await (await fetch('/api/config')).json()).sections[0].apps[0].name === 'Chargeprice');
  ist((await ruf(p, 'GET', '/api/config')).sections[0].apps.map(a => a.name), ['Chargeprice', 'ChargeFinder', 'ABRP', 'Google Maps'], 'Reihenfolge'); ist(await p.isVisible('#d-app'), false, 'Ziehen öffnet keinen Dialog'); await p.context().close();
});
await fall('Katalog, eigene Adresse, App ändern und entfernen, Bereich anlegen', async () => {
  await setze(pc, { design: 'polarlicht', sections: [] }); await pc.reload(); await pc.waitForSelector('.empty');
  await pc.click('#edit'); await pc.click('#addsec'); await pc.fill('#s-name', 'Test'); await pc.click('#f-sec .primary'); await pc.click('#add'); ist(await pc.locator('#catalog .tesla-status').count(), 1, 'Nur MagentaTV wurde geprüft');
  await pc.fill('#q', 'magenta'); await pc.click('#catalog button');
  await pc.fill('#q', 'pause.example.de'); await pc.click('#addurl'); await pc.click('#d-add [data-close]'); ist(await pc.locator('.name').allTextContents(), ['MagentaTV', 'pause.example.de'], 'hinzugefügt');
  await pc.click('.tile >> nth=1'); await pc.fill('#a-name', 'Meine Seite'); await pc.click('#f-app .primary'); ist(await pc.locator('.name').allTextContents(), ['MagentaTV', 'Meine Seite'], 'umbenannt');
  await pc.click('.tile >> nth=0'); await pc.click('#a-del'); ist(await pc.locator('.name').allTextContents(), ['Meine Seite'], 'entfernt'); await pc.click('#done');
});
await fall('Sicherung nimmt das Design mit, alte Sicherung ohne Design ergibt Nachtfahrt', async () => {
  await setze(pc, { design: 'lounge', sections: muster.sections }); await pc.reload(); await pc.waitForSelector('.tile'); pc.on('dialog', d => d.accept());
  await pc.click('#edit'); await pc.click('#settings'); const [dl] = await Promise.all([pc.waitForEvent('download'), pc.click('#export')]), datei = join(s.data, 'sicherung.json'); await dl.saveAs(datei);
  const inhalt = JSON.parse(readFileSync(datei, 'utf8')); ist(inhalt.design, 'lounge', 'Export');
  await pc.click('.wahl:has([value=polarlicht])'); await pc.setInputFiles('#file', datei); await pc.waitForFunction(() => document.documentElement.dataset.design === 'lounge'); ist(await pc.isChecked('[value=lounge]'), true, 'Auswahl im offenen Dialog');
  delete inhalt.design; writeFileSync(datei, JSON.stringify(inhalt)); await pc.setInputFiles('#file', datei); await pc.waitForFunction(() => document.documentElement.dataset.design === 'nachtfahrt'); ist((await ruf(pc, 'GET', '/api/config')).sections.length, 4, 'Bereiche'); await pc.click('#d-set [data-close]'); await pc.click('#done');
});
await fall('Koppeln in jedem Design', async () => {
  for (const d of DESIGNS) {
    await setze(pc, { design: d }); await pc.reload(); const neu = await geraet({ width: 390, height: 844 }); await neu.waitForFunction(() => /\d{3} \d{3}/.test(document.getElementById('paircode').textContent));
    await pc.click('#pair'); await pc.fill('#code', await neu.textContent('#paircode')); await pc.click('#f-pair .primary'); await neu.waitForSelector('#app:not([hidden])'); ist(await design(neu), d, 'Design auf dem neuen Gerät'); await neu.context().close();
  }
});
await fall('Uhr läuft weiter', async () => {
  const p = await geraet(); await p.clock.install({ time: new Date('2026-12-24T17:59:30') }); await p.reload(); await anmelden(p); ist(await p.textContent('#uhr') + await p.textContent('#gruss'), '17:59Guten Tag', 'vorher');
  await p.clock.runFor(40000); ist(await p.textContent('#uhr') + await p.textContent('#gruss'), '18:00Guten Abend', 'nachher');
});
await schluss();
