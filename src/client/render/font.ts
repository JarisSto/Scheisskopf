import { C } from './palette.ts';

type Ctx = CanvasRenderingContext2D;

/** Pixelschrift 5x7: je Zeile eine Ziffer zur Basis 32 */
const FONT: Record<string, string> = {
  A: 'ehhvhhh', B: 'uhhuhhu', C: 'ehggghe', D: 'uhhhhhu', E: 'vgguggv', F: 'vgguggg', G: 'ehgnhhe', H: 'hhhvhhh', I: 'e44444e',
  J: '72222ic', K: 'hikokih', L: 'ggggggv', M: 'hrllhhh', N: 'hpljhhh', O: 'ehhhhhe', P: 'uhhuggg', Q: 'ehhhlid', R: 'uhhukih',
  S: 'fgge11u', T: 'v444444', U: 'hhhhhhe', V: 'hhhhha4', W: 'hhhllla', X: 'hha4ahh', Y: 'hha4444', Z: 'v1248gv',
  'Ä': 'a0ehvhh', 'Ö': 'a0ehhhe', 'Ü': 'a0hhhhe', 'ẞ': 'ehikihm',
  0: 'ehjlphe', 1: '4c4444e', 2: 'eh1248v', 3: 'v2421he', 4: '26aiv22', 5: 'vgu11he', 6: '68guhhe', 7: 'v124888', 8: 'ehhehhe', 9: 'ehhf12c',
  '.': '00000oo', ',': '0000048', '!': '4444404', '?': 'eh12404', ':': '0oo0oo0', '-': '000e000', '+': '044v440', '/': '01248g0',
  '(': '2488842', ')': '8422248', '>': '8421248', '<': '248g842', '×': '00a4a00'
};
export const GLYPHS: Record<string, { rows: number[]; l: number; w: number }> = {};
for (const [ch, s] of Object.entries(FONT)) {
  const rows = [...s].map(c => parseInt(c, 32)), any = rows.reduce((a, b) => a | b, 0);
  let l = 0, r = 4;
  while (!(any & (16 >> l))) l++;
  while (!(any & (16 >> r))) r--;
  GLYPHS[ch] = { rows, l, w: r - l + 1 };
}

const up = (s: string) => s.replace(/ß/g, 'ẞ').toUpperCase();
export const textW = (s: string, k = 1) => [...up(s)].reduce((a, ch) => a + (GLYPHS[ch] ? GLYPHS[ch].w + 1 : 3) * k, -k);

export function glyphs(ctx: Ctx, s: string, x: number, y: number, k: number, col: string): void {
  ctx.fillStyle = col;
  for (const ch of up(s)) {
    const g = GLYPHS[ch]; if (!g) { x += 3 * k; continue; }
    g.rows.forEach((b, j) => { for (let i = 0; i < g.w; i++) if (b & (16 >> (i + g.l))) ctx.fillRect(x + i * k, y + j * k, k, k); });
    x += (g.w + 1) * k;
  }
}

export interface TextOptions { k?: number; col?: string; /** 0 = linksbündig, .5 = zentriert, 1 = rechts */ a?: number; line?: string | null }

const cache = new Map<string, HTMLCanvasElement>();
export function text(ctx: Ctx, s: string, x: number, y: number, { k = 1, col = C.cream, a = 0, line = null }: TextOptions = {}): void {
  const key = s + '|' + k + col + line; let c = cache.get(key);
  if (!c) {
    if (cache.size > 600) cache.clear();
    c = document.createElement('canvas'); c.width = Math.max(1, textW(s, k)) + 2 * k; c.height = 9 * k;
    const q = c.getContext('2d')!;
    if (line) for (const [dx, dy] of k > 1 ? [[0, 1], [2, 1], [1, 0], [1, 2], [2, 2]] : [[1, 2], [2, 2]]) glyphs(q, s, dx * k, dy * k, k, line);
    glyphs(q, s, k, k, k, col); cache.set(key, c);
  }
  ctx.drawImage(c, Math.round(x - k - (c.width - 2 * k) * a), Math.round(y - k));
}

/** Text auf eine Breite kürzen */
export function fit(s: string, w: number): string {
  if (textW(s) <= w) return s;
  while (s && textW(s + '.') > w) s = s.slice(0, -1);
  return s + '.';
}

export function wrap(s: string, w: number): string[] {
  const out: string[] = []; let l = '';
  for (const word of s.split(' ')) { const t = l ? l + ' ' + word : word; if (textW(t) > w && l) { out.push(l); l = word; } else l = t; }
  out.push(l); return out;
}
