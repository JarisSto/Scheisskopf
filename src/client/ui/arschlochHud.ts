import { arschlochActors, canFollow, canPassTrick, openSwap, pending, titleOf } from '../../shared/arschloch/rules.ts';
import type { Card } from '../../shared/cards.ts';
import { app, type ArschlochTable, nameOf, watching } from '../app.ts';
import { askArschloch, canArschlochMove, canAskArschloch, layArschloch, send } from '../controller.ts';
import { rankLabel, rankName, rankPlural } from '../render/cardFaces.ts';
import { text, textW } from '../render/font.ts';
import { C } from '../render/palette.ts';
import { size, ui } from '../render/stage.ts';
import { box, button } from '../render/widgets.ts';
import { layout } from '../table/layout.ts';
import { actionButton, drawMessage, drawSeat, drawWatching, type Message, sideButtons } from './hud.ts';

export function drawArschlochHud(t: ArschlochTable): void {
  const { g, me, view } = t, acting = arschlochActors(g);
  g.players.forEach((p, seat) => {
    if (seat !== me) drawSeat(view, seat, { active: acting.includes(seat), cards: p.hand.length, many: 99, place: p.done ? g.ranking.indexOf(seat) + 1 : 0, badge: badge(t, seat) });
  });
  if (view.status !== 'game') return;
  if (g.phase === 'play') drawRequirement(t);
  if (watching(view)) { drawWatching(); return; }
  if (openSwap(g, me)?.ask === 0) drawAsk();
  drawMessage(message(t));
  drawButtons(t);
}

/** Wer im Stich gepasst hat, sonst der Titel: aus dieser Runde, wenn fertig, bis dahin aus der letzten */
function badge({ g }: ArschlochTable, seat: number): { s: string; col: string } | null {
  if (g.passed.includes(seat)) return { s: 'Passt', col: C.plum };
  const n = g.players.length, place = (g.players[seat]!.done ? g.ranking : g.prev).indexOf(seat);
  if (place < 0) return null;
  const s = titleOf(place, n);
  return s === 'Neutral' ? null : { s: s.replace('Vize-Arschloch', 'Vize-Arsch'), col: place === 0 ? C.copper : place === n - 1 ? C.wine : place === 1 ? C.green : C.brown };
}

const KIND = ['', 'Eine Karte', 'Paar', 'Drilling', 'Vierling'];

/** Was gerade gelegt werden darf */
function drawRequirement({ g }: ArschlochTable): void {
  const { x, y } = layout.pile;
  if (!g.top) {
    ui.strokeStyle = C.sand; ui.setLineDash([4, 3]);
    ui.strokeRect(x - 23.5, y - 23.5, 47, 63);
    ui.setLineDash([]);
  }
  const s = g.top ? `${KIND[g.top.count]} über ${rankName(g.top.r)}` : 'Neuer Stich', w = textW(s) + 10;
  if (g.cur < 0) return;
  box(Math.round(x - w / 2), y + 43, w, 13, C.ink, C.copper);
  text(ui, s, x, y + 46, { a: 0.5 });
}

/** Beim Tausch: Wert wählen, nach dem gefragt wird. Die höchsten zuerst. */
function drawAsk(): void {
  const { x, y } = layout.pile, per = 7, w = Math.min(34, Math.floor((size.W - 8) / per) - 3), h = size.big ? Math.min(size.tap, 34) : 24;
  [2, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3].forEach((r, i) => {
    const row = Math.floor(i / per), inRow = row ? 6 : per;
    button(x + ((i % per) - inRow / 2) * (w + 3) + 1, y - h - 3 + row * (h + 6), w, h, rankLabel(r), () => { app.ask = r; }, { col: app.ask === r ? C.amber : C.plum, small: true });
  });
}

const list = (cards: readonly Card[]) => cards.map(c => rankLabel(c.r)).join(', ');

function message({ g, view, me, player, myTurn }: ArschlochTable): Message | null {
  const hint = (s: string, col: string = C.amber) => ({ s, col }), who = (seat: number) => nameOf(view, seat);
  if (g.phase === 'over') return null;
  if (player.done) return hint(`Fertig als ${titleOf(g.ranking.indexOf(me), g.players.length)}, die anderen spielen weiter`, C.leaf);
  const swap = g.swaps.find(s => s.high === me || s.low === me);
  if (g.phase === 'swap') {
    if (swap && openSwap(g, me)) return hint(swap.ask ? `${list(swap.got)} von ${who(swap.low)}. Gib ${swap.got.length === 1 ? 'eine Karte' : `${swap.got.length} Karten`} zurück` : `Was willst du von ${who(swap.low)}? Nur 1 Versuch!`);
    if (swap?.low === me && !swap.ask) return hint(`${who(swap.high)} darf dich nach Karten fragen`, C.skin);
    if (swap?.low === me && pending(swap)) return hint(`${who(swap.high)} bekommt ${list(swap.got)} von dir`, C.skin);
    return hint('Die anderen tauschen noch', C.cream);
  }
  // Bis zum Ende des ersten Stichs steht da, was der Tausch gebracht hat
  if (swap && !g.out.length && !g.trick.length) {
    const [lost, won] = swap.high === me ? [swap.given, swap.got] : [swap.got, swap.given];
    return hint(`${swap.got.length ? `Getauscht: ${list(lost)} gegen ${list(won)}` : `Kein Tausch, keine ${rankPlural(swap.ask)}`}. ${myTurn ? 'Du kommst raus' : `${who(g.cur)} kommt raus`}`, myTurn ? C.amber : C.cream);
  }
  if (g.cur < 0) return hint(`${who(g.top!.seat)} ${g.top!.seat === me ? 'holst' : 'holt'} den Stich`, C.cream);
  if (!myTurn) return g.passed.includes(me) ? hint('Du hast gepasst und wartest auf den nächsten Stich', C.cream) : hint(`${who(g.cur)} ist dran`, C.cream);
  if (!g.top) return hint('Du kommst raus: beliebig viele gleiche');
  return player.hand.some(c => canFollow(g, player.hand, c.r)) ? hint('Überbieten oder passen?') : hint('Du kannst nicht überbieten', C.skin);
}

function drawButtons({ g, me, player, myTurn }: ArschlochTable): void {
  const n = app.sel.length;
  const swap = openSwap(g, me);
  if (swap && !swap.ask) actionButton('Anfragen', askArschloch, { on: canAskArschloch(), main: true });
  else if (swap) actionButton('Abgeben', layArschloch, { on: canArschlochMove(), main: true });
  else if (myTurn && !n && canPassTrick(g, me)) actionButton('Passen', () => send({ type: 'pass' }), { main: !player.hand.some(c => canFollow(g, player.hand, c.r)), col: C.teal });
  else if (!player.done) actionButton(n > 1 ? `${n}× legen` : 'Legen', layArschloch, { on: canArschlochMove(), main: true });
  sideButtons();
}
