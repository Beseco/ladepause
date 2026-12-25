// Erzeugt aus dem gewählten Entwurf 4 „Kaffeepause“ alle Logo-Dateien der App und die Fassungen für die README.
// Aufruf: PLAYWRIGHT=/pfad/node_modules/playwright-core/index.mjs node docs/logo/einbauen.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const hier = dirname(fileURLToPath(import.meta.url)), pub = join(hier, '../../public');
const DUNKEL = '#14171a', GELB = '#ffb224';
const svg = (b, h, innen) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${b} ${h}">${innen}</svg>`;

// Das Zeichen im Raster 64 × 64. Der Henkel beginnt etwas in der Tasse, sonst entsteht dort eine feine Naht.
const tasse = f => `<g fill="${f}"><path fill-rule="evenodd" d="M13 23H45V40Q45 53 32 53H26Q13 53 13 40zM32 26.5 20.5 39.5H27.5L25 49.5 37.5 35.5H30z"/><path d="M43.500 28.500H47.500a6.500 6.500 0 0 1 0 13H43" fill="none" stroke="${f}" stroke-width="4.500"/><path d="M24 10.500V16.500M34 10.500V16.500" stroke="${f}" stroke-width="5" stroke-linecap="round"/></g>`.replace(/(\.\d)00/g, '$1');
const kachel = (grund, f) => `<rect width="64" height="64" rx="16" fill="${grund}"/>${tasse(f)}`;
// Randlos für Systeme, die selbst zuschneiden: Zeichen in die Mitte gerückt, bei „maskable“ innerhalb der sicheren Zone (Kreis mit 80 % Durchmesser)
const randlos = m => svg(64, 64, `<rect width="64" height="64" fill="${DUNKEL}"/><g transform="translate(32 32)scale(${m})translate(-34 -30.5)">${tasse(GELB)}</g>`);
// Vereinfachte Fassung für den Browser-Tab, auf ganze Pixel bei 16 × 16 gezeichnet
const klein = svg(16, 16, `<rect width="16" height="16" rx="3.5" fill="${DUNKEL}"/><g fill="${GELB}"><path d="M4 2h2v2H4zM7 2h2v2H7z"/><path fill-rule="evenodd" d="M2 5h9v6q0 3-3 3H5q-3 0-3-3zM8 5.700 4 10h2l-1 3.300L9 9H7z"/><path fill-rule="evenodd" d="M11 6h1q3 0 3 3t-3 3h-1zM11 7.500v3h1q1.500 0 1.500-1.500T12 7.500z"/></g>`.replace(/(\.\d)00/g, '$1'));

const buchstaben = readFileSync(join(hier, 'entwuerfe/4-tasse-schriftzug-hell.svg'), 'utf8').match(/scale\(\.62\)"><g[^>]*>(.*?)<\/g>/)[1];
const linien = f => `<g fill="none" stroke="${f}" stroke-width="10.5" stroke-linecap="round" stroke-linejoin="round">${buchstaben.replaceAll(' stroke-width="10.5"', '').replaceAll(' transform="translate(0)"', '')}</g>`;
const mitSchrift = (tinte, grund, f) => svg(332.64, 64, `<title>Ladepause</title>${kachel(grund, f)}<g transform="translate(82 45)scale(.62)">${linien(tinte)}</g>`);

writeFileSync(join(pub, 'icon.svg'), svg(64, 64, kachel(DUNKEL, GELB)));
writeFileSync(join(pub, 'favicon.svg'), klein);
writeFileSync(join(hier, 'ladepause-hell.svg'), mitSchrift(DUNKEL, DUNKEL, GELB));
writeFileSync(join(hier, 'ladepause-dunkel.svg'), mitSchrift('#eceeef', GELB, DUNKEL));

// In der Startseite kommen die Farben aus dem gewählten Design
let html = readFileSync(join(pub, 'index.html'), 'utf8');
for (const [id, box, innen] of [['logo', '0 0 64 64', kachel('var(--logo)', 'var(--logo-zeichen)')], ['wort', '-6 -60 408.2 84', linien('currentColor')]]) {
  const alt = new RegExp(`<symbol id="${id}".*</symbol>`); if (!alt.test(html)) throw new Error('Symbol fehlt in index.html: ' + id);
  html = html.replace(alt, () => `<symbol id="${id}" viewBox="${box}">${innen}</symbol>`);
}
writeFileSync(join(pub, 'index.html'), html);

const { chromium } = await import(process.env.PLAYWRIGHT ? pathToFileURL(process.env.PLAYWRIGHT).href : 'playwright');
const browser = await chromium.launch();
for (const [datei, n, bild] of [
  ['apple-touch-icon.png', 180, randlos(1)], ['icon-192.png', 192, svg(64, 64, kachel(DUNKEL, GELB))], ['icon-512.png', 512, svg(64, 64, kachel(DUNKEL, GELB))],
  ['icon-maskable-192.png', 192, randlos(.95)], ['icon-maskable-512.png', 512, randlos(.95)]
]) {
  const p = await browser.newPage({ viewport: { width: n, height: n } });
  await p.setContent(`<style>body{margin:0}svg{display:block;width:${n}px;height:${n}px}</style>${bild}`);
  await p.screenshot({ path: join(pub, datei), omitBackground: true }); await p.close();
}
await browser.close();
