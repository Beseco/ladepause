// Entscheidet, was der Knopf „Vollbild“ auf diesem Gerät tut. Ohne Zugriff auf die Seite, damit es sich ohne Browser prüfen lässt (test/vollbild.test.mjs).
// ua: Browserkennung · touch: Touchscreen · redirect: Einstellung auto/always/never · aktiv: Vollbild über den Knopf ist an
// browserVoll: der Browser selbst ist im Vollbild (F11) · ohneLeiste: vom Home-Bildschirm geöffnet · kannVoll: der Browser bietet Webseiten Vollbild an
export function weg({ ua, touch, redirect, aktiv, browserVoll, ohneLeiste, kannVoll }) {
  if (aktiv) return 'beenden';
  if (!kannVoll && ohneLeiste) return 'schon';
  if (!kannVoll && /iPhone|iPod/.test(ua)) return 'iphone'; // auch bei „Immer“: Der Umweg bringt dort nichts
  if (redirect === 'always') return 'umweg';
  if (redirect !== 'never') {
    if (/Tesla|QtCarBrowser/i.test(ua)) return 'umweg';
    // Ein Linux-Browser mit Touchscreen kann ein Tesla sein, der sich nicht zu erkennen gibt: nicht raten, sondern fragen
    if (/X11; GNU\/Linux/.test(ua) || (touch && /Linux/.test(ua) && !/Android/.test(ua))) return 'auswahl';
  }
  if (browserVoll && taste({ ua, touch })) return 'schon';
  return kannVoll ? 'vollbild' : 'hinweis';
}
// Tastenkürzel für das Vollbild des Browsers, das anders als der Knopf auch in geöffneten Apps bleibt; leer, wenn es keins gibt (Handy, Tablet)
export function taste({ ua, touch }) {
  if (/Macintosh/.test(ua)) return touch ? '' : 'Ctrl + Cmd + F'; // iPads geben sich als Mac mit Touchscreen aus
  return /Windows NT|X11/.test(ua) ? 'F11' : '';
}
export const umweg = origin => 'https://www.youtube.com/redirect?q=' + encodeURIComponent(origin + '/');
