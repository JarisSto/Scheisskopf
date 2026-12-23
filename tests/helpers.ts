import type { Card } from '../src/shared/cards.ts';
import type { GameState } from '../src/shared/state.ts';

/** Reproduzierbarer Zufall (mulberry32) */
export function seeded(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Setup { pile?: number[]; hands: number[][]; open?: number[][]; hidden?: number[][]; draw?: number[]; cur?: number; phase?: GameState['phase'] }

/** Spielstand aus Kartenwerten bauen */
export function table({ pile = [], hands, open = [], hidden = [], draw = [], cur = 0, phase = 'play' }: Setup): GameState {
  let id = 0;
  const c = (r: number): Card => ({ id: id++, r, s: 0 });
  const slots = (l: number[] = []) => [0, 1, 2].map(i => (l[i] ? c(l[i]) : null));
  return {
    decks: 1, pile: pile.map(c), draw: draw.map(c), out: [], cur, phase, ranking: [], loser: -1, turns: 0, late: null,
    players: hands.map((h, i) => ({ hand: h.map(c), open: slots(open[i]), hidden: slots(hidden[i] ?? [4, 4, 4]), swapped: false, played: false, done: false })),
  };
}

/** Handkarten-IDs der ersten n Karten eines Wertes */
export const handIds = (g: GameState, seat: number, r: number, n = 9) => g.players[seat]!.hand.filter(c => c.r === r).slice(0, n).map(c => c.id);
export const allCards = (g: GameState) => [...g.draw, ...g.pile, ...g.out, ...g.players.flatMap(p => [...p.hand, ...p.open, ...p.hidden])].filter(c => c !== null);
