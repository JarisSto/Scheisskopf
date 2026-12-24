/** Texturen der Karten. Gezeichnet werden sie in cardArt.ts. */
import * as THREE from 'three';
import { type Card, JOKER } from '../../shared/cards.ts';
import { art } from './art.ts';
import { drawCard, drawMini, type FaceStyle, isCourt, isSpecial, plate, rankLabel } from './cardArt.ts';
import { C } from './palette.ts';
import type { Ctx } from './pixels.ts';
import { LOOP } from './symbols.ts';

export { type FaceStyle, rankLabel };
export interface Faces {
  big: THREE.Texture; mini: THREE.Texture;
  /** Großes Bild zu einem Zeitpunkt in Sekunden, null = gerade das Ruhebild */
  moving?: (now: number) => THREE.Texture | null;
}

const NAME: Record<number, string> = { 11: 'Bube', 12: 'Dame', 13: 'König', 14: 'Ass', 15: 'Joker' };
export const rankName = (r: number) => NAME[r] ?? String(r);
export const rankPlural = (r: number) => ({ 2: 'Zweien', 11: 'Buben', 12: 'Damen', 13: 'Könige', 14: 'Asse' })[r] ?? `${r}er`;

/** Erklärung beim Zeigen auf eine Sonderkarte */
export const SPECIALS: Record<number, { tip: string }> = {
  2: { tip: '2: Der Nächste darf alles legen' },
  3: { tip: '3: Weiterleiten, es zählt die Karte darunter' },
  7: { tip: '7: Der Nächste muss 7 oder niedriger legen' },
  8: { tip: '8: Ein Spieler pro 8 setzt aus' },
  10: { tip: '10: Stapel weg, du bist nochmal dran' },
  [JOKER]: { tip: 'Joker: Der Nächste nimmt auf, nur eine 3 hilft' },
};

const rgba = new Map<string, number>();
/** Farbe #rrggbb als Bildpunkt im Speicher (Bytes R, G, B, A) */
function pixel(hex: string): number {
  let n = rgba.get(hex);
  if (n === undefined) { const v = parseInt(hex.slice(1), 16); rgba.set(hex, n = (0xff000000 | ((v & 255) << 16) | (v & 0xff00) | (v >> 16)) >>> 0); }
  return n;
}

/** Malt in einen Bildpuffer statt über den Canvas: Die Karten bestehen aus Tausenden einzelner Punkte. */
function tex(w: number, h: number, draw: (q: Ctx) => void): THREE.Texture {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const q = c.getContext('2d')!, image = q.createImageData(w, h), data = new Uint32Array(image.data.buffer);
  const pen: Pick<Ctx, 'fillStyle' | 'fillRect'> = {
    fillStyle: '',
    fillRect(x, y, rw, rh) {
      const col = pixel(pen.fillStyle as string), x0 = Math.max(0, x), x1 = Math.min(w, x + rw), y1 = Math.min(h, y + rh);
      if (x1 > x0) for (let j = Math.max(0, y); j < y1; j++) data.fill(col, j * w + x0, j * w + x1);
    },
  };
  draw(pen as Ctx);
  q.putImageData(image, 0, 0);
  const t = new THREE.CanvasTexture(c); t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false;
  return t;
}

/** Bilder pro Sekunde und Anzahl bei Sonderkarten, der Lichtstreifen der anderen läuft alle GLINT_EVERY Sekunden */
const FPS = 12, FRAMES = Math.round(LOOP * FPS), GLINT_FPS = 24, GLINT_FRAMES = 14, GLINT_EVERY = 7, BLINK_EVERY = 4.5;

const cache: Record<string, Faces> = {};
export function face(c: Card, style: FaceStyle = 'special'): Faces {
  const key = c.r + '_' + c.s + style;
  if (cache[key]) return cache[key];
  const big = tex(48, 64, q => drawCard(q, c, style, null)), mini = tex(24, 32, q => drawMini(q, c, style));
  // Bilder der Animation entstehen erst, wenn sie gebraucht werden
  const frames: THREE.Texture[] = [], frame = (i: number, t: number) => (frames[i] ??= tex(48, 64, q => drawCard(q, c, style, t)));
  const moving = isSpecial(c.r, style) ? (now: number) => { const i = Math.floor(now * FPS) % FRAMES; return frame(i, i / FPS); }
    : isCourt(c.r) ? (now: number) => (now % BLINK_EVERY < 0.14 ? frame(0, 1) : null)
    : (now: number) => { const i = Math.floor((now % GLINT_EVERY) * GLINT_FPS); return i < GLINT_FRAMES ? frame(i, -26 + i * 4) : null; };
  return cache[key] = { big, mini, moving };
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
