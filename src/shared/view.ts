import { type Card, HIDDEN } from './cards.ts';
import type { GameState } from './state.ts';

export const mask = (c: Card): Card => ({ id: c.id, r: HIDDEN, s: 0 });

/** Kopie des Spielstands, in der alles verdeckt ist, was `viewer` nicht sehen darf. */
export function maskState(g: GameState, viewer: number): GameState {
  return {
    ...g,
    late: g.late?.seat === viewer ? g.late : null,
    draw: g.draw.map(mask),
    pile: [...g.pile],
    out: [...g.out],
    ranking: [...g.ranking],
    players: g.players.map((p, seat) => ({
      ...p,
      hand: seat === viewer ? [...p.hand] : p.hand.map(mask),
      open: [...p.open],
      hidden: p.hidden.map(c => c && mask(c)),
    })),
  };
}
