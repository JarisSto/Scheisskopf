import { JOKER } from '../../shared/cards.ts';
import { canCombine, canSwap, effective, mustTake, source } from '../../shared/rules.ts';
import type { TableView } from '../../shared/protocol.ts';
import { app, calm, type Table, watching } from '../app.ts';
import { canLaySelection, lateCards, laySelection, leave, openOverlay, send } from '../controller.ts';
import { online } from '../net/online.ts';
import { rankName, SPECIALS } from '../render/cardFaces.ts';
import { fit, text, textW } from '../render/font.ts';
import { C } from '../render/palette.ts';
import { portrait } from '../render/portraits.ts';
import { size, ui } from '../render/stage.ts';
import { box, button } from '../render/widgets.ts';
import type { Hover } from '../table/cards.ts';
import { bubbleOf, isSkipped, moodOf } from '../table/effects.ts';
import { emotesOn, isEmoting } from '../table/emotes.ts';
import { layout, relativeSeat } from '../table/layout.ts';
import { emoteButton } from './emotes.ts';
import { eyeButton } from './watchers.ts';

export function drawHud(t: Table, hover: Hover | null): void {
  const { g, me, view } = t;
  g.players.forEach((p, seat) => {
    if (seat !== me) drawSeat(view, seat, { active: g.phase === 'play' && g.cur === seat, cards: p.hand.length, many: 5, place: p.done ? g.ranking.indexOf(seat) + 1 : 0 });
  });
  drawPile(t);
  if (t.view.status !== 'game') return;
  if (watching(view)) { drawWatching(); return; }
  drawMessage(message(t, hover));
  drawButtons(t);
}

interface SeatInfo {
  active: boolean;
  cards: number;
  /** Ab mehr Karten wird die Zahl hervorgehoben */
  many: number;
  /** Platzierung, 0 = spielt noch */
  place: number;
  /** Schild unter dem Namen */
  badge?: { s: string; col: string } | null;
}

/** Namensschild eines Gegners mit Figur, Kartenzahl und Sprechblase */
export function drawSeat(view: TableView, seat: number, { active, cards, many, place, badge }: SeatInfo): void {
  const o = layout.opp[relativeSeat(seat, view.me, view.seats.length)]!, info = view.seats[seat]!;
  const x = o.x - 38, y = o.y;
  const mood = moodOf(seat), pulse = calm || Math.sin(app.now * 7) > 0;
  // Namensschild, leuchtet beim Spieler am Zug
  box(x - 3, y - 3, 82, 30, active ? '#5a3a22' : '#1b1626', active ? (pulse ? C.amber : C.copper) : C.ink);
  const hop = calm ? 0 : mood > 0 ? -Math.round(Math.abs(Math.sin(app.now * 9)) * 2) : 0, shiver = !calm && mood < 0 ? Math.round(Math.sin(app.now * 38)) : 0;
  portrait(ui, x + shiver, y + hop, info.avatar, mood, (app.now + seat * 1.7) % 3.6 < 0.12);
  const away = online.room?.seats[seat]?.online === false;
  text(ui, fit(info.name, 48), x + 29, y + 2, { col: away ? C.mauve : active ? C.amber : C.cream, line: C.ink });
  if (place) text(ui, `Platz ${place}`, x + 29, y + 13, { col: C.leaf, line: C.ink });
  else {
    box(x + 29, y + 12, 8, 11, C.copper); ui.fillStyle = C.amber; ui.fillRect(x + 32, y + 16, 2, 3);
    text(ui, `×${cards}`, x + 40, y + 14, { col: cards > many ? C.skin : C.sand, line: C.ink });
  }
  if (isSkipped(seat)) { box(o.x - 32, y + 38, 64, 13, C.wine, C.cream); text(ui, 'Setzt aus', o.x, y + 41, { a: 0.5 }); }
  if (badge) { box(x - 3, y + 28, 82, 12, badge.col); text(ui, badge.s, o.x, y + 30, { a: 0.5 }); }
  const bubble = isEmoting(seat) ? null : bubbleOf(seat);
  if (bubble) {
    const w = textW(bubble) + 10, bx = Math.max(2, Math.min(size.W - w - 2, x + 8)), by = y + (badge ? 43 : 28);
    box(bx, by, w, 14, C.cream);
    ui.fillStyle = C.cream; ui.fillRect(x + 12, by - 2, 3, 3);
    text(ui, bubble, bx + 5, by + 4, { col: C.ink });
  }
}

/** Was gerade gelegt werden darf */
function requirement({ g, view }: Table): string {
  if (g.phase === 'start') return view.startRanks[0] === 4 ? 'Startkarte: 4 bis 7' : `Startkarte: ${rankName(view.startRanks[0] ?? 4)}`;
  const e = effective(g.pile);
  if (!g.pile.length) return 'Leer: alles erlaubt';
  if (e === JOKER) return 'Joker! Nur 3 hilft';
  if (e === 0 || e === 2) return 'Alles erlaubt';
  return e === 7 ? '7 oder niedriger' : e === 14 ? 'Nur Ass oder Sonderkarte' : `${rankName(e)} oder höher`;
}

function drawPile(t: Table): void {
  const { g, view } = t, { pile, draw } = layout, joker = effective(g.pile) === JOKER;
  if (g.draw.length) text(ui, String(g.draw.length), draw.x, draw.y + 37, { a: 0.5, col: C.sand, line: C.ink });
  else text(ui, 'Stapel leer', draw.x, draw.y - 3, { a: 0.5, col: C.sand, line: C.ink });
  if (!g.pile.length && !view.reveal) {
    ui.strokeStyle = C.sand; ui.setLineDash([4, 3]);
    ui.strokeRect(pile.x - 23.5, pile.y - 31.5, 47, 63);
    ui.setLineDash([]);
  }
  const s = requirement(t), w = textW(s) + 10;
  box(Math.round(pile.x - w / 2), pile.y + 36, w, 13, C.ink, joker ? C.red : C.copper);
  text(ui, s, pile.x, pile.y + 39, { a: 0.5, col: joker ? C.skin : C.cream });
}

export interface Message { s: string; col: string }

function message({ g, me, player, myTurn }: Table, hover: Hover | null): Message | null {
  const hint = (s: string, col: string = C.amber) => ({ s, col });
  if (player.done) return hint(`Fertig auf Platz ${g.ranking.indexOf(me) + 1}, die anderen spielen weiter`, C.leaf);
  if (lateCards().length) return hint(`Nochmal ${rankName(g.pile.at(-1)!.r)} gezogen! Schnell anklicken`);
  if (hover && hover.zone !== 'hidden' && SPECIALS[hover.r]) return hint(SPECIALS[hover.r]!.tip, C.cream);
  if (g.phase === 'start') {
    if (!canSwap(g, me)) return hint('Schnell, leg eine Startkarte!');
    return hint(app.sel.length === 1 ? 'Offene Karte anklicken zum Tauschen, oder legen' : 'Handkarte wählen. Der Schnellste fängt an!');
  }
  if (!myTurn) return isSkipped(me) ? hint('Du setzt aus') : null;
  if (mustTake(g, me)) return hint('Du kannst nicht legen: Stapel aufnehmen');
  const src = source(g, me);
  if (src === 'hidden') return hint('Deck eine verdeckte Karte auf');
  if (src === 'open') return hint('Du bist dran: offene Karten');
  if (canCombine(g, me) && player.open.some(c => c?.r === player.hand[0]!.r)) return hint('Gleiche offene Karten gehen auch mit');
  return hint('Du bist dran!');
}

export function drawMessage(m: Message | null): void {
  if (!m) return;
  const { W, tall } = size, w = textW(m.s) + 10, mid = tall ? W / 2 : (layout.hand.l + layout.hand.r) / 2;
  const cx = Math.max(w / 2 + 2, Math.min(W - w / 2 - 2, mid));
  box(Math.round(cx - w / 2), layout.msgY, w, 13, C.ink, m.col === C.amber ? C.copper : C.ink);
  text(ui, m.s, cx, layout.msgY + 3, { a: 0.5, col: m.col });
}

function drawButtons({ g, me, player, myTurn }: Table): void {
  const n = app.sel.length;
  if (myTurn && mustTake(g, me)) actionButton('Aufnehmen', () => send({ type: 'take' }), { main: true, col: C.red });
  else if (!player.done && source(g, me) !== 'hidden') actionButton(n > 1 ? `${n}× legen` : 'Legen', laySelection, { on: canLaySelection(), main: true });
  sideButtons();
}

/** Hochformat: eine Reihe mit fingergroßen Knöpfen über die ganze Breite. Quer stehen sie rechts unten übereinander. */
function buttonRow() {
  const { W, H, tall, big, tap } = size;
  const side = Math.max(46, Math.min(56, tap + 6)), gear = Math.max(34, Math.min(46, tap)), left = 2 * 5 + side + gear + 4;
  const w = tall ? Math.min(180, W - left - side - 10) : 84, h = big ? tap : 26;
  const x = tall ? Math.max(left, Math.round((W - w) / 2)) : W - 90, y = tall || !big || layout.buttonY >= H ? layout.buttonY : H - h - 7;
  return { side, gear, x, y, w, h };
}

/** Der große Knopf für den eigenen Zug */
export function actionButton(label: string, fn: () => void, options: { on?: boolean; main?: boolean; col?: string }): void {
  const { x, y, w, h } = buttonRow();
  button(x, y, w, h, label, fn, { ...options, space: true });
}

/** Zuschauer: nichts zu tun, nur die Knöpfe am Rand */
export function drawWatching(): void {
  drawMessage({ s: 'Du schaust zu', col: C.cream });
  sideButtons();
}

export function sideButtons(): void {
  const { W, tall, big } = size, { side, gear, x, y, h } = buttonRow(), plum = { col: C.plum };
  const sh = tall ? h : big ? h - 4 : 16, sy = tall ? y : y - sh - 6, sw = tall ? side : 40;
  button(tall ? 5 : x, sy, sw, sh, 'Menü', leave, plum);
  button(W - (tall ? side + 5 : 46), sy, sw, sh, 'Regeln', () => openOverlay('rules'), plum);
  const options = { ...plum, icon: 'gear' as const }, settings = () => openOverlay('settings');
  if (tall) {
    button(5 + side + 4, sy, gear, sh, 'Einstellungen', settings, options);
    // Emotes über den Regeln, das Auge gegenüber über dem Menü
    emoteButton(W - side - 5, sy - sh - 6, side, sh, W - 5);
    eyeButton(5, sy - sh - 6, side, sh);
    return;
  }
  // Einstellungen, Emotes und Auge teilen sich die Reihe, je nachdem, was es gerade gibt
  const yy = sy - sh - 4, emotes = emotesOn(), eye = !!online.room?.watchers.length;
  if (emotes && eye) {
    button(x, yy, 24, sh, 'Einstellungen', settings, options);
    emoteButton(x + 27, yy, 24, sh, W - 6);
    eyeButton(x + 54, yy, 30, sh);
  } else {
    const half = emotes || eye;
    button(x, yy, half ? 40 : 84, sh, 'Einstellungen', settings, half ? options : plum);
    emoteButton(x + 44, yy, 40, sh, W - 6);
    eyeButton(x + 44, yy, 40, sh);
  }
}
