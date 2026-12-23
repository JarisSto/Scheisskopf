import { describe, expect, test } from 'bun:test';
import { arschlochBot } from '../src/shared/arschloch/bot.ts';
import { applyArschloch, createArschloch, finishTrick } from '../src/shared/arschloch/game.ts';
import { arschlochActors, canPlayCards, fitsTrick, titleOf, trickOver } from '../src/shared/arschloch/rules.ts';
import { ArschlochSession } from '../src/shared/arschloch/session.ts';
import type { ArschlochState } from '../src/shared/arschloch/state.ts';
import { maskArschloch } from '../src/shared/arschloch/view.ts';
import { RuleError } from '../src/shared/game.ts';
import type { ServerMessage } from '../src/shared/protocol.ts';
import { seeded } from './helpers.ts';

/** Laufende Runde aus Kartenwerten, Platz 0 kommt raus */
function table(...hands: number[][]): ArschlochState {
  let id = 0;
  return {
    players: hands.map(h => ({ hand: h.map(r => ({ id: id++, r, s: 0 })), done: false })),
    trick: [], top: null, out: [], cur: 0, passed: [], phase: 'play', swaps: [], prev: [], ranking: [], loser: -1, turns: 0,
  };
}
const ids = (g: ArschlochState, seat: number, ...ranks: number[]) => {
  const hand = [...g.players[seat]!.hand];
  return ranks.map(r => hand.splice(hand.findIndex(c => c.r === r), 1)[0]!.id);
};
const lay = (g: ArschlochState, seat: number, ...ranks: number[]) => applyArschloch(g, seat, { type: 'play', cards: ids(g, seat, ...ranks) });
const pass = (g: ArschlochState, seat: number) => applyArschloch(g, seat, { type: 'pass' });

describe('Stich', () => {
  test('gleich viele Karten mit höherem Wert, die 2 schlägt das Ass', () => {
    const g = table([9, 9, 3], [9, 10, 10, 11, 14], [2, 2, 14]);
    expect(canPlayCards(g, 0, ids(g, 0, 9, 3))).toBe(false);
    expect(canPlayCards(g, 1, ids(g, 1, 10))).toBe(false); // nicht dran
    lay(g, 0, 9, 9);
    expect(canPlayCards(g, 1, ids(g, 1, 10))).toBe(false);
    expect(canPlayCards(g, 1, ids(g, 1, 10, 11))).toBe(false);
    lay(g, 1, 10, 10);
    expect(canPlayCards(g, 2, ids(g, 2, 2, 2))).toBe(true);
  });
  test('wer passt, ist bis zum nächsten Stich raus', () => {
    const g = table([4, 6, 8], [5, 9, 9], [7, 10, 10]);
    lay(g, 0, 4); pass(g, 1); lay(g, 2, 7); lay(g, 0, 8);
    expect(g.cur).toBe(2);
    pass(g, 2);
    expect(trickOver(g)).toBe(true);
    expect(finishTrick(g)).toMatchObject({ seat: 0, count: 3 });
    expect([g.cur, g.passed, g.trick]).toEqual([0, [], []]);
  });
  test('vorab gewählte Karten passen nur mit richtiger Anzahl und höherem Wert zum Stich', () => {
    const g = table([4, 4, 4, 9], [3, 5, 8, 8, 8], [6, 6, 6]), { hand } = g.players[1]!;
    const fits = (...ranks: number[]) => fitsTrick(g, hand, ids(g, 1, ...ranks));
    expect(fits(5)).toBe(true); // noch liegt nichts
    lay(g, 0, 4, 4, 4);
    expect([fits(5), fits(8), fits(8, 8, 8)]).toEqual([false, false, true]);
  });
  test('eröffnen heißt legen', () => {
    const g = table([4], [5], [6]);
    expect(() => pass(g, 0)).toThrow(RuleError);
  });
  test('eine 2 beendet den Stich, wer zu wenige Karten hat, wird übersprungen', () => {
    const g = table([2, 3, 4, 4], [5, 5, 6], [7], [8, 8, 9]);
    lay(g, 0, 4, 4); lay(g, 1, 5, 5);
    expect(g.cur).toBe(3);
    lay(g, 3, 8, 8);
    expect(g.cur).toBe(0); // hat noch zwei Karten
    pass(g, 0); finishTrick(g); // 1 und 2 haben zu wenige
    lay(g, 3, 9); lay(g, 0, 2);
    expect(trickOver(g)).toBe(true);
  });
  test('gewinnt jemand mit seiner letzten Karte, eröffnet der Nächste', () => {
    const g = table([14], [3, 4], [5, 6]);
    expect(lay(g, 0, 14)).toMatchObject({ done: true });
    pass(g, 1); pass(g, 2); finishTrick(g);
    expect([g.cur, g.ranking]).toEqual([1, [0]]);
  });
  test('der Letzte mit Karten ist das Arschloch', () => {
    const g = table([4], [5], [6, 6]);
    lay(g, 0, 4); lay(g, 1, 5);
    expect([g.phase, g.loser, g.ranking]).toEqual(['over', 2, [0, 1, 2]]);
  });
});

describe('Tausch', () => {
  const setup = () => {
    const g = table([3, 4, 5], [6, 7, 8], [14, 14, 14]);
    return Object.assign(g, { cur: -1, phase: 'swap', prev: [0, 1, 2], swaps: [{ high: 0, low: 2, count: 2, ask: 0, got: [], given: [] }] } as Partial<ArschlochState>);
  };
  const ranks = (g: ArschlochState, seat: number) => g.players[seat]!.hand.map(c => c.r);
  test('der Präsident fragt nach einem Wert, bekommt bis zu 2 und gibt genauso viele zurück', () => {
    const g = setup();
    expect(() => applyArschloch(g, 0, { type: 'give', cards: ids(g, 0, 3, 4) })).toThrow(RuleError); // erst fragen
    expect(() => applyArschloch(g, 2, { type: 'ask', r: 14 })).toThrow(RuleError);
    expect(applyArschloch(g, 0, { type: 'ask', r: 14 })).toMatchObject({ to: 2, r: 14, count: 2 });
    expect([ranks(g, 0), ranks(g, 2), arschlochActors(g)]).toEqual([[3, 4, 5, 14, 14], [14], [0]]);
    expect(() => applyArschloch(g, 0, { type: 'ask', r: 13 })).toThrow(RuleError);
    applyArschloch(g, 0, { type: 'give', cards: ids(g, 0, 3, 4) });
    expect([ranks(g, 0), ranks(g, 2), g.phase, g.cur]).toEqual([[5, 14, 14], [14, 3, 4], 'play', 2]);
  });
  test('hat das Arschloch nur eine, geht auch nur eine zurück', () => {
    const g = setup();
    g.players[2]!.hand[0] = { ...g.players[2]!.hand[0]!, r: 2 };
    applyArschloch(g, 0, { type: 'ask', r: 2 });
    expect(() => applyArschloch(g, 0, { type: 'give', cards: ids(g, 0, 3, 4) })).toThrow(RuleError);
    applyArschloch(g, 0, { type: 'give', cards: ids(g, 0, 3) });
    expect(g.phase).toBe('play');
  });
  test('daneben gefragt: kein zweiter Versuch, der Tausch fällt aus', () => {
    const g = setup();
    expect(applyArschloch(g, 0, { type: 'ask', r: 2 })).toMatchObject({ count: 0 });
    expect([ranks(g, 0), ranks(g, 2), g.phase, g.cur]).toEqual([[3, 4, 5], [14, 14, 14], 'play', 2]);
    expect(() => applyArschloch(g, 0, { type: 'ask', r: 14 })).toThrow(RuleError);
  });
  test('ab 4 Spielern fragen Präsident und Vizepräsident unabhängig voneinander', () => {
    const g = createArschloch(4, [2, 0, 1, 3], seeded(5));
    expect(g.swaps.map(s => [s.high, s.low, s.count])).toEqual([[2, 3, 2], [0, 1, 1]]);
    expect(arschlochActors(g)).toEqual([2, 0]);
    for (const seat of [0, 2]) while (arschlochActors(g).includes(seat)) applyArschloch(g, seat, arschlochBot(maskArschloch(g, seat), seat));
    expect([g.phase, g.cur]).toEqual(['play', 3]);
    expect(g.players.map(p => p.hand.length)).toEqual([13, 13, 13, 13]);
  });
  test('zu dritt tauschen nur Präsident und Arschloch', () => expect(createArschloch(3, [0, 1, 2], seeded(1)).swaps).toHaveLength(1));
  test('Unbeteiligte sehen die Karten nicht', () => {
    const g = createArschloch(4, [0, 1, 2, 3], seeded(5));
    const { r } = g.players[3]!.hand[0]!;
    applyArschloch(g, 0, { type: 'ask', r });
    expect(g.swaps[0]!.got.length).toBeGreaterThan(0);
    expect(maskArschloch(g, 1).swaps[0]!.got.every(c => c.r === 0)).toBe(true);
    expect(maskArschloch(g, 3).swaps[0]!.got.every(c => c.r > 0)).toBe(true);
  });
});

test('Titel', () => {
  const all = (n: number) => Array.from({ length: n }, (_, i) => titleOf(i, n));
  expect(all(3)).toEqual(['Präsident', 'Neutral', 'Arschloch']);
  expect(all(5)).toEqual(['Präsident', 'Vizepräsident', 'Neutral', 'Vize-Arschloch', 'Arschloch']);
});

test('ohne Vorrunde fängt die Kreuz 3 an', () => {
  const g = createArschloch(5, [], seeded(3));
  expect(g.players[g.cur]!.hand.some(c => c.r === 3 && c.s === 3)).toBe(true);
});

test('1.000 Bot-Runden enden, ohne Karten zu verlieren', () => {
  for (let n = 3; n <= 7; n++) for (let i = 0, prev: number[] = []; i < 200; i++) {
    const g = createArschloch(n, prev, seeded(n * 1000 + i));
    while (g.phase !== 'over') {
      if (g.turns > 1000) throw new Error(`Endlos: ${n} Spieler, Runde ${i}`);
      const seat = arschlochActors(g)[0];
      if (seat === undefined) finishTrick(g); else applyArschloch(g, seat, arschlochBot(maskArschloch(g, seat), seat));
      const all = [...g.trick, ...g.out, ...g.players.flatMap(p => p.hand)];
      if (all.length !== 52 || new Set(all.map(c => c.id)).size !== 52) throw new Error('Karten verloren');
    }
    expect(new Set(g.ranking).size).toBe(n);
    prev = g.ranking;
  }
}, 20000);

test('kaputte Eingaben ändern nichts', () => {
  for (const prev of [[], [2, 0, 1]]) {
    const g = createArschloch(3, prev, seeded(4)), before = JSON.stringify(g), a = g.players[0]!.hand[0]!.id;
    const bad: unknown[] = [{}, { type: 'play' }, { type: 'play', cards: [] }, { type: 'play', cards: [a, a] }, { type: 'play', cards: [999] }, { type: 'pass' }, { type: 'give' }, { type: 'give', cards: [a, a] }, { type: 'give', cards: [a] }, { type: 'take' }, { type: 'ask' }, { type: 'ask', r: 1 }, { type: 'ask', r: 2.5 }, { type: 'ask', r: '14' }];
    for (const x of bad) for (const seat of [0, 1, 2]) expect(() => applyArschloch(g, seat, x as never)).toThrow(RuleError);
    expect(JSON.stringify(g)).toBe(before);
  }
});

test.each([[3, 1, false], [4, 2, true], [7, 3, true]])('Tisch mit %i Plätzen, davon %i Menschen, läuft bis zum Ende (Tausch: %p)', async (n, humans, swap) => {
  const seats = Array.from({ length: n }, (_, i) => ({ name: `P${i}`, bot: i >= humans, avatar: i }));
  const session = new ArschlochSession(seats, swap ? seats.map((_, i) => i) : [], { rng: seeded(7), timeScale: 0 });
  const { promise, resolve } = Promise.withResolvers<void>(), errors: string[] = [];
  for (let seat = 0; seat < humans; seat++) session.subscribe(seat, msg => {
    const m = JSON.parse(JSON.stringify(msg)) as ServerMessage;
    if (m.type === 'error') { errors.push(m.message); return; }
    const g = m.view.arschloch!;
    if (g.players.some((p, i) => i !== seat && p.hand.some(c => c.r !== 0))) throw new Error('Sicht verrät verdeckte Karten');
    if (m.event?.type === 'end') resolve();
    // Beim Tausch sind zwei gleichzeitig dran: nur der erste handelt, damit kein Zug veraltet
    else if (arschlochActors(g)[0] === seat) setTimeout(() => { const now = session.viewFor(seat).arschloch!; if (arschlochActors(now)[0] === seat) session.act(seat, arschlochBot(now, seat)); });
  });
  session.start();
  await promise;
  expect(errors).toEqual([]);
  expect(session.viewFor(0).arschloch!.ranking).toHaveLength(n);
  session.close();
}, 10000);
