// Bildschirmfotos und automatische Prüfung der Entwürfe.
// Aufruf: PLAYWRIGHT=/pfad/node_modules/playwright/index.mjs node docs/design/pruefen.mjs
// Nur ein Entwurf (für gleichzeitige Läufe): Namen anhängen, z. B. pruefen.mjs b-polarlicht
// Prüft je Bild: kein seitliches Scrollen, Knöpfe/Kacheln >= 52 px, Textkontrast gegen den tatsächlich gemalten Untergrund, keine fremden Adressen, keine Skriptfehler.
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
const hier = dirname(fileURLToPath(import.meta.url));
const { chromium } = await import(process.env.PLAYWRIGHT ? pathToFileURL(process.env.PLAYWRIGHT).href : 'playwright');
const browser = await chromium.launch(), rechner = await browser.newPage(); let fehler = 0, bilder = 0;
const melde = (wo, was) => { fehler++; console.log(`FEHLER ${wo}: ${was}`); };
const formate = { quer: [1200, 800], handy: [390, 844], flach: [1180, 620] }; // „flach“ = Browserfenster im Auto mit wenig Höhe, nur Prüfung ohne Bild
const faelle = [];
for (const e of process.argv[2] ? [process.argv[2]] : ['a-nachtfahrt', 'b-polarlicht', 'c-lounge']) for (const f of Object.keys(formate)) {
  for (const farbe of ['hell', 'dunkel']) for (const ansicht of ['start', 'bearbeiten', 'anmeldung']) faelle.push([e, f, farbe, ansicht, farbe === 'hell' ? '13:20' : '22:10', '']);
  if (e[0] === 'c') faelle.push([e, f, 'hell', 'start', '08:10', '-morgen'], [e, f, 'dunkel', 'start', '18:45', '-abend'], [e, f, 'hell', 'start', '18:45', '-abend'], [e, f, 'hell', 'start', '22:10', '-nacht'], [e, f, 'dunkel', 'start', '13:20', '-tag']);
}
for (const [e, f, farbe, ansicht, zeit, zusatz] of faelle) {
  const name = `${e}-${f}-${farbe}-${ansicht}${zusatz}`, [width, height] = formate[f];
  const s = await browser.newPage({ viewport: { width, height } });
  s.on('pageerror', x => melde(name, x.message)); s.on('request', r => { if (!/^(file|data):/.test(r.url())) melde(name, 'fremde Adresse ' + r.url()); });
  await s.goto(pathToFileURL(join(hier, e + '.html')).href + `?leiste=0&ansicht=${ansicht}&farbe=${farbe}&zeit=${zeit}`);
  if (f !== 'flach') await s.screenshot({ path: join(hier, 'bilder', name + '.png') }); bilder++;
  const { breit, klein, texte } = await s.evaluate(() => {
    const sichtbar = x => x.checkVisibility() && x.getBoundingClientRect().width, texte = [];
    for (const x of document.querySelectorAll('h1,h2,p,label,output,button,.name,.uhr,.marke span,.zeile span')) {
      if (!sichtbar(x) || !x.textContent.trim()) continue;
      const st = getComputedStyle(x); if (parseFloat(st.fontSize) < 1) continue;
      const r = document.createRange(); r.selectNodeContents(x); const b = r.getBoundingClientRect();
      if (b.top < 0 || b.bottom > innerHeight) continue;
      const m = [(b.left + b.right) / 2, (b.top + b.bottom) / 2]; if (!x.contains(document.elementFromPoint(...m)) && !document.elementFromPoint(...m)?.contains(x)) continue; // verdeckt (Leiste)
      texte.push({ t: x.textContent.trim().slice(0, 30), x: b.x, y: b.y, w: b.width, h: b.height, c: st.color, gross: parseFloat(st.fontSize) >= 24 || (parseFloat(st.fontSize) >= 18.66 && st.fontWeight >= 700) });
    }
    return { texte, breit: document.documentElement.scrollWidth - innerWidth, klein: [...document.querySelectorAll('button,input,.tile')].filter(sichtbar).filter(x => { const b = x.getBoundingClientRect(); return b.height < 52 || b.width < 52; }).map(x => x.textContent) };
  });
  if (ansicht !== 'anmeldung' && !await s.evaluate(() => [...document.querySelectorAll('.tools button,.dock button')].filter(x => x.checkVisibility()).every(x => { const b = x.getBoundingClientRect(); return b.top >= 0 && b.bottom <= innerHeight && b.left >= 0 && b.right <= innerWidth; }))) melde(name, 'Knopfleiste ragt aus dem Bild');
  if (breit > 0) melde(name, `${breit}px zu breit`); if (klein.length) melde(name, 'zu kleine Bedienfläche: ' + klein);
  await s.addStyleTag({ content: '*{color:transparent!important}button svg,.ico,.marke svg{visibility:hidden}' });
  const bild = (await s.screenshot()).toString('base64'); await s.close();
  const schlecht = await rechner.evaluate(async ({ bild, texte }) => {
    const i = new Image(); i.src = 'data:image/png;base64,' + bild; await i.decode();
    const k = Object.assign(document.createElement('canvas'), { width: i.width, height: i.height }).getContext('2d', { willReadFrequently: true }); k.drawImage(i, 0, 0);
    const L = (r, g, b) => { const f = v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; return .2126 * f(r) + .7152 * f(g) + .0722 * f(b); }, aus = [];
    for (const t of texte) {
      const l = L(...t.c.match(/[\d.]+/g).map(Number)), d = k.getImageData(t.x, t.y, Math.max(1, t.w), Math.max(1, t.h)).data; const w = [];
      for (let p = 0; p < d.length; p += 16) { const m = L(d[p], d[p + 1], d[p + 2]); w.push((Math.max(l, m) + .05) / (Math.min(l, m) + .05)); }
      w.sort((a, b) => a - b); const c = w[Math.floor(w.length * .02)]; if (c < (t.gross ? 3 : 4.5)) aus.push(`„${t.t}“ ${c.toFixed(1)}`);
    }
    return aus;
  }, { bild, texte });
  if (schlecht.length) melde(name, 'Kontrast zu gering: ' + schlecht.join(', '));
}
await browser.close(); console.log(`${bilder} Ansichten geprüft, ${fehler} Fehler`); process.exit(fehler ? 1 : 0);
