/** Zielposition jeder Karte aus dem Spielstand ableiten, dazu die Mausabfrage. */
import { type Card, SPECIAL } from '../../shared/cards.ts';
import { canCombine, canPlay, canSwap, source } from '../../shared/rules.ts';
import { app, calm, table } from '../app.ts';
import { lateCards, type Zone } from '../controller.ts';
import { type Target, THICK } from '../render/cardView.ts';
import { size, SLANT } from '../render/stage.ts';
import { mouse } from '../render/widgets.ts';
import { settings } from '../settings.ts';
import { layout, relativeSeat } from './layout.ts';
import { type Pose, restPile } from './pile.ts';

export interface Hover { id: number; r: number; zone: Zone; slot: number }

export const BACKSIDE = Math.PI;
const sortKey = (r: number) => (SPECIAL.has(r) ? r + 20 : r);
export const setTarget = (id: number, t: Target) => { const v = app.cards.get(id); if (v) v.target = t; };

export function hoveredCard(): Hover | null {
  const t = table();
  if (!t || t.view.status !== 'game' || app.overlay) return null;
  const { hand, hidden, open } = t.player, at = (zone: Zone) => (c: Card | null, slot: number) => ({ c, zone, slot });
  return pickCard([...hand.map(at('hand')), ...hidden.map((c, i) => at('hidden')(open[i] ? null : c, i)), ...open.map(at('open'))]);
}

/** Oberste Karte unter der Maus */
export function pickCard(cards: { c: Card | null; zone: Zone; slot: number }[]): Hover | null {
  let best: Hover | null = null, top = -1;
  for (const { c, zone, slot } of cards) {
    const p = c && app.cards.get(c.id)?.target;
    if (!c || !p) continue;
    const up = ((p.z ?? 0) + THICK) * SLANT, base = (p.baseY ?? p.y) - up;
    if (Math.abs(mouse.x - p.x) <= 24 && mouse.y >= Math.min(base, p.y - up) - 32 && mouse.y <= base + 32 && p.o > top) { best = { id: c.id, r: c.r, zone, slot }; top = p.o; }
  }
  return best;
}

/** Eigene Handkarten als Reihe, die Karte unter der Maus hebt sich heraus */
export function fanHand(hand: readonly Card[], hover: Hover | null, dim: (c: Card) => boolean): void {
  const { l, r, y } = layout.hand, step = hand.length > 1 ? Math.min(50, (r - l - 48) / (hand.length - 1)) : 0;
  // Die Nachbarn machen der Karte unter der Maus Platz
  const hotAt = hand.findIndex(c => c.id === hover?.id), room = step < 50 ? 7 : 2;
  hand.forEach((c, i) => {
    const hot = i === hotAt, part = hotAt < 0 ? 0 : Math.sign(i - hotAt) * room;
    const x = Math.round((l + r) / 2 + (i - (hand.length - 1) / 2) * step) + part;
    const tilt = hot && !calm ? { rx: (mouse.y - y) * 0.006, ry: (mouse.x - x) * 0.012 } : {};
    setTarget(c.id, { x, y: y - (app.sel.includes(c.id) ? 12 : hot ? 6 : 0), o: 400 + i, baseY: y, glow: app.sel.includes(c.id), dim: dim(c), ...tilt });
  });
}

/** Höher wird kein Stapel, bei vielen Karten rücken sie enger zusammen */
const MAX_HEIGHT = 24;
const thickness = (n: number) => Math.min(THICK, MAX_HEIGHT / Math.max(1, n));

let poses: Pose[] = [], posesKey = '', pileIds: number[] = [];

/** Schlägt eine Karte auf dem Stapel auf, hüpfen die obersten darunter mit */
export function joltPile(): void {
  if (calm || !settings.effects) return;
  pileIds.forEach((id, i) => {
    const hit = app.cards.get(id)?.impact ?? 0;
    if (hit > 90) for (let k = 1; k <= 4 && i - k >= 0; k++) app.cards.get(pileIds[i - k]!)?.jolt((hit * 0.3) / k);
  });
}

export function updateTargets(hover: Hover | null): void {
  const t = table();
  if (!t) return;
  const { g, view, me } = t, { W } = size, { pile, draw } = layout;
  const revealed = view.reveal?.cards ?? [], shown = new Set(revealed.map(c => c.id));

  // Nachziehstapel: höchstens 24 sichtbare Lagen, die übrigen Karten stecken unsichtbar dazwischen
  const deck = g.draw.length, thin = thickness(deck), every = Math.ceil(deck / 24);
  g.draw.forEach((c, i) => {
    const top = (deck - 1 - i) % every === 0, layers = Math.min(every, i + 1);
    setTarget(c.id, { x: draw.x, y: draw.y, z: (i + 1 - layers) * thin, th: layers * thin, ry: BACKSIDE, o: i, vis: top, shade: i < every ? 1 : 0 });
  });
  const stack = [...g.pile, ...revealed];
  const th = thickness(stack.length), key = stack.map(c => c.id).join();
  if (key !== posesKey) { posesKey = key; pileIds = stack.map(c => c.id); poses = restPile(stack, th); }
  stack.forEach((c, i) => {
    const p = poses[i]!, depth = stack.length - 1 - i, shade = i === 0 ? 1 : Math.max(0, 1 - depth / 5);
    setTarget(c.id, { x: pile.x + p.x, y: pile.y - p.y, z: p.z, th, rx: Math.atan(p.sy), ry: -Math.atan(p.sx), rz: p.rz, o: 200 + i, shade, bounce: true });
  });
  // Abgeräumte Karten verbrennen auf der Stelle, eine Bombe schleudert sie dabei weg
  for (const c of g.out) {
    const v = app.cards.get(c.id), a = c.id * 2.4;
    if (!v) continue;
    v.target = v.blast ? { x: pile.x + Math.cos(a) * W * 0.6, y: pile.y + Math.sin(a) * W * 0.6, rx: Math.cos(a) * 5, rz: a * 2, o: 100, slow: true, burn: true } : { ...(v.target ?? pile), o: v.target?.o ?? 100, burn: true };
  }

  g.players.forEach((p, seat) => {
    const mine = seat === me, opp = layout.opp[relativeSeat(seat, me, g.players.length)]!;
    const at = mine ? { ...layout.own, s: 1, peek: 5 } : { x: opp.x, y: opp.y + 46, step: 26, s: 0.5, peek: 3 };
    const active = mine && t.myTurn, src = source(g, seat);
    const locked = active && src === 'hand' && !canCombine(g, me) && !canSwap(g, me);
    for (let k = 0; k < 3; k++) {
      const x = at.x + (k - 1) * at.step, hidden = p.hidden[k], open = p.open[k];
      if (hidden && !shown.has(hidden.id)) {
        const y = at.y - at.peek, hot = active && src === 'hidden' && hover?.id === hidden.id;
        setTarget(hidden.id, { x, y: y - (hot ? 5 : 0), s: at.s, ry: BACKSIDE, o: 300 + k * 2, baseY: y, dim: locked });
      }
      if (open && !shown.has(open.id)) {
        const lift = mine && app.sel.includes(open.id) ? 10 : mine && hover?.id === open.id ? 4 : 0;
        setTarget(open.id, { x, y: at.y - lift, z: hidden ? THICK * at.s : 0, s: at.s, o: 301 + k * 2, baseY: at.y, glow: mine && app.sel.includes(open.id), dim: locked || (active && src === 'open' && !canPlay(g.pile, open.r)) });
      }
    }
    const hand = p.hand.filter(c => !shown.has(c.id));
    if (!mine) { hand.forEach((c, i) => setTarget(c.id, { x: opp.x - 22, y: opp.y + 14, s: 0.5, ry: BACKSIDE, o: 290 + (i % 5), hideRest: true })); return; }

    hand.sort((a, b) => sortKey(a.r) - sortKey(b.r) || a.s - b.s);
    const late = lateCards();
    fanHand(hand, hover, c => (late.length ? !late.includes(c.id) : active && !canPlay(g.pile, c.r)));
  });
}
