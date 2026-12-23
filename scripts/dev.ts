/**
 * bun run dev: startet Frontend und Go-Backend zusammen.
 * Der Browser spricht nur mit einem Port. /ws wird hier zum Backend durchgereicht, im Betrieb macht das nginx.
 */
import { watch } from 'node:fs';
import { networkInterfaces } from 'node:os';
import type { ServerWebSocket, Subprocess } from 'bun';
import datenschutz from '../src/client/datenschutz/index.html';
import impressum from '../src/client/impressum/index.html';
import index from '../src/client/index.html';
import regeln from '../src/client/regeln/index.html';

// Auf allen Netzwerkkarten lauschen, damit auch Handy und andere Rechner im WLAN mitspielen können
const HOST = '0.0.0.0';
const SERVER = `${import.meta.dir}/../server`, BIN = `bin/dev${process.platform === 'win32' ? '.exe' : ''}`;

// Freien Port für das Backend suchen, damit nichts mit anderen Programmen kollidiert
const probe = Bun.listen({ hostname: HOST, port: 0, socket: { data() {} } });
const backendPort = probe.port;
probe.stop(true);

if (!Bun.which('go')) { console.error('Go fehlt. Installieren: https://go.dev/dl/'); process.exit(1); }

let backend: Subprocess<'pipe', 'inherit', 'inherit'> | null = null;
async function startBackend(): Promise<void> {
  // Erst anhalten: Windows sperrt laufende Programme gegen Überschreiben
  if (backend) { backend.kill(); await backend.exited; backend = null; }
  const build = Bun.spawn(['go', 'build', '-o', BIN, '.'], { cwd: SERVER, stdout: 'inherit', stderr: 'inherit' });
  if (await build.exited) { console.error('Backend baut nicht, warte auf Änderungen'); return; }
  backend = Bun.spawn([`${SERVER}/${BIN}`], {
    cwd: SERVER, stdin: 'pipe', stdout: 'inherit', stderr: 'inherit',
    env: { ...process.env, HOST, PORT: String(backendPort), STATIC_DIR: '', EXIT_WITH_PARENT: '1' },
  });
}

let queue = startBackend(), timer: ReturnType<typeof setTimeout> | undefined;
watch(SERVER, { recursive: true }, (_, file) => {
  if (!file?.endsWith('.go') || file.endsWith('_test.go')) return;
  clearTimeout(timer);
  timer = setTimeout(() => { queue = queue.then(startBackend); }, 200);
});
process.on('exit', () => backend?.kill());
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.on(signal, () => process.exit());

interface Bridge { up: WebSocket | null; early: (string | Buffer)[] }
type Down = ServerWebSocket<Bridge>;

const web = Bun.serve({
  hostname: HOST,
  port: Number(process.env.PORT ?? 3000),
  routes: { '/': index, '/regeln/': regeln, '/impressum/': impressum, '/datenschutz/': datenschutz },
  development: true,
  async fetch(req, server) {
    const { pathname } = new URL(req.url);
    if (pathname === '/ws' && server.upgrade(req, { data: { up: null, early: [] } })) return;
    // robots.txt, sitemap.xml und Bilder liegen im Betrieb direkt in dist/
    const file = Bun.file(`${import.meta.dir}/../src/client/static/${pathname.split('/').pop()}`);
    if (await file.exists()) return new Response(file);
    return new Response('Nicht gefunden', { status: 404 });
  },
  websocket: {
    data: {} as Bridge,
    open(ws: Down) {
      const up = ws.data.up = new WebSocket(`ws://127.0.0.1:${backendPort}/ws`);
      up.onopen = () => { for (const m of ws.data.early) up.send(m); ws.data.early = []; };
      up.onmessage = e => { ws.send(e.data as string); };
      up.onclose = () => ws.close();
    },
    message(ws: Down, m) { if (ws.data.up?.readyState === WebSocket.OPEN) ws.data.up.send(m); else ws.data.early.push(m); },
    close(ws: Down) { ws.data.up?.close(); },
  },
});
await queue;
console.log(`Scheißkopf läuft auf http://localhost:${web.port} (Backend auf Port ${backendPort})`);
for (const [name, list] of Object.entries(networkInterfaces())) for (const n of list ?? []) {
  if (n.family === 'IPv4' && !n.internal && !n.address.startsWith('169.254.')) console.log(`  Im Netzwerk: http://${n.address}:${web.port} (${name})`);
}
