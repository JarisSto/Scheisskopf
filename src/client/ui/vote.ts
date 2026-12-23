import type { TableView } from '../../shared/protocol.ts';
import { nameOf, watching } from '../app.ts';
import { send } from '../controller.ts';
import { text } from '../render/font.ts';
import { C } from '../render/palette.ts';
import { portrait } from '../render/portraits.ts';
import { size, ui } from '../render/stage.ts';
import { button, panel } from '../render/widgets.ts';
import { panelEye } from './watchers.ts';

export function drawVote(view: TableView): void {
  const { W } = size, w = Math.min(270, W - 8), { x, y } = panel(w, size.big ? 132 + size.tap : 150), n = view.seats.length, bw = size.big ? 110 : 84, bh = size.big ? size.tap : 20;
  text(ui, 'Abstimmung', W / 2, y + 12, { k: 2, a: 0.5, col: C.amber });
  text(ui, `${n} Spieler: Mit wie vielen Decks?`, W / 2, y + 36, { a: 0.5 });
  view.seats.forEach((s, i) => {
    const cx = W / 2 + (i - (n - 1) / 2) * 46, v = view.votes[i];
    portrait(ui, cx - 12, y + 52, s.avatar);
    text(ui, nameOf(view, i), cx, y + 80, { a: 0.5, col: C.sand });
    if (v) text(ui, String(v), cx, y + 91, { a: 0.5, k: 2, col: v === 2 ? C.leaf : C.teal });
  });
  panelEye(x, y, w);
  if (!watching(view) && !view.votes[view.me]) {
    button(W / 2 - bw - 4, y + 118, bw, bh, '1 Deck', () => send({ type: 'vote', decks: 1 }), { col: C.teal });
    button(W / 2 + 4, y + 118, bw, bh, '2 Decks', () => send({ type: 'vote', decks: 2 }), { col: C.leaf });
  } else if (!view.votes.includes(null)) {
    const two = view.votes.filter(v => v === 2).length * 2 > n;
    text(ui, `${two ? '2 Decks' : '1 Deck'} gewinnt!`, W / 2, y + 124, { a: 0.5, col: C.amber });
  } else text(ui, 'Warte auf die anderen', W / 2, y + 124, { a: 0.5, col: C.sand });
}
