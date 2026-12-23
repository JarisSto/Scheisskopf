/**
 * Regelfragen zu Durak als reine Funktionen (siehe durak.md).
 * Für den eigenen Platz gehen sie auch auf der maskierten Sicht.
 */
import type { Card } from '../cards.ts';
import type { DurakState } from './state.ts';

export const DURAK_MAX_PLAYERS = 6;
export const DURAK_HAND = 6;
export const MAX_ATTACK = 6;

export function beats(g: DurakState, d: Card, a: Card): boolean {
  return d.s === a.s ? d.r > a.r : d.s === g.trump.s;
}

export const openPairs = (g: DurakState) => g.pairs.filter(p => !p.d);

/** Nächster Platz nach `seat`, der noch Karten hat. Ist keiner übrig, `seat` selbst. */
export function nextActive(g: DurakState, seat: number): number {
  const n = g.players.length;
  for (let k = 1; k < n; k++) if (!g.players[(seat + k) % n]!.done) return (seat + k) % n;
  return seat;
}

const onTable = (g: DurakState, r: number) => g.pairs.some(p => p.a.r === r || p.d?.r === r);

/** Darf der Platz diese Karten als Angriff legen? */
export function canAttack(g: DurakState, seat: number, ids: readonly number[]): boolean {
  if (g.phase !== 'play' || !ids.length || new Set(ids).size !== ids.length || ids.length > g.limit - g.pairs.length) return false;
  const hand = g.players[seat]!.hand, cards = ids.map(id => hand.find(c => c.id === id));
  if (!cards.every(c => c !== undefined)) return false;
  if (!g.pairs.length) return seat === g.attacker && cards.every(c => c.r === cards[0]!.r);
  return g.throwers.includes(seat) && !g.passed.includes(seat) && cards.every(c => onTable(g, c.r));
}

export function canDefend(g: DurakState, seat: number, id: number, slot: number): boolean {
  const pair = g.pairs[slot], card = g.players[seat]!.hand.find(c => c.id === id);
  return g.phase === 'play' && seat === g.defender && !g.taking && !!pair && !pair.d && !!card && beats(g, card, pair.a);
}

export const canGiveUp = (g: DurakState, seat: number) => g.phase === 'play' && seat === g.defender && !g.taking && openPairs(g).length > 0;

/** Alles geschlagen oder der Verteidiger nimmt auf: Jetzt warten alle auf die Nachbarn. */
const settled = (g: DurakState) => g.pairs.length > 0 && (g.taking || !openPairs(g).length);

export const canPass = (g: DurakState, seat: number) => g.phase === 'play' && settled(g) && g.throwers.includes(seat) && !g.passed.includes(seat);

/** Plätze, auf die das Spiel gerade wartet */
export function actors(g: DurakState): number[] {
  if (g.phase !== 'play') return [];
  if (!g.pairs.length) return [g.attacker];
  return settled(g) ? g.throwers.filter(s => !g.passed.includes(s)) : [g.defender];
}

/** Niemand kann oder will mehr: Der Angriff wird abgerechnet. */
export const boutOver = (g: DurakState) => g.phase === 'play' && settled(g) && !actors(g).length;

/** Nachbarn, die gar nichts nachlegen könnten. Nur auf dem vollen Spielstand sinnvoll. */
export function stuck(g: DurakState): number[] {
  return g.throwers.filter(s => g.pairs.length >= g.limit || !g.players[s]!.hand.some(c => onTable(g, c.r)));
}
