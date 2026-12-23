import type { Card } from '../cards.ts';
import type { ArschlochAction } from '../protocol.ts';
import { openSwap, strength, unbeatable } from './rules.ts';
import type { ArschlochState } from './state.ts';

/**
 * Bots bekommen nur die maskierte Sicht ihres Platzes. Sie spielen ohne Zufall,
 * damit die Go-Tests ihre Züge Zug für Zug vergleichen können.
 */
export function arschlochBot(g: ArschlochState, seat: number): ArschlochAction {
  const hand = [...g.players[seat]!.hand].sort((a, b) => strength(a.r) - strength(b.r) || a.id - b.id);
  const ids = (cards: Card[]) => cards.map(c => c.id);

  const swap = openSwap(g, seat);
  if (swap && !swap.ask) {
    // Hohe Werte sind am besten, aber je mehr davon man selbst hat, desto eher geht die Frage ins Leere
    const worth = (r: number) => strength(r) * (4 - hand.filter(c => c.r === r).length);
    let r = 2;
    for (let x = 14; x > 2; x--) if (worth(x) > worth(r)) r = x;
    return { type: 'ask', r };
  }
  if (swap) {
    // Niedrige einzelne Karten zuerst abgeben, Paare und Drillinge möglichst behalten
    const cost = (c: Card) => strength(c.r) + 3 * (hand.filter(x => x.r === c.r).length - 1);
    return { type: 'give', cards: ids([...hand].sort((a, b) => cost(a) - cost(b) || a.id - b.id).slice(0, swap.got.length)) };
  }

  // Gleiche Karten zusammen, die niedrigsten vorn
  const groups: Card[][] = [];
  for (const c of hand) if (groups.at(-1)?.[0]!.r === c.r) groups.at(-1)!.push(c); else groups.push([c]);

  const { top } = g;
  if (!top) {
    // Mit zwei Werten auf der Hand holt die 2 sicher den Stich, der Rest geht danach weg
    const last = groups.at(-1)!, lead = groups.length === 2 && unbeatable(last[0]!.r) ? last : groups[0]!;
    return { type: 'play', cards: ids(lead) };
  }

  const fits = groups.filter(x => x.length >= top.count && strength(x[0]!.r) > strength(top.r));
  // Ein Paar aufzureißen ist so teuer wie eine höhere Karte
  const cost = (x: Card[]) => strength(x[0]!.r) + 3 * (x.length - top.count);
  const best = fits.sort((a, b) => cost(a) - cost(b) || strength(a[0]!.r) - strength(b[0]!.r))[0];
  if (!best) return { type: 'pass' };
  // Asse und Zweien aufheben, solange man selbst und alle anderen noch viele Karten haben
  const rush = g.players.some((p, s) => s !== seat && !p.done && p.hand.length <= 3);
  if (cost(best) >= 14 && hand.length - top.count > 5 && !rush) return { type: 'pass' };
  return { type: 'play', cards: ids(best.slice(0, top.count)) };
}
