// Gemeinsame Helfer: startet Ladepause mit leerem Datenordner auf einem freien Port.
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const hier = dirname(fileURLToPath(import.meta.url));
const SERVER = process.env.LADEPAUSE_SERVER || join(hier, '..', 'server.js'); // andere Fassung zum Vergleichen
export const PASSWORT = 'nur-fuer-den-test-1234';
export const warte = ms => new Promise(r => setTimeout(r, ms));
const freierPort = () => new Promise(r => { const s = createServer().listen(0, () => { const { port } = s.address(); s.close(() => r(port)); }); });

export async function starte({ PUBLIC_URL = '', port, env = {} } = {}) {
  port ??= await freierPort();
  const data = mkdtempSync(join(tmpdir(), 'ladepause-test-')); let kind;
  const an = async () => {
    kind = spawn(process.execPath, ['--require', join(hier, 'uhr.cjs'), SERVER], { env: { PATH: process.env.PATH, PORT: port, DATA_DIR: data, APP_PASSWORD: PASSWORT, PUBLIC_URL, ...env }, stdio: ['ignore', 'pipe', 'inherit', 'ipc'] });
    await new Promise((ok, nein) => { kind.stdout.once('data', ok); kind.once('exit', c => nein(new Error('Server beendet: ' + c))); });
  };
  const aus = () => new Promise(r => { kind.once('exit', r); kind.kill(); });
  await an();
  return {
    port, data, url: `http://127.0.0.1:${port}`, aus, an,
    vorspulen: min => new Promise(r => { kind.once('message', r); kind.send(min); }),
    ende: async () => { await aus(); rmSync(data, { recursive: true, force: true }); }
  };
}
