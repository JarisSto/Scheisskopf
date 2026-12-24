/** Große Figuren für Emotes. Die kleinen Porträts derselben Figuren stehen in portraits.ts. */
import type { Emote } from '../../shared/protocol.ts';
import { C, shade } from './palette.ts';
import { blob, type Ctx, rect, tint } from './pixels.ts';
import { POSES } from './poses.ts';

/** Größe des Bildes. Das Feld hinter der Figur ist kleiner, Hut, Krug und Faust ragen darüber hinaus. */
export const FIGURE = { w: 64, h: 56 };
interface Look {
  bg: string; hair: string; jacket: string;
  style: 'hat' | 'big' | 'bald' | 'bun' | 'sides' | 'bob' | 'mullet';
  top: 'shirt' | 'tee' | 'tie' | 'pearls' | 'dirndl' | 'scarf' | 'track';
  stache?: boolean; beard?: boolean; glasses?: boolean;
  /** Lidschatten, dazu Wimpern, Lippenstift und Nagellack */
  makeup?: string;
}

/** Reihenfolge wie FIGURES in portraits.ts */
const LOOKS: Look[] = [
  { bg: C.green, hair: C.mauve, jacket: shade(C.green, -0.35), style: 'hat', top: 'shirt', stache: true }, // Günter
  { bg: C.wine, hair: C.amber, jacket: C.plum, style: 'big', top: 'pearls', glasses: true, makeup: C.teal }, // Uschi
  { bg: C.blue, hair: C.copper, jacket: shade(C.blue, -0.45), style: 'bald', top: 'tee', stache: true, beard: true }, // Kalle
  { bg: C.pine, hair: shade(C.red, -0.2), jacket: C.green, style: 'bun', top: 'dirndl', makeup: C.lilac }, // Rosi
  { bg: C.copper, hair: C.sand, jacket: C.brown, style: 'sides', top: 'tie', glasses: true }, // Horst
  { bg: C.plum, hair: C.cream, jacket: shade(C.teal, -0.45), style: 'bob', top: 'scarf', makeup: C.blue }, // Elke
  { bg: C.leaf, hair: C.brown, jacket: C.blue, style: 'mullet', top: 'track', stache: true }, // Manni
];

/** Kleidung zwischen den Jackenhälften, unter dem Kinn */
function outfit(q: Ctx, { top, jacket }: Look, skin: string): void {
  const lapel = shade(jacket, 0.18);
  if (top === 'pearls' || top === 'dirndl') {
    blob(q, 23, 40, 18, 10, skin, 4);
    if (top === 'dirndl') { blob(q, 18, 45, 28, 8, C.cream, 3); blob(q, 26, 42, 12, 6, skin, 3); rect(q, 24, 48, 16, 4, C.wine); rect(q, 31, 48, 2, 1, C.amber); rect(q, 31, 50, 2, 1, C.amber); }
    else for (const [x, y] of [[23, 42], [25, 44], [28, 46], [31, 47], [34, 46], [37, 44], [39, 42]] as const) rect(q, x, y, 2, 2, C.cream);
    return;
  }
  if (top === 'scarf') { blob(q, 21, 40, 22, 7, C.lilac, 3); blob(q, 34, 44, 6, 8, C.lilac, 2); rect(q, 24, 42, 14, 1, shade(C.lilac, -0.25)); rect(q, 36, 46, 1, 5, shade(C.lilac, -0.25)); return; }
  if (top === 'track') { rect(q, 24, 40, 16, 5, C.amber); rect(q, 31, 41, 2, 11, C.cream); rect(q, 16, 44, 2, 8, C.amber); rect(q, 46, 44, 2, 8, C.amber); return; }
  rect(q, 27, 41, 10, 12, C.cream); rect(q, 26, 42, 2, 9, lapel); rect(q, 36, 42, 2, 9, lapel);
  if (top === 'tie') { rect(q, 30, 42, 4, 3, C.red); rect(q, 31, 45, 2, 7, C.red); rect(q, 31, 47, 2, 1, C.amber); }
}

/** Haare hinter Kopf und Schultern. hop: So viele Pixel hüpft gerade alles Lose nach oben. */
function hairBehind(q: Ctx, { style, hair }: Look, x: number, y: number, hop: number): void {
  const dark = shade(hair, -0.2);
  if (style === 'big') {
    const h = y - Math.round(hop / 2);
    blob(q, 12 + x, 7 + h, 40, 34, dark, 9);
    for (const [a, b] of [[11, 14], [10, 23], [13, 31], [43, 14], [44, 23], [41, 31], [17, 5], [27, 3], [36, 5]] as const) blob(q, a + x, b + h, 11, 11, hair, 4);
    for (const [a, b] of [[14, 17], [13, 26], [20, 7], [30, 5], [46, 17], [47, 26]] as const) rect(q, a + x, b + h, 4, 1, shade(hair, 0.35));
  } else if (style === 'bob') { blob(q, 14 + x, 8 + y, 36, 33, dark, 7); }
  else if (style === 'mullet') { blob(q, 14 + x, 14 + y, 36, 33, dark, 4); for (let i = 0; i < 4; i++) { rect(q, 15 + i * 2 + x, 45 + y, 1, 3, dark); rect(q, 42 + i * 2 + x, 45 + y, 1, 3, dark); } }
  else if (style === 'bun') {
    blob(q, 24 + x, 1 + y - Math.round(hop / 2), 16, 13, dark, 5); blob(q, 25 + x, 1 + y - Math.round(hop / 2), 13, 11, hair, 4); rect(q, 28 + x, 3 + y - Math.round(hop / 2), 5, 1, shade(hair, 0.35)); rect(q, 28 + x, 6 + y - Math.round(hop / 2), 7, 1, dark);
    blob(q, 17 + x, 10 + y, 30, 22, dark, 6);
  }
}

/** Frisur oder Hut über der Stirn */
function hairFront(q: Ctx, { style, hair }: Look, x: number, y: number, hop: number, skin: string): void {
  const light = shade(hair, 0.35), dark = shade(hair, -0.2);
  switch (style) {
    case 'hat': {
      const h = y - hop;
      blob(q, 20 + x, 4 + h, 24, 13, C.ink, 4); blob(q, 21 + x, 5 + h, 22, 12, C.brown, 4);
      rect(q, 24 + x, 6 + h, 9, 1, shade(C.brown, 0.25)); rect(q, 21 + x, 11 + h, 22, 2, C.amber);
      blob(q, 14 + x, 13 + h, 36, 4, C.ink, 1); rect(q, 16 + x, 13 + h, 32, 1, shade(C.brown, 0.1));
      return;
    }
    case 'big': for (const [a, b] of [[17, 10], [24, 8], [31, 8], [37, 10]] as const) blob(q, a + x, b + y - Math.round(hop / 2), 10, 9, hair, 4); rect(q, 25 + x, 10 + y - Math.round(hop / 2), 5, 1, light); return;
    case 'bob':
      blob(q, 16 + x, 8 + y, 32, 10, hair, 5); rect(q, 16 + x, 14 + y, 5, 24, hair); rect(q, 43 + x, 14 + y, 5, 24, hair);
      rect(q, 20 + x, 37 + y, 2, 1, hair); rect(q, 42 + x, 37 + y, 2, 1, hair); rect(q, 21 + x, 17 + y, 22, 1, dark); rect(q, 22 + x, 10 + y, 14, 1, '#ffffff'); rect(q, 20 + x, 18 + y, 1, 19, dark); rect(q, 43 + x, 18 + y, 1, 19, dark);
      return;
    case 'bun': blob(q, 18 + x, 10 + y, 28, 8, hair, 4); rect(q, 18 + x, 15 + y, 3, 8, hair); rect(q, 43 + x, 15 + y, 3, 8, hair); blob(q, 27 + x, 15 + y, 10, 4, skin, 1); rect(q, 23 + x, 11 + y, 8, 1, light); return;
    case 'mullet':
      blob(q, 17 + x, 8 + y - Math.round(hop / 2), 30, 10, hair, 4); rect(q, 17 + x, 14 + y, 3, 12, hair); rect(q, 44 + x, 14 + y, 3, 12, hair);
      for (let i = 0; i < 6; i++) rect(q, 21 + i * 4 + x, 17 + y - Math.round(hop / 2), 2, i % 2 ? 1 : 2, hair);
      rect(q, 22 + x, 9 + y - Math.round(hop / 2), 10, 1, light);
      return;
    case 'sides':
      blob(q, 14 + x, 18 + y, 7, 12, hair, 2); blob(q, 43 + x, 18 + y, 7, 12, hair, 2); rect(q, 15 + x, 20 + y, 3, 1, light); rect(q, 45 + x, 20 + y, 3, 1, light);
      // Drei Strähnen quer über die Glatze, stellen sich bei Wut auf
      for (let i = 0; i < 3; i++) if (hop) rect(q, 26 + i * 5 + x, 9 + y - hop, 1, 4 + hop, hair); else rect(q, 22 + x + i, 13 + y + i * 2, 19 - i * 2, 1, hair);
      return;
    case 'bald': rect(q, 24 + x, 15 + y, 7, 2, shade(skin, 0.4)); rect(q, 33 + x, 15 + y, 2, 1, shade(skin, 0.4));
  }
}

/** Zeichnet eine Figur zum Zeitpunkt t (Sekunden seit Beginn) in ein Bild der Größe FIGURE. Ohne eigene Figur (-1) steht Günter da. */
export function drawFigure(q: Ctx, avatar: number, emote: Emote, t: number): void {
  const look = LOOKS[avatar] ?? LOOKS[0]!, { jacket, hair, makeup } = look, pose = POSES[emote](t);
  const { flush = 0, anger, hop = 0, mouth = 0 } = pose, x = pose.x ?? 0, y = (pose.y ?? 0) + 1;
  const skin = tint(C.skin, C.red, flush * 0.65), dark = shade(skin, -0.16);
  q.clearRect(0, 0, FIGURE.w, FIGURE.h);

  // Feld hinter der Figur
  const bg = tint(look.bg, look.bg === C.wine ? shade(C.red, -0.35) : C.wine, flush);
  rect(q, 8, 6, 48, 48, C.ink); rect(q, 9, 7, 46, 46, bg); rect(q, 9, 7, 46, 18, shade(bg, 0.1));
  if (anger !== undefined) for (let i = 0; i < 8; i++) rect(q, 10 + i * 6, i % 2 ? 8 : 10, 1, 4 + Math.round(anger * 5), shade(bg, 0.28));

  hairBehind(q, look, x, y, hop);
  blob(q, 12, 41, 40, 16, C.ink, 6); blob(q, 13, 42, 38, 16, jacket, 6);
  outfit(q, look, dark);
  rect(q, 28 + x, 37 + y, 8, 6, dark);
  blob(q, 16 + x, 23 + y, 6, 8, dark, 2); blob(q, 42 + x, 23 + y, 6, 8, dark, 2);
  blob(q, 19 + x, 13 + y, 26, 28, skin, 5);
  rect(q, 42 + x, 17 + y, 2, 18, dark); rect(q, 22 + x, 17 + y, 5, 2, shade(skin, 0.25));
  if (look.style === 'hat') { rect(q, 19 + x, 16 + y, 2, 8, hair); rect(q, 43 + x, 16 + y, 2, 8, hair); }
  if (look.beard) { blob(q, 18 + x, 28 + y, 28, 18, shade(hair, -0.15), 6); blob(q, 19 + x, 28 + y, 26, 16, hair, 6); blob(q, 24 + x, 24 + y, 16, 7, skin, 2); for (let i = 0; i < 5; i++) rect(q, 23 + i * 4 + x, 39 + y + (i % 2) * 2, 1, 3, shade(hair, -0.2)); }
  if (pose.cheeks) { rect(q, 21 + x, 29 + y, 4, 2, tint(skin, C.red, 0.4)); rect(q, 39 + x, 29 + y, 4, 2, tint(skin, C.red, 0.4)); }

  // Augen und Brauen
  for (const [ex, side] of [[24, 1], [35, -1]] as const) {
    if (makeup) rect(q, ex + x, 21 + y, 5, 2, makeup);
    if (pose.laugh) { rect(q, ex + x, 24 + y, 5, 1, C.ink); rect(q, ex + x - 1, 25 + y, 1, 1, C.ink); rect(q, ex + 5 + x, 25 + y, 1, 1, C.ink); } // lachende Augen
    else { rect(q, ex + x, 22 + y, 5, 4, C.cream); rect(q, ex + x + (side > 0 ? 2 : 1), 23 + y, 2, 3, C.ink); }
    if (makeup) { rect(q, ex + x + (side > 0 ? -1 : 0), 22 + y, 6, 1, C.ink); rect(q, ex + x + (side > 0 ? -2 : 6), 21 + y, 1, 1, C.ink); }
    if (anger === undefined) rect(q, ex + x, 19 + y, 5, makeup ? 1 : 2, makeup || look.style === 'bald' ? shade(hair, -0.35) : hair);
    else for (let i = 0; i < 6; i++) rect(q, ex + x + (side > 0 ? i : 4 - i), 19 + y + Math.round(i * anger * 0.6), 1, 2, C.brown); // zur Nase hin tiefer
  }
  if (look.glasses) {
    const gy = 20 + y - Math.round(hop / 2);
    for (const gx of [22, 33]) { rect(q, gx + x, gy, 9, 1, C.ink); rect(q, gx + x, gy + 7, 9, 1, C.ink); rect(q, gx + x, gy, 1, 8, C.ink); rect(q, gx + 8 + x, gy, 1, 8, C.ink); rect(q, gx + 6 + x, gy + 1, 1, 2, C.cream); }
    rect(q, 31 + x, gy + 2, 2, 1, C.ink); rect(q, 19 + x, gy + 2, 3, 1, C.ink); rect(q, 42 + x, gy + 2, 3, 1, C.ink);
  }
  // Mund: offen beim Sprechen, unter dem Schnurrbart
  const lip = makeup ? C.red : C.wine;
  if (makeup && mouth) blob(q, 26 + x, 32 + y, 12, mouth + 4, tint(C.red, C.wine, flush), 2);
  if (mouth && pose.wide) {
    // Lachmund: oben breit mit Zahnreihe, unten rund mit Zunge
    if (makeup) blob(q, 23 + x, 31 + y, 18, mouth + 5, tint(C.red, C.wine, flush), 3);
    blob(q, 24 + x, 32 + y, 16, mouth + 3, C.ink, 3); rect(q, 25 + x, 32 + y, 14, 1, C.ink); rect(q, 25 + x, 33 + y, 14, 2, C.cream); rect(q, 29 + x, 32 + y + mouth, 6, 2, C.red);
  } else if (mouth) { blob(q, 27 + x, 33 + y, 10, mouth + 2, C.ink, 1); rect(q, 28 + x, 34 + y, 8, 1, C.cream); if (mouth > 3) rect(q, 30 + x, 32 + y + mouth, 4, 1, C.red); }
  else if (pose.smile) { rect(q, 28 + x, 36 + y, 8, makeup ? 2 : 1, lip); rect(q, 27 + x, 35 + y, 1, 1, lip); rect(q, 36 + x, 35 + y, 1, 1, lip); }
  else { rect(q, 28 + x, 36 + y, 8, makeup ? 2 : 1, C.wine); rect(q, 27 + x, 37 + y, 1, 1, C.wine); rect(q, 36 + x, 37 + y, 1, 1, C.wine); }
  if (look.stache) { blob(q, 23 + x, 30 + y, 18, 4, hair, 1); rect(q, 22 + x, 32 + y, 4, 3, hair); rect(q, 38 + x, 32 + y, 4, 3, hair); rect(q, 25 + x, 30 + y, 6, 1, shade(hair, 0.3)); }
  if (pose.foam) { rect(q, 25 + x, 32 + y, 14, 2, C.cream); rect(q, 27 + x, 34 + y, 2, 1, C.cream); rect(q, 34 + x, 34 + y, 3, 1, C.cream); } // Schaumbart
  blob(q, 29 + x, 25 + y, 6, 6, tint(shade(skin, -0.1), C.red, 0.3), 2); rect(q, 30 + x, 26 + y, 2, 1, shade(skin, 0.3));

  hairFront(q, look, x, y, hop, skin);
  if (makeup && look.style !== 'bob') for (const ex of [16, 45]) { rect(q, ex + x, 31 + y, 3, 3, C.amber); rect(q, ex + 1 + x, 32 + y, 1, 1, C.brown); } // Ohrringe

  // Dampf aus den Ohren
  if (pose.steam) for (const d of [-1, 1]) for (let i = 0; i < 3; i++) {
    const k = (t * 1.6 + i / 3) % 1, r = 2 + Math.round(k * 3);
    if (k < 0.85) blob(q, 32 + d * (17 + k * 11) - r / 2, 25 - k * 13 - r / 2, r, r, k < 0.5 ? C.cream : C.sand, 1);
  }

  // Lachtränen: fliegen im Bogen nach außen
  if (pose.tears) for (const d of [-1, 1]) for (let i = 0; i < 3; i++) {
    const k = (t * 1.5 + i / 3 + (d > 0 ? 0.15 : 0)) % 1, tx = 32 + x + d * (13 + k * 15), ty = 24 + y - Math.sin(k * Math.PI) * 7 + k * 10;
    blob(q, tx - 2, ty - 1, 4, 5, C.ink, 1); rect(q, tx - 1, ty, 2, 3, C.teal); rect(q, tx - 1, ty, 1, 1, C.cream);
  }

  blob(q, 9, 45, 11, 7, C.ink, 3); blob(q, 10, 46, 9, 6, skin, 2);
  // Tischkante, die linke Hand liegt darauf
  rect(q, 2, 50, 60, 6, C.ink); rect(q, 3, 51, 58, 4, C.copper); rect(q, 3, 51, 58, 1, shade(C.copper, 0.3)); rect(q, 12, 53, 14, 1, C.brown); rect(q, 36, 53, 19, 1, C.brown);
  pose.props(q, { skin, dark, jacket, nails: makeup ? C.red : null });
}
