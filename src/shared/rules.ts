/**
 * Regelfragen als reine Funktionen (siehe game.md).
 * Sie funktionieren auf dem vollen Spielstand und, für den eigenen Platz, auch auf der
 * maskierten Sicht. So nutzen Server und Client dieselben Regeln.
 */
import { type Card, JOKER, SPECIAL } from './cards.ts';
import type { GameState } from './state.ts';

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 8;
export const HAND_SIZE = 5;
export const BOMB = 4;

const START_TIERS = [[4, 5, 6, 7], [8], [9], [11], [12], [13], [14]];

/** Anzahl Decks, oder 'vote', wenn die Spieler abstimmen (5 Spieler). */
export function decksFor(players: number): 1 | 2 | 'vote' {
  return players < 5 ? 1 : players === 5 ? 'vote' : 2;
}

export function startRanks(g: GameState): number[] {
  return START_TIERS.find(t => g.players.some(p => p.hand.some(c => t.includes(c.r)))) ?? [];
}

/** Wirksame Karte: die oberste, die keine 3 ist. 0 = nichts zu schlagen. */
export function effective(pile: readonly Card[]): number {
  return pile.findLast(c => c.r !== 3)?.r ?? 0;
}

export function canPlay(pile: readonly Card[], r: number): boolean {
  const e = effective(pile);
  if (e === JOKER) return r === 3;
  if (SPECIAL.has(r) || e === 0 || e === 2) return true;
  return e === 7 ? r <= 7 : r >= e;
}

export function topRun(pile: readonly Card[], r: number): number {
  let n = 0;
  while (n < pile.length && pile[pile.length - 1 - n]!.r === r) n++;
  return n;
}

/** Mehr Karten als für eine Bombe nötig darf man nicht legen. */
export const maxCount = (pile: readonly Card[], r: number) => BOMB - topRun(pile, r);

export type Source = 'hand' | 'open' | 'hidden';

export function source(g: GameState, seat: number): Source {
  const p = g.players[seat]!;
  return p.hand.length ? 'hand' : p.open.some(Boolean) ? 'open' : 'hidden';
}

/** Letzte Handkarten (ein Wert) dürfen mit gleichen offenen Karten kombiniert werden. */
export function canCombine(g: GameState, seat: number): boolean {
  const { hand } = g.players[seat]!;
  return !g.draw.length && hand.length > 0 && hand.every(c => c.r === hand[0]!.r);
}

export function mustTake(g: GameState, seat: number): boolean {
  const src = source(g, seat);
  if (src === 'hidden') return effective(g.pile) === JOKER;
  return !g.players[seat]![src].some(c => c && canPlay(g.pile, c.r));
}

export function canSwap(g: GameState, seat: number): boolean {
  const p = g.players[seat]!;
  return g.phase !== 'over' && !p.swapped && !p.played;
}

/** Karten des Platzes, die man sehen und legen könnte; null, wenn eine ID nicht dazugehört. */
export function ownCards(g: GameState, seat: number, ids: readonly number[]): Card[] | null {
  const p = g.players[seat]!;
  const own = [...p.hand, ...p.open];
  const cards = ids.map(id => own.find(c => c?.id === id));
  return cards.every(c => c != null) ? cards : null;
}

/** `starts`: erlaubte Startwerte (kennt nur, wer alle Hände sieht, daher von außen). */
export function canLay(g: GameState, seat: number, ids: readonly number[], starts: readonly number[]): boolean {
  if (!ids.length || new Set(ids).size !== ids.length) return false;
  const cards = ownCards(g, seat, ids);
  if (!cards) return false;
  const p = g.players[seat]!, r = cards[0]!.r;
  if (cards.some(c => c.r !== r) || cards.length > maxCount(g.pile, r)) return false;
  const fromHand = cards.filter(c => p.hand.includes(c)).length;
  if (g.phase === 'start') return fromHand === cards.length && starts.includes(r);
  // Zwischenwerfen ergänzt den eigenen Zug, deshalb geht auch ein Joker auf den eigenen Joker
  if (g.phase === 'play' && seat !== g.cur) return g.late?.seat === seat && ids.every(id => g.late!.cards.includes(id));
  if (g.phase !== 'play' || !canPlay(g.pile, r)) return false;
  if (p.hand.length && fromHand < cards.length) return canCombine(g, seat) && fromHand === p.hand.length;
  return true;
}

/** Noch aktive Mitspieler in Zugreihenfolge nach `seat`. */
export function others(g: GameState, seat: number): number[] {
  const n = g.players.length;
  return Array.from({ length: n - 1 }, (_, k) => (seat + k + 1) % n).filter(q => !g.players[q]!.done);
}

/** Räumt dieser Zug den Stapel ab (10 oder Bombe)? */
export function clearsPile(pile: readonly Card[], cards: readonly Card[]): boolean {
  const r = cards[0]!.r;
  return canPlay(pile, r) && (r === 10 || topRun(pile, r) + cards.length === BOMB);
}
