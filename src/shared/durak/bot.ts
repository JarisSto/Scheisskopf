import type { Card } from '../cards.ts';
import type { DurakAction } from '../protocol.ts';
import { beats, canPass } from './rules.ts';
import type { DurakState } from './state.ts';

/**
 * Bots bekommen nur die maskierte Sicht ihres Platzes. Sie spielen ohne Zufall,
 * damit die Go-Tests ihre Züge Zug für Zug vergleichen können.
 */
export function durakBot(g: DurakState, seat: number): DurakAction {
  const trump = (c: Card) => c.s === g.trump.s, cost = (c: Card) => c.r + (trump(c) ? 20 : 0);
  const hand = [...g.players[seat]!.hand].sort((a, b) => cost(a) - cost(b) || a.id - b.id);
  const late = !g.draw.length, room = g.limit - g.pairs.length;

  if (!g.pairs.length) {
    // Niedrigste Karte und alles vom selben Wert. Trümpfe und hohe Paare erst am Ende dazulegen.
    const low = hand[0]!, more = hand.slice(1).filter(c => c.r === low.r && (late || (!trump(c) && c.r <= 11)));
    return { type: 'attack', cards: [low, ...more].slice(0, room).map(c => c.id) };
  }

  if (canPass(g, seat)) {
    const ranks = new Set(g.pairs.flatMap(p => (p.d ? [p.a.r, p.d.r] : [p.a.r])));
    const fits = hand.filter(c => ranks.has(c.r)).slice(0, room);
    // Mit den letzten Karten fertig werden geht immer vor
    if (late && fits.length === hand.length) return { type: 'attack', cards: fits.map(c => c.id) };
    // Wer aufnimmt, bekommt nur Ballast. Sonst darf es am Ende auch eine hohe Karte sein.
    const spare = fits.filter(c => !trump(c) && c.r <= (late && !g.taking ? 14 : 10));
    return spare.length ? { type: 'attack', cards: spare.map(c => c.id) } : { type: 'pass' };
  }

  // Schwerste Angriffe zuerst, jeweils mit der billigsten passenden Karte
  const open = g.pairs.flatMap((p, slot) => (p.d ? [] : [{ a: p.a, slot }])).sort((x, y) => cost(y.a) - cost(x.a) || x.slot - y.slot);
  const free = [...hand], plan: { card: Card; slot: number }[] = [];
  for (const { a, slot } of open) {
    const i = free.findIndex(c => beats(g, c, a));
    if (i < 0) return { type: 'take' };
    plan.push({ card: free.splice(i, 1)[0]!, slot });
  }
  // Früh im Spiel keine hohen Trümpfe für wenige Karten opfern
  const pricey = plan.some(({ card, slot }) => trump(card) && card.r >= 12 && !trump(g.pairs[slot]!.a));
  if (pricey && g.draw.length > 8 && g.pairs.length <= 2) return { type: 'take' };
  return { type: 'defend', card: plan[0]!.card.id, slot: plan[0]!.slot };
}
