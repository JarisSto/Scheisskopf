/**
 * Malt die Werbebilder aus den Figuren, Karten und der Schrift des Spiels: bun run banner
 *   src/client/static/vorschau.png   Vorschau beim Teilen eines Links, 1200x630 (og:image)
 *   docs/banner.png                  Kopf der README
 *   docs/karten.png                  Sonderkarten für die README
 *   docs/spielen.png                 Knopf zum Spiel für die README
 */
import { art, SUITS } from '../src/client/render/art.ts';
import { drawCard } from '../src/client/render/cardArt.ts';
import { drawFigure, FIGURE } from '../src/client/render/figure.ts';
import { GLYPHS, glyphs, textW } from '../src/client/render/font.ts';
import { C, shade } from '../src/client/render/palette.ts';
import type { Ctx } from '../src/client/render/pixels.ts';
import type { Emote } from '../src/shared/protocol.ts';
import { encode } from './png.ts';

type Draw = (q: Ctx) => void;
interface Place { x: number; y: number; /** Bildpunkte je Spielpixel */ k: number; /** Drehung um die Mitte */ rz?: number }

class Picture {
  readonly raw: Buffer;
  constructor(readonly w: number, readonly h: number) { this.raw = Buffer.alloc(w * h * 4); }

  /** Rechteck in Bildpunkten, alpha mischt mit dem, was schon da ist */
  rect(x: number, y: number, w: number, h: number, col: string, alpha = 1): void {
    const rgb = [1, 3, 5].map(i => parseInt(col.slice(i, i + 2), 16));
    for (let b = Math.max(0, y); b < Math.min(this.h, y + h); b++) for (let a = Math.max(0, x); a < Math.min(this.w, x + w); a++) {
      const at = (b * this.w + a) * 4;
      rgb.forEach((v, i) => { this.raw[at + i] = Math.round(this.raw[at + i]! * (1 - alpha) + v * alpha); });
      this.raw[at + 3] = Math.max(this.raw[at + 3]!, Math.round(alpha * 255));
    }
  }

  /** Stift für die Zeichenfunktionen des Spiels. Kann nur fillRect mit #rrggbb. */
  pen(x: number, y: number, k: number, alpha = 1): Ctx {
    const pen = { fillStyle: '', clearRect() {}, fillRect: (a: number, b: number, w: number, h: number) => this.rect(x + a * k, y + b * k, w * k, h * k, pen.fillStyle, alpha) };
    return pen as unknown as Ctx;
  }

  /** Bild der Größe w x h mit der Mitte bei x, y, auf Wunsch gedreht und mit hartem Schatten */
  sprite(w: number, h: number, draw: Draw, { x, y, k, rz = 0 }: Place, shadow = 0): void {
    const src = new Picture(w, h), cos = Math.cos(rz), sin = Math.sin(rz), r = Math.ceil(Math.hypot(w, h) * k / 2);
    draw(src.pen(0, 0, 1));
    for (const [off, alpha] of shadow ? [[shadow, 0.35], [0, 1]] as const : [[0, 1]] as const) for (let b = -r; b < r; b++) for (let a = -r; a < r; a++) {
      const u = Math.floor((a * cos + b * sin) / k + w / 2), v = Math.floor((b * cos - a * sin) / k + h / 2), at = (v * w + u) * 4;
      if (u < 0 || v < 0 || u >= w || v >= h || !src.raw[at + 3]) continue;
      this.rect(x + a + off, y + b + off, 1, 1, off ? C.ink : `#${src.raw.toString('hex', at, at + 3)}`, alpha);
    }
  }

  save(path: string): Promise<number> { return Bun.write(path, encode(this.w, this.h, this.raw)); }
}

/** Filz mit Lichtkegel, Kartenfarben und Holzrahmen wie in render/backdrop.ts */
function felt(p: Picture, k: number): void {
  const { w, h } = p, W = Math.ceil(w / k), H = Math.ceil(h / k), q = p.pen(0, 0, k), faint = p.pen(0, 0, k, 0.045);
  p.rect(0, 0, w, h, '#12302e');
  ([[1.02, '#163a35'], [0.76, '#1a453c'], [0.5, '#1f5043']] as const).forEach(([size, col]) => {
    q.fillStyle = col;
    for (let y = 0; y < H; y++) { const s = 1 - ((y - H * 0.42) / (H * 0.7 * size)) ** 2, half = Math.round(W * 0.56 * size * Math.sqrt(Math.max(0, s))); q.fillRect(Math.round(W / 2) - half, y, half * 2, 1); }
  });
  for (let j = 0, y = 12; y < H; y += 26, j++) for (let i = 0, x = j % 2 ? 8 : 24; x < W; x += 32, i++) art(faint, SUITS[(i + j) % 4]!, x, y, 1, '#ffffff');
  for (const [d, col] of [[0, '#43252a'], [1, '#43252a'], [2, C.copper]] as const) { q.fillStyle = col; q.fillRect(d, d, W - 2 * d, 1); q.fillRect(d, H - 1 - d, W - 2 * d, 1); q.fillRect(d, d, 1, H - 2 * d); q.fillRect(W - 1 - d, d, 1, H - 2 * d); }
}

const TITLE = 'SCHEIẞKOPF', SPLIT = 6;
/** Schriftzug mit Schräge und Tiefe, x = Mitte. k durch 6 teilbar, damit die Kanten glatt bleiben */
function title(p: Picture, x: number, y: number, k: number): void {
  const cells: { x: number; y: number; col: string; on: (dx: number, dy: number) => boolean }[] = [], edge = k / 6;
  let left = Math.round(x - textW(TITLE, k) / 2);
  [...TITLE].forEach((ch, i) => {
    const g = GLYPHS[ch]!, on = (a: number, b: number) => a >= 0 && a < g.w && b >= 0 && b < 7 && !!(g.rows[b]! & (16 >> (a + g.l)));
    for (let b = 0; b < 7; b++) for (let a = 0; a < g.w; a++) if (on(a, b)) cells.push({ x: left + a * k, y: y + b * k, col: i < SPLIT ? C.cream : C.amber, on: (dx, dy) => on(a + dx, b + dy) });
    left += (g.w + 1) * k;
  });
  for (const c of cells) p.rect(c.x - 2 * edge, c.y - 2 * edge, k + 4 * edge, k + 9 * edge, C.ink);
  for (const c of cells) p.rect(c.x - edge, c.y - edge, k + 2 * edge, k + 7 * edge, C.brown);
  for (const c of cells) p.rect(c.x, c.y + k, k, 4 * edge, shade(c.col, -0.5));
  for (const c of cells) {
    p.rect(c.x, c.y, k, k, c.col);
    if (!c.on(0, 1)) p.rect(c.x, c.y + k - edge, k, edge, shade(c.col, -0.25));
    if (!c.on(1, 0)) p.rect(c.x + k - edge, c.y, edge, k, shade(c.col, -0.15));
    if (!c.on(-1, 0)) p.rect(c.x, c.y, edge, k, shade(c.col, 0.4));
    if (!c.on(0, -1)) p.rect(c.x, c.y, k, edge, shade(c.col, 0.7));
  }
}

/** Zentrierte Zeile mit Schatten */
function line(p: Picture, s: string, x: number, y: number, k: number, col: string): void {
  const left = Math.round(x - textW(s, k) / 2);
  glyphs(p.pen(left, y + k, 1), s, 0, 0, k, C.ink); glyphs(p.pen(left + k, y + k, 1), s, 0, 0, k, C.ink);
  glyphs(p.pen(left, y, 1), s, 0, 0, k, col);
}

const figure = (p: Picture, avatar: number, emote: Emote, t: number, x: number, y: number, k: number) => p.sprite(FIGURE.w, FIGURE.h, q => drawFigure(q, avatar, emote, t), { x, y, k });
const card = (p: Picture, r: number, s: number, at: Place) => p.sprite(48, 64, q => drawCard(q, { id: 0, r, s }, 'special', null), at, at.k * 2);

const SLOGAN = 'Einer verliert immer.', CHEERS = 0.8, RAGE = 1.15;

{ // Vorschau: wenige große Formen, sie wird im Chat nur daumengroß angezeigt
  const p = new Picture(1200, 630);
  felt(p, 3);
  title(p, 600, 54, 18);
  line(p, SLOGAN, 600, 218, 6, C.cream);
  ([[2, 1], [8, 3], [7, 2], [10, 0], [15, 0]] as const).forEach(([r, s], i) => { const off = i - 2; card(p, r, s, { x: 600 + off * 92, y: 446 + off * off * 7, k: 4, rz: off * 0.12 }); });
  figure(p, 0, 'prost', CHEERS, 188, 462, 5);
  figure(p, 1, 'wuetend', RAGE, 1012, 462, 5);
  await p.save('src/client/static/vorschau.png');
}

{ // README: der ganze Stammtisch, einer hat verloren
  const p = new Picture(1280, 480);
  felt(p, 3);
  title(p, 640, 48, 18);
  line(p, SLOGAN, 640, 210, 5, C.cream);
  [0, 3, 2, 4, 6, 1, 5].forEach((avatar, i) => figure(p, avatar, avatar === 4 ? 'wuetend' : 'prost', avatar === 4 ? RAGE : CHEERS + (i % 3) * 0.06, 640 + (i - 3) * 174, 366, 3));
  await p.save('docs/banner.png');
}

{ // Sonderkarten auf durchsichtigem Grund, passt zu hellem und dunklem GitHub
  const p = new Picture(1280, 292);
  ([[2, 1], [3, 3], [7, 2], [8, 3], [10, 0], [15, 0]] as const).forEach(([r, s], i) => p.sprite(48, 64, q => drawCard(q, { id: 0, r, s }, 'special', null), { x: 640 + (i - 2.5) * 208, y: 146, k: 4, rz: i % 2 ? 0.05 : -0.05 }));
  await p.save('docs/karten.png');
}

{ // Knopf wie im Spiel (render/widgets.ts)
  const p = new Picture(420, 92);
  p.rect(0, 0, 420, 92, C.ink); p.rect(4, 4, 412, 72, C.amber); p.rect(4, 4, 412, 4, shade(C.amber, 0.35)); p.rect(4, 72, 412, 4, shade(C.amber, -0.3));
  const label = 'Jetzt spielen';
  glyphs(p.pen(Math.round(210 - textW(label, 5) / 2), 23, 1), label, 0, 0, 5, C.ink);
  await p.save('docs/spielen.png');
}
