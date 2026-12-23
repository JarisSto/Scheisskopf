/** Spielstand anlegen und Aktionen anwenden. Kein Timing, keine Darstellung, kein Netzwerk. */
import { type Card, createDeck, JOKER, type Rng } from './cards.ts';
import type { GameAction, GameEvent } from './protocol.ts';
import { BOMB, canLay, canPlay, canSwap, effective, HAND_SIZE, MAX_PLAYERS, MIN_PLAYERS, mustTake, others, ownCards, source, startRanks, topRun } from './rules.ts';
import type { GameState, Player } from './state.ts';

/** Aktion verstößt gegen die Regeln. Der Spielstand bleibt dabei unverändert. */
export class RuleError extends Error {}

export function createGame(playerCount: number, decks: number, rng: Rng = Math.random): GameState {
  if (playerCount < MIN_PLAYERS || playerCount > MAX_PLAYERS) throw new RangeError(`${playerCount} Spieler gehen nicht`);
  for (;;) {
    const g = deal(playerCount, decks, rng);
    if (startRanks(g).length) return g; // sonst hat niemand eine Startkarte: neu geben
  }
}

function deal(n: number, decks: number, rng: Rng): GameState {
  const draw = createDeck(decks, rng);
  if (draw.length < n * 11) throw new RangeError('Zu wenige Karten');
  const players: Player[] = Array.from({ length: n }, () => ({ hand: [], open: [], hidden: [], swapped: false, played: false, done: false }));
  const give = (zone: 'hidden' | 'open' | 'hand', count: number) => {
    for (let k = 0; k < count; k++) for (const p of players) p[zone].push(draw.pop()!);
  };
  give('hidden', 3); give('open', 3); give('hand', HAND_SIZE);
  return { decks, players, draw, pile: [], out: [], cur: -1, phase: 'start', ranking: [], loser: -1, turns: 0, late: null };
}

const validSlot = (slot: unknown): slot is number => slot === 0 || slot === 1 || slot === 2;

/** Prüft eine Aktion, ohne etwas zu ändern, und liefert die gespielten Karten. */
export function checkAction(g: GameState, seat: number, a: GameAction): Card[] {
  const p = g.players[seat];
  if (!p) throw new RuleError('Unbekannter Platz');
  const myTurn = g.phase === 'play' && g.cur === seat;
  switch (a.type) {
    case 'play':
      if (!Array.isArray(a.cards) || !canLay(g, seat, a.cards, startRanks(g))) throw new RuleError('Diese Karten darfst du nicht legen');
      return ownCards(g, seat, a.cards)!;
    case 'flip': {
      const card = validSlot(a.slot) ? p.hidden[a.slot] : null;
      if (!myTurn || !card || source(g, seat) !== 'hidden' || effective(g.pile) === JOKER) throw new RuleError('Aufdecken nicht erlaubt');
      return [card];
    }
    case 'take':
      if (!myTurn || !mustTake(g, seat)) throw new RuleError('Aufnehmen nicht erlaubt');
      return [];
    case 'swap':
      if (!canSwap(g, seat) || !validSlot(a.slot) || !p.open[a.slot] || !p.hand.some(c => c.id === a.card)) throw new RuleError('Tauschen nicht erlaubt');
      return [];
    default:
      throw new RuleError('Unbekannte Aktion');
  }
}

/** Wendet eine Aktion an. Wirft RuleError, wenn sie nicht erlaubt ist. */
export function applyAction(g: GameState, seat: number, a: GameAction): GameEvent {
  const cards = checkAction(g, seat, a), p = g.players[seat]!;
  switch (a.type) {
    case 'swap': {
      const h = p.hand.findIndex(c => c.id === a.card), card = p.hand[h]!;
      p.hand[h] = p.open[a.slot]!;
      p.open[a.slot] = card;
      p.swapped = true;
      return { type: 'swap', seat };
    }
    case 'take':
      return collect(g, seat);
    case 'flip':
      p.hidden[a.slot] = null;
      if (canPlay(g.pile, cards[0]!.r)) return resolve(g, seat, cards);
      p.hand.push(cards[0]!);
      return collect(g, seat);
    case 'play':
      p.hand = p.hand.filter(c => !cards.includes(c));
      p.open = p.open.map(c => (c && cards.includes(c) ? null : c));
      return resolve(g, seat, cards);
  }
}

function collect(g: GameState, seat: number): GameEvent {
  g.turns++;
  const taken = g.pile.filter(c => c.r !== JOKER);
  g.out.push(...g.pile.filter(c => c.r === JOKER)); // Joker sind nach dem Aufnehmen aus dem Spiel
  g.players[seat]!.hand.push(...taken);
  g.pile = [];
  g.late = null;
  g.cur = others(g, seat)[0]!;
  return { type: 'take', seat, count: taken.length };
}

function resolve(g: GameState, seat: number, cards: Card[]): GameEvent {
  const p = g.players[seat]!, r = cards[0]!.r, late = g.phase === 'play' && seat !== g.cur;
  // Beim Zwischenwerfen bleiben die übrigen gleichen Karten weiter erlaubt
  const again = late ? g.late!.cards.filter(id => !cards.some(c => c.id === id)) : [];
  g.late = null;
  g.turns++;
  g.phase = 'play';
  p.played = true;
  g.pile.push(...cards);

  const bomb = topRun(g.pile, r) >= BOMB, burn = !bomb && r === 10, clear = bomb || burn;
  if (clear) { g.out.push(...g.pile); g.pile = []; }
  while (p.hand.length < HAND_SIZE && g.draw.length) {
    const c = g.draw.pop()!;
    p.hand.push(c);
    if (c.r === r) again.push(c.id);
  }

  const rest = others(g, seat);
  const ev = { type: 'play' as const, seat, r, count: cards.length, bomb, burn, skipped: [] as number[], done: false, late };
  if (!p.hand.length && !p.open.some(Boolean) && !p.hidden.some(Boolean)) {
    p.done = ev.done = true;
    g.ranking.push(seat);
    if (rest.length === 1) {
      g.loser = rest[0]!;
      g.ranking.push(g.loser);
      g.phase = 'over';
      return ev;
    }
  }
  if (clear) g.cur = p.done ? rest[0]! : seat;
  else {
    // Jeder Gegner setzt höchstens einmal aus, danach ist man selbst wieder dran
    // Beim Zwischenwerfen haben die Spieler vor `cur` schon ausgesetzt
    const next = late ? rest.slice(rest.indexOf(g.cur)) : rest, k = r === 8 ? Math.min(cards.length, next.length) : 0;
    ev.skipped = next.slice(0, k);
    g.cur = k < next.length ? next[k]! : p.done ? rest[0]! : seat;
  }
  if (again.length && g.cur !== seat) g.late = { seat, cards: again };
  return ev;
}
