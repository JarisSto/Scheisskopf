/**
 * Bildübersicht der Karten zum Prüfen.
 *   bun scripts/cards.ts <ziel.png>               alle Werte, je Farbe eine Zeile
 *   bun scripts/cards.ts <ziel.png> animation     Sonderkarten zu acht Zeitpunkten
 */
import { drawCard, drawMini } from '../src/client/render/cardArt.ts';
import { LOOP } from '../src/client/render/symbols.ts';
import { sheet } from './png.ts';

const [target, kind] = process.argv.slice(2);
if (!target) throw new Error('Aufruf: bun scripts/cards.ts <ziel.png> [animation]');

if (kind === 'animation') {
  const image = sheet(8, 6, 48, 64, 2);
  [2, 3, 7, 8, 10, 15].forEach((r, row) => { for (let i = 0; i < 8; i++) drawCard(image.pen(i, row), { id: 0, r, s: row % 4 }, 'special', (i / 8) * LOOP); });
  await image.save(target);
} else {
  const image = sheet(14, 5, 48, 64, 2);
  for (let s = 0; s < 4; s++) for (let i = 0; i < 14; i++) drawCard(image.pen(i, s), { id: 0, r: i + 2, s }, i % 2 && s === 3 ? 'plain' : 'special', null);
  for (let i = 0; i < 14; i++) drawMini(image.pen(i, 4), { id: 0, r: i + 2, s: i % 4 }, 'special');
  await image.save(target);
}
