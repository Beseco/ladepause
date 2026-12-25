// Erzeugt die vier Logo-Entwürfe (SVG) und das Vergleichsbild. Alles ist selbst gezeichnet, auch der Schriftzug: keine Schriftart, keine Lizenz nötig.
// Aufruf: PLAYWRIGHT=/pfad/node_modules/playwright-core/index.mjs node docs/logo/entwuerfe.mjs [nur-svg]
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const hier = dirname(fileURLToPath(import.meta.url)), ziel = join(hier, 'entwuerfe'); mkdirSync(ziel, { recursive: true });
const z = n => +n.toFixed(2);

// --- Bildmarken im Raster 64 × 64, f = Farbe des Zeichens ---
// Pause-Zeichen, dessen Lücke ein Blitz ist: Mittellinie des Blitzes beidseitig um die halbe Breite versetzt
function blitzpause() {
  const P = [[37.5, 11], [27.5, 35.5], [36.5, 28.5], [26.5, 53]], b = 3.4, o = 11, u = 53, r = 6;
  const seite = s => {
    const L = P.slice(1).map((q, i) => { const p = P[i], dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy); return { x: p[0] - s * b * dy / l, y: p[1] + s * b * dx / l, dx, dy }; });
    const bei = (g, y) => [g.x + (y - g.y) / g.dy * g.dx, y];
    const schnitt = (g, h) => { const t = ((h.x - g.x) * h.dy - (h.y - g.y) * h.dx) / (g.dx * h.dy - g.dy * h.dx); return [g.x + t * g.dx, g.y + t * g.dy]; };
    return [bei(L[0], o), schnitt(L[0], L[1]), schnitt(L[1], L[2]), bei(L[2], u)].map(p => p.map(z).join(' ')).join('L');
  };
  return `<path d="M${13 + r} ${o}L${seite(1)}H${13 + r}Q13 ${u} 13 ${u - r}V${o + r}Q13 ${o} ${13 + r} ${o}z"/><path d="M${51 - r} ${o}L${seite(-1)}H${51 - r}Q51 ${u} 51 ${u - r}V${o + r}Q51 ${o} ${51 - r} ${o}z"/>`;
}
const ENTWUERFE = [
  { nr: 1, datei: '1-blitzpause', name: 'Blitz-Pause', idee: 'Ein Pause-Zeichen. Die Lücke dazwischen ist ein Blitz.', marke: f => `<g fill="${f}">${blitzpause()}</g>`, schrift: { w: 9.5, ende: 'butt' } },
  { nr: 2, datei: '2-kacheln', name: 'Kacheln', idee: 'Die App-Kacheln der Startseite, eine davon ist ein Blitz.', marke: f => `<g fill="${f}"><g opacity=".62"><rect x="11" y="11" width="19" height="19" rx="5"/><rect x="11" y="34" width="19" height="19" rx="5"/><rect x="34" y="34" width="19" height="19" rx="5"/></g><path d="M46.500 7 34 19.500H42L39 30 53.500 15.500H45z" stroke="${f}" stroke-width="2" stroke-linejoin="round"/></g>`, schrift: { w: 8, ende: 'round' } },
  { nr: 3, datei: '3-stecker', name: 'Stecker-Play', idee: 'Ein Ladestecker, dessen Form das Abspielen-Zeichen ist.', marke: f => `<g fill="${f}" stroke="${f}" stroke-linecap="round" stroke-linejoin="round"><path d="M23 17V47L46 32z" stroke-width="8"/><path d="M11 24.500H20M11 39.500H20" stroke-width="5.500"/><path d="M46 32H64" stroke-width="5.500" stroke-linecap="butt"/></g>`, schrift: { w: 9, w2: 5, ende: 'round' } },
  { nr: 4, datei: '4-tasse', name: 'Kaffeepause', idee: 'Eine Tasse mit Blitz. Der Dampf darüber ist das Pause-Zeichen.', marke: f => `<g fill="${f}"><path fill-rule="evenodd" d="M13 23H45V40Q45 53 32 53H26Q13 53 13 40zM32 26.500 20.500 39.500H27.500L25 49.500 37.500 35.500H30z"/><path d="M45 28.500H47.500a6.500 6.500 0 0 1 0 13H44.500" fill="none" stroke="${f}" stroke-width="4.500"/><path d="M24 10.500V16.500M34 10.500V16.500" stroke="${f}" stroke-width="5" stroke-linecap="round"/></g>`, schrift: { w: 10.5, ende: 'round' } }
];

// --- Schriftzug: Buchstaben als Linienzüge, Grundlinie y = 0; [Breite, Pfad, links gerade?, rechts gerade?] ---
const kreis = 'M32 -16A16 16 0 1 1 0 -16A16 16 0 1 1 32 -16';
const ABC = {
  L: [23, 'M0 -54V0H23', 1, 0], a: [32, kreis + 'M32 -32V0', 0, 1], d: [32, kreis + 'M32 -54V0', 0, 1], p: [32, kreis + 'M0 -32V20', 1, 0],
  e: [32, 'M0.500 -16H32A16 16 0 1 0 27 -4.500', 0, 0], u: [28, 'M0 -32V-14A14 14 0 0 0 28 -14M28 -32V0', 1, 1],
  s: [22, 'M20.500 -26.500C18.500 -30.500 15 -32 11 -32C5 -32 1 -29 1 -24.500C1 -19 6 -17.500 11 -16.500C17 -15.200 22 -13.500 22 -8C22 -3 17.500 0 11 0C5.500 0 2 -2 0 -6', 0, 0]
};
function schriftzug({ w, w2 = w, ende }, f) {
  let x = 0, vor = null, aus = '';
  [...'Ladepause'].forEach((c, i) => {
    const [b, d, l, r] = ABC[c], breite = i < 4 ? w : w2;
    if (vor) x += breite + 4.5 + 2.2 * (l + vor[3]) - (vor === ABC.L ? 2 : 0);
    aus += `<path transform="translate(${z(x)})" d="${d}" stroke-width="${breite}"/>`; x += b; vor = ABC[c];
  });
  return { breite: x, svg: `<g fill="none" stroke="${f}" stroke-linecap="${ende}" stroke-linejoin="${ende === 'round' ? 'round' : 'miter'}">${aus}</g>` };
}
const kachel = (e, grund, f) => `<rect width="64" height="64" rx="16" fill="${grund}"/>${e.marke(f)}`;
const svg = (b, h, innen) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${z(b)} ${h}">${innen}</svg>`;
function mitSchrift(e, tinte, grund, f) {
  const s = schriftzug(e.schrift, tinte);
  return svg(82 + s.breite * .62 + 5, 64, `${kachel(e, grund, f)}<g transform="translate(82 45)scale(.62)">${s.svg}</g>`);
}
for (const e of ENTWUERFE) {
  writeFileSync(join(ziel, e.datei + '-marke.svg'), svg(64, 64, kachel(e, '#14171a', '#ffb224')));
  writeFileSync(join(ziel, e.datei + '-schriftzug-hell.svg'), mitSchrift(e, '#14171a', '#14171a', '#ffb224'));
  writeFileSync(join(ziel, e.datei + '-schriftzug-dunkel.svg'), mitSchrift(e, '#eceeef', '#ffb224', '#14171a'));
}
if (process.argv[2] === 'nur-svg') process.exit();

// --- Vergleichsbild: die echte Startseite und Anmeldung, nur das Zeichen und der Schriftzug sind ausgetauscht ---
const { chromium } = await import(process.env.PLAYWRIGHT ? pathToFileURL(process.env.PLAYWRIGHT).href : 'playwright');
const { starte, PASSWORT } = await import('../../test/hilfe.mjs'), { beispiel } = await import('../../test/beispiel.mjs');
const s = await starte(), browser = await chromium.launch();
await s.aus(); writeFileSync(join(s.data, 'config.json'), JSON.stringify(beispiel(s.data))); await s.an();
const DESIGNS = [['nachtfahrt', 'Nachtfahrt'], ['polarlicht', 'Polarlicht'], ['lounge', 'Lounge']], b64 = b => 'data:image/png;base64,' + b.toString('base64');
const bilder = {};
const einsetzen = (p, e, d, t, zeit) => p.evaluate(([symbol, wort, breite, d, t, zeit]) => {
  const r = document.documentElement; r.dataset.design = d; r.dataset.theme = t; r.dataset.tageszeit = zeit;
  document.querySelector('#logo').innerHTML = symbol;
  for (const m of document.querySelectorAll('.marke span')) m.innerHTML = `<svg viewBox="-6 -60 ${breite + 12} 84" style="height:1.75em;width:${(breite + 12) / 48}em;display:block;overflow:visible">${wort}</svg>`;
}, [kachel(e, 'var(--logo)', 'var(--logo-zeichen)'), schriftzug(e.schrift, 'currentColor').svg, schriftzug(e.schrift, '').breite, d, t, zeit]);
async function runde(teil, waehler, angemeldet) {
  const p = await (await browser.newContext({ viewport: { width: 1200, height: 800 }, deviceScaleFactor: 2, bypassCSP: true })).newPage();
  await p.goto(s.url); await p.waitForSelector('#gate .marke');
  if (angemeldet) { await p.fill('#pw', PASSWORT); await p.keyboard.press('Enter'); }
  await p.waitForSelector(waehler + ' .marke');
  for (const e of ENTWUERFE) for (const [d] of DESIGNS) for (const t of ['light', 'dark']) {
    await einsetzen(p, e, d, t, t === 'light' ? 'tag' : 'nacht'); await p.waitForTimeout(60);
    const l = await p.locator(waehler + ' .marke .logo').boundingBox(), w = await p.locator(waehler + ' .marke span').boundingBox(), breit = 300, hoch = 84;
    if (w.width < 80) throw new Error('Schriftzug fehlt: ' + w.width + [teil, e.nr, d, t]);
    bilder[[teil, e.nr, d, t]] = b64(await p.screenshot({ clip: { x: Math.max(0, (l.x + w.x + w.width) / 2 - breit / 2), y: Math.max(0, l.y + l.height / 2 - hoch / 2), width: breit, height: hoch } }));
  }
}
await Promise.all([runde('anmeldung', '#gate', false), runde('start', '#app', true)]);

const groesse = (e, n) => `<div class="gr"><img src="${b64Svg(e)}" width="${n}" height="${n}"><small>${n}</small></div>`;
function b64Svg(e) { return 'data:image/svg+xml;base64,' + Buffer.from(svg(64, 64, kachel(e, '#14171a', '#ffb224'))).toString('base64'); }
const reihe = e => `<section><h2><b>${e.nr}</b> ${e.name}</h2><p>${e.idee}</p><div class="oben">
<div class="gross hell">${mitSchrift(e, '#14171a', '#14171a', '#ffb224')}</div><div class="gross dunkel">${mitSchrift(e, '#eceeef', '#ffb224', '#14171a')}</div></div>
<div class="groessen">${[180, 64, 32, 16].map(n => groesse(e, n)).join('')}</div>
<table><tr><th></th>${DESIGNS.map(d => `<th>${d[1]}</th>`).join('')}</tr>${[['start', 'light', 'Startseite, hell'], ['start', 'dark', 'Startseite, dunkel'], ['anmeldung', 'light', 'Anmeldung, hell'], ['anmeldung', 'dark', 'Anmeldung, dunkel']].map(([a, t, n]) => `<tr><td>${n}</td>${DESIGNS.map(([d]) => `<td><img src="${bilder[[a, e.nr, d, t]]}"></td>`).join('')}</tr>`).join('')}</table></section>`;
const seite = (E, titel) => `<!doctype html><meta charset="utf-8"><style>*{box-sizing:border-box}body{margin:0;background:#fff;color:#1c1c1c;font:17px/1.4 "Liberation Sans",sans-serif;padding:36px}h1{margin:0 0 24px;font-size:36px}.r{display:grid;grid-template-columns:repeat(${E.length > 1 ? 2 : 1},1fr);gap:44px 48px}section{border-top:3px solid #1c1c1c;padding-top:14px}h2{margin:0;font-size:30px}p{margin:2px 0 14px;font-size:19px}.oben{display:grid;grid-template-columns:1fr 1fr;gap:10px}.gross{padding:30px 34px;border-radius:8px}.gross svg{display:block;width:100%}.hell{background:#eef0f1}.dunkel{background:#0a0b0d}.groessen{display:flex;align-items:flex-end;gap:36px;padding:22px 0 14px}.gr{display:grid;justify-items:center;gap:6px}table{width:100%;border-spacing:0 6px;font-size:15px}th{text-align:left;padding-left:6px}td{padding:0 0 0 6px}td:first-child{width:92px;padding:0}table{table-layout:fixed}th:first-child{width:92px}td img{width:100%;display:block;border-radius:5px}</style><h1>${titel}</h1><div class="r">${E.map(reihe).join('')}</div>`;
const v = await browser.newPage({ viewport: { width: 1700, height: 900 } });
await v.setContent(seite(ENTWUERFE, 'Vier Logo-Entwürfe für Ladepause')); await v.waitForTimeout(400);
await v.screenshot({ path: join(ziel, 'vergleich.png'), fullPage: true });
await browser.close(); await s.ende();
