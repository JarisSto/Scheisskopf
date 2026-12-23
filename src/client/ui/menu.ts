import { maxPlayers, minPlayers, MODE_NAME, MODES } from '../../shared/modes.ts';
import type { Mode } from '../../shared/protocol.ts';
import { decksFor } from '../../shared/rules.ts';
import { app, calm } from '../app.ts';
import { announceMode } from '../audio.ts';
import { openOverlay, startLocalGame } from '../controller.ts';
import { CardView } from '../render/cardView.ts';
import { text } from '../render/font.ts';
import { drawLogo, hideLogo, lineW, logoH } from '../render/logo.ts';
import { C } from '../render/palette.ts';
import { size, ui } from '../render/stage.ts';
import { box, button, mouse } from '../render/widgets.ts';

const SHOWCASE: Record<Mode, CardView[]> = {
  scheisskopf: [[15, 0], [10, 0], [7, 2], [13, 1], [3, 3], [8, 0], [2, 2], [14, 2]].map(([r, s]) => new CardView(0, 0, { id: -1, r: r!, s: s! })),
  durak: [[6, 2], [9, 0], [11, 3], [12, 0], [13, 2], [6, 1], [10, 1], [14, 1]].map(([r, s]) => new CardView(0, 0, { id: -1, r: r!, s: s! }, s === 1 ? 'trump' : 'plain')),
  arschloch: [[3, 3], [7, 0], [7, 2], [11, 1], [12, 3], [13, 0], [14, 2], [2, 1]].map(([r, s]) => new CardView(0, 0, { id: -1, r: r!, s: s! }, 'plain')),
};

// Erst sichtbar, wenn das Menü sie auffächert
for (const v of Object.values(SHOWCASE).flat()) v.place(false, 0);

let shown = 0;

function setMode(mode: Mode): void {
  announceMode(mode);
  if (mode === app.mode) return;
  SHOWCASE[app.mode].forEach((v, i) => v.place(false, i));
  app.mode = mode; shown = 0;
  app.opponents = Math.max(minPlayers(mode) - 1, Math.min(app.opponents, maxPlayers(mode) - 1));
}

/** Schriftzug im Menü, auf dem Handy auf zwei Zeilen. split: ab hier bernsteinfarben */
const TITLE: Record<Mode, { wide: string[]; narrow: string[]; split: number }> = {
  scheisskopf: { wide: ['SCHEIẞKOPF'], narrow: ['SCHEIẞ', 'KOPF'], split: 6 },
  durak: { wide: ['DURAK'], narrow: ['DURAK'], split: 3 },
  arschloch: { wide: ['ARSCHLOCH'], narrow: ['ARSCH', 'LOCH'], split: 5 },
};

/** Kartenfächer am unteren Rand, hebt die Karte unter der Maus an */
export function updateShowcase(visible: boolean, dt: number): void {
  const opening = visible && !shown;
  shown = visible ? shown + dt : 0;
  if (!visible) hideLogo();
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

export function drawMenu(): void {
  const { W, H, big, tall, tap } = size, { mode } = app, title = TITLE[mode];
  // Handy quer: Titel links, Knöpfe rechts. Sonst steht der Titel über den Knöpfen.
  const beside = big && !tall, w = tall ? Math.min(W - 24, 320) : beside ? 262 : 140, h = big ? tap : 22;
  const tabH = big ? tap : 16, deckH = 20, dealH = big ? tap + 6 : 24, rowH = big ? tap : 18, gap = big ? 8 : 5;
  const column = tabH + gap + h + deckH + dealH + gap + 2 + rowH;
  const lines = big ? title.narrow : title.wide, wide = Math.max(...lines.map(lineW)), rows = logoH(lines.length);
  const headK = tall ? 4 : 3, headH = headK * 14, floor = H - 52;

  let x: number, y: number, k: number, lx: number, top: number;
  if (beside) {
    const room = W - w - 24;
    x = W - w - 14; y = Math.max(6, Math.round((floor - column) / 2));
    k = Math.max(3, Math.min(9, Math.floor((room - 24) / wide), Math.floor((floor - headH - 26) / rows)));
    lx = 10 + room / 2; top = Math.max(8, Math.round((floor - headH - 10 - rows * k) / 2));
  } else if (tall) {
    k = Math.max(3, Math.min(11, Math.floor((W - 36) / wide), Math.floor((floor - column - headH - 52) / rows)));
    const all = headH + 10 + rows * k + 24 + column;
    x = (W - w) / 2; lx = W / 2; top = Math.max(8, Math.round((floor - all) * 0.45)); y = top + all - column;
  } else {
    k = Math.max(3, Math.min(8, Math.floor((W - 40) / 58), Math.floor((H - 200) / 12)));
    x = (W - w) / 2; lx = W / 2; y = Math.round(H / 2) - 6; top = y - 18 - rows * k - 10 - headH;
  }
  drawLogo({ lines, split: title.split, x: lx, y: top + headH + 10 + (rows * k) / 2, k, head: { x: lx, y: top + headH / 2, k: headK }, shown });

  const mid = x + w / 2, tabs = Math.max(w, 204), tab = Math.floor((tabs - 8) / 3), most = maxPlayers(mode) - 1, least = minPlayers(mode) - 1, tk = big ? 2 : 1;
  MODES.forEach((m, i) => button(mid - tabs / 2 + i * (tab + 4), y, tab, tabH, MODE_NAME[m], () => setMode(m), { col: m === mode ? C.leaf : C.plum, small: tab < 130 }));
  y += tabH + gap;
  box(x, y, w, h, C.plum);
  text(ui, `${app.opponents} Gegner`, mid, y + Math.round((h - 7 * tk) / 2), { a: 0.5, k: tk });
  button(x, y, h, h, '<', () => { app.opponents = Math.max(least, app.opponents - 1); }, { on: app.opponents > least });
  button(x + w - h, y, h, h, '>', () => { app.opponents = Math.min(most, app.opponents + 1); }, { on: app.opponents < most });
  y += h;
  const decks = decksFor(app.opponents + 1);
  text(ui, mode === 'durak' ? '36 Karten, nur Nachbarn legen nach' : mode === 'arschloch' ? '52 Karten, die 2 ist die höchste' : decks === 'vote' ? 'Abstimmung: 1 oder 2 Decks' : decks === 1 ? '1 Deck' : '2 Decks', mid, y + 8, { a: 0.5, col: C.sand, line: C.ink });
  y += deckH;
  button(x, y, w, dealH, 'Karten geben', startLocalGame, { main: true });
  y += dealH + gap + 2;
  const gear = big ? Math.max(40, tap) : 18, half = Math.floor((w - gear - 8) / 2);
  button(x, y, half, rowH, 'Online', () => { app.screen = 'online'; }, { col: C.blue });
  button(x + half + 4, y, w - half - gear - 8, rowH, 'Regeln', () => openOverlay('rules'), { col: C.green });
  button(x + w - gear, y, gear, rowH, 'Einstellungen', () => openOverlay('settings'), { col: C.plum, icon: 'gear' });
}
