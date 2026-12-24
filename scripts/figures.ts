/**
 * Bildübersicht eines Emotes zum Prüfen: alle sieben Figuren untereinander, acht Zeitpunkte nebeneinander.
 *   bun scripts/figures.ts <emote> <ziel.png> [sekunden]
 */
import { drawFigure, FIGURE } from '../src/client/render/figure.ts';
import { POSES } from '../src/client/render/poses.ts';
import type { Emote } from '../src/shared/protocol.ts';
import { sheet } from './png.ts';

const [emote, target, length = '2.6'] = process.argv.slice(2);
if (!emote || !target || !(emote in POSES)) throw new Error(`Aufruf: bun scripts/figures.ts <${Object.keys(POSES).join('|')}> <ziel.png> [sekunden]`);

const image = sheet(8, 7, FIGURE.w, FIGURE.h, 2);
for (let avatar = 0; avatar < 7; avatar++) for (let col = 0; col < 8; col++) drawFigure(image.pen(col, avatar), avatar, emote as Emote, ((col + 0.5) / 8) * Number(length));
await image.save(target);
