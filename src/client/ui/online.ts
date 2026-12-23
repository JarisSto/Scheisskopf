import type { RoomInfo } from '../../shared/protocol.ts';
import { maxPlayers, minPlayers, MODE_NAME, MODES } from '../../shared/modes.ts';
import { app } from '../app.ts';
import { isHost, leaveRoom, NAME_MAX, online, request, setName } from '../net/online.ts';
import { fit, text, textW } from '../render/font.ts';
import { C } from '../render/palette.ts';
import { portrait } from '../render/portraits.ts';
import { size, ui } from '../render/stage.ts';
import { box, button, field, panel } from '../render/widgets.ts';
import { panelEye } from './watchers.ts';

let seats = 4, hostName = '';

const line = (x: number, y: number, w: number) => { ui.fillStyle = C.brown; ui.fillRect(x, y, w, 1); };

/** Name eingeben, dann hosten oder beitreten. Auf dem Handy sind Felder und Knöpfe fingergroß. */
export function drawOnline(): void {
  const c = size.big ? size.tap : 19, w = Math.min(size.tall ? 290 : 270, size.W - 8), h = 129 + 4 * c, { x, y } = panel(w, h);
  const l = x + 12, r = x + w - 12, half = Math.round((w - 32) / 2);
  const most = maxPlayers(app.mode), least = minPlayers(app.mode);
  seats = Math.max(least, Math.min(seats, most));
  const named = online.name.trim().length > 1, on = named && !online.busy;
  const join = () => { if (named && hostName.trim() && !online.busy) request({ type: 'join', name: hostName }); };
  text(ui, 'Online spielen', size.W / 2, y + 10, { k: 2, a: 0.5, col: C.amber });

  text(ui, 'Dein Name', l, y + 33, { col: C.sand });
  field('name', l, y + 43, w - 24, c, { value: online.name, max: NAME_MAX, hint: 'Hier tippen', label: 'Dein Name', onInput: setName });

  const own = y + 50 + c;
  line(l, own, w - 24);
  text(ui, `${MODE_NAME[app.mode]} hosten: max. Spieler`, l, own + 7, { col: C.sand });
  box(l, own + 18, half, c + 1, C.ink);
  text(ui, String(seats), l + half / 2, own + 18 + Math.round((c - 6) / 2), { a: 0.5 });
  button(l, own + 18, c + 1, c, '<', () => { seats--; }, { on: seats > least });
  button(l + half - c - 1, own + 18, c + 1, c, '>', () => { seats++; }, { on: seats < most });
  button(r - half, own + 18, half, c, 'Hosten', () => request({ type: 'host', max: seats, mode: app.mode }), { on });

  const other = own + 28 + c;
  line(l, other, w - 24);
  text(ui, 'Mitspielen: Name des Hosts', l, other + 7, { col: C.sand });
  field('host', l, other + 18, half, c, { value: hostName, max: NAME_MAX, hint: 'Name', label: 'Name des Hosts', onInput: s => { hostName = s; online.error = ''; }, onEnter: join });
  button(r - half, other + 18, half, c, 'Beitreten', join, { on: on && !!hostName.trim(), col: C.blue });

  const note = online.busy ? 'Verbinde' : online.error, count = online.rooms?.length;
  text(ui, fit(note, w - 20), size.W / 2, other + 27 + c, { a: 0.5, col: online.busy ? C.sand : C.skin });
  button(l, other + 38 + c, half, c - 1, 'Zurück', () => { app.screen = 'menu'; online.error = ''; }, { col: C.green });
  button(r - half, other + 38 + c, half, c - 1, count ? `Alle Spiele (${count})` : 'Alle Spiele', () => { app.screen = 'games'; online.error = ''; }, { col: C.teal, small: true });
}

/** Warteraum: Plätze, Bots, Start */
export function drawLobby(room: RoomInfo): void {
  const host = isHost(), { tall, big } = size, ch = tall ? size.tap + 3 : 28, bh = big ? size.tap : 18, kick = tall ? size.tap - 6 : big ? 22 : 14;
  const rows = Math.ceil(room.max / 2), w = Math.min(300, size.W - 6), mh = big ? size.tap : 16, h = 68 + mh + rows * (ch + 4) + bh, { x, y } = panel(w, h);
  const cell = Math.round((w - 20) / 2), tab = Math.floor((w - 24) / 3), owner = room.seats[room.host]?.name ?? '', title = `Tisch von ${owner}`, watch = room.me < 0;
  text(ui, title, size.W / 2, y + 10, { k: textW(title, 2) < w - (room.watchers.length ? 96 : 12) ? 2 : 1, a: 0.5, col: C.amber });
  text(ui, host ? 'Freunde treten mit deinem Namen bei' : watch ? 'Du schaust zu' : 'Warte, bis der Host startet', size.W / 2, y + 29, { a: 0.5, col: C.sand });

  panelEye(x, y, w);

  // Welches Spiel: Der Host kann hier wechseln
  if (host) MODES.forEach((mode, i) => button(x + 8 + i * (tab + 4), y + 40, tab, mh - 3, MODE_NAME[mode], () => { if (mode !== room.mode) request({ type: 'mode', mode }); }, { col: mode === room.mode ? C.leaf : C.plum, small: true, on: room.seats.length <= maxPlayers(mode) }));
  else { box(x + 8, y + 40, w - 16, mh - 1, C.ink, C.copper); text(ui, `Spiel: ${MODE_NAME[room.mode]}`, size.W / 2, y + 40 + Math.round((mh - 8) / 2), { a: 0.5 }); }

  for (let i = 0; i < room.max; i++) {
    const cx = x + 8 + (i % 2) * (cell + 4), cy = y + 46 + mh + Math.floor(i / 2) * (ch + 4), seat = room.seats[i];
    if (!seat) {
      if (host) button(cx, cy, cell, ch - 3, '+ Bot', () => request({ type: 'addBot' }), { col: C.plum });
      else { box(cx, cy, cell, ch, '#281c33'); text(ui, 'Frei', cx + cell / 2, cy + Math.round((ch - 7) / 2), { a: 0.5, col: C.mauve }); }
      continue;
    }
    const top = cy + Math.round((ch - 24) / 2), removable = host && i !== room.me;
    box(cx, cy, cell, ch, '#1b1626', i === room.me ? C.amber : C.ink);
    portrait(ui, cx + top - cy, top, seat.avatar);
    const tx = cx + 29 + top - cy, space = cx + cell - tx - (removable ? kick + 5 : 3);
    text(ui, fit(seat.name, space), tx, top + 3, { col: i === room.me ? C.amber : seat.online ? C.cream : C.mauve });
    const tags = [i === room.me && 'Du', i === room.host && 'Host', seat.bot && 'Bot', !seat.online && 'Offline'].filter(Boolean).join(', ');
    text(ui, fit(tags || 'Bereit', space), tx, top + 14, { col: seat.online ? C.leaf : C.mauve });
    if (removable) button(cx + cell - kick - 3, cy + ch - kick - (tall ? 6 : big ? 3 : 4), kick, big ? kick : 12, '×', () => request({ type: 'remove', seat: i }), { col: C.wine });
  }

  const by = y + h - bh - 10, bw = big ? 118 : 88;
  if (online.error) text(ui, fit(online.error, w - 12), size.W / 2, by - 11, { a: 0.5, col: C.skin });
  if (host) button(size.W / 2 - bw - 4, by, bw, bh, 'Starten', () => request({ type: 'start' }), { on: room.seats.length >= minPlayers(room.mode), main: true });
  if (watch) button(size.W / 2 - bw - 4, by, bw, bh, 'Mitspielen', () => request({ type: 'join', name: owner }), { on: room.seats.length < room.max, main: true });
  button(host || watch ? size.W / 2 + 4 : size.W / 2 - bw / 2, by, bw, bh, 'Verlassen', leaveRoom, { col: C.wine });
}

/** Hinweis, solange die Verbindung weg ist */
export function drawConnection(): void {
  if (!online.offline) return;
  const s = 'Verbindung weg, neuer Versuch', w = textW(s) + 16, y = Math.round(size.H / 2) - 60;
  box(Math.round((size.W - w) / 2), y, w, 17, C.wine, C.cream);
  text(ui, s, size.W / 2, y + 5, { a: 0.5 });
}
