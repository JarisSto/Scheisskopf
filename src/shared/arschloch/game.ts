/** Arschloch-Spielstand anlegen und Aktionen anwenden. Kein Timing, keine Darstellung, kein Netzwerk. */
import type { Card, Rng } from '../cards.ts';
import { RuleError } from '../game.ts';
import type { ArschlochAction, ArschlochEvent } from '../protocol.ts';
import { ARSCHLOCH_MAX_PLAYERS, ARSCHLOCH_MIN_PLAYERS, canAsk, canGive, canPassTrick, canPlayCards, nextToAct, openSwap, pending, trickOver } from './rules.ts';
import type { ArschlochState } from './state.ts';

/** 52 Karten ohne Joker */
function createDeck(rng: Rng): Card[] {
  const raw: { r: number; s: number }[] = [];
  for (let s = 0; s < 4; s++) for (let r = 2; r <= 14; r++) raw.push({ r, s });
  for (let i = raw.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [raw[i], raw[j]] = [raw[j]!, raw[i]!];
  }
  // IDs erst nach dem Mischen vergeben, damit sie nichts über die Karte verraten
  return raw.map((c, id) => ({ id, ...c }));
}

/** `prev`: Rangfolge der letzten Runde. Damit wird vor dem Spiel getauscht, und das Arschloch kommt raus. */
export function createArschloch(n: number, prev: readonly number[] = [], rng: Rng = Math.random): ArschlochState {
  if (n < ARSCHLOCH_MIN_PLAYERS || n > ARSCHLOCH_MAX_PLAYERS) throw new RangeError(`${n} Spieler gehen nicht`);
  if (prev.length && (prev.length !== n || [...prev].sort((a, b) => a - b).some((s, i) => s !== i))) throw new RangeError('Rangfolge passt nicht zu den Spielern');
  const g: ArschlochState = {
    players: Array.from({ length: n }, () => ({ hand: [], done: false })),
    trick: [], top: null, out: [], cur: -1, passed: [], phase: 'play', swaps: [], prev: [...prev], ranking: [], loser: -1, turns: 0,
  };
  // Geht es nicht auf, haben einige eine Karte mehr. Wer das ist, entscheidet der Zufall.
  const deck = createDeck(rng), offset = Math.floor(rng() * n);
  deck.forEach((c, i) => g.players[(offset + i) % n]!.hand.push(c));
  if (!prev.length) {
    // Wer die Kreuz 3 hat, fängt an
    g.cur = g.players.findIndex(p => p.hand.some(c => c.r === 3 && c.s === 3));
    return g;
  }
  g.phase = 'swap';
  g.swaps.push({ high: prev[0]!, low: prev[n - 1]!, count: 2, ask: 0, got: [], given: [] });
  if (n > 3) g.swaps.push({ high: prev[1]!, low: prev[n - 2]!, count: 1, ask: 0, got: [], given: [] });
  return g;
}

/** Haben alle gefragt und zurückgegeben, geht es los */
function endSwap(g: ArschlochState): void {
  if (!g.swaps.some(pending)) { g.phase = 'play'; g.cur = g.prev.at(-1)!; }
}

/** Wendet eine Aktion an. Wirft RuleError, wenn sie nicht erlaubt ist, und ändert dann nichts. */
export function applyArschloch(g: ArschlochState, seat: number, a: ArschlochAction): ArschlochEvent {
  const p = g.players[seat];
  if (!p) throw new RuleError('Unbekannter Platz');
  switch (a.type) {
    case 'ask': {
      if (!canAsk(g, seat, a.r)) throw new RuleError('Danach kannst du nicht fragen');
      const deal = openSwap(g, seat)!, from = g.players[deal.low]!;
      deal.ask = a.r;
      deal.got = from.hand.filter(c => c.r === a.r).slice(0, deal.count);
      from.hand = from.hand.filter(c => !deal.got.includes(c));
      p.hand.push(...deal.got);
      g.turns++;
      endSwap(g);
      return { type: 'ask', seat, to: deal.low, r: a.r, count: deal.got.length };
    }
    case 'give': {
      if (!Array.isArray(a.cards) || !canGive(g, seat, a.cards)) throw new RuleError('Diese Karten kannst du nicht abgeben');
      const deal = openSwap(g, seat)!;
      deal.given = a.cards.map(id => p.hand.find(c => c.id === id)!);
      p.hand = p.hand.filter(c => !a.cards.includes(c.id));
      g.players[deal.low]!.hand.push(...deal.given);
      g.turns++;
      endSwap(g);
      return { type: 'give', seat, to: deal.low, count: deal.given.length };
    }
    case 'play': {
      if (!Array.isArray(a.cards) || !canPlayCards(g, seat, a.cards)) throw new RuleError('Diese Karten darfst du nicht legen');
      const cards = a.cards.map(id => p.hand.find(c => c.id === id)!), first = !g.top, { r } = cards[0]!;
      p.hand = p.hand.filter(c => !cards.includes(c));
      g.trick.push(...cards);
      g.top = { seat, count: cards.length, r };
      g.turns++;
      if (!p.hand.length) { p.done = true; g.ranking.push(seat); }
      const left = g.players.flatMap((q, s) => (q.done ? [] : [s]));
      if (left.length < 2) {
        g.phase = 'over'; g.cur = -1; g.loser = left[0]!;
        g.ranking.push(g.loser);
      } else g.cur = nextToAct(g, seat);
      return { type: 'lay', seat, count: cards.length, r, first, done: p.done };
    }
    case 'pass':
      if (!canPassTrick(g, seat)) throw new RuleError('Du musst eine Karte legen');
      g.passed.push(seat);
      g.turns++;
      g.cur = nextToAct(g, seat);
      return { type: 'pass', seat };
    default:
      throw new RuleError('Unbekannte Aktion');
  }
}

/** Stich abräumen. Wer zuletzt gelegt hat, kommt raus, oder der Nächste nach ihm, falls er fertig ist. */
export function finishTrick(g: ArschlochState): ArschlochEvent {
  if (!trickOver(g)) throw new RuleError('Gerade nicht möglich');
  const { seat } = g.top!, n = g.players.length, count = g.trick.length;
  g.out.push(...g.trick);
  g.trick = []; g.top = null; g.passed = [];
  g.cur = seat;
  while (g.players[g.cur]!.done) g.cur = (g.cur + 1) % n;
  g.turns++;
  return { type: 'trick', seat, count };
}
