import { size } from '../render/stage.ts';

/** Feste Punkte des Tisches in Spielpixeln */
export const layout = {
  /** Mitte oben der Gegnerplätze; Index = Abstand zum eigenen Platz, 0 ist man selbst */
  opp: [] as { x: number; y: number }[],
  pile: { x: 0, y: 0 }, draw: { x: 0, y: 0 },
  hand: { l: 0, r: 0, y: 0 },
  own: { x: 0, y: 0, step: 0 },
  msgY: 0, buttonY: 0,
  /** Oberkante der Holzablage */
  rail: 0,
};

/** Der eigene Platz ist immer 0, die anderen folgen in Zugreihenfolge */
export const relativeSeat = (seat: number, me: number, n: number) => (seat - me + n) % n;

export function updateLayout(players: number): void {
  const { W, H, tall, tap } = size, n = players - 1;
  const per = Math.min(n, Math.floor(W / 84)), rows = Math.ceil(n / per);
  layout.opp = [{ x: 0, y: 0 }];
  for (let i = 0; i < n; i++) {
    const row = Math.floor(i / per), inRow = row < rows - 1 ? per : n - per * (rows - 1), step = Math.min(150, W / inRow);
    layout.opp.push({ x: Math.round(W / 2 + ((i % per) - (inRow - 1) / 2) * step), y: 6 + row * 72 });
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
  layout.pile = { x: Math.round(W / 2) + 18, y: Math.round((6 + rows * 72 + bottom) / 2) - 5 };
  layout.draw = { x: layout.pile.x - (W > 400 ? 150 : 104), y: layout.pile.y };
}
