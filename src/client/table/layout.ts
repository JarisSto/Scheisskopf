import type { TableView } from '../../shared/protocol.ts';
import { size } from '../render/stage.ts';

/** Feste Punkte des Tisches in Spielpixeln */
export const layout = {
  /** Mitte oben der Gegnerplätze; Index = Abstand zum eigenen Platz, 0 ist man selbst */
  opp: [] as { x: number; y: number }[],
  pile: { x: 0, y: 0 }, draw: { x: 0, y: 0, s: 1 },
  /** Durak: Raster der Angriffe, Mitte ist pile */
  pairs: { step: 72, cols: 6 },
  hand: { l: 0, r: 0, y: 0 },
  own: { x: 0, y: 0, step: 0 },
  msgY: 0, buttonY: 0,
  /** Oberkante der Holzablage */
  rail: 0,
};

/** Der eigene Platz ist immer 0, die anderen folgen in Zugreihenfolge. Zuschauer (-1) haben alle Spieler gegenüber. */
export const relativeSeat = (seat: number, me: number, n: number) => (me < 0 ? seat + 1 : (seat - me + n) % n);

export function updateLayout({ mode, me, seats }: Pick<TableView, 'mode' | 'me' | 'seats'>): void {
  const { W, H, tall, tap } = size, watch = me < 0, n = seats.length - (watch ? 0 : 1);
  const per = Math.min(n, Math.floor(W / 84)), rows = Math.ceil(n / per);
  const flat = mode !== 'scheisskopf', oppH = flat ? 50 : 72; // nur bei Scheißkopf liegen Karten vor den Gegnern
  layout.opp = [{ x: 0, y: 0 }];
  for (let i = 0; i < n; i++) {
    const row = Math.floor(i / per), inRow = row < rows - 1 ? per : n - per * (rows - 1), step = Math.min(150, W / inRow);
    layout.opp.push({ x: Math.round(W / 2 + ((i % per) - (inRow - 1) / 2) * step), y: 6 + row * oppH });
  }
  if (flat) {
    layout.hand = { l: 8, r: tall ? W - 8 : W - 94, y: H - 38 };
    layout.rail = H - 80; layout.msgY = H - (tall ? 94 : 96); layout.buttonY = tall ? H - 102 - tap : H - 34;
    if (watch) clearRail();
    if (mode === 'arschloch') {
      // Kein Nachziehstapel: Der Stich liegt in der Mitte, ausgeteilt wird von dort
      layout.pile = { x: Math.round(W / 2), y: Math.round((6 + rows * oppH + (tall ? layout.buttonY - 2 : layout.msgY)) / 2) };
      layout.draw = { ...layout.pile, s: 1 };
      return;
    }
    const s = tall ? 0.5 : 1, room = tall ? 56 : 98, cols = tall ? 3 : 6, step = Math.min(72, Math.floor((W - room - 4) / cols)), half = (step * cols) / 2;
    const x = Math.max(Math.round(W / 2), room + half), y = Math.round((6 + rows * oppH + (tall ? layout.buttonY - 2 : layout.msgY)) / 2);
    layout.pairs = { step, cols }; layout.pile = { x, y }; layout.draw = { x: x - half - (tall ? 32 : 58), y, s };
    return;
  }
  let bottom: number;
  if (tall) {
    layout.own = { x: Math.round(W / 2), y: H - 122, step: 52 };
    layout.hand = { l: 4, r: W - 4, y: H - 38 };
    layout.msgY = H - 172; layout.buttonY = H - 180 - tap; layout.rail = H - 158; bottom = layout.buttonY - 2;
  } else {
    const step = W > 560 ? 46 : 30;
    layout.own = { x: 30 + step, y: H - 38, step };
    layout.hand = { l: 64 + 2 * step, r: W - 94, y: H - 38 };
    layout.msgY = bottom = H - 96; layout.buttonY = H - 34; layout.rail = H - 80;
  }
  if (watch) { clearRail(); bottom = tall ? layout.buttonY - 2 : layout.msgY; }
  layout.pile = { x: Math.round(W / 2) + 18, y: Math.round((6 + rows * 72 + bottom) / 2) - 5 };
  layout.draw = { x: layout.pile.x - (W > 400 ? 150 : 104), y: layout.pile.y, s: 1 };
}

/** Zuschauer haben keine Karten: Die Ablage fällt weg, der Tisch reicht bis unten */
function clearRail(): void {
  const { W, H, tall, tap } = size;
  layout.rail = H; layout.hand = { l: 0, r: W, y: H };
  layout.buttonY = tall ? H - 8 - tap : H;
  layout.msgY = tall ? layout.buttonY - 18 : H - 20;
}

/** Durak: Mitte der i-ten Angriffskarte. Die Karte, die sie schlägt, liegt etwas rechts darunter. */
export function pairPos(i: number, count: number): { x: number; y: number } {
  const { step, cols } = layout.pairs, row = Math.floor(i / cols), rows = Math.ceil(count / cols), inRow = Math.min(cols, count - row * cols);
  return { x: Math.round(layout.pile.x - 7 + ((i % cols) - (inRow - 1) / 2) * step), y: Math.round(layout.pile.y - 4 + (row - (rows - 1) / 2) * 78) };
}
