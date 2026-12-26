import test from 'node:test';
import assert from 'node:assert/strict';
import { CATALOG, STARTER } from '../public/catalog.js';

const entries = Object.values(CATALOG).flat();

test('Katalog hat HTTPS-Adressen und einheitliche Tesla-Angaben', () => {
  const seen = new Map();
  for (const [name, address, status, hint] of entries) {
    assert.equal(new URL(address).protocol, 'https:', name);
    assert.ok([undefined, 'laeuft', 'teilweise', 'nicht'].includes(status), name);
    if (hint !== undefined) assert.ok(status && typeof hint === 'string' && hint.trim(), name);
    if (seen.has(name)) assert.deepEqual([status, hint], seen.get(name), name);
    seen.set(name, [status, hint]);
  }
});

test('Alle Apps im Startpaket stehen im Katalog und keine ist als ungeeignet bekannt', () => {
  for (const name of STARTER) {
    const entry = entries.find(([n]) => n === name);
    assert.ok(entry, name);
    assert.notEqual(entry[2], 'nicht', name);
  }
});
