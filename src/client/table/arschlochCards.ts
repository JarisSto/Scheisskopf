/** Arschloch: Zielposition jeder Karte aus dem Spielstand ableiten, dazu die Mausabfrage. */
import { canFollow, strength } from '../../shared/arschloch/rules.ts';
import { app, arschlochTable } from '../app.ts';
import { THICK } from '../render/cardView.ts';
import { size } from '../render/stage.ts';
import { BACKSIDE, fanHand, type Hover, pickCard, setTarget } from './cards.ts';
import { layout, relativeSeat } from './layout.ts';

/** So viele ältere Züge des Stichs schauen noch unter dem letzten heraus */
const VISIBLE = 3;

export function hoveredArschlochCard(): Hover | null {
  const t = arschlochTable();
  if (!t || t.view.status !== 'game' || app.overlay) return null;
  return pickCard(t.player.hand.map((c, slot) => ({ c, zone: 'hand' as const, slot })));
}

export function updateArschlochTargets(hover: Hover | null): void {
  const t = arschlochTable();
  if (!t) return;
  const { g, me, player, myTurn } = t, { pile } = layout;

  // Jeder Zug liegt nebeneinander, der neueste vorn. Ältere rücken nach oben und werden dunkler.
  // Der Abstand richtet sich danach, wie viel Platz bis zu den Gegnern bleibt.
  const seats = Math.max(...layout.opp.map(o => o.y)) + 44, gap = Math.max(8, Math.min(19, Math.floor((pile.y - 32 - seats) / VISIBLE)));
  const count = g.top?.count ?? 1, plays = g.trick.length / count;
  g.trick.forEach((c, i) => {
    const play = Math.floor(i / count), age = plays - 1 - play, back = Math.min(age, VISIBLE);
    setTarget(c.id, {
      x: pile.x + Math.round(((i % count) - (count - 1) / 2) * 34), y: pile.y + 8 - back * gap, z: (VISIBLE - back) * THICK,
      rz: age ? Math.sin(c.id * 12.9) * 0.05 : 0, o: 200 + i, bounce: true, dim: age > 0, vis: age <= VISIBLE, shade: age <= VISIBLE ? 1 : 0,
    });
  });
  // Fertige Stiche rutschen seitlich vom Tisch
  for (const c of g.out) setTarget(c.id, { x: size.W + 70, y: pile.y + (c.id % 7) * 6 - 18, rz: Math.sin(c.id) * 2, o: 100, slow: true });

  g.players.forEach((p, seat) => {
    if (seat === me) return;
    const opp = layout.opp[relativeSeat(seat, me, g.players.length)]!;
    p.hand.forEach((c, i) => setTarget(c.id, { x: opp.x - 22, y: opp.y + 14, s: 0.5, ry: BACKSIDE, o: 290 + (i % 5), hideRest: true }));
  });

  const hand = [...player.hand].sort((a, b) => strength(a.r) - strength(b.r) || a.s - b.s);
  fanHand(hand, hover, c => myTurn && g.phase === 'play' && !canFollow(g, player.hand, c.r));
}
