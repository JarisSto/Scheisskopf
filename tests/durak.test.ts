import { describe, expect, test } from 'bun:test';
import type { Card } from '../src/shared/cards.ts';
import { durakBot } from '../src/shared/durak/bot.ts';
import { applyDurak, createDurak, finishBout } from '../src/shared/durak/game.ts';
import { actors, boutOver, canAttack, canDefend, canTransfer } from '../src/shared/durak/rules.ts';
import { DurakSession } from '../src/shared/durak/session.ts';
import type { DurakState } from '../src/shared/durak/state.ts';
import { maskDurak } from '../src/shared/durak/view.ts';
import { RuleError } from '../src/shared/game.ts';
import type { ServerMessage } from '../src/shared/protocol.ts';
import { seeded } from './helpers.ts';

/** Karten als "7h": Wert und Farbe (h, d, s, c). Trumpf ist Kreuz (c), Platz 0 greift an. */
function table(hands: string[], draw = ''): DurakState {
  let id = 0;
  const cards = (s: string): Card[] => s.split(' ').filter(Boolean).map(t => ({ id: id++, r: Number(t.slice(0, -1)), s: 'hdsc'.indexOf(t.at(-1)!) }));
  const players = hands.map(h => ({ hand: cards(h), done: false })), n = hands.length;
  return {
    players, draw: cards(draw), trump: { id: 99, r: 6, s: 3 }, pairs: [], out: [], attacker: 0, defender: 1, throwers: n > 2 ? [0, 2] : [0], passed: [],
    taking: false, limit: Math.min(6, players[1]!.hand.length), phase: 'play', ranking: [], loser: -1, turns: 0,
  };
}
const id = (g: DurakState, seat: number, i: number) => g.players[seat]!.hand[i]!.id;
const attack = (g: DurakState, seat: number, ...idx: number[]) => applyDurak(g, seat, { type: 'attack', cards: idx.map(i => id(g, seat, i)) });
const defend = (g: DurakState, i: number, slot: number) => applyDurak(g, g.defender, { type: 'defend', card: id(g, g.defender, i), slot });

describe('Angreifen und schlagen', () => {
  test('Eröffnung: nur der Angreifer, nur gleiche Werte', () => {
    const g = table(['7h 7d 8h', '9h 9d 9s', '7s 8s']);
    expect(canAttack(g, 2, [id(g, 2, 0)])).toBe(false);
    expect(canAttack(g, 0, [id(g, 0, 0), id(g, 0, 2)])).toBe(false);
    expect(attack(g, 0, 0, 1)).toMatchObject({ count: 2, first: true });
  });
  test('höher in derselben Farbe oder Trumpf, Trumpf nur mit höherem Trumpf', () => {
    const g = table(['10h 10c', '9h 11h 14d 6c 12c', '7s']);
    attack(g, 0, 0, 1);
    const ok = (i: number, slot: number) => canDefend(g, 1, id(g, 1, i), slot);
    expect([0, 1, 2, 3, 4].map(i => ok(i, 0))).toEqual([false, true, false, true, true]);
    expect([0, 1, 2, 3, 4].map(i => ok(i, 1))).toEqual([false, false, false, false, true]);
  });
});

describe('Nachlegen', () => {
  test('nur die direkten Nachbarn des Verteidigers und nur Werte auf dem Tisch', () => {
    const g = table(['7h 14h', '8h 13d 13s', '7d 8d 9d', '7s 8s', '7c 8c']);
    attack(g, 0, 0); defend(g, 0, 0);
    expect(actors(g)).toEqual([2]); // Platz 0 hat nichts Passendes
    for (const far of [3, 4]) expect(canAttack(g, far, [id(g, far, 0)])).toBe(false);
    expect(canAttack(g, 2, [id(g, 2, 2)])).toBe(false);
    expect(canAttack(g, 2, [id(g, 2, 0), id(g, 2, 1)])).toBe(true);
  });
  test('nie mehr, als der Verteidiger zu Beginn auf der Hand hatte', () => {
    const g = table(['7h 7d 14h', '8h 13d', '7s 9d']);
    attack(g, 0, 0, 1);
    expect(canAttack(g, 2, [id(g, 2, 0)])).toBe(false);
  });
  test('eine neue Karte hebt das Passen auf', () => {
    const g = table(['7h 8d 14h', '8h 9d 13d 14d', '9s 7s 6s'], '6d');
    attack(g, 0, 0); defend(g, 0, 0);
    applyDurak(g, 2, { type: 'pass' });
    expect(canAttack(g, 2, [id(g, 2, 1)])).toBe(false);
    attack(g, 0, 0); defend(g, 0, 1);
    expect(actors(g)).toEqual([2]);
  });
  test('auch wenn der Verteidiger aufnimmt, dürfen die Nachbarn noch dazulegen', () => {
    const g = table(['7h 14h', '6h 13d', '7d 9d', '9s'], '6d');
    attack(g, 0, 0); applyDurak(g, 1, { type: 'take' });
    expect(boutOver(g)).toBe(false);
    attack(g, 2, 0);
    expect(boutOver(g)).toBe(true);
    expect(finishBout(g)).toMatchObject({ type: 'pickUp', seat: 1, count: 2 });
    // Der Verteidiger setzt mit dem Angriff aus
    expect([g.attacker, g.defender, g.throwers]).toEqual([2, 3, [2, 0]]);
  });
});

describe('Weiterleiten', () => {
  const transfer = (g: DurakState, ...idx: number[]) => applyDurak(g, g.defender, { type: 'transfer', cards: idx.map(i => id(g, g.defender, i)) });
  test('gleicher Wert: der Nächste verteidigt, Nachbarn sind neu', () => {
    const g = table(['7h 14h', '7d 8h', '9h 9d 10s', '7s 11s'], '6d');
    attack(g, 0, 0);
    expect(transfer(g, 0)).toEqual({ type: 'transfer', seat: 1, to: 2, count: 1, done: false });
    expect([g.attacker, g.defender, g.throwers, g.limit, actors(g)]).toEqual([1, 2, [1, 3], 3, [2]]);
    // Der erste Angreifer ist kein Nachbar mehr, der neue schon
    g.players[0]!.hand.push({ id: 50, r: 7, s: 3 });
    expect(canAttack(g, 0, [50])).toBe(false);
    expect(canAttack(g, 3, [id(g, 3, 0)])).toBe(true);
  });
  test('mehrere Karten auf einmal und mehrmals hintereinander', () => {
    const g = table(['7h 14h', '7d 7s 8h', '7c 8d 9d 10d 11d', '8s 9s 10s 11s'], '6d');
    attack(g, 0, 0); transfer(g, 0, 1); transfer(g, 0);
    expect([g.pairs.length, g.attacker, g.defender]).toEqual([4, 2, 3]);
  });
  test('zu zweit geht der Angriff zurück', () => { const g = table(['7h 14h 13h', '7d 8h'], '6d'); attack(g, 0, 0); transfer(g, 0); expect([g.attacker, g.defender, g.throwers]).toEqual([1, 0, [1]]); });
  test('nicht mit anderem Wert, nicht nach dem Schlagen, nicht beim Aufnehmen', () => {
    const start = () => { const g = table(['7h 7s 14h', '7d 8h 9s', '9h 9d 10s'], '6d'); attack(g, 0, 0, 1); return g; };
    let g = start(); const seven = [id(g, 1, 0)];
    expect(canTransfer(g, 1, seven)).toBe(true);
    expect(canTransfer(g, 1, [id(g, 1, 1)])).toBe(false);
    expect(canTransfer(g, 2, [id(g, 2, 0)])).toBe(false);
    defend(g, 1, 0); expect(canTransfer(g, 1, seven)).toBe(false);
    g = start(); applyDurak(g, 1, { type: 'take' }); expect(canTransfer(g, 1, seven)).toBe(false);
  });
  test('nur wenn der Nächste genug Handkarten hat', () => { const g = table(['7h 14h', '7d 8h', '9h'], ''); attack(g, 0, 0); expect(canTransfer(g, 1, [id(g, 1, 0)])).toBe(false); });
  test('nicht an sich selbst, wenn sonst alle fertig sind', () => { const g = table(['7h', '7d 8h']); attack(g, 0, 0); expect(canTransfer(g, 1, [id(g, 1, 0)])).toBe(false); });
  test('mit der letzten Karte weiterleiten und fertig sein', () => {
    const g = table(['7h 14h', '7d', '6h 6d 9d']);
    attack(g, 0, 0);
    expect(transfer(g, 0)).toMatchObject({ done: true, to: 2 });
    applyDurak(g, 2, { type: 'take' }); finishBout(g);
    expect([g.ranking, g.attacker, g.defender]).toEqual([[1], 0, 2]);
  });
});

describe('Rundenende', () => {
  test('alles geschlagen: weg damit, der Verteidiger greift an, der Angreifer zieht zuerst', () => {
    const g = table(['7h 14h', '8h 13d', '9d 10d'], '6d 9s 10s 11s 12s 13s');
    attack(g, 0, 0); defend(g, 0, 0);
    expect(finishBout(g)).toMatchObject({ type: 'beaten', count: 2, finished: [] });
    expect(g.players.map(p => p.hand.length)).toEqual([6, 1, 3]);
    expect([g.out.length, g.attacker, g.defender]).toEqual([2, 1, 2]);
  });
  test('der Letzte mit Karten ist der Durak', () => {
    const g = table(['14h', '6h 7d']);
    expect(attack(g, 0, 0)).toMatchObject({ done: true });
    applyDurak(g, 1, { type: 'take' }); finishBout(g);
    expect([g.phase, g.loser, g.ranking]).toEqual(['over', 1, [0, 1]]);
  });
  test('gehen die letzten Karten gleichzeitig weg, ist es unentschieden', () => {
    const g = table(['7h', '8h']);
    attack(g, 0, 0); defend(g, 0, 0); finishBout(g);
    expect([g.phase, g.loser, g.ranking]).toEqual(['over', -1, [0, 1]]);
  });
});

test('1.000 Bot-Partien enden, ohne Karten zu verlieren', () => {
  for (let n = 2; n <= 6; n++) for (let i = 0; i < 200; i++) {
    const g = createDurak(n, seeded(n * 1000 + i));
    expect(g.players.every(p => p.hand.length === 6)).toBe(true);
    while (g.phase === 'play') {
      if (g.turns > 2000) throw new Error(`Endlos: ${n} Spieler, Partie ${i}`);
      const seat = actors(g)[0];
      if (seat === undefined) finishBout(g); else applyDurak(g, seat, durakBot(maskDurak(g, seat), seat));
      const all = [...g.draw, ...g.out, ...g.pairs.flatMap(p => [p.a, p.d]), ...g.players.flatMap(p => p.hand)].filter(c => c !== null);
      if (all.length !== 36 || new Set(all.map(c => c.id)).size !== 36) throw new Error('Karten verloren');
    }
    expect(new Set(g.ranking).size).toBe(n);
  }
}, 20000);

test('kaputte Eingaben ändern nichts', () => {
  const g = table(['7h 7d', '8h', '7s']), before = JSON.stringify(g), a = id(g, 0, 0);
  const bad: unknown[] = [{ type: 'attack' }, { type: 'attack', cards: [] }, { type: 'attack', cards: [a, a] }, { type: 'attack', cards: [999] }, { type: 'transfer' }, { type: 'transfer', cards: [a] }, { type: 'defend' }, { type: 'defend', card: a, slot: -1 }, { type: 'take' }, { type: 'pass' }, { type: 'play', cards: [a] }, {}];
  for (const x of bad) for (const seat of [0, 1]) expect(() => applyDurak(g, seat, x as never)).toThrow(RuleError);
  expect(JSON.stringify(g)).toBe(before);
});

test.each([[2, 1], [4, 2], [6, 3]])('Tisch mit %i Plätzen, davon %i Menschen, läuft bis zum Ende', async (n, humans) => {
  const seats = Array.from({ length: n }, (_, i) => ({ name: `P${i}`, bot: i >= humans, avatar: i }));
  const session = new DurakSession(seats, { rng: seeded(7), timeScale: 0 });
  const { promise, resolve } = Promise.withResolvers<void>(), errors: string[] = [];
  for (let seat = 0; seat < humans; seat++) session.subscribe(seat, msg => {
    const m = JSON.parse(JSON.stringify(msg)) as ServerMessage;
    if (m.type === 'error') { errors.push(m.message); return; }
    const g = m.view.durak!;
    const secret = [...g.draw.slice(1), ...g.players.flatMap((p, i) => (i === seat ? [] : p.hand))];
    if (secret.some(c => c.r !== 0)) throw new Error('Sicht verrät verdeckte Karten');
    if (m.event?.type === 'end') resolve();
    // Beide Nachbarn können gleichzeitig dran sein: nur der erste handelt, damit kein Zug veraltet
    else if (actors(g)[0] === seat) setTimeout(() => { if (actors(session.viewFor(seat).durak!)[0] === seat) session.act(seat, durakBot(session.viewFor(seat).durak!, seat)); });
  });
  session.start();
  await promise;
  expect(errors).toEqual([]);
  expect(session.viewFor(0).durak!.ranking).toHaveLength(n);
  session.close();
}, 10000);
