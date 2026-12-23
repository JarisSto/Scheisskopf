import { type Card, JOKER, type Rng, SPECIAL } from './cards.ts';
import type { GameAction } from './protocol.ts';
import { BOMB, canCombine, canPlay, canSwap, maxCount, mustTake, others, source, topRun } from './rules.ts';
import type { GameState } from './state.ts';

/** Bots bekommen nur die maskierte Sicht ihres Platzes und können deshalb nicht schummeln. */
const worth = (r: number) => ({ [JOKER]: 20, 10: 19, 2: 18, 3: 17 })[r] ?? r;
const ids = (cards: Card[]) => cards.map(c => c.id);

export function botSwap(g: GameState, seat: number): GameAction | null {
  const p = g.players[seat]!;
  if (!canSwap(g, seat)) return null;
  const best = p.hand.reduce((a, b) => (worth(b.r) > worth(a.r) ? b : a));
  let slot = 0;
  p.open.forEach((c, i) => { if (worth(c!.r) < worth(p.open[slot]!.r)) slot = i; });
  return worth(best.r) > worth(p.open[slot]!.r) ? { type: 'swap', card: best.id, slot } : null;
}

export function botStart(g: GameState, seat: number, starts: readonly number[]): GameAction | null {
  const hand = g.players[seat]!.hand.filter(c => starts.includes(c.r));
  if (!hand.length) return null;
  const low = Math.min(...hand.map(c => c.r));
  return { type: 'play', cards: ids(hand.filter(c => c.r === low).slice(0, BOMB)) };
}

/** Zwischenwerfen: Sonderkarten hebt der Bot auf, außer sie machen eine Bombe voll. */
export function botLate(g: GameState, seat: number): GameAction | null {
  if (g.late?.seat !== seat) return null;
  const { r } = g.pile.at(-1)!, cards = g.late.cards.slice(0, maxCount(g.pile, r));
  return SPECIAL.has(r) && topRun(g.pile, r) + cards.length < BOMB ? null : { type: 'play', cards };
}

export function botTurn(g: GameState, seat: number, rng: Rng): GameAction {
  const p = g.players[seat]!, src = source(g, seat);
  if (mustTake(g, seat)) return { type: 'take' };
  if (src === 'hidden') {
    const slots = [0, 1, 2].filter(i => p.hidden[i]);
    return { type: 'flip', slot: slots[Math.floor(rng() * slots.length)]! };
  }

  const groups = new Map<number, Card[]>();
  for (const c of p[src]) if (c && canPlay(g.pile, c.r)) groups.set(c.r, [...(groups.get(c.r) ?? []), c]);
  // Offene Karten hinten anhängen: Bei einer Kombination müssen alle Handkarten dabei sein
  const combine = src === 'hand' && canCombine(g, seat);
  if (combine) for (const c of p.open) if (c) groups.get(c.r)?.push(c);

  const next = g.players[others(g, seat)[0]!]!;
  const danger = next.hand.length + next.open.filter(Boolean).length <= 3;
  const noise = g.turns > 300 ? 60 : 4; // in Endlosschleifen zufälliger spielen

  let best: Card[] = [], bestScore = -Infinity;
  for (const [r, all] of groups) {
    const max = Math.min(all.length, maxCount(g.pile, r));
    const bomb = topRun(g.pile, r) + max === BOMB;
    const single = !bomb && !combine && (SPECIAL.has(r) || (r >= 13 && g.draw.length > 0));
    const n = single ? 1 : max;
    let score = 40 - r + n * 2;
    if (r === 3) score = 12;
    if (r === 2) score = 10;
    if (r === 10) score = 6 + g.pile.length * 0.4;
    if (r === JOKER) score = 2 + g.pile.length * 1.5 + (danger ? 25 : 0);
    if (r === 8 && danger) score += 12;
    if (r === 7 && danger) score += 5;
    if (bomb) score += 30;
    score += rng() * noise;
    if (score > bestScore) { bestScore = score; best = all.slice(0, n); }
  }
  return { type: 'play', cards: ids(best) };
}
