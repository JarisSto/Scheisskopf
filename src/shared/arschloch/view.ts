import { mask } from '../view.ts';
import type { ArschlochState } from './state.ts';

/** Kopie des Spielstands, in der alles verdeckt ist, was `viewer` nicht sehen darf. */
export function maskArschloch(g: ArschlochState, viewer: number): ArschlochState {
  return {
    ...g,
    trick: [...g.trick],
    top: g.top && { ...g.top },
    out: [...g.out],
    passed: [...g.passed],
    prev: [...g.prev],
    ranking: [...g.ranking],
    swaps: g.swaps.map(s => {
      const mine = viewer === s.high || viewer === s.low;
      return { ...s, got: mine ? [...s.got] : s.got.map(mask), given: mine ? [...s.given] : s.given.map(mask) };
    }),
    players: g.players.map((p, seat) => ({ ...p, hand: seat === viewer ? [...p.hand] : p.hand.map(mask) })),
  };
}
