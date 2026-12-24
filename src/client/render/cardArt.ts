/** Kartenbilder, reine Zeichnung ohne Three.js. Texturen daraus macht cardFaces.ts. */
import { type Card, JOKER } from '../../shared/cards.ts';
import { art } from './art.ts';
import { C, shade } from './palette.ts';
import { blob, clipped, type Ctx, rect } from './pixels.ts';
import { drawSpecial, drawSuitSolid } from './symbols.ts';

const LABEL: Record<number, string> = { 11: 'B', 12: 'D', 13: 'K', 14: 'A', 15: 'J' };
export const rankLabel = (r: number) => LABEL[r] ?? String(r);

/** special: Sonderkarten von Scheißkopf in Farbe. plain: alle Karten normal. trump: normal auf goldenem Grund */
export type FaceStyle = 'special' | 'plain' | 'trump';

/** Grund und Schrift der Sonderkarten */
const COLORS: Record<number, { bg: string; fg: string }> = {
  2: { bg: C.teal, fg: C.ink }, 3: { bg: C.leaf, fg: C.ink }, 7: { bg: C.blue, fg: C.cream },
  8: { bg: C.lilac, fg: C.ink }, 10: { bg: C.amber, fg: C.wine }, [JOKER]: { bg: C.wine, fg: C.amber },
};

/** Schrift der Kartenwerte, 12 Zeilen hoch */
const DIGITS: Record<string, string> = {
  0: '..XXXX../.XXXXXX./XXX..XXX/XX....XX/XX....XX/XX....XX/XX....XX/XX....XX/XX....XX/XXX..XXX/.XXXXXX./..XXXX..',
  1: '..XX./.XXX./XXXX./XXXX./..XX./..XX./..XX./..XX./..XX./..XX./XXXXX/XXXXX',
  2: '..XXXX../.XXXXXX./XXX..XXX/XX....XX/......XX/.....XXX/....XXX./...XXX../..XXX.../.XXX..XX/XXXXXXXX/XXXXXXXX',
  3: 'XXXXXXXX/XXXXXXXX/XX...XXX/....XXX./...XXX../..XXXXX./.....XXX/......XX/XX....XX/XXX..XXX/.XXXXXX./..XXXX..',
  4: '.....XX./....XXX./...XXXX./..XXXXX./.XXX.XX./XXX..XX./XX...XX./XXXXXXXX/XXXXXXXX/.....XX./....XXXX/....XXXX',
  5: 'XXXXXXXX/XXXXXXXX/XX....../XX....../XXXXXX../XXXXXXX./.....XXX/......XX/XX....XX/XXX..XXX/.XXXXXX./..XXXX..',
  6: '...XXXX./..XXXXXX/.XXX..XX/XXX...../XX.XXX../XXXXXXX./XXX..XXX/XX....XX/XX....XX/XXX..XXX/.XXXXXX./..XXXX..',
  7: 'XXXXXXXX/XXXXXXXX/XX....XX/.....XXX/.....XX./....XXX./....XX../...XXX../...XX.../..XXX.../..XXX.../..XXX...',
  8: '..XXXX../.XXXXXX./XXX..XXX/XX....XX/XXX..XXX/.XXXXXX./.XXXXXX./XXX..XXX/XX....XX/XXX..XXX/.XXXXXX./..XXXX..',
  9: '..XXXX../.XXXXXX./XXX..XXX/XX....XX/XX....XX/XXX..XXX/.XXXXXXX/..XXX.XX/.....XXX/XX..XXX./XXXXXX../.XXXX...',
  A: '....X..../...XXX.../...XXX.../..XXXXX../..XX.XX../..XX.XX../.XXX.XXX./.XXXXXXX./.XXXXXXX./.XX...XX./XXXX.XXXX/XXXX.XXXX',
  B: 'XXXXXXX./XXXXXXXX/.XX..XXX/.XX...XX/.XX..XXX/.XXXXXX./.XXXXXX./.XX..XXX/.XX...XX/.XX..XXX/XXXXXXXX/XXXXXXX.',
  D: 'XXXXXX../XXXXXXX./.XX..XXX/.XX...XX/.XX...XX/.XX...XX/.XX...XX/.XX...XX/.XX...XX/.XX..XXX/XXXXXXX./XXXXXX..',
  J: '..XXXXXX/..XXXXXX/....XX../....XX../....XX../....XX../....XX../XX..XX../XX..XX../XXXXXX../.XXXX.../..XX....',
  K: 'XXXX.XXXX/XXXX.XXXX/.XX..XXX./.XX.XXX../.XXXXX.../.XXXX..../.XXXX..../.XXXXX.../.XX.XXX../.XX..XXX./XXXX.XXXX/XXXX.XXXX',
};
/** Kleine Farbsymbole neben dem Wert, 9x9 */
const PIPS = [
  '.XXX.XXX./XXXXXXXXX/XXXXXXXXX/XXXXXXXXX/XXXXXXXXX/.XXXXXXX./..XXXXX../...XXX.../....X....',
  '....X..../...XXX.../..XXXXX../.XXXXXXX./XXXXXXXXX/.XXXXXXX./..XXXXX../...XXX.../....X....',
  '....X..../...XXX.../..XXXXX../.XXXXXXX./XXXXXXXXX/XXXXXXXXX/XXX.X.XXX/....X..../..XXXXX..',
  '...XXX.../..XXXXX../..XXXXX../XXX.X.XXX/XXXXXXXXX/XXXXXXXXX/.XX.X.XX./....X..../...XXX...',
];

/** Pixelbild mit Lichtkante oben links und optional Schatten auf dem Grund */
function stamp(q: Ctx, map: string, x: number, y: number, col: string, shadow: string | null): number {
  const rows = map.split('/'), on = (i: number, j: number) => rows[j]?.[i] === 'X';
  if (shadow) rows.forEach((row, j) => [...row].forEach((c, i) => { if (c === 'X') rect(q, x + i + 1, y + j + 1, 1, 1, shadow); }));
  rows.forEach((row, j) => [...row].forEach((c, i) => { if (c === 'X') rect(q, x + i, y + j, 1, 1, !on(i, j - 1) ? shade(col, 0.25) : j > rows.length * 0.6 ? shade(col, -0.14) : col); }));
  return rows[0]!.length;
}

function rank(q: Ctx, r: number, x: number, y: number, col: string, shadow: string | null): void {
  for (const ch of rankLabel(r)) x += stamp(q, DIGITS[ch]!, x, y, col, shadow) + 1;
}
const rankWidth = (r: number) => [...rankLabel(r)].reduce((w, ch) => w + DIGITS[ch]!.indexOf('/') + 1, -1);

export function plate(q: Ctx, w: number, h: number, bg: string, r: number): void {
  q.fillStyle = C.ink; q.fillRect(r, 0, w - 2 * r, h); q.fillRect(0, r, w, h - 2 * r); q.fillRect(1, 1, w - 2, h - 2);
  q.fillStyle = bg; q.fillRect(r + 1, 1, w - 2 * r - 2, h - 2); q.fillRect(1, r + 1, w - 2, h - 2 * r - 2); q.fillRect(2, 2, w - 4, h - 4);
}

/** Muster im Hintergrund der Sonderkarten, zur Mitte hin heller */
function pattern(q: Ctx, r: number, bg: string): void {
  for (let y = 2; y < 62; y++) for (let x = 2; x < 46; x++) {
    const on = r === 10 || r === JOKER ? Math.floor((Math.atan2(y - 40.5, x - 28.5) / Math.PI + 1) * 8) % 2 === 0
      : r === 7 ? (y + 64 - Math.abs(x - 28)) % 14 < 6
      : r === 3 ? (x + 64 - Math.abs(y - 41)) % 14 < 6
      : r === 2 ? Math.floor(Math.hypot(x - 28.5, y - 40.5) / 5) % 2 === 0
      : (x + y) % 12 < 6;
    const d = Math.hypot(x - 28.5, y - 40.5) + ((x + y) % 2) * 3, glow = d < 15 ? 0.16 : d < 23 ? 0.07 : 0;
    if (on || glow) rect(q, x, y, 1, 1, shade(bg, glow + (on ? 0.12 : 0)));
  }
}

/** Papier: unten eine Spur dunkler, im Übergang gerastert */
function paper(q: Ctx, bg: string): void {
  for (let y = 40; y < 61; y++) for (let x = 2; x < 46; x++) if (y > 54 || (y > 47 ? (x + y) % 2 === 0 : x % 4 === (y % 2) * 2 && y % 2 === 0)) rect(q, x, y, 1, 1, shade(bg, -0.05));
}

/** Farben der Bildkarten je Farbe: Gewand, Zweitfarbe, Hintergrund */
const COURT = [
  { robe: C.red, trim: C.amber, back: '#31406b' }, { robe: C.copper, trim: C.cream, back: '#2b5a56' },
  { robe: C.blue, trim: C.amber, back: '#5a2140' }, { robe: C.green, trim: C.amber, back: '#4a2f5e' },
] as const;

/** Bube, Dame und König als Brustbild im farbigen Feld (x 16 bis 43, y 5 bis 57) */
function court(card: Ctx, r: number, s: number, blink: boolean): void {
  const q = clipped(card, 17, 6, 26, 51), { robe, trim, back } = COURT[s]!, R = (x: number, y: number, w: number, h: number, c: string) => rect(q, x, y, w, h, c);
  const skin = '#eab48c', dark = shade(skin, -0.2), hair = r === 13 ? '#cfc6c0' : r === 12 ? (s < 2 ? '#e0a03c' : '#6b3426') : s < 2 ? '#a9552a' : '#e2b04a', hairDark = shade(hair, -0.25);
  R(17, 6, 26, 51, back);
  for (let y = 6; y < 57; y++) for (let x = 17; x < 43; x++) {
    const a = (x + y) % 8, b = (x - y + 64) % 8;
    if (a === 0 || b === 0) R(x, y, 1, 1, shade(back, 0.14)); else if (a === 4 && b === 4) R(x, y, 1, 1, shade(back, 0.4));
  }
  // Haare hinter dem Kopf
  if (r === 12) { blob(q, 19, 16, 23, 33, C.ink, 8); blob(q, 20, 17, 21, 31, hairDark, 7); for (const y of [25, 31, 37, 43]) { blob(q, 19, y, 5, 6, hair, 2); blob(q, 37, y, 5, 6, hair, 2); R(20, y + 1, 2, 1, shade(hair, 0.35)); } }
  else { blob(q, 21, 18, 19, r === 11 ? 20 : 17, C.ink, 5); blob(q, 22, 19, 17, r === 11 ? 18 : 15, hair, 5); R(22, 26, 1, 9, hairDark); R(38, 26, 1, 9, hairDark); }
  // Schultern und Hals
  blob(q, 15, 44, 31, 22, C.ink, 7); blob(q, 16, 45, 29, 20, robe, 7); R(18, 46, 5, 1, shade(robe, 0.3)); R(17, 52, 26, 5, shade(robe, -0.18));
  R(27, 39, 7, 8, dark);
  // Gesicht
  blob(q, 23, 22, 15, 19, C.ink, 5); blob(q, 24, 22, 13, 18, skin, 5); R(35, 25, 2, 11, dark); R(26, 23, 4, 1, shade(skin, 0.4));
  for (const x of [26, 32]) {
    if (blink) R(x, 31, 3, 1, C.ink);
    else { R(x, 29, 3, 3, '#fffaf0'); R(x + 1, 29, 2, 3, s < 2 ? '#3b5a8c' : '#4b3326'); R(x + 1, 30, 1, 1, C.ink); R(x, 28, 3, 1, r === 12 ? C.ink : dark); }
    R(x, r === 12 ? 26 : 27, 3, 1, r === 13 ? '#f2ece6' : hairDark);
  }
  R(30, 31, 1, 3, dark); R(29, 34, 3, 1, shade(skin, -0.3));
  if (r !== 13) { R(25, 34, 2, 1, '#e58a72'); R(33, 34, 2, 1, '#e58a72'); }

  if (r === 11) {
    // Barett mit Feder, Pagenkopf, Spitzkragen
    blob(q, 22, 20, 17, 5, hair, 2); R(24, 24, 3, 2, hair); R(29, 24, 4, 1, hair); R(23, 21, 6, 1, shade(hair, 0.35));
    blob(q, 19, 11, 22, 11, C.ink, 5); blob(q, 20, 12, 20, 9, robe, 4); R(23, 13, 8, 1, shade(robe, 0.35)); R(20, 18, 20, 3, shade(robe, -0.35)); R(20, 18, 20, 1, trim);
    for (let i = 0; i < 11; i++) { const x = 34 + Math.round(Math.sin(i / 4) * 5); R(x, 17 - i, 4, 1, C.ink); R(x, 17 - i, 3, 1, i % 3 ? C.cream : C.sand); }
    R(33, 16, 3, 3, trim); R(34, 17, 1, 1, C.red);
    R(28, 37, 4, 1, C.wine); R(32, 36, 1, 1, C.wine);
    for (let i = 0; i < 6; i++) { R(23 + i, 44 + i, 7 - i, 1, C.cream); R(31, 44 + i, 7 - i, 1, C.cream); }
    R(30, 46, 1, 11, trim); for (const y of [49, 53]) { R(26, y, 3, 1, trim); R(32, y, 3, 1, trim); }
  } else if (r === 12) {
    // Scheitel, Krone, Perlen, Rose
    blob(q, 22, 17, 17, 8, hair, 4); blob(q, 28, 22, 5, 4, skin, 1); R(24, 24, 2, 4, hair); R(35, 24, 2, 4, hair); R(24, 18, 5, 1, shade(hair, 0.4));
    crown(q, 23, 9, 15, 7, trim === C.cream ? C.amber : trim);
    R(28, 36, 5, 1, C.red); R(29, 37, 3, 1, C.wine); R(29, 35, 1, 1, C.red); R(31, 35, 1, 1, C.red);
    R(23, 36, 1, 3, C.cream); R(37, 36, 1, 3, C.cream);
    blob(q, 24, 44, 13, 7, skin, 4); for (const [x, y] of [[24, 45], [26, 47], [29, 48], [32, 47], [34, 45]] as const) R(x, y, 2, 2, C.cream); R(29, 50, 2, 2, C.red);
    R(22, 51, 17, 1, trim);
    blob(q, 34, 45, 9, 9, C.ink, 3); blob(q, 35, 46, 7, 7, C.red, 3); R(37, 47, 3, 1, '#f08a86'); R(37, 49, 2, 2, C.wine); R(39, 50, 2, 1, '#f08a86'); R(36, 53, 5, 2, C.leaf); R(38, 53, 1, 4, C.green);
  } else {
    // Krone, Vollbart, Hermelin
    R(24, 21, 13, 3, hair); R(24, 24, 2, 3, hair); R(35, 24, 2, 3, hair);
    blob(q, 22, 34, 17, 15, C.ink, 6); blob(q, 23, 33, 15, 15, hair, 6); R(26, 32, 9, 2, skin); blob(q, 24, 34, 6, 3, '#efe8e2', 1); blob(q, 31, 34, 6, 3, '#efe8e2', 1); R(28, 37, 5, 1, C.wine);
    for (const [x, y] of [[26, 40], [29, 42], [32, 40], [34, 42], [30, 45]] as const) R(x, y, 1, 3, hairDark);
    crown(q, 21, 8, 19, 12, C.amber);
    for (const x of [17, 36]) { blob(q, x, 46, 8, 12, '#fffaf0', 3); for (const [a, b] of [[2, 3], [5, 6], [2, 9]] as const) R(x + a, 46 + b, 1, 2, C.ink); }
    R(29, 50, 3, 7, trim); R(30, 52, 1, 1, C.red);
  }
  // Rahmen
  for (const [x, y, w, h] of [[16, 5, 28, 1], [16, 57, 28, 1], [16, 5, 1, 53], [43, 5, 1, 53]] as const) rect(card, x, y, w, h, y === 57 || x === 43 ? C.copper : C.amber);
  for (const [x, y] of [[17, 6], [42, 6], [17, 56], [42, 56]] as const) R(x, y, 1, 1, C.amber);
}

/** Krone mit drei Zacken, Kugeln und Steinen */
function crown(q: Ctx, x: number, y: number, w: number, h: number, col: string): void {
  const mid = x + (w - 1) / 2;
  for (const [out, c] of [[1, C.ink], [0, col]] as const) {
    rect(q, x - out, y + h - 4 - out, w + 2 * out, 4 + 2 * out, c);
    for (const px of [x + 1, mid, x + w - 2]) for (let i = 0; i < h - 3; i++) { const half = Math.floor((i * (w / 6)) / (h - 4)); rect(q, px - half - out, y + i - out, 2 * half + 1 + 2 * out, 1 + 2 * out, c); }
  }
  rect(q, x, y + h - 4, w, 1, shade(col, 0.45)); rect(q, x, y + h - 1, w, 1, shade(col, -0.3));
  for (const px of [x + 1, mid, x + w - 2]) rect(q, px, y - 1, 1, 1, C.cream);
  for (const [i, c] of [[-1, C.teal], [0, C.red], [1, C.teal]] as const) rect(q, mid + i * Math.round(w / 3.4), y + h - 3, 1 + +(i === 0), 2, c);
}

export const isCourt = (r: number) => r >= 11 && r <= 13;
export const isSpecial = (r: number, style: FaceStyle) => style === 'special' && r in COLORS;

/**
 * Große Karte, 48x64. t: bei Sonderkarten die Zeit in der Animation, bei Bildkarten zwinkert t > 0,
 * bei allen anderen die Lage des Lichtstreifens. null = Ruhebild
 */
export function drawCard(q: Ctx, c: Card, style: FaceStyle, t: number | null): void {
  const sp = isSpecial(c.r, style) ? COLORS[c.r] : undefined, bg = sp ? sp.bg : style === 'trump' ? '#f3cf7c' : C.cream, fg = sp ? sp.fg : c.s < 2 ? C.red : C.ink;
  plate(q, 48, 64, bg, 2);
  if (sp) pattern(q, c.r, bg); else paper(q, bg);
  // Lichtkante oben, Schattenkante unten
  rect(q, 3, 1, 42, 1, shade(bg, 0.35)); rect(q, 1, 3, 1, 57, shade(bg, 0.35)); rect(q, 3, 61, 42, 2, shade(bg, -0.2)); rect(q, 46, 3, 1, 58, shade(bg, -0.2));
  if (sp) drawSpecial(q, c.r, 27, 41, shade(bg, -0.28), t ?? 0);
  else if (isCourt(c.r)) court(q, c.r, c.s, t !== null);
  else drawSuitSolid(q, c.s, 28, 40, c.r === 14 ? 1.15 : 1, shade(bg, -0.16), t ?? undefined);
  const shadow = sp ? shade(bg, fg === C.cream || fg === C.amber ? -0.5 : 0.35) : null;
  rank(q, c.r, 4, 5, fg, shadow);
  if (c.r !== JOKER) stamp(q, PIPS[c.s]!, 4, 20, fg, shadow);
}

/** Kleine Karte der Gegner, 24x32 */
export function drawMini(q: Ctx, c: Card, style: FaceStyle): void {
  const sp = isSpecial(c.r, style) ? COLORS[c.r] : undefined, bg = sp ? sp.bg : style === 'trump' ? '#f3cf7c' : C.cream, fg = sp ? sp.fg : c.s < 2 ? C.red : C.ink;
  plate(q, 24, 32, bg, 1);
  rect(q, 2, 1, 20, 1, shade(bg, 0.35)); rect(q, 2, 30, 20, 1, shade(bg, -0.2));
  rank(q, c.r, Math.round(12 - rankWidth(c.r) / 2), 4, fg, null);
  if (c.r === JOKER) art(q, 'head', 4, 17, 1, C.copper, C.amber); else stamp(q, PIPS[c.s]!, 8, 19, fg, null);
}
