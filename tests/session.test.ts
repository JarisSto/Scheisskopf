import { expect, test } from 'bun:test';
import { botLate, botStart, botSwap, botTurn } from '../src/shared/bot.ts';
import { applyAction, createGame } from '../src/shared/game.ts';
import type { ServerMessage, TableView } from '../src/shared/protocol.ts';
import { startRanks } from '../src/shared/rules.ts';
import { Session } from '../src/shared/session.ts';
import { maskState } from '../src/shared/view.ts';
import { allCards, seeded } from './helpers.ts';

test('1.400 Bot-Partien enden, ohne Karten zu verlieren', () => {
  for (let n = 2; n <= 8; n++) for (let i = 0; i < 200; i++) {
    const rng = seeded(n * 1000 + i), decks = n > 5 ? 2 : n === 5 ? 1 + (i % 2) : 1, g = createGame(n, decks, rng);
    for (let s = 0; s < n; s++) { const a = botSwap(maskState(g, s), s); if (a) applyAction(g, s, a); }
    const starts = startRanks(g), first = [...Array(n).keys()].find(s => botStart(g, s, starts))!;
    applyAction(g, first, botStart(g, first, starts)!);
    for (let t = 0; g.phase === 'play'; t++) {
      if (t > 3000) throw new Error(`Endlos: ${n} Spieler, Partie ${i}`);
      const seat = g.late?.seat ?? -1, late = seat >= 0 && rng() < 0.7 ? botLate(maskState(g, seat), seat) : null;
      if (late) applyAction(g, seat, late); else applyAction(g, g.cur, botTurn(maskState(g, g.cur), g.cur, rng));
      if (new Set(allCards(g).map(c => c.id)).size !== 55 * decks) throw new Error('Karten verloren');
    }
    expect(new Set(g.ranking).size).toBe(n);
  }
}, 20000);

/** Spielt einen Platz nur über JSON-Nachrichten, wie später ein Client über das Netzwerk. */
function remote(session: Session, seat: number, done: () => void) {
  let voted = false;
  const rng = seeded(seat + 50), seen = { views: 0, errors: [] as string[], last: null as TableView | null };
  session.subscribe(seat, msg => {
    const m = JSON.parse(JSON.stringify(msg)) as ServerMessage;
    if (m.type === 'error') { seen.errors.push(m.message); return; }
    const { view } = m, g = view.game;
    seen.views++; seen.last = view;
    if (view.status === 'vote' && !voted) { voted = true; queueMicrotask(() => session.act(seat, { type: 'vote', decks: 2 })); }
    if (m.event?.type === 'end') done();
    if (!g) return;
    // Nichts Verdecktes darf in der Sicht auftauchen
    const secret = [...g.draw, ...g.players.flatMap((p, i) => [...(i === seat ? [] : p.hand), ...p.hidden])];
    if (secret.some(c => c && c.r !== 0)) throw new Error('Sicht verrät verdeckte Karten');
    if (g.late && g.late.seat !== seat) throw new Error('Sicht verrät, wer zwischenwerfen kann');
    if (view.reveal) return;
    if (m.event?.type === 'deal' && seat === 0) { const a = botStart(g, seat, view.startRanks); if (a) queueMicrotask(() => session.act(seat, a)); }
    if (g.phase === 'play' && g.cur === seat && m.event?.type !== 'swap') queueMicrotask(() => session.act(seat, botTurn(g, seat, rng)));
  });
  return seen;
}

test.each([[2, 2], [3, 1], [5, 2], [8, 3]])('Tisch mit %i Plätzen, davon %i Menschen, läuft bis zum Ende', async (n, humans) => {
  const seats = Array.from({ length: n }, (_, i) => ({ name: `P${i}`, bot: i >= humans, avatar: i }));
  // Nur Platz 0 legt sofort. Der Seed ist so gewählt, dass er eine Startkarte hat
  const session = new Session(seats, { rng: seeded(7), timeScale: 0 });
  const { promise, resolve } = Promise.withResolvers<void>();
  const clients = Array.from({ length: humans }, (_, i) => remote(session, i, resolve));
  session.start();
  await promise;
  for (const c of clients) { expect(c.errors).toEqual([]); expect(c.last!.status).toBe('end'); expect(c.last!.game!.ranking).toHaveLength(n); }
  session.close();
}, 10000);

test('unerlaubte Aktion meldet nur dem Absender einen Fehler', () => {
  const seats = [0, 1].map(i => ({ name: `P${i}`, bot: false, avatar: i })), session = new Session(seats, { rng: seeded(3) });
  const got: string[][] = [[], []];
  got.forEach((l, i) => session.subscribe(i, m => l.push(m.type)));
  session.start();
  expect(session.act(1, { type: 'take' })).toBe(false);
  expect(got).toEqual([['update'], ['update', 'error']]);
  session.close();
});

test('Pause hält die Bots an', async () => {
  const session = new Session([{ name: 'A', bot: true, avatar: 0 }, { name: 'B', bot: true, avatar: 1 }], { rng: seeded(4), timeScale: 0.002 });
  let n = 0;
  session.subscribe(0, () => n++);
  session.start(); session.pause(true);
  const before = n;
  await Bun.sleep(80); expect(n).toBe(before);
  session.pause(false); await Bun.sleep(80); expect(n).toBeGreaterThan(before);
  session.close();
});
