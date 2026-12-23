import { maxPlayers, MODE_NAME, MODES } from '../../shared/modes.ts';
import type { Mode } from '../../shared/protocol.ts';
import { decksFor } from '../../shared/rules.ts';
import { app, calm } from '../app.ts';
import { announceMode } from '../audio.ts';
import { openOverlay, startLocalGame } from '../controller.ts';
import { art } from '../render/art.ts';
import { CardView } from '../render/cardView.ts';
import { GLYPHS, glyphs, text, textW } from '../render/font.ts';
import { C, shade } from '../render/palette.ts';
import { size, ui } from '../render/stage.ts';
import { box, button, mouse } from '../render/widgets.ts';

const SHOWCASE: Record<Mode, CardView[]> = {
  scheisskopf: [[15, 0], [10, 0], [7, 2], [13, 1], [3, 3], [8, 0], [2, 2], [14, 2]].map(([r, s]) => new CardView(0, 0, { id: -1, r: r!, s: s! })),
  durak: [[6, 2], [9, 0], [11, 3], [12, 0], [13, 2], [6, 1], [10, 1], [14, 1]].map(([r, s]) => new CardView(0, 0, { id: -1, r: r!, s: s! }, s === 1 ? 'trump' : 'plain')),
};

// Erst sichtbar, wenn das Menü sie auffächert
for (const v of Object.values(SHOWCASE).flat()) v.place(false, 0);

let shown = 0;

function setMode(mode: Mode): void {
  announceMode(mode);
  if (mode === app.mode) return;
  SHOWCASE[app.mode].forEach((v, i) => v.place(false, i));
  app.mode = mode; shown = 0;
  app.opponents = Math.min(app.opponents, maxPlayers(mode) - 1);
}

/** Kartenfächer am unteren Rand, hebt die Karte unter der Maus an */
export function updateShowcase(visible: boolean, dt: number): void {
  const opening = visible && !shown;
  shown = visible ? shown + dt : 0;
  const showcase = SHOWCASE[app.mode], { W, H } = size, n = showcase.length, gap = Math.min(46, (W - 70) / (n - 1)), mid = (n - 1) / 2;
  const at = (i: number) => W / 2 + (i - mid) * gap;
  const hot = !visible || app.overlay || mouse.y < H - 46 ? -1 : showcase.findIndex((_, i) => Math.abs(mouse.x - at(i)) <= gap / 2);
  showcase.forEach((v, i) => {
    const off = i - mid, up = i === hot ? 18 : 0;
    v.target = { x: at(i), y: H - 6 + off * off * 1.6 - up, rz: i === hot ? 0 : -off * 0.06, o: i };
    if (!visible) { v.place(false, i); return; }
    if (opening) { v.x = W / 2; v.y = H + 90; v.ry = Math.PI; v.place(false, i); }
    if (calm) { v.x = v.target.x; v.y = v.target.y; }
    if (shown > i * 0.06 || calm) v.step(dt, app.now);
    if (i === hot && was !== hot) v.shine();
  });
  was = hot;
}
let was = -1;

/** Schriftzug mit Tiefe. Die Buchstaben fallen beim Öffnen herein, danach läuft ab und zu ein Glanz darüber. */
function logo(y: number, k: number): void {
  const word = app.mode === 'durak' ? 'DURAK' : 'SCHEIẞKOPF', split = app.mode === 'durak' ? 2 : 5, x0 = Math.round((size.W - textW(word, k)) / 2), letters: { ch: string; x: number; y: number }[] = [];
  let x = x0;
  [...word].forEach((ch, i) => {
    const t = calm ? 1 : Math.max(0, Math.min(1, (shown - 0.1 - i * 0.05) / 0.45)), e = 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2;
    letters.push({ ch, x, y: Math.round(y - (1 - e) * (y + 60)) });
    x += (GLYPHS[ch]!.w + 1) * k;
  });
  const deep = Math.max(3, k);
  for (const l of letters) for (let d = deep + 2; d > 0; d--) for (const s of [-2, 0, 2]) glyphs(ui, l.ch, l.x + s, l.y + d, k, d > deep ? C.ink : C.brown);
  for (const l of letters) for (const s of [-2, 2]) { glyphs(ui, l.ch, l.x + s, l.y, k, C.brown); glyphs(ui, l.ch, l.x, l.y + s, k, C.brown); }
  const sweep = calm ? -99 : ((shown - 1) % 5) * 420;
  letters.forEach((l, i) => {
    const col = i > split ? C.amber : C.cream, g = GLYPHS[l.ch]!;
    g.rows.forEach((bits, row) => {
      for (let c = 0; c < g.w; c++) if (bits & (16 >> (c + g.l))) {
        const px = l.x + c * k, lit = shown > 1 && Math.abs(px - x0 + row * k * 0.5 - sweep) < k * 1.5;
        ui.fillStyle = lit ? '#ffffff' : row < 3 ? shade(col, 0.25) : row > 4 ? shade(col, -0.12) : col;
        ui.fillRect(px, l.y + row * k, k, k);
      }
    });
  });
}

export function drawMenu(): void {
  const { W, H } = size, k = Math.max(3, Math.min(7, Math.floor((W - 30) / 58))), big = size.tall, cy = Math.round(H / 2) - (big ? 20 : 6), y = cy + (big ? size.tap + 10 : 21);
  art(ui, 'head', W / 2 - 24, cy - 60 - k * 9, 3, C.copper, C.amber);
  logo(cy - k * 9 - 8, k);
  // Im Hochformat fingergroß
  const w = big ? 210 : 124, x = W / 2 - w / 2, h = big ? size.tap : 22, wide = big ? 84 : 50, gear = big ? 40 : 18;
  const tab = big ? 103 : 60;
  MODES.forEach((mode, i) => button(W / 2 + (i ? 2 : -tab - 2), cy, tab, big ? size.tap : 16, MODE_NAME[mode], () => setMode(mode), { col: mode === app.mode ? C.leaf : C.plum }));
  const most = maxPlayers(app.mode) - 1;
  box(x, y, w, h, C.plum);
  text(ui, `${app.opponents} Gegner`, W / 2, y + Math.round((h - 7) / 2), { a: 0.5 });
  button(x, y, h, h, '<', () => { app.opponents = Math.max(1, app.opponents - 1); }, { on: app.opponents > 1 });
  button(x + w - h, y, h, h, '>', () => { app.opponents = Math.min(most, app.opponents + 1); }, { on: app.opponents < most });
  const decks = decksFor(app.opponents + 1);
  text(ui, app.mode === 'durak' ? '36 Karten, nur Nachbarn legen nach' : decks === 'vote' ? 'Abstimmung: 1 oder 2 Decks' : decks === 1 ? '1 Deck' : '2 Decks', W / 2, y + h + 6, { a: 0.5, col: C.sand, line: C.ink });
  const deal = y + h + 20, row = deal + (big ? h + 14 : 31);
  button(x, deal, w, big ? h + 6 : 24, 'Karten geben', startLocalGame, { main: true });
  button(x, row, wide, big ? h : 18, 'Online', () => { app.screen = 'online'; }, { col: C.blue });
  button(x + wide + 4, row, w - wide - gear - 8, big ? h : 18, 'Regeln', () => openOverlay('rules'), { col: C.green });
  button(x + w - gear, row, gear, big ? h : 18, 'Einstellungen', () => openOverlay('settings'), { col: C.plum, icon: 'gear' });
}
