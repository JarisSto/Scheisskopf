import { MODE_NAME } from '../../shared/modes.ts';
import type { ListedRoom } from '../../shared/protocol.ts';
import { app } from '../app.ts';
import { online, request } from '../net/online.ts';
import { art } from '../render/art.ts';
import { fit, text, textW } from '../render/font.ts';
import { C } from '../render/palette.ts';
import { size, ui } from '../render/stage.ts';
import { box, button, panel } from '../render/widgets.ts';

let page = 0;

/** Spieleliste: in offene Lobbys einsteigen, bei allen anderen zuschauen */
export function drawGames(): void {
  const { W, H, big, tap } = size, bh = big ? tap : 18, row = Math.max(28, bh + 6) + 4, w = Math.min(W - 8, 320), chrome = 62 + bh;
  const list = online.rooms ?? [], fits = Math.max(1, Math.min(6, Math.floor((H - 12 - chrome) / row))), pages = Math.max(1, Math.ceil(list.length / fits));
  page = Math.min(page, pages - 1);
  const { x, y } = panel(w, chrome + fits * row);
  text(ui, 'Alle Spiele', W / 2, y + 10, { k: 2, a: 0.5, col: C.amber });
  if (!list.length) text(ui, online.rooms ? 'Gerade läuft kein Spiel' : 'Lade Spiele', W / 2, y + 34 + Math.round((fits * row) / 2) - 8, { a: 0.5, col: C.sand });
  const named = online.name.trim().length > 1;
  list.slice(page * fits, (page + 1) * fits).forEach((room, i) => drawRoom(room, x + 8, y + 32 + i * row, w - 16, row - 4, bh, named));

  const by = y + chrome + fits * row - bh - 9, side = big ? tap : 24;
  const note = online.busy ? 'Verbinde' : online.error || (named ? '' : 'Gib zuerst deinen Namen ein');
  text(ui, fit(note, w - 16), W / 2, by - 12, { a: 0.5, col: online.busy ? C.sand : C.skin });
  button(x + 8, by, big ? 100 : 80, bh, 'Zurück', () => { app.screen = 'online'; online.error = ''; }, { col: C.green });
  if (pages < 2) return;
  const r = x + w - 8;
  button(r - side, by, side, bh, '>', () => { page++; }, { on: page < pages - 1 });
  text(ui, `${page + 1}/${pages}`, r - side - 18, by + Math.round((bh - 7) / 2), { a: 0.5, col: C.sand });
  button(r - 2 * side - 36, by, side, bh, '<', () => { page--; }, { on: page > 0 });
}

function drawRoom(room: ListedRoom, x: number, y: number, w: number, h: number, bh: number, named: boolean): void {
  const open = room.status === 'lobby' && room.seats < room.max, bw = 78, top = y + Math.round((h - 20) / 2);
  box(x, y, w, h, '#1b1626');
  text(ui, fit(room.host, w - bw - 50), x + 8, top + 1, { col: C.cream });
  const info = `${MODE_NAME[room.mode]}, ${room.status === 'game' ? `läuft, ${room.seats} Spieler` : `${room.seats}/${room.max}`}`;
  text(ui, fit(info, w - bw - 18), x + 8, top + 12, { col: open ? C.leaf : C.sand });
  if (room.watchers) {
    const s = String(room.watchers), ex = x + w - bw - 14 - textW(s);
    text(ui, s, ex, top + 1, { col: C.sand });
    art(ui, 'eye', ex - 14, top + 1, 1, C.sand, '#1b1626');
  }
  const label = room.mine ? 'Zurück' : open ? 'Beitreten' : 'Zuschauen';
  button(x + w - bw - 4, y + Math.round((h - bh) / 2) - 1, bw, bh, label, () => request({ type: open || room.mine ? 'join' : 'watch', name: room.host }), { on: named && !online.busy, col: room.mine ? C.amber : open ? C.leaf : C.blue, small: true });
}
