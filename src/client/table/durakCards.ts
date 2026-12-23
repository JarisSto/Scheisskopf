/** Durak: Zielposition jeder Karte aus dem Spielstand ableiten, dazu die Mausabfrage. */
import { beats, canAttack, canTransfer } from '../../shared/durak/rules.ts';
import { app, durakTable, type DurakTable } from '../app.ts';
import { THICK } from '../render/cardView.ts';
import { size } from '../render/stage.ts';
import { BACKSIDE, fanHand, type Hover, pickCard, setTarget } from './cards.ts';
import { layout, pairPos, relativeSeat } from './layout.ts';

export function hoveredDurakCard(): Hover | null {
  const t = durakTable();
  if (!t || t.view.status !== 'game' || app.overlay) return null;
  const open = t.me === t.g.defender ? t.g.pairs.flatMap((p, slot) => (p.d ? [] : [{ c: p.a, zone: 'attack' as const, slot }])) : [];
  return pickCard([...t.player.hand.map((c, slot) => ({ c, zone: 'hand' as const, slot })), ...open]);
}

/** Plätze auf dem Tisch. Passt die Auswahl zum Weiterleiten, rückt ein freier Platz dazu. */
export const placeCount = ({ g, me }: DurakTable) => g.pairs.length + (canTransfer(g, me, app.sel) ? 1 : 0);

export function updateDurakTargets(hover: Hover | null): void {
  const t = durakTable();
  if (!t) return;
  const { g, me, player, myTurn } = t, { draw } = layout, s = draw.s;

  // Der Trumpf liegt quer unter dem Nachziehstapel und schaut heraus
  g.draw.forEach((c, i) => setTarget(c.id, i
    ? { x: draw.x, y: draw.y, z: i * 1.2 * s, th: 1.2 * s, s, ry: BACKSIDE, o: i, shade: i === 1 ? 1 : 0 }
    : { x: draw.x + 22 * s, y: draw.y, s, rz: -Math.PI / 2, o: 0 }));

  const chosen = me === g.defender && !g.taking ? player.hand.find(c => c.id === app.sel[0]) : undefined;
  const places = placeCount(t);
  g.pairs.forEach(({ a, d }, i) => {
    const { x, y } = pairPos(i, places), tilt = (id: number) => Math.sin(id * 12.9) * 0.05;
    const target = !!chosen && !d && beats(g, chosen, a);
    setTarget(a.id, { x, y: y - (target && hover?.id === a.id ? 3 : 0), baseY: y, rz: tilt(a.id), o: 200 + i * 2, bounce: true, glow: target });
    if (d) setTarget(d.id, { x: x + 14, y: y + 10, z: THICK, rz: tilt(d.id), o: 201 + i * 2, bounce: true });
  });
  // Geschlagene Karten rutschen seitlich vom Tisch
  for (const c of g.out) setTarget(c.id, { x: size.W + 70, y: draw.y + (c.id % 7) * 6 - 18, rz: Math.sin(c.id) * 2, o: 100, slow: true });

  g.players.forEach((p, seat) => {
    if (seat === me) return;
    const opp = layout.opp[relativeSeat(seat, me, g.players.length)]!;
    p.hand.forEach((c, i) => setTarget(c.id, { x: opp.x - 22, y: opp.y + 14, s: 0.5, ry: BACKSIDE, o: 290 + (i % 5), hideRest: true }));
  });

  const trump = g.trump.s, open = g.pairs.filter(x => !x.d);
  const useless = (c: (typeof player.hand)[number]) => me === g.defender ? !open.some(x => beats(g, c, x.a)) && !canTransfer(g, me, [c.id]) : !canAttack(g, me, [c.id]);
  // Nach Farben sortiert, Trumpf ganz rechts
  const hand = [...player.hand].sort((a, b) => Number(a.s === trump) - Number(b.s === trump) || a.s - b.s || a.r - b.r);
  fanHand(hand, hover, c => myTurn && useless(c));
}
