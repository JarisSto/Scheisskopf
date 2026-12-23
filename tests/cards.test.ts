import { expect, test } from 'bun:test';
import { drawCard, drawMini, type FaceStyle } from '../src/client/render/cardArt.ts';
import { LOOP } from '../src/client/render/symbols.ts';

/** Malt eine Karte in ein Feld aus Farben. Alles außerhalb der Karte fällt auf. */
function paint(w: number, h: number, draw: (q: CanvasRenderingContext2D) => void): string[] {
  const px: string[] = Array(w * h).fill('');
  const pen = {
    fillStyle: '',
    fillRect(x: number, y: number, rw: number, rh: number) {
      expect(pen.fillStyle).toMatch(/^#[0-9a-f]{6}$/);
      for (let b = y; b < y + rh; b++) for (let a = x; a < x + rw; a++) if (a >= 0 && b >= 0 && a < w && b < h) px[b * w + a] = pen.fillStyle;
    },
  };
  draw(pen as unknown as CanvasRenderingContext2D);
  return px;
}
const big = (r: number, s: number, style: FaceStyle, t: number | null) => paint(48, 64, q => drawCard(q, { id: 0, r, s }, style, t)).join();

test('Animationen der Sonderkarten bewegen sich und laufen nahtlos', () => {
  for (const r of [2, 3, 7, 8, 10, 15]) {
    // Am Rand dürfen durch Rundung einzelne Pixel kippen
    const start = big(r, 0, 'special', 0).split(','), end = big(r, 0, 'special', LOOP).split(',');
    expect(end.filter((c, i) => c !== start[i]).length).toBeLessThan(8);
    expect(new Set([0, 0.25, 0.45, 0.6].map(k => big(r, 0, 'special', k * LOOP))).size).toBeGreaterThan(1);
  }
});

test('Jede Karte sieht anders aus, groß und klein', () => {
  for (const style of ['special', 'plain', 'trump'] as const) {
    const cards = Array.from({ length: 52 }, (_, i) => [2 + (i % 13), Math.floor(i / 13)] as const);
    expect(new Set(cards.map(([r, s]) => big(r, s, style, null))).size).toBe(52);
    expect(new Set(cards.map(([r, s]) => paint(24, 32, q => drawMini(q, { id: 0, r, s }, style)).join())).size).toBe(52);
  }
});
