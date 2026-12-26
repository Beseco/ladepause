// Welchen Weg nimmt der Knopf „Vollbild“ auf welchem Gerät? Aufruf: node --test test/vollbild.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { weg, taste, umweg } from '../public/vollbild.js';

const CHROME = 'AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';
const pc = { ua: `Mozilla/5.0 (Windows NT 10.0; Win64; x64) ${CHROME}`, touch: false, redirect: 'auto', aktiv: false, browserVoll: false, ohneLeiste: false, kannVoll: true };
const G = {
  pc, pcTouch: { ...pc, touch: true },
  linux: { ...pc, ua: `Mozilla/5.0 (X11; Linux x86_64) ${CHROME}` },
  mac: { ...pc, ua: `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) ${CHROME}` },
  android: { ...pc, ua: `Mozilla/5.0 (Linux; Android 10; K) ${CHROME}`, touch: true },
  iphone: { ...pc, ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1', touch: true, kannVoll: false },
  ipad: { ...pc, ua: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15', touch: true },
  tesla: { ...pc, ua: `Mozilla/5.0 (X11; GNU/Linux) ${CHROME} Tesla/2026.1.1`, touch: true },
  teslaAlt: { ...pc, ua: 'Mozilla/5.0 (X11; Linux) AppleWebKit/534.34 (KHTML, like Gecko) QtCarBrowser Safari/534.34' },
  autoOhneNamen: { ...pc, ua: `Mozilla/5.0 (X11; Linux x86_64) ${CHROME}`, touch: true },
  autoOhneNamen2: { ...pc, ua: `Mozilla/5.0 (X11; GNU/Linux) ${CHROME}` }
};
const pruefe = (geraet, soll, extra = {}) => assert.equal(weg({ ...G[geraet], ...extra }), soll, `${geraet} ${JSON.stringify(extra)}`);

test('Jedes Gerät bekommt mit der Standardeinstellung den passenden Weg', () => {
  for (const g of ['pc', 'pcTouch', 'linux', 'mac', 'android', 'ipad']) pruefe(g, 'vollbild');
  for (const g of ['tesla', 'teslaAlt']) pruefe(g, 'umweg');
  for (const g of ['autoOhneNamen', 'autoOhneNamen2']) pruefe(g, 'auswahl');
  pruefe('iphone', 'iphone'); pruefe('pc', 'hinweis', { kannVoll: false });
});
test('Einstellung „Immer“ und „Nie“ gilt, außer wo der Umweg nichts bringt', () => {
  for (const g of Object.keys(G)) { if (g !== 'iphone') { pruefe(g, 'umweg', { redirect: 'always' }); pruefe(g, 'vollbild', { redirect: 'never' }); } }
  for (const redirect of ['always', 'never']) pruefe('iphone', 'iphone', { redirect });
});
test('Laufendes Vollbild wird immer beendet, auch bei „Immer“', () => {
  for (const g of Object.keys(G)) for (const redirect of ['auto', 'always', 'never']) pruefe(g, 'beenden', { aktiv: true, redirect });
});
test('Schon ohne Browserleiste', () => {
  pruefe('iphone', 'schon', { ohneLeiste: true }); pruefe('pc', 'schon', { browserVoll: true });
  pruefe('android', 'vollbild', { ohneLeiste: true }); // blendet dort noch die Statusleiste aus
  pruefe('tesla', 'umweg', { browserVoll: true });
});
test('Tastenkürzel nur dort, wo es eine Tastatur gibt', () => {
  for (const [g, soll] of Object.entries({ pc: 'F11', pcTouch: 'F11', linux: 'F11', mac: 'Ctrl + Cmd + F', ipad: '', iphone: '', android: '' })) assert.equal(taste(G[g]), soll, g);
});
test('Der Umweg führt zurück zur eigenen Adresse, auch im Heimnetz mit Port', () => {
  for (const o of ['https://pause.example.de', 'http://192.168.20.21:18091']) { const u = new URL(umweg(o)); assert.equal(u.origin + u.pathname, 'https://www.youtube.com/redirect'); assert.equal(u.searchParams.get('q'), o + '/'); }
});
