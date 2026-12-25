/* Gemeinsame Beispieldaten und Bedienung der drei Design-Entwürfe. Aussehen und Aufbau stehen in der jeweiligen HTML-Datei.
   Adresszusätze: ?ansicht=start|bearbeiten|anmeldung  &farbe=hell|dunkel  &zeit=21:40  &leiste=0 (Vorschau-Leiste aus) */
{
const P = new URLSearchParams(location.search), root = document.documentElement, $$ = s => document.querySelectorAll(s);
const svg = (d, extra = '') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${d}</svg>`;
const Z = {
  blitz: '<path d="M13 2 5 13.5h6L10 22l9-12.500h-6.500z" fill="currentColor" stroke="none"/>',
  weg: '<circle cx="6" cy="18" r="2.500"/><circle cx="18" cy="6" r="2.500"/><path d="M8.500 18H15a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h6.500"/>',
  preis: '<path d="M3 12V4h8l10 10-8 7z"/><circle cx="7.800" cy="8.300" r="1.300" fill="currentColor"/>',
  play: '<path d="M7 4.500v15l12.500-7.500z" fill="currentColor"/>',
  tv: '<rect x="2.500" y="6.500" width="19" height="13" rx="2.500"/><path d="m8 2.500 4 4 4-4"/>',
  film: '<rect x="3" y="4" width="18" height="16" rx="2.500"/><path d="M8 4v16M16 4v16M3 9.300h5M3 14.700h5M16 9.300h5M16 14.700h5"/>',
  note: '<path d="M9 18V5l11-2v13"/><circle cx="6.500" cy="18" r="2.700" fill="currentColor"/><circle cx="17.500" cy="16" r="2.700" fill="currentColor"/>',
  kopf: '<path d="M4 15v-3a8 8 0 0 1 16 0v3"/><rect x="3" y="14" width="4.500" height="7" rx="2" fill="currentColor"/><rect x="16.500" y="14" width="4.500" height="7" rx="2" fill="currentColor"/>',
  wind: '<path d="M3 9h11a3 3 0 1 0-3-3M3 13.500h15.500a2.800 2.800 0 1 1-2.800 2.800M3 18h7.500"/>',
  regen: '<path d="M7 15a4.500 4.500 0 1 1 1-8.900A5.500 5.500 0 0 1 18.500 8 3.600 3.600 0 0 1 18 15z" fill="currentColor"/><path d="m8.500 18-1 3M12.500 18l-1 3M16.500 18l-1 3"/>',
  karte: '<path d="m3 6 6-2.500 6 2.500 6-2.500V18l-6 2.500L9 18l-6 2.500zM9 3.500V18M15 6v14.500"/>',
  zeitung: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 8.500h10M7 12.500h4M7 16h4M14.500 12.500h2.500V16h-2.500z"/>',
  voll: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  stift: '<path d="m4 20 1-4.500L16 4.500l3.500 3.500L8.500 19z"/>',
  zahn: '<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.700"/><circle cx="8" cy="17" r="2.700"/>',
  bereich: '<rect x="3.500" y="4" width="17" height="7" rx="2"/><path d="M12 15v6M9 18h6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', haken: '<path d="m4.500 12.500 5 5 10-11"/>',
};
// Namen aus dem vorhandenen Katalog, Symbole sind neutrale Platzhalter. Ohne Zeichen: Buchstaben-Symbol wie in der echten App.
const BEREICHE = [
  ['Laden & Route', [['ABRP', 'weg', '#1769c2'], ['Chargeprice', 'preis', '#1d7f5f'], ['ChargeFinder', 'blitz', '#c96a00'], ['Google Maps', 'karte', '#b23a3a']]],
  ['Streaming & TV', [['YouTube', 'play', '#c9302c'], ['ARD Mediathek', 'tv', '#1c3f94'], ['Prime Video', 'film', '#20639b'], ['ZDF']]],
  ['Musik & Hören', [['Spotify', 'note', '#1a7f45'], ['ARD Audiothek', 'kopf', '#3c3c9e'], ['radio.de']]],
  ['Wetter & Nachrichten', [['Windy', 'wind', '#8e2f3c'], ['Regenradar (DWD)', 'regen', '#2f6db5'], ['tagesschau', 'zeitung', '#1b3b7a']]],
];
const esc = s => s.replace(/&/g, '&amp;');
const symbol = ([n, z, f]) => z ? `<span class="ico img" style="color:${f}">${svg(Z[z])}</span>` : `<span class="ico" style="background:${n === 'ZDF' ? '#8a4a1f' : '#4a6b2a'}">${n[0].toUpperCase()}</span>`;
document.getElementById('grid').innerHTML = BEREICHE.map(([b, apps]) => `<section class="sec"><div class="sechead"><h2>${esc(b)}</h2><button class="editing">Bereich ändern</button></div><div class="apps">${
  apps.map(a => `<a class="tile" href="#" draggable="false">${symbol(a)}<span class="name">${esc(a[0])}</span></a>`).join('')}</div></section>`).join('');
$$('[data-zeichen]').forEach(b => b.insertAdjacentHTML('afterbegin', svg(Z[b.dataset.zeichen])));
// Platzhalter bis zum echten Logo (#2514)
$$('[data-logo]').forEach(b => b.innerHTML = `<svg viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="16" fill="var(--logo)"/><path d="M35 12 18 35h12l-3 17 19-25H33z" fill="var(--logo-zeichen)"/></svg><span>Ladepause</span>`);

function uhr() {
  const jetzt = new Date(), m = /^(\d\d):(\d\d)$/.exec(P.get('zeit') || ''); if (m) jetzt.setHours(+m[1], +m[2]);
  const h = jetzt.getHours();
  $$('[data-uhr]').forEach(e => e.textContent = jetzt.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }));
  $$('[data-datum]').forEach(e => e.textContent = jetzt.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' }));
  $$('[data-gruss]').forEach(e => e.textContent = h < 5 || h >= 22 ? 'Gute Nacht' : h < 11 ? 'Guten Morgen' : h < 18 ? 'Guten Tag' : 'Guten Abend');
  root.dataset.tageszeit = h < 6 || h >= 21 ? 'nacht' : h < 10 ? 'morgen' : h < 17 ? 'tag' : 'abend';
}
function zeigen() {
  const a = P.get('ansicht') || 'start', f = P.get('farbe');
  if (f) root.dataset.theme = f === 'dunkel' ? 'dark' : 'light'; else delete root.dataset.theme;
  document.body.classList.toggle('edit', a === 'bearbeiten');
  document.getElementById('app').hidden = a === 'anmeldung'; document.getElementById('gate').hidden = a !== 'anmeldung'; uhr();
}
const setze = (k, v) => { P.set(k, v); history.replaceState(null, '', '?' + P); zeigen(); };
document.getElementById('edit').onclick = () => setze('ansicht', 'bearbeiten');
document.getElementById('done').onclick = () => setze('ansicht', 'start');
document.addEventListener('click', e => { if (e.target.closest('a[href="#"]')) e.preventDefault(); });
document.getElementById('login').onsubmit = e => { e.preventDefault(); setze('ansicht', 'start'); };
if (P.get('leiste') !== '0') {
  const l = document.createElement('nav'); l.setAttribute('aria-label', 'Vorschau');
  l.style.cssText = 'position:fixed;top:0;left:50%;transform:translateX(-50%);z-index:99;display:flex;gap:4px;padding:4px;background:#000;border-radius:0 0 10px 10px';
  for (const [t, k, v] of [['Start', 'ansicht', 'start'], ['Bearbeiten', 'ansicht', 'bearbeiten'], ['Anmelden', 'ansicht', 'anmeldung'], ['Hell', 'farbe', 'hell'], ['Dunkel', 'farbe', 'dunkel'], ['Früh', 'zeit', '08:10'], ['Mittag', 'zeit', '13:20'], ['Abend', 'zeit', '18:45'], ['Nacht', 'zeit', '22:30']]) {
    const b = document.createElement('button'); b.textContent = t; b.onclick = () => setze(k, v);
    b.style.cssText = 'all:unset;cursor:pointer;color:#fff;font:12px/28px sans-serif;padding:0 7px;border-radius:6px'; l.append(b);
  }
  document.body.append(l);
}
zeigen(); setInterval(uhr, 5000);
}
