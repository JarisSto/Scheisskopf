/** Durak-Spielstand anlegen und Aktionen anwenden. Kein Timing, keine Darstellung, kein Netzwerk. */
import type { Card, Rng } from '../cards.ts';
import { RuleError } from '../game.ts';
import type { DurakAction, DurakEvent } from '../protocol.ts';
import { boutOver, canAttack, canDefend, canGiveUp, canPass, canTransfer, DURAK_HAND, DURAK_MAX_PLAYERS, MAX_ATTACK, nextActive, stuck } from './rules.ts';
import type { DurakState } from './state.ts';

/** 36 Karten: 6 bis Ass */
function createDeck(rng: Rng): Card[] {
  const raw: { r: number; s: number }[] = [];
  for (let s = 0; s < 4; s++) for (let r = 6; r <= 14; r++) raw.push({ r, s });
  for (let i = raw.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [raw[i], raw[j]] = [raw[j]!, raw[i]!];
  }
  // IDs erst nach dem Mischen vergeben, damit sie nichts über die Karte verraten
  return raw.map((c, id) => ({ id, ...c }));
}

export function createDurak(n: number, rng: Rng = Math.random): DurakState {
  if (n < 2 || n > DURAK_MAX_PLAYERS) throw new RangeError(`${n} Spieler gehen nicht`);
  const draw = createDeck(rng), trump = draw[0]!;
  const g: DurakState = {
    players: Array.from({ length: n }, () => ({ hand: [], done: false })),
    draw, trump, pairs: [], out: [], attacker: 0, defender: 0, throwers: [], passed: [], taking: false, limit: 0,
    phase: 'play', ranking: [], loser: -1, turns: 0,
  };
  for (let k = 0; k < DURAK_HAND; k++) for (const p of g.players) p.hand.push(draw.pop()!);
  // Der niedrigste Trumpf beginnt. Hat niemand einen, entscheidet der Zufall.
  let first = Math.floor(rng() * n), low = Infinity;
  g.players.forEach((p, seat) => { for (const c of p.hand) if (c.s === trump.s && c.r < low) { low = c.r; first = seat; } });
  openBout(g, first);
  return g;
}

function openBout(g: DurakState, attacker: number): void {
  g.passed = [];
  g.taking = false;
  g.pairs = [];
  aim(g, attacker);
}

/** Richtet den Angriff auf den Spieler nach `attacker` und bestimmt dessen Nachbarn */
function aim(g: DurakState, attacker: number): void {
  g.attacker = attacker;
  g.defender = nextActive(g, attacker);
  g.throwers = [...new Set([attacker, nextActive(g, g.defender)])];
  g.limit = Math.min(MAX_ATTACK, g.players[g.defender]!.hand.length);
}

/** Wendet eine Aktion an. Wirft RuleError, wenn sie nicht erlaubt ist, und ändert dann nichts. */
export function applyDurak(g: DurakState, seat: number, a: DurakAction): DurakEvent {
  const p = g.players[seat];
  if (!p) throw new RuleError('Unbekannter Platz');
  switch (a.type) {
    case 'attack': {
      if (!Array.isArray(a.cards) || !canAttack(g, seat, a.cards)) throw new RuleError('Diese Karten darfst du nicht legen');
      const first = !g.pairs.length;
      for (const id of a.cards) g.pairs.push({ a: p.hand.find(c => c.id === id)!, d: null });
      p.hand = p.hand.filter(c => !a.cards.includes(c.id));
      return { type: 'attack', seat, count: a.cards.length, first, done: laid(g, seat) };
    }
    case 'defend': {
      if (!canDefend(g, seat, a.card, a.slot)) throw new RuleError('Damit kannst du nicht schlagen');
      const card = p.hand.find(c => c.id === a.card)!, pair = g.pairs[a.slot]!;
      pair.d = card;
      p.hand = p.hand.filter(c => c !== card);
      return { type: 'defend', seat, trump: card.s === g.trump.s && pair.a.s !== g.trump.s, done: laid(g, seat) };
    }
    case 'transfer': {
      if (!Array.isArray(a.cards) || !canTransfer(g, seat, a.cards)) throw new RuleError('Weiterleiten nicht erlaubt');
      for (const id of a.cards) g.pairs.push({ a: p.hand.find(c => c.id === id)!, d: null });
      p.hand = p.hand.filter(c => !a.cards.includes(c.id));
      aim(g, seat);
      return { type: 'transfer', seat, to: g.defender, count: a.cards.length, done: laid(g, seat) };
    }
    case 'take':
      if (!canGiveUp(g, seat)) throw new RuleError('Aufnehmen nicht erlaubt');
      g.turns++;
      g.taking = true;
      g.passed = stuck(g);
      return { type: 'giveUp', seat };
    case 'pass':
      if (!canPass(g, seat)) throw new RuleError('Gerade nicht möglich');
      g.turns++;
      g.passed.push(seat);
      return { type: 'pass', seat };
    default:
      throw new RuleError('Unbekannte Aktion');
  }
}

/** Nach jeder gelegten Karte: Nachbarn neu fragen und prüfen, ob der Spieler fertig ist */
function laid(g: DurakState, seat: number): boolean {
  g.turns++;
  g.passed = stuck(g);
  return finish(g, seat);
}

function finish(g: DurakState, seat: number): boolean {
  const p = g.players[seat]!;
  if (p.done || p.hand.length || g.draw.length) return false;
  p.done = true;
  g.ranking.push(seat);
  return true;
}

/** Angriff abrechnen: abräumen oder aufnehmen, nachziehen, nächsten Angriff eröffnen */
export function finishBout(g: DurakState): DurakEvent {
  if (!boutOver(g)) throw new RuleError('Gerade nicht möglich');
  const { attacker, defender, taking } = g, n = g.players.length;
  const cards = g.pairs.flatMap(p => (p.d ? [p.a, p.d] : [p.a]));
  g.turns++;
  if (taking) g.players[defender]!.hand.push(...cards); else g.out.push(...cards);
  g.pairs = [];

  // Der Angreifer zieht zuerst, dann reihum, der Verteidiger zuletzt
  const order = [...Array.from({ length: n }, (_, k) => (attacker + k) % n).filter(s => s !== defender), defender];
  for (const s of order) {
    const { hand } = g.players[s]!;
    while (hand.length < DURAK_HAND && g.draw.length) hand.push(g.draw.pop()!);
  }
  const finished = order.filter(s => finish(g, s));

  const left = g.players.flatMap((p, s) => (p.done ? [] : [s]));
  if (left.length < 2) {
    g.phase = 'over';
    g.loser = left[0] ?? -1;
    g.ranking.push(...left);
  } else openBout(g, taking || g.players[defender]!.done ? nextActive(g, defender) : defender);
  return { type: taking ? 'pickUp' : 'beaten', seat: defender, count: cards.length, finished };
}
