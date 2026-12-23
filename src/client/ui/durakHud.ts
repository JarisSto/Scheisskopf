import { actors, beats, canGiveUp, canPass, canTransfer, nextActive, openPairs } from '../../shared/durak/rules.ts';
import { app, type DurakTable, nameOf, watching } from '../app.ts';
import { canTransferSelection, durakMove, layDurak, send, transferSelection } from '../controller.ts';
import { text } from '../render/font.ts';
import { C } from '../render/palette.ts';
import { size, ui } from '../render/stage.ts';
import { art } from '../render/art.ts';
import { box, hotspot } from '../render/widgets.ts';
import { drawSuit } from '../table/durakEffects.ts';
import { placeCount } from '../table/durakCards.ts';
import { layout, pairPos } from '../table/layout.ts';
import { actionButton, drawMessage, drawSeat, drawWatching, type Message, sideButtons } from './hud.ts';

export function drawDurakHud(t: DurakTable): void {
  const { g, me, view } = t, acting = actors(g);
  g.players.forEach((p, seat) => {
    if (seat !== me) drawSeat(view, seat, { active: acting.includes(seat), cards: p.hand.length, many: 6, place: p.done ? g.ranking.indexOf(seat) + 1 : 0, badge: role(t, seat) });
  });
  drawTalon(t);
  if (view.status !== 'game') return;
  if (watching(view)) { drawWatching(); return; }
  if (canTransferSelection()) drawTransferPlace(t);
  drawMessage(message(t));
  drawButtons(t);
}

/** Freier Kartenplatz neben dem Angriff: Ein Klick leitet mit den gewählten Karten weiter */
function drawTransferPlace(t: DurakTable): void {
  const n = placeCount(t), { x, y } = pairPos(n - 1, n);
  const hot = !app.overlay && hotspot(x - 24, y - 32, 48, 64, transferSelection), col = hot ? C.amber : C.leaf;
  ui.fillStyle = 'rgba(16,10,24,.45)'; ui.fillRect(x - 24, y - 32, 48, 64);
  ui.strokeStyle = col; ui.setLineDash([4, 3]);
  ui.strokeRect(x - 23.5, y - 31.5, 47, 63);
  ui.setLineDash([]);
  art(ui, 'pass', x - 5, y - 12, 1, col);
  text(ui, 'Weiter', x, y + 6, { a: 0.5, col, line: C.ink });
}

/** Aufgabe eines Gegners im laufenden Angriff */
function role({ g }: DurakTable, seat: number): { s: string; col: string } | null {
  if (g.phase !== 'play') return null;
  if (seat === g.defender) return g.taking ? { s: 'Nimmt auf', col: C.wine } : { s: 'Verteidigt', col: C.blue };
  if (g.players[seat]!.done) return null;
  if (seat === g.attacker) return { s: 'Greift an', col: C.brown };
  return g.throwers.includes(seat) && g.pairs.length ? { s: 'Legt nach', col: C.brown } : null;
}

/** Nachziehstapel und Trumpf */
function drawTalon({ g }: DurakTable): void {
  const { x, y, s } = layout.draw, n = g.draw.length;
  if (n) text(ui, String(n), x, y + 32 * s + 5, { a: 0.5, col: C.sand, line: C.ink });
  else {
    const k = s < 1 ? 2 : 3, w = 7 * k + 10;
    box(Math.round(x - w / 2), Math.round(y - w / 2), w, w, C.ink, C.copper);
    drawSuit(g.trump.s, Math.round(x - 3.5 * k), Math.round(y - 3.5 * k), k);
  }
  text(ui, 'Trumpf', x, Math.round(y - (n ? (32 + n * 0.8) * s + 11 : 26)), { a: 0.5, col: C.sand, line: C.ink });
}

function message({ g, view, me, player, myTurn }: DurakTable): Message | null {
  const hint = (s: string, col: string = C.amber) => ({ s, col }), who = (seat: number) => nameOf(view, seat), defender = who(g.defender);
  if (g.phase !== 'play') return null;
  if (player.done) return hint(`Fertig auf Platz ${g.ranking.indexOf(me) + 1}, die anderen spielen weiter`, C.leaf);
  if (me === g.defender) {
    if (g.taking) return hint('Du nimmst auf, die Nachbarn dürfen dazulegen', C.skin);
    if (!g.pairs.length) return hint(`${who(g.attacker)} greift dich an`, C.cream);
    if (!myTurn) return hint('Alles geschlagen!', C.leaf);
    if (canTransferSelection()) return hint(durakMove() === 'defend' ? 'Schlagen oder weiterleiten?' : `Leite den Angriff an ${who(nextActive(g, me))} weiter`);
    if (player.hand.some(c => canTransfer(g, me, [c.id]))) return hint(app.sel.length ? 'Karte schlagen' : 'Schlagen oder mit gleichem Wert weiterleiten');
    if (!canBeatAll({ g, player })) return hint('Du kannst nicht alles schlagen', C.skin);
    return hint(app.sel.length && openPairs(g).length > 1 ? 'Welche Karte willst du schlagen?' : 'Verteidige dich: Karte wählen');
  }
  if (!g.pairs.length) return me === g.attacker ? hint(`Du greifst ${defender} an`) : hint(`${who(g.attacker)} greift ${defender} an`, C.cream);
  if (myTurn) return hint(g.taking ? `${defender} nimmt auf: noch was dazu?` : 'Nachlegen oder fertig?');
  if (!g.throwers.includes(me)) return hint('Nur die Nachbarn dürfen nachlegen', C.cream);
  return hint(g.taking ? `${defender} nimmt auf` : openPairs(g).length ? `${defender} verteidigt` : `${defender} hat alles geschlagen`, C.cream);
}

/** Grob: Gibt es für jede offene Karte überhaupt eine Antwort? */
const canBeatAll = ({ g, player }: Pick<DurakTable, 'g' | 'player'>) => openPairs(g).every(p => player.hand.some(c => beats(g, c, p.a)));

function drawButtons({ g, me, player }: DurakTable): void {
  const n = app.sel.length;
  if (!n && canGiveUp(g, me)) actionButton('Aufnehmen', () => send({ type: 'take' }), { main: !canBeatAll({ g, player }) && !player.hand.some(c => canTransfer(g, me, [c.id])), col: C.red });
  else if (!n && canPass(g, me)) actionButton('Fertig', () => send({ type: 'pass' }), { col: C.leaf });
  else if (!player.done) actionButton(me === g.defender ? (durakMove() === 'transfer' ? 'Weiterleiten' : 'Schlagen') : n > 1 ? `${n}× legen` : g.pairs.length ? 'Nachlegen' : 'Angreifen', layDurak, { on: durakMove() !== null, main: true });
  sideButtons();
}

/** Mausklick auf den Tisch zwischen den Karten */
export const overDurakTable = (x: number, y: number) => Math.abs(x - layout.pile.x) < layout.pairs.step * layout.pairs.cols / 2 && y > layout.pile.y - 60 && y < layout.pile.y + 60 && x < size.W;
