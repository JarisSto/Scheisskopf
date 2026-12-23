/**
 * Spielt Bot-Partien mit der TypeScript-Logik und schreibt sie als Vorlage für die Go-Tests.
 * So bleiben beide Regelwerke gleich. Nach Regeländerungen: bun run traces
 */
import { arschlochBot } from '../src/shared/arschloch/bot.ts';
import { applyArschloch, createArschloch, finishTrick } from '../src/shared/arschloch/game.ts';
import { arschlochActors } from '../src/shared/arschloch/rules.ts';
import { maskArschloch } from '../src/shared/arschloch/view.ts';
import { botLate, botStart, botSwap, botTurn } from '../src/shared/bot.ts';
import { durakBot } from '../src/shared/durak/bot.ts';
import { applyDurak, createDurak, finishBout } from '../src/shared/durak/game.ts';
import { actors } from '../src/shared/durak/rules.ts';
import { maskDurak } from '../src/shared/durak/view.ts';
import { applyAction, createGame } from '../src/shared/game.ts';
import type { GameAction } from '../src/shared/protocol.ts';
import { startRanks } from '../src/shared/rules.ts';
import { seeded } from '../tests/helpers.ts';

const games = [];
for (let n = 2; n <= 8; n++) for (let i = 0; i < 4; i++) {
  const rng = seeded(n * 100 + i), g = createGame(n, n > 5 ? 2 : n === 5 ? 1 + (i % 2) : 1, rng);
  const start = structuredClone(g), steps: unknown[] = [];
  const act = (seat: number, action: GameAction) => steps.push({ seat, action, event: applyAction(g, seat, action), cur: g.cur });
  for (let s = 0; s < n; s++) { const a = botSwap(g, s); if (a) act(s, a); }
  const starts = startRanks(g), first = [...Array(n).keys()].find(s => botStart(g, s, starts))!;
  act(first, botStart(g, first, starts)!);
  while (g.phase === 'play') {
    const late = g.late && botLate(g, g.late.seat);
    if (late) act(g.late!.seat, late); else act(g.cur, botTurn(g, g.cur, rng));
  }
  games.push({ start, steps, end: g });
}
await Bun.write('server/game/testdata/traces.json', JSON.stringify(games));

const durak = [];
for (let n = 2; n <= 6; n++) for (let i = 0; i < 5; i++) {
  const g = createDurak(n, seeded(n * 100 + i)), start = structuredClone(g), steps: unknown[] = [];
  while (g.phase === 'play') {
    const seat = actors(g)[0] ?? -1; // -1 = Angriff abrechnen
    const action = seat < 0 ? null : durakBot(maskDurak(g, seat), seat);
    steps.push({ seat, action, event: action ? applyDurak(g, seat, action) : finishBout(g) });
  }
  durak.push({ start, steps, end: g });
}
await Bun.write('server/durak/testdata/traces.json', JSON.stringify(durak));

const arschloch = [];
for (let n = 3; n <= 7; n++) for (let i = 0, prev: number[] = []; i < 6; i++) {
  const g = createArschloch(n, prev, seeded(n * 100 + i)), start = structuredClone(g), steps: unknown[] = [];
  while (g.phase !== 'over') {
    const seat = arschlochActors(g)[0] ?? -1; // -1 = Stich abräumen
    const action = seat < 0 ? null : arschlochBot(maskArschloch(g, seat), seat);
    steps.push({ seat, action, event: action ? applyArschloch(g, seat, action) : finishTrick(g) });
  }
  arschloch.push({ start, steps, end: g });
  prev = i % 3 < 2 ? g.ranking : []; // Runden mit und ohne Tausch
}
await Bun.write('server/arschloch/testdata/traces.json', JSON.stringify(arschloch));
console.log(`Partien geschrieben: ${games.length} Scheißkopf, ${durak.length} Durak, ${arschloch.length} Arschloch`);
