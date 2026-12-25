// Die GitHub-Seite: alle Bilder und Verweise der README zeigen auf vorhandene Dateien, die Lizenz liegt bei.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
const lies = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8'), readme = lies('README.md');

test('README: Bilder und Verweise auf Dateien sind vorhanden', () => {
  const ziele = [...readme.matchAll(/(?:src|srcset)="([^"]+)"|\]\(([^)]+)\)/g)].map(m => m[1] || m[2]).filter(z => !/^(https?:|#)/.test(z));
  assert.ok(ziele.filter(z => z.startsWith('docs/bilder/')).length >= 7, 'Bildschirmfotos fehlen in der README');
  for (const z of ziele) assert.ok(existsSync(new URL('../' + z, import.meta.url)), z + ' fehlt');
});
test('Lizenz und Hinweis zu Tesla', () => {
  assert.match(lies('LICENSE'), /^MIT License\n\nCopyright \(c\) \d{4} Beseco\n/);
  assert.match(readme, /ohne Verbindung zu Tesla, Inc\./);
});
