/**
 * Spielt Bot-Partien mit der TypeScript-Logik und schreibt sie als Vorlage für die Go-Tests.
 * So bleiben beide Regelwerke gleich. Nach Regeländerungen: bun run traces
 */
import { botStart, botSwap, botTurn } from '../src/shared/bot.ts';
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
  while (g.phase === 'play') act(g.cur, botTurn(g, g.cur, rng));
  games.push({ start, steps, end: g });
}
await Bun.write('server/game/testdata/traces.json', JSON.stringify(games));
console.log(`${games.length} Partien geschrieben`);
