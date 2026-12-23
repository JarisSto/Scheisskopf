/** Erzeugt Favicon und App-Icons aus dem Pixelbild "head" (render/art.ts) nach src/client/static: bun run icons */
import { deflateSync } from 'node:zlib';
import { ART } from '../src/client/render/art.ts';
import { C } from '../src/client/render/palette.ts';

const DIR = 'src/client/static', COLORS: Record<string, string> = { X: C.copper, o: C.amber, w: C.cream, k: C.ink };
const rows: string[] = ART.head, bodyW = 15, bodyH = rows.length;

/** Farbe je Bildpunkt, null = durchsichtig. k = Kantenlänge eines Spielpixels */
function draw(size: number, k: number, back: string | null): (string | null)[] {
  const left = Math.floor((size - bodyW * k) / 2), top = Math.floor((size - bodyH * k) / 2);
  return Array.from({ length: size * size }, (_, i) => COLORS[rows[Math.floor((Math.floor(i / size) - top) / k)]?.[Math.floor((i % size - left) / k)] ?? ''] ?? back);
}

function chunk(type: string, data: Uint8Array): Buffer {
  const body = Buffer.concat([Buffer.from(type), data]), out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0); body.copy(out, 4); out.writeUInt32BE(Bun.hash.crc32(body), body.length + 4);
  return out;
}

function png(size: number, k: number, back: string | null): Buffer {
  const px = draw(size, k, back), raw = Buffer.alloc(size * (size * 4 + 1)), head = Buffer.alloc(13);
  px.forEach((col, i) => { if (col) raw.writeUInt32BE(parseInt(col.slice(1) + 'ff', 16), i * 4 + Math.floor(i / size) + 1); });
  head.writeUInt32BE(size, 0); head.writeUInt32BE(size, 4); head[8] = 8; head[9] = 6;
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', head), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

function ico(images: [number, Buffer][]): Buffer {
  const head = Buffer.alloc(6 + 16 * images.length);
  head.writeUInt16LE(1, 2); head.writeUInt16LE(images.length, 4);
  let at = head.length;
  images.forEach(([size, data], i) => {
    const e = 6 + 16 * i;
    head[e] = size; head[e + 1] = size; head.writeUInt16LE(1, e + 4); head.writeUInt16LE(32, e + 6);
    head.writeUInt32LE(data.length, e + 8); head.writeUInt32LE(at, e + 12);
    at += data.length;
  });
  return Buffer.concat([head, ...images.map(([, data]) => data)]);
}

const rects = draw(16, 1, null).map((col, i) => col && `<path fill="${col}" d="M${i % 16} ${Math.floor(i / 16)}h1v1h-1z"/>`).filter(Boolean).join('');
await Bun.write(`${DIR}/favicon.svg`, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" shape-rendering="crispEdges">${rects}</svg>\n`);
await Bun.write(`${DIR}/favicon.ico`, ico([16, 32, 48].map(s => [s, png(s, s / 16, null)])));
await Bun.write(`${DIR}/apple-touch-icon.png`, png(180, 10, C.plum));
await Bun.write(`${DIR}/icon-192.png`, png(192, 11, C.plum));
await Bun.write(`${DIR}/icon-512.png`, png(512, 30, C.plum));
// Android schneidet bis auf einen Kreis mit 80 % Durchmesser zu
await Bun.write(`${DIR}/icon-maskable-512.png`, png(512, 19, C.plum));
// Statusleiste von Android bei Mitteilungen: Nur die Deckkraft zählt
await Bun.write(`${DIR}/badge.png`, png(96, 6, null));
