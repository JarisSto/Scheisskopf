import { art } from './art.ts';
import { C, shade } from './palette.ts';

interface Figure {
  bg: string; hair: string; hat?: string; stache?: string;
  big?: boolean; glasses?: boolean; lips?: boolean; bald?: boolean; beard?: boolean; bun?: boolean; sides?: boolean; bob?: boolean; mullet?: boolean;
}

/** Stammtisch-Figuren, Index = Seat.avatar */
const FIGURES: Figure[] = [
  { bg: C.green, hair: C.mauve, hat: C.brown, stache: C.mauve }, // Günter
  { bg: C.wine, hair: C.amber, big: true, glasses: true, lips: true }, // Uschi
  { bg: C.blue, hair: C.copper, bald: true, beard: true }, // Kalle
  { bg: C.pine, hair: C.red, bun: true, lips: true }, // Rosi
  { bg: C.copper, hair: C.sand, bald: true, sides: true, glasses: true }, // Horst
  { bg: C.plum, hair: C.cream, bob: true, lips: true }, // Elke
  { bg: C.leaf, hair: C.brown, mullet: true, stache: C.brown } // Manni
];

/** 24x24-Porträt. mood: -1 = sauer, 0 = neutral, 1 = froh */
export function portrait(q: CanvasRenderingContext2D, x: number, y: number, avatar: number, mood = 0, blink = false): void {
  const R = (a: number, b: number, w: number, h: number, c: string) => { q.fillStyle = c; q.fillRect(x + a, y + b, w, h); };
  const f = FIGURES[avatar];
  if (!f) { R(0, 0, 24, 24, C.amber); art(q, 'head', x + 4, y + 5, 1, C.brown, C.copper); return; }
  R(0, 0, 24, 24, f.bg); R(0, 0, 24, 9, shade(f.bg, 0.1)); R(0, 20, 24, 4, shade(f.bg, -0.2));
  if (f.big) R(2, 2, 20, 18, f.hair);
  if (f.bob) R(3, 3, 18, 17, f.hair);
  if (f.mullet) R(4, 3, 16, 20, f.hair);
  if (f.bun) { R(8, 0, 8, 5, f.hair); R(4, 4, 16, 8, f.hair); }
  R(3, 21, 18, 3, shade(f.bg, -0.45)); R(5, 20, 14, 1, shade(f.bg, -0.45)); R(9, 20, 6, 3, C.copper);
  R(4, 11, 2, 4, C.skin); R(18, 11, 2, 4, C.skin); R(6, 5, 12, 16, C.skin); R(16, 6, 2, 14, shade(C.skin, -0.16)); R(7, 6, 3, 2, shade(C.skin, 0.25));
  if (f.sides) { R(4, 7, 2, 5, f.hair); R(18, 7, 2, 5, f.hair); }
  if (!f.bald) { R(6, 4, 12, 4, f.hair); R(7, 4, 6, 1, shade(f.hair, 0.3)); }
  if (f.hat) { R(5, 2, 14, 4, f.hat); R(3, 6, 18, 2, C.ink); R(5, 5, 14, 1, C.amber); }
  if (f.beard) { R(6, 15, 12, 6, f.hair); }
  if (blink) { R(8, 12, 3, 1, C.ink); R(13, 12, 3, 1, C.ink); }
  else { R(8, 11, 3, 2, C.cream); R(13, 11, 3, 2, C.cream); R(9, 11, 1, 2, C.ink); R(14, 11, 1, 2, C.ink); }
  if (mood < 0) { R(8, 9, 3, 1, C.brown); R(13, 9, 3, 1, C.brown); R(10, 10, 1, 1, C.brown); R(13, 10, 1, 1, C.brown); }
  if (f.glasses) { R(7, 10, 5, 1, C.ink); R(12, 10, 5, 1, C.ink); R(7, 13, 5, 1, C.ink); R(12, 13, 5, 1, C.ink); R(7, 10, 1, 4, C.ink); R(16, 10, 1, 4, C.ink); }
  R(11, 13, 2, 3, C.copper);
  if (f.stache) R(8, 16, 8, 2, f.stache);
  const lip = f.lips ? C.red : C.wine;
  if (mood > 0) { R(9, 17, 6, 1, lip); R(10, 18, 4, 1, C.cream); R(8, 16, 1, 1, lip); R(15, 16, 1, 1, lip); }
  else if (mood < 0) { R(10, 17, 4, 1, lip); R(9, 18, 1, 1, lip); R(14, 18, 1, 1, lip); }
  else R(10, 18, 4, 1, lip);
}
