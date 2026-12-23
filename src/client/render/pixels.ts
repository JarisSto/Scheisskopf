/** Zeichenhilfen für die großen Figuren */
import { C } from './palette.ts';

export type Ctx = CanvasRenderingContext2D;
export const clamp = (v: number) => Math.max(0, Math.min(1, v));
/** Fortschritt von 0 bis 1 zwischen zwei Zeitpunkten, weich an beiden Enden */
export const ease = (t: number, from: number, to: number) => { const k = clamp((t - from) / (to - from)); return k * k * (3 - 2 * k); };
export const mix = (a: number, b: number, k: number) => a + (b - a) * k;
/** Farbe in wenigen Stufen zu einer anderen überblenden, damit es nach Pixelgrafik aussieht */
export function tint(a: string, b: string, k: number): string {
  const q = Math.round(clamp(k) * 5) / 5, at = (s: string, i: number) => parseInt(s.slice(i, i + 2), 16);
  return '#' + [1, 3, 5].map(i => Math.round(mix(at(a, i), at(b, i), q)).toString(16).padStart(2, '0')).join('');
}

export function rect(q: Ctx, x: number, y: number, w: number, h: number, c: string): void {
  q.fillStyle = c; q.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

/** Stift, der nur innerhalb eines Rechtecks malt */
export function clipped(q: Ctx, x: number, y: number, w: number, h: number): Ctx {
  const pen: Pick<Ctx, 'fillStyle' | 'fillRect'> = {
    fillStyle: '',
    fillRect(a, b, c, d) {
      const x0 = Math.max(x, a), y0 = Math.max(y, b), x1 = Math.min(x + w, a + c), y1 = Math.min(y + h, b + d);
      if (x1 > x0 && y1 > y0) { q.fillStyle = pen.fillStyle; q.fillRect(x0, y0, x1 - x0, y1 - y0); }
    },
  };
  return pen as Ctx;
}

/** Rechteck mit abgerundeten Ecken */
export function blob(q: Ctx, x: number, y: number, w: number, h: number, c: string, r = 2): void {
  for (let j = 0; j < h; j++) {
    const edge = Math.min(j, h - 1 - j), inset = edge < r ? Math.round(r - Math.sqrt(r * r - (r - edge - 0.5) ** 2)) : 0;
    rect(q, x + inset, y + j, w - 2 * inset, 1, c);
  }
}

/** Ärmel von der Schulter zur Hand, mit dunklem Rand */
export function sleeve(q: Ctx, x0: number, y0: number, x1: number, y1: number, c: string): void {
  const n = Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1));
  for (const [w, col] of [[10, C.ink], [8, c]] as const) for (let i = 0; i <= n; i++) blob(q, mix(x0, x1, i / n) - w / 2, mix(y0, y1, i / n) - w / 2, w, w, col, 3);
}
