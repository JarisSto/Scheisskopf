import { JOKER } from '../../shared/cards.ts';
import { canCombine, canSwap, effective, mustTake, source } from '../../shared/rules.ts';
import { app, calm, type Table } from '../app.ts';
import { canLaySelection, laySelection, leave, openOverlay, send } from '../controller.ts';
import { online } from '../net/online.ts';
import { rankName, SPECIALS } from '../render/cardFaces.ts';
import { fit, text, textW } from '../render/font.ts';
import { C } from '../render/palette.ts';
import { portrait } from '../render/portraits.ts';
import { size, ui } from '../render/stage.ts';
import { box, button } from '../render/widgets.ts';
import type { Hover } from '../table/cards.ts';
import { bubbleOf, isSkipped, moodOf } from '../table/effects.ts';
import { layout, relativeSeat } from '../table/layout.ts';

export function drawHud(t: Table, hover: Hover | null): void {
  t.g.players.forEach((_, seat) => { if (seat !== t.me) drawOpponent(t, seat); });
  drawPile(t);
  if (t.view.status !== 'game') return;
  drawMessage(message(t, hover));
  drawButtons(t);
}

function drawOpponent({ g, me, view }: Table, seat: number): void {
  const o = layout.opp[relativeSeat(seat, me, g.players.length)]!, p = g.players[seat]!, info = view.seats[seat]!;
  const x = o.x - 38, y = o.y, active = g.phase === 'play' && g.cur === seat;
  const mood = moodOf(seat), pulse = calm || Math.sin(app.now * 7) > 0;
  // Namensschild, leuchtet beim Spieler am Zug
  box(x - 3, y - 3, 82, 30, active ? '#5a3a22' : '#1b1626', active ? (pulse ? C.amber : C.copper) : C.ink);
  const hop = calm ? 0 : mood > 0 ? -Math.round(Math.abs(Math.sin(app.now * 9)) * 2) : 0, shiver = !calm && mood < 0 ? Math.round(Math.sin(app.now * 38)) : 0;
  portrait(ui, x + shiver, y + hop, info.avatar, mood, (app.now + seat * 1.7) % 3.6 < 0.12);
  const away = online.room?.seats[seat]?.online === false;
  text(ui, fit(info.name, 48), x + 29, y + 2, { col: away ? C.mauve : active ? C.amber : C.cream, line: C.ink });
  if (p.done) text(ui, `Platz ${g.ranking.indexOf(seat) + 1}`, x + 29, y + 13, { col: C.leaf, line: C.ink });
  else {
    box(x + 29, y + 12, 8, 11, C.copper); ui.fillStyle = C.amber; ui.fillRect(x + 32, y + 16, 2, 3);
    text(ui, `×${p.hand.length}`, x + 40, y + 14, { col: p.hand.length > 5 ? C.skin : C.sand, line: C.ink });
  }
  if (isSkipped(seat)) { box(o.x - 32, y + 38, 64, 13, C.wine, C.cream); text(ui, 'Setzt aus', o.x, y + 41, { a: 0.5 }); }
  const bubble = bubbleOf(seat);
  if (bubble) {
    const w = textW(bubble) + 10, bx = Math.max(2, Math.min(size.W - w - 2, x + 8));
    box(bx, y + 28, w, 14, C.cream);
    ui.fillStyle = C.cream; ui.fillRect(x + 12, y + 26, 3, 3);
    text(ui, bubble, bx + 5, y + 32, { col: C.ink });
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

function message({ g, me, player, myTurn }: Table, hover: Hover | null): { s: string; col: string } | null {
  const hint = (s: string, col: string = C.amber) => ({ s, col });
  if (player.done) return hint(`Fertig auf Platz ${g.ranking.indexOf(me) + 1}, die anderen spielen weiter`, C.leaf);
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

function drawMessage(m: { s: string; col: string } | null): void {
  if (!m) return;
  const { W, tall } = size, w = textW(m.s) + 10, mid = tall ? W / 2 : (layout.hand.l + layout.hand.r) / 2;
  const cx = Math.max(w / 2 + 2, Math.min(W - w / 2 - 2, mid));
  box(Math.round(cx - w / 2), layout.msgY, w, 13, C.ink, m.col === C.amber ? C.copper : C.ink);
  text(ui, m.s, cx, layout.msgY + 3, { a: 0.5, col: m.col });
}

function drawButtons({ g, me, player, myTurn }: Table): void {
  const { W, H, tall, tap } = size, n = app.sel.length, y = layout.buttonY;
  // Hochformat: eine Reihe mit fingergroßen Knöpfen über die ganze Breite
  const side = 46, gear = 34, left = 2 * 5 + side + gear + 4, w = tall ? Math.min(180, W - left - side - 10) : 84, h = tall ? tap : 26;
  const x = tall ? Math.max(left, Math.round((W - w) / 2)) : W - 90;
  if (myTurn && mustTake(g, me)) button(x, y, w, h, 'Aufnehmen', () => send({ type: 'take' }), { main: true, col: C.red });
  else if (!player.done && source(g, me) !== 'hidden') button(x, y, w, h, n > 1 ? `${n}× legen` : 'Legen', laySelection, { on: canLaySelection(), main: true });

  const sy = tall ? y : H - 56, sw = tall ? side : 40, sh = tall ? h : 16, plum = { col: C.plum };
  button(tall ? 5 : x, sy, sw, sh, 'Menü', leave, plum);
  button(W - (tall ? side + 5 : 46), sy, sw, sh, 'Regeln', () => openOverlay('rules'), plum);
  if (!tall) button(x, sy - 20, 84, 16, 'Einstellungen', () => openOverlay('settings'), plum);
  else button(5 + side + 4, sy, gear, sh, 'Einstellungen', () => openOverlay('settings'), { ...plum, icon: 'gear' });
}
