/** PNG schreiben, ohne Browser. Für figures.ts, cards.ts und banner.ts. */
import { deflateSync } from 'node:zlib';

function chunk(type: string, data: Uint8Array): Buffer {
  const body = Buffer.concat([Buffer.from(type), data]), out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0); body.copy(out, 4); out.writeUInt32BE(Bun.hash.crc32(body), body.length + 4);
  return out;
}

/** RGBA-Bildpunkte als PNG */
export function encode(w: number, h: number, rgba: Buffer): Buffer {
  const head = Buffer.alloc(13), raw = Buffer.alloc(h * (w * 4 + 1));
  for (let y = 0; y < h; y++) rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 6;
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', head), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

/** Raster aus cols x rows Bildern der Größe w x h, k-fach vergrößert */
export function sheet(cols: number, rows: number, w: number, h: number, k: number) {
  const W = (w + 4) * cols * k, H = (h + 4) * rows * k, line = W * 3 + 1, raw = Buffer.alloc(H * line, 60);
  for (let y = 0; y < H; y++) raw[y * line] = 0; // Filterbyte je Zeile
  return {
    /** Ersatz für den Canvas: Kann nur fillRect mit Farben als #rrggbb */
    pen(col: number, row: number): CanvasRenderingContext2D {
      const pen = {
        fillStyle: '', clearRect() {},
        fillRect(x: number, y: number, rw: number, rh: number) {
          const rgb = Buffer.from(pen.fillStyle.slice(1), 'hex');
          if (rgb.length !== 3) throw new Error(`Farbe ${pen.fillStyle} geht hier nicht, nur #rrggbb`);
          const x0 = Math.max(0, x), x1 = Math.min(w, x + rw), y0 = Math.max(0, y), y1 = Math.min(h, y + rh);
          for (let b = (row * (h + 4) + y0) * k; b < (row * (h + 4) + y1) * k; b++) for (let a = (col * (w + 4) + x0) * k; a < (col * (w + 4) + x1) * k; a++) rgb.copy(raw, b * line + 1 + a * 3);
        },
      };
      return pen as unknown as CanvasRenderingContext2D;
    },
    async save(target: string): Promise<void> {
      const head = Buffer.alloc(13);
      head.writeUInt32BE(W, 0); head.writeUInt32BE(H, 4); head[8] = 8; head[9] = 2;
      await Bun.write(target, Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', head), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
    },
  };
}
