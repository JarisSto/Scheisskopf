import * as THREE from 'three';
import { type Card, JOKER } from '../../shared/cards.ts';
import { art, ART, type ArtName, SUITS } from './art.ts';
import { glyphs, textW } from './font.ts';
import { C, shade } from './palette.ts';

type Ctx = CanvasRenderingContext2D;
export interface Faces { big: THREE.Texture; mini: THREE.Texture }

const LABEL: Record<number, string> = { 11: 'B', 12: 'D', 13: 'K', 14: 'A', 15: 'J' };
const NAME: Record<number, string> = { 11: 'Bube', 12: 'Dame', 13: 'König', 14: 'Ass', 15: 'Joker' };
export const rankLabel = (r: number) => LABEL[r] ?? String(r);
export const rankName = (r: number) => NAME[r] ?? String(r);
export const rankPlural = (r: number) => ({ 2: 'Zweien', 11: 'Buben', 12: 'Damen', 13: 'Könige', 14: 'Asse' })[r] ?? `${r}er`;

export const SPECIALS: Record<number, { bg: string; fg: string; art: ArtName; tip: string }> = {
  2: { bg: C.teal, fg: C.ink, art: 'fresh', tip: '2: Der Nächste darf alles legen' },
  3: { bg: C.leaf, fg: C.ink, art: 'pass', tip: '3: Weiterleiten, es zählt die Karte darunter' },
  7: { bg: C.blue, fg: C.cream, art: 'down', tip: '7: Der Nächste muss 7 oder niedriger legen' },
  8: { bg: C.lilac, fg: C.ink, art: 'skip', tip: '8: Ein Spieler pro 8 setzt aus' },
  10: { bg: C.amber, fg: C.wine, art: 'flame', tip: '10: Stapel weg, du bist nochmal dran' },
  15: { bg: C.wine, fg: C.amber, art: 'head', tip: 'Joker: Der Nächste nimmt auf, nur eine 3 hilft' }
};

function tex(w: number, h: number, draw: (q: Ctx) => void): THREE.Texture {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c); t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false;
  return t;
}
function plate(q: Ctx, w: number, h: number, bg: string, r: number): void {
  q.fillStyle = C.ink; q.fillRect(r, 0, w - 2 * r, h); q.fillRect(0, r, w, h - 2 * r); q.fillRect(1, 1, w - 2, h - 2);
  q.fillStyle = bg; q.fillRect(r + 1, 1, w - 2 * r - 2, h - 2); q.fillRect(1, r + 1, w - 2, h - 2 * r - 2); q.fillRect(2, 2, w - 4, h - 4);
}

/** Muster im Hintergrund der Sonderkarten */
function pattern(q: Ctx, r: number, bg: string): void {
  q.fillStyle = shade(bg, 0.13);
  for (let y = 2; y < 62; y++) for (let x = 2; x < 46; x++) {
    const on = r === 10 || r === JOKER ? Math.floor((Math.atan2(y - 40.5, x - 28.5) / Math.PI + 1) * 8) % 2 === 0
      : r === 7 ? (y + 64 - Math.abs(x - 28)) % 14 < 6
      : r === 3 ? (x + 64 - Math.abs(y - 41)) % 14 < 6
      : (x + y) % 12 < 6;
    if (on) q.fillRect(x, y, 1, 1);
  }
}

/** Bube, Dame und König als Brustbild im farbigen Feld */
function court(q: Ctx, r: number): void {
  const R = (x: number, y: number, w: number, h: number, c: string) => { q.fillStyle = c; q.fillRect(x, y, w, h); };
  const back = r === 11 ? C.blue : r === 12 ? C.wine : C.plum, robe = r === 11 ? C.leaf : r === 12 ? C.green : C.red;
  R(16, 5, 28, 53, C.amber); R(17, 6, 26, 51, back);
  q.fillStyle = shade(back, 0.12);
  for (let y = 6; y < 57; y++) for (let x = 17; x < 43; x++) if ((x + y) % 6 === 0 || (x - y + 60) % 6 === 0) q.fillRect(x, y, 1, 1);
  if (r === 12) { R(21, 20, 18, 25, C.copper); R(22, 18, 16, 3, C.copper); R(21, 24, 2, 20, C.brown); }
  if (r === 11) R(22, 22, 16, 14, C.amber);
  // Schultern
  R(19, 46, 22, 11, robe); R(18, 49, 24, 8, robe); R(18, 53, 24, 4, shade(robe, -0.25));
  R(27, 41, 6, 6, shade(C.skin, -0.2));
  // Gesicht
  R(24, 24, 12, 17, C.skin); R(25, 41, 10, 1, C.skin); R(34, 25, 2, 15, shade(C.skin, -0.18));
  R(26, 30, 2, 2, C.ink); R(32, 30, 2, 2, C.ink); R(29, 32, 2, 3, shade(C.skin, -0.3));
  if (r === 11) {
    R(24, 24, 12, 2, C.amber); R(22, 17, 16, 6, C.red); R(20, 21, 20, 3, shade(C.red, -0.3));
    R(36, 10, 3, 9, C.cream); R(38, 8, 2, 7, C.cream); R(35, 16, 2, 4, C.sand);
    R(27, 37, 6, 1, C.wine); R(26, 36, 1, 1, C.wine);
    R(26, 46, 8, 3, C.cream); R(29, 49, 2, 8, C.amber);
  } else if (r === 12) {
    R(24, 24, 12, 2, C.copper); R(24, 26, 3, 2, C.copper);
    art(q, 'crown', 24, 10, 1, C.amber, C.red);
    R(28, 37, 4, 2, C.red); R(25, 34, 2, 1, C.red); R(33, 34, 2, 1, C.red);
    R(26, 46, 8, 2, C.cream); R(29, 48, 2, 2, C.amber);
    art(q, 'rose', 32, 46, 1, C.red, C.skin);
  } else {
    art(q, 'crown', 19, 9, 2, C.amber, C.red);
    R(23, 34, 14, 7, C.sand); R(24, 41, 12, 3, C.sand); R(26, 44, 8, 2, C.sand); R(27, 36, 6, 1, C.wine);
    R(25, 28, 4, 1, C.sand); R(31, 28, 4, 1, C.sand);
    R(18, 47, 6, 10, C.cream); R(36, 47, 6, 10, C.cream);
    for (const [x, y] of [[20, 49], [22, 53], [38, 49], [40, 53]] as const) R(x, y, 1, 2, C.ink);
  }
}

/** special: Sonderkarten von Scheißkopf in Farbe. plain: alle Karten normal. trump: normal auf goldenem Grund */
export type FaceStyle = 'special' | 'plain' | 'trump';

const cache: Record<string, Faces> = {};
export function face(c: Card, style: FaceStyle = 'special'): Faces {
  const key = c.r + '_' + c.s + style; if (cache[key]) return cache[key];
  const sp = style === 'special' ? SPECIALS[c.r] : undefined, bg = sp ? sp.bg : style === 'trump' ? '#f3cf7c' : C.cream, joker = c.r === JOKER;
  const suitCol = c.s < 2 ? C.red : C.ink, fg = sp ? sp.fg : suitCol;
  const big = tex(48, 64, q => {
    plate(q, 48, 64, bg, 2);
    if (sp) pattern(q, c.r, bg);
    // Lichtkante oben, Schattenkante unten
    q.fillStyle = shade(bg, 0.35); q.fillRect(3, 1, 42, 1); q.fillRect(1, 3, 1, 57);
    q.fillStyle = shade(bg, -0.2); q.fillRect(3, 61, 42, 2); q.fillRect(46, 3, 1, 58);
    glyphs(q, rankLabel(c.r), 4, 5, 2, fg);
    if (!joker) art(q, SUITS[c.s]!, 4, 22, 1, fg);
    const center = (n: ArtName, k: number, col: string, alt?: string) => { const a = ART[n]; art(q, n, Math.round(28 - a[0]!.length * k / 2), Math.round(41 - a.length * k / 2), k, col, alt); };
    if (sp) center(sp.art, 2, joker ? C.copper : fg, joker ? C.amber : c.r === 10 || c.r === 8 ? C.cream : bg);
    else if (c.r >= 11 && c.r <= 13) court(q, c.r);
    else {
      const k = c.r === 14 ? 4 : 3, name = SUITS[c.s]!, x = Math.round(28 - 3.5 * k), y = Math.round(41 - 3.5 * k);
      art(q, name, x + 1, y + 2, k, style === 'trump' ? C.amber : C.sand);
      art(q, name, x, y, k, fg);
      // Glanzpunkt auf dem Symbol
      const gx = x + (ART[name][2]!.indexOf('X') + 1) * k, gy = y + 2 * k;
      q.fillStyle = shade(fg, 0.4); q.fillRect(gx, gy, k, 1); q.fillRect(gx, gy, 1, k);
    }
  });
  const mini = tex(24, 32, q => {
    plate(q, 24, 32, bg, 1);
    const w = textW(rankLabel(c.r), 2); glyphs(q, rankLabel(c.r), Math.round(12 - w / 2), 4, 2, fg);
    if (joker) { q.fillStyle = C.amber; q.fillRect(5, 23, 14, 3); } else art(q, SUITS[c.s]!, 9, 21, 1, fg);
  });
  return cache[key] = { big, mini };
}

export const BACK: Faces = {
  big: tex(48, 64, q => {
    plate(q, 48, 64, C.brown, 2); q.fillStyle = C.amber; q.fillRect(4, 4, 40, 56); q.fillStyle = C.brown; q.fillRect(5, 5, 38, 54);
    q.fillStyle = C.copper;
    for (let y = 6; y < 58; y++) for (let x = 6; x < 42; x++) if ((x + y) % 8 === 0 || (x - y + 64) % 8 === 0) q.fillRect(x, y, 1, 1);
    q.fillStyle = C.brown; q.fillRect(13, 22, 22, 20); art(q, 'head', 16, 25, 1, C.amber, C.cream);
  }),
  mini: tex(24, 32, q => {
    plate(q, 24, 32, C.brown, 1); q.fillStyle = C.copper;
    for (let y = 3; y < 29; y++) for (let x = 3; x < 21; x++) if ((x + y) % 6 === 0 || (x - y + 60) % 6 === 0) q.fillRect(x, y, 1, 1);
  })
};
