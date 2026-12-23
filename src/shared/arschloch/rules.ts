/**
 * Regelfragen zu Arschloch als reine Funktionen (siehe arschloch.md).
 * Für den eigenen Platz gehen sie auch auf der maskierten Sicht.
 */
import type { Card } from '../cards.ts';
import type { ArschlochState, Swap } from './state.ts';

export const ARSCHLOCH_MIN_PLAYERS = 3;
export const ARSCHLOCH_MAX_PLAYERS = 7;
const HIGHEST = 15;

/** Rang eines Werts: 3 ist die niedrigste Karte, die 2 schlägt sogar das Ass */
export const strength = (r: number) => (r === 2 ? HIGHEST : r);

/** Darüber geht nichts mehr, der Stich ist sofort vorbei */
export const unbeatable = (r: number) => strength(r) === HIGHEST;

/** Titel für Platz `place` (ab 0) von `n` Spielern */
export function titleOf(place: number, n: number): string {
  if (place === 0) return 'Präsident';
  if (place === n - 1) return 'Arschloch';
  if (n > 3 && place === 1) return 'Vizepräsident';
  if (n > 3 && place === n - 2) return 'Vize-Arschloch';
  return 'Neutral';
}

/** Wer als Nächster auf `top` antworten muss. -1 = niemand mehr. Wer zu wenige Karten hat, wird übersprungen. */
export function nextToAct(g: ArschlochState, seat: number): number {
  const n = g.players.length, { top } = g;
  if (!top || unbeatable(top.r)) return -1;
  for (let k = 1; k < n; k++) {
    const s = (seat + k) % n;
    if (s === top.seat) return -1;
    if (!g.passed.includes(s) && g.players[s]!.hand.length >= top.count) return s;
  }
  return -1;
}

/** Niemand kann oder will mehr überbieten: Der Stich wird abgeräumt. */
export const trickOver = (g: ArschlochState) => g.phase === 'play' && g.cur < 0;

export function canPlayCards(g: ArschlochState, seat: number, ids: readonly number[]): boolean {
  if (g.phase !== 'play' || g.cur !== seat || !ids.length || new Set(ids).size !== ids.length) return false;
  const { hand } = g.players[seat]!, cards = ids.map(id => hand.find(c => c.id === id));
  if (!cards.every(c => c !== undefined) || cards.some(c => c.r !== cards[0]!.r)) return false;
  return !g.top || (cards.length === g.top.count && strength(cards[0]!.r) > strength(g.top.r));
}

/** Wer den Stich eröffnet, muss legen */
export const canPassTrick = (g: ArschlochState, seat: number) => g.phase === 'play' && g.cur === seat && !!g.top;

/** Reichen die gleichen Karten auf der Hand, um mit diesem Wert zu überbieten? */
export const canFollow = (g: ArschlochState, hand: readonly Card[], r: number) =>
  !g.top || (strength(r) > strength(g.top.r) && hand.filter(c => c.r === r).length >= g.top.count);

/** Könnte diese Auswahl den Stich überbieten, egal wer dran ist? Beim Eröffnen passt jede. */
export function fitsTrick(g: ArschlochState, hand: readonly Card[], ids: readonly number[]): boolean {
  const { top } = g;
  return !top || (ids.length === top.count && ids.every(id => hand.some(c => c.id === id && strength(c.r) > strength(top.r))));
}

/** Es fehlt noch die Anfrage oder das, was dafür zurückgeht */
export const pending = (s: Swap) => !s.ask || s.given.length < s.got.length;

/** Tausch, bei dem dieser Platz noch fragen (`ask` ist 0) oder Karten aussuchen muss */
export const openSwap = (g: ArschlochState, seat: number): Swap | undefined => (g.phase === 'swap' ? g.swaps.find(s => s.high === seat && pending(s)) : undefined);

export const canAsk = (g: ArschlochState, seat: number, r: number) => openSwap(g, seat)?.ask === 0 && Number.isInteger(r) && r >= 2 && r <= 14;

export function canGive(g: ArschlochState, seat: number, ids: readonly number[]): boolean {
  const swap = openSwap(g, seat);
  return !!swap?.ask && ids.length === swap.got.length && new Set(ids).size === ids.length && ids.every(id => g.players[seat]!.hand.some(c => c.id === id));
}

/** Plätze, auf die das Spiel gerade wartet */
export function arschlochActors(g: ArschlochState): number[] {
  if (g.phase === 'swap') return g.swaps.filter(pending).map(s => s.high);
  return g.phase === 'play' && g.cur >= 0 ? [g.cur] : [];
}
