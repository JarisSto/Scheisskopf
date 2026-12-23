import { mask } from '../view.ts';
import type { DurakState } from './state.ts';

/** Kopie des Spielstands, in der alles verdeckt ist, was `viewer` nicht sehen darf. Die Trumpfkarte liegt offen. */
export function maskDurak(g: DurakState, viewer: number): DurakState {
  return {
    ...g,
    draw: g.draw.map((c, i) => (i ? mask(c) : c)),
    pairs: g.pairs.map(p => ({ ...p })),
    out: [...g.out],
    throwers: [...g.throwers],
    passed: [...g.passed],
    ranking: [...g.ranking],
    players: g.players.map((p, seat) => ({ ...p, hand: seat === viewer ? [...p.hand] : p.hand.map(mask) })),
  };
}
