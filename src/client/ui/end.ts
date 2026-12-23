import { titleOf } from '../../shared/arschloch/rules.ts';
import { MODE_NAME } from '../../shared/modes.ts';
import type { TableView } from '../../shared/protocol.ts';
import { nameOf, resultOf, watching } from '../app.ts';
import { leave, startLocalGame } from '../controller.ts';
import { isHost, online, request } from '../net/online.ts';
import { art } from '../render/art.ts';
import { text } from '../render/font.ts';
import { C } from '../render/palette.ts';
import { size, ui } from '../render/stage.ts';
import { button, panel } from '../render/widgets.ts';
import { panelEye } from './watchers.ts';

export function drawEnd(view: TableView): void {
  const { me } = view, g = resultOf(view), title = MODE_NAME[view.mode], draw = g.loser < 0, n = g.ranking.length;
  const { W } = size, bh = size.big ? size.tap : 18, h = 56 + bh + g.ranking.length * 15, { x, y } = panel(Math.min(size.big ? 274 : 250, W - 8), h), lost = !draw && g.loser === me;
  text(ui, watching(view) ? 'Partie vorbei' : lost ? `Du ${title}!` : view.arschloch ? `${titleOf(g.ranking.indexOf(me), n)}!` : draw ? 'Unentschieden' : g.ranking[0] === me ? 'Gewonnen!' : 'Davongekommen', W / 2, y + 12, { k: 2, a: 0.5, col: lost ? C.red : C.amber });
  g.ranking.forEach((seat, i) => {
    const yy = y + 38 + i * 15;
    text(ui, `${i + 1}.`, x + 50, yy, { a: 1, col: C.sand });
    text(ui, nameOf(view, seat), x + 58, yy, { col: seat === me ? C.amber : C.cream });
    if (seat === g.loser) { art(ui, 'head', x + 128, yy - 4, 1, C.copper, C.amber); text(ui, title, x + 148, yy, { col: C.skin }); }
    else if (view.arschloch) text(ui, titleOf(i, n), x + 148, yy, { col: i ? C.sand : C.amber });
  });
  panelEye(x, y, Math.min(size.big ? 274 : 250, W - 8));
  const by = y + h - bh - 9;
  if (!online.room) {
    button(W / 2 - 86, by, 82, bh, 'Nochmal', startLocalGame, { main: true });
    button(W / 2 + 4, by, 82, bh, 'Menü', leave, { col: C.green });
  } else if (isHost()) {
    button(W / 2 - 112, by, 72, bh, 'Nochmal', () => request({ type: 'start' }), { main: true });
    button(W / 2 - 36, by, 72, bh, 'Lobby', () => request({ type: 'lobby' }), { col: C.green });
    button(W / 2 + 40, by, 72, bh, 'Verlassen', leave, { col: C.wine });
  } else {
    text(ui, 'Warte auf den Host', W / 2 - 112, by + Math.round((bh - 7) / 2), { col: C.sand });
    button(W / 2 + 40, by, 72, bh, 'Verlassen', leave, { col: C.wine });
  }
}
