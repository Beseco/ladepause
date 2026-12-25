// Beispiel-Apps mit neutralen Platzhalter-Symbolen für Bildschirmfotos und Testumgebung, ohne Zugriff ins Internet.
// Direkt aufgerufen füllt es einen leeren Datenordner: node test/beispiel.mjs /pfad/zum/datenordner
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
const Z = {
  blitz: '<path d="M13 2 5 13.5h6L10 22l9-12.5h-6.5z" fill="currentColor" stroke="none"/>',
  weg: '<circle cx="6" cy="18" r="2.5"/><circle cx="18" cy="6" r="2.5"/><path d="M8.5 18H15a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h6.5"/>',
  preis: '<path d="M3 12V4h8l10 10-8 7z"/><circle cx="7.8" cy="8.3" r="1.3" fill="currentColor"/>',
  play: '<path d="M7 4.5v15l12.5-7.5z" fill="currentColor"/>',
  tv: '<rect x="2.5" y="6.5" width="19" height="13" rx="2.5"/><path d="m8 2.5 4 4 4-4"/>',
  film: '<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M8 4v16M16 4v16M3 9.3h5M3 14.7h5M16 9.3h5M16 14.7h5"/>',
  note: '<path d="M9 18V5l11-2v13"/><circle cx="6.5" cy="18" r="2.7" fill="currentColor"/><circle cx="17.5" cy="16" r="2.7" fill="currentColor"/>',
  kopf: '<path d="M4 15v-3a8 8 0 0 1 16 0v3"/><rect x="3" y="14" width="4.5" height="7" rx="2" fill="currentColor"/><rect x="16.5" y="14" width="4.5" height="7" rx="2" fill="currentColor"/>',
  wind: '<path d="M3 9h11a3 3 0 1 0-3-3M3 13.5h15.5a2.8 2.8 0 1 1-2.8 2.8M3 18h7.5"/>',
  regen: '<path d="M7 15a4.5 4.5 0 1 1 1-8.900A5.500 5.500 0 0 1 18.500 8 3.600 3.600 0 0 1 18 15z" fill="currentColor"/><path d="m8.500 18-1 3M12.500 18l-1 3M16.500 18l-1 3"/>',
  karte: '<path d="m3 6 6-2.500 6 2.500 6-2.500V18l-6 2.500L9 18l-6 2.500zM9 3.500V18M15 6v14.500"/>',
  zeitung: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 8.500h10M7 12.500h4M7 16h4M14.500 12.500h2.500V16h-2.500z"/>'
};
const APPS = {
  'Laden & Route': [['ABRP', 'abetterrouteplanner.com', 'weg', '#1769c2'], ['Chargeprice', 'chargeprice.app', 'preis', '#1d7f5f'], ['ChargeFinder', 'chargefinder.com', 'blitz', '#c96a00'], ['Google Maps', 'maps.google.com', 'karte', '#b23a3a']],
  'Streaming & TV': [['YouTube', 'www.youtube.com', 'play', '#c9302c'], ['ARD Mediathek', 'www.ardmediathek.de', 'tv', '#1c3f94'], ['Prime Video', 'www.primevideo.com', 'film', '#20639b'], ['ZDF', 'www.zdf.de']],
  'Musik & Hören': [['Spotify', 'open.spotify.com', 'note', '#1a7f45'], ['ARD Audiothek', 'www.ardaudiothek.de', 'kopf', '#3c3c9e'], ['radio.de', 'www.radio.de']],
  'Wetter & Nachrichten': [['Windy', 'www.windy.com', 'wind', '#8e2f3c'], ['Regenradar (DWD)', 'www.dwd.de', 'regen', '#2f6db5'], ['tagesschau', 'www.tagesschau.de', 'zeitung', '#1b3b7a']]
};
export function beispiel(ordner) {
  mkdirSync(join(ordner, 'icons'), { recursive: true }); let n = 0;
  return { rev: 1, theme: 'auto', redirect: 'auto', sections: Object.entries(APPS).map(([name, apps]) => ({ id: 'b' + ++n, name, apps: apps.map(([name, host, z, farbe]) => {
    let icon = null;
    if (z) {
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" color="${farbe}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${Z[z]}</svg>`;
      icon = createHash('sha256').update(svg).digest('hex').slice(0, 32) + '.svg'; writeFileSync(join(ordner, 'icons', icon), svg);
    }
    return { id: 'a' + ++n, name, url: `https://${host}/`, icon };
  }) })) };
}
if (process.argv[2] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const f = join(process.argv[2], 'config.json'); if (existsSync(f)) throw new Error('Datenordner ist nicht leer');
  writeFileSync(f, JSON.stringify(beispiel(process.argv[2]), null, 2));
}
