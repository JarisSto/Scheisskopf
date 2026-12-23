import { describe, expect, test } from 'bun:test';
import { JOKER } from '../src/shared/cards.ts';
import { applyAction, createGame, RuleError } from '../src/shared/game.ts';
import { canLay, canPlay, decksFor, mustTake, startRanks } from '../src/shared/rules.ts';
import { maskState } from '../src/shared/view.ts';
import { allCards, handIds, seeded, table } from './helpers.ts';

const playable = (pile: number[]) => {
  const g = table({ pile, hands: [[4], [4]] });
  return [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, JOKER].filter(r => canPlay(g.pile, r));
};
const play = (g: ReturnType<typeof table>, seat: number, r: number, n?: number) => applyAction(g, seat, { type: 'play', cards: handIds(g, seat, r, n) });

describe('Was darf gelegt werden', () => {
  test('gleich oder höher, Sonderkarten immer', () => expect(playable([12])).toEqual([2, 3, 10, 12, 13, 14, JOKER]));
  test('auf 7 nur 7 oder niedriger', () => expect(playable([7])).toEqual([2, 3, 4, 5, 6, 7, 10, JOKER]));
  test('auf 2 alles', () => expect(playable([13, 2])).toHaveLength(14));
  test('auf Joker nur 3', () => expect(playable([5, JOKER])).toEqual([3]));
  test('mehrere 3en leiten weiter', () => expect(playable([13, 3, 3])).toEqual(playable([13])));
  test('3 auf Joker leitet den Joker weiter', () => expect(playable([JOKER, 3])).toEqual([3]));
  test('3 auf leerem Stapel: alles', () => expect(playable([3])).toHaveLength(14));
});

describe('8 aussetzen', () => {
  test('eine 8', () => { const g = table({ hands: [[8, 5], [5], [5]] }); expect(play(g, 0, 8)).toMatchObject({ skipped: [1] }); expect(g.cur).toBe(2); });
  test('mehr 8en als Gegner: selbst wieder dran', () => { const g = table({ hands: [[8, 8, 8, 5], [5], [5]] }); play(g, 0, 8); expect(g.cur).toBe(0); });
  test('3 auf 8 lässt niemanden aussetzen', () => { const g = table({ pile: [8], hands: [[3, 5], [9], [5]] }); play(g, 0, 3); expect(g.cur).toBe(1); expect(canPlay(g.pile, 5)).toBe(false); });
  test('vier 8en sind eine Bombe', () => { const g = table({ hands: [[8, 8, 8, 8, 5], [5], [5]] }); expect(play(g, 0, 8)).toMatchObject({ bomb: true, skipped: [] }); expect(g.cur).toBe(0); });
});

describe('Stapel abräumen', () => {
  test('Bombe über mehrere Spieler', () => { const g = table({ pile: [5, 9, 9], hands: [[9, 9, 4], [5]] }); expect(play(g, 0, 9)).toMatchObject({ bomb: true }); expect([g.pile.length, g.out.length, g.cur]).toEqual([0, 5, 0]); });
  test('nie mehr als 4 gleiche', () => { const g = table({ pile: [9, 9], hands: [[9, 9, 9], [5]] }); expect(canLay(g, 0, handIds(g, 0, 9), [])).toBe(false); });
  test('andere Karte dazwischen: keine Bombe', () => { const g = table({ pile: [9, 9, 3], hands: [[9, 9, 4], [5]] }); expect(play(g, 0, 9)).toMatchObject({ bomb: false }); });
  test('10 räumt ab, nochmal dran', () => { const g = table({ pile: [13], hands: [[10, 4], [5]] }); expect(play(g, 0, 10)).toMatchObject({ burn: true }); expect(g.cur).toBe(0); });
});

describe('Zwischenwerfen', () => {
  // Der Nachziehstapel wird von hinten gezogen
  const start = (pile: number[], hand: number[], draw: number[], players = 3) => table({ pile, hands: [hand, ...Array(players - 1).fill([14, 14, 14, 14, 14])], draw });
  test('gleiche Karte gezogen: der Nächste ist dran, dazwischen geht sie noch', () => {
    const g = start([5], [9, 4, 4, 4, 4], [6, 9]);
    play(g, 0, 9);
    expect(g.cur).toBe(1);
    expect(play(g, 0, 9)).toMatchObject({ late: true, count: 1 });
    expect([g.pile.map(c => c.r), g.cur, g.late]).toEqual([[5, 9, 9], 1, null]);
    expect(g.players[0]!.hand).toHaveLength(5);
  });
  test('wieder die gleiche gezogen: nochmal', () => { const g = start([], [9, 4, 4, 4, 4], [6, 9, 9]); play(g, 0, 9); play(g, 0, 9); play(g, 0, 9); expect(g.pile).toHaveLength(3); });
  test('zwei gezogen: auch einzeln', () => { const g = start([], [9, 9, 4, 4, 4], [6, 6, 9, 9]); play(g, 0, 9); play(g, 0, 9, 1); expect(play(g, 0, 9, 1)).toMatchObject({ bomb: true }); });
  test('zu spät, sobald der Nächste gelegt oder aufgenommen hat', () => {
    const a = start([], [9, 4, 4, 4, 4], [6, 9]); play(a, 0, 9); play(a, 1, 14, 1); expect(() => play(a, 0, 9)).toThrow(RuleError);
    const b = start([], [JOKER, 4, 4, 4, 4], [6, JOKER]); play(b, 0, JOKER); applyAction(b, 1, { type: 'take' }); expect(() => play(b, 0, JOKER)).toThrow(RuleError);
  });
  test('nur die gezogene Karte, keine zurückgehaltene und keine andere', () => {
    const g = start([], [9, 9, 4, 4, 4], [9]), [first, kept] = handIds(g, 0, 9) as [number, number];
    applyAction(g, 0, { type: 'play', cards: [first] });
    expect(() => applyAction(g, 0, { type: 'play', cards: [kept] })).toThrow(RuleError);
    expect(() => play(g, 0, 4, 1)).toThrow(RuleError);
    expect(() => applyAction(g, 1, { type: 'play', cards: g.late!.cards })).toThrow(RuleError);
  });
  test('Bombe: Stapel weg und selbst dran', () => { const g = start([9, 9], [9, 4, 4, 4, 4], [9]); play(g, 0, 9); expect(play(g, 0, 9)).toMatchObject({ bomb: true, late: true }); expect([g.cur, g.pile.length, g.late]).toEqual([0, 0, null]); });
  test('8: noch einer setzt aus, höchstens jeder einmal', () => {
    const g = start([], [8, 4, 4, 4, 4], [8, 8], 4);
    play(g, 0, 8); expect(g.cur).toBe(2);
    expect(play(g, 0, 8)).toMatchObject({ skipped: [2] }); expect(g.cur).toBe(3);
    expect(play(g, 0, 8)).toMatchObject({ skipped: [3] }); expect(g.cur).toBe(0);
  });
  test('Joker auf den eigenen Joker', () => { const g = start([5], [JOKER, 4, 4, 4, 4], [JOKER]); play(g, 0, JOKER); play(g, 0, JOKER); expect([g.pile.length, g.cur]).toEqual([3, 1]); });
  test('nur der Spieler selbst sieht die Gelegenheit', () => { const g = start([], [9, 4, 4, 4, 4], [9]); play(g, 0, 9); expect(maskState(g, 0).late).toEqual(g.late); expect(maskState(g, 1).late).toBeNull(); });
});

describe('Aufnehmen', () => {
  test('Joker kommt aus dem Spiel, der Nächste ist dran', () => {
    const g = table({ pile: [4, JOKER], hands: [[5], [6]] });
    expect(applyAction(g, 0, { type: 'take' })).toMatchObject({ count: 1 });
    expect(g.players[0]!.hand.map(c => c.r)).toEqual([5, 4]);
    expect([g.out.length, g.cur]).toEqual([1, 1]);
  });
  test('nicht freiwillig', () => { const g = table({ pile: [13], hands: [[14], [6]] }); expect(() => applyAction(g, 0, { type: 'take' })).toThrow(RuleError); });
});

describe('Endphase', () => {
  test('letzte Handkarten mit gleichen offenen kombinieren', () => {
    const g = table({ hands: [[7], [5]], open: [[7, 7, 9]] }), p = g.players[0]!;
    expect(canLay(g, 0, [p.open[0]!.id, p.open[1]!.id], [])).toBe(false);
    applyAction(g, 0, { type: 'play', cards: [p.hand[0]!.id, p.open[0]!.id, p.open[1]!.id] });
    expect(g.pile).toHaveLength(3);
  });
  test('Kombinieren erst ohne Nachziehstapel', () => { const g = table({ hands: [[7], [5]], open: [[7]], draw: [4] }), p = g.players[0]!; expect(canLay(g, 0, [p.hand[0]!.id, p.open[0]!.id], [])).toBe(false); });
  test('verdeckte Karte passt nicht: alles aufnehmen', () => {
    const g = table({ pile: [13], hands: [[], [6]], hidden: [[4, 9]] });
    applyAction(g, 0, { type: 'flip', slot: 0 });
    expect(g.players[0]!.hand.map(c => c.r).sort()).toEqual([13, 4]);
  });
  test('bei Joker nicht aufdecken', () => { const g = table({ pile: [JOKER], hands: [[], [6]], hidden: [[3]] }); expect(mustTake(g, 0)).toBe(true); expect(() => applyAction(g, 0, { type: 'flip', slot: 0 })).toThrow(RuleError); });
  test('mit einer 10 gewinnen, der Nächste spielt aus', () => {
    const g = table({ pile: [5], hands: [[], [6], [6]], hidden: [[10]] });
    expect(applyAction(g, 0, { type: 'flip', slot: 0 })).toMatchObject({ done: true, burn: true });
    expect([g.ranking, g.cur, g.phase]).toEqual([[0], 1, 'play']);
  });
  test('der Letzte ist der Scheißkopf', () => { const g = table({ hands: [[], [6]], hidden: [[5]] }); applyAction(g, 0, { type: 'flip', slot: 0 }); expect([g.phase, g.loser, g.ranking]).toEqual(['over', 1, [0, 1]]); });
});

describe('Start', () => {
  test('11 Karten pro Spieler', () => { const g = createGame(8, 2, seeded(1)); expect(g.draw).toHaveLength(22); expect(allCards(g)).toHaveLength(110); });
  test('Decks', () => expect([2, 4, 5, 6, 8].map(decksFor)).toEqual([1, 1, 'vote', 2, 2]));
  test('ohne 4 bis 7 ist die 8 dran, dann 9', () => { expect(startRanks(table({ phase: 'start', hands: [[8, 9], [2]] }))).toEqual([8]); expect(startRanks(table({ phase: 'start', hands: [[10, 9], [2]] }))).toEqual([9]); });
  test('nur einmal tauschen', () => {
    const g = table({ phase: 'start', hands: [[5, 6], [5]], open: [[9, 9, 9]] }), swap = () => applyAction(g, 0, { type: 'swap', card: g.players[0]!.hand[0]!.id, slot: 1 });
    swap(); expect(g.players[0]!.open[1]!.r).toBe(5); expect(swap).toThrow(RuleError);
  });
});

test('kaputte Eingaben ändern nichts', () => {
  const g = table({ hands: [[5, 5], [6]], open: [[9]] }), before = JSON.stringify(g), id = g.players[0]!.hand[0]!.id;
  const bad: unknown[] = [{ type: 'play', cards: [id, id] }, { type: 'play', cards: [999] }, { type: 'play', cards: [] }, { type: 'play' }, { type: 'flip', slot: 'length' }, { type: 'swap', card: id, slot: -1 }, { type: 'quatsch' }];
  for (const a of bad) expect(() => applyAction(g, 0, a as never)).toThrow(RuleError);
  expect(JSON.stringify(g)).toBe(before);
});
