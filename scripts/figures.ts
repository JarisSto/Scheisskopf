/**
 * Bildübersicht eines Emotes zum Prüfen: alle sieben Figuren untereinander, acht Zeitpunkte nebeneinander.
 *   bun scripts/figures.ts <emote> <ziel.png> [sekunden]
 */
import { deflateSync } from 'node:zlib';
import { drawFigure, FIGURE } from '../src/client/render/figure.ts';
import { POSES } from '../src/client/render/poses.ts';
import type { Emote } from '../src/client/table/reactions.ts';

const [emote, target, length = '2.6'] = process.argv.slice(2);
if (!emote || !target || !(emote in POSES)) throw new Error(`Aufruf: bun scripts/figures.ts <${Object.keys(POSES).join('|')}> <ziel.png> [sekunden]`);

const K = 2, COLS = 8, ROWS = 7, cw = FIGURE.w + 4, ch = FIGURE.h + 4, W = cw * COLS * K, H = ch * ROWS * K;
const raw = Buffer.alloc(H * (W * 3 + 1), 60);
for (let y = 0; y < H; y++) raw[y * (W * 3 + 1)] = 0; // Filterbyte je Zeile

for (let avatar = 0; avatar < ROWS; avatar++) for (let col = 0; col < COLS; col++) {
  const pen = {
    fillStyle: '', clearRect() {},
    fillRect(x: number, y: number, w: number, h: number) {
      const rgb = Buffer.from(this.fillStyle.slice(1), 'hex');
      if (rgb.length !== 3) throw new Error(`Farbe ${this.fillStyle} geht hier nicht, nur #rrggbb`);
      const x0 = Math.max(0, x), x1 = Math.min(FIGURE.w, x + w), y0 = Math.max(0, y), y1 = Math.min(FIGURE.h, y + h);
      for (let b = (avatar * ch + y0) * K; b < (avatar * ch + y1) * K; b++) for (let a = (col * cw + x0) * K; a < (col * cw + x1) * K; a++) rgb.copy(raw, b * (W * 3 + 1) + 1 + a * 3);
    },
  };
  drawFigure(pen as unknown as CanvasRenderingContext2D, avatar, emote as Emote, ((col + 0.5) / COLS) * Number(length));
}

function chunk(type: string, data: Uint8Array): Buffer {
  const body = Buffer.concat([Buffer.from(type), data]), out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0); body.copy(out, 4); out.writeUInt32BE(Bun.hash.crc32(body), body.length + 4);
  return out;
}
const head = Buffer.alloc(13);
head.writeUInt32BE(W, 0); head.writeUInt32BE(H, 4); head[8] = 8; head[9] = 2;
await Bun.write(target, Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', head), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
