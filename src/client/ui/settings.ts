import { changeSetting, openOverlay } from '../controller.ts';
import { text } from '../render/font.ts';
import { C } from '../render/palette.ts';
import { size, ui } from '../render/stage.ts';
import { button, clearButtons, panel } from '../render/widgets.ts';
import { type Setting, settings } from '../settings.ts';

const ROWS: [Setting, string, string][] = [
  ['sound', 'Ton', 'Geräusche und Kneipe'],
  ['voices', 'Ansagen', 'Spielwahl und Sonderkarten'],
  ['shouts', 'Ausrufe', 'Einblendungen und Sprüche'],
  ['effects', 'Effekte', 'Funken, Wackeln, Blitze'],
];

export function drawSettings(): void {
  clearButtons(); // Knöpfe darunter sperren
  const tall = size.tall, bh = tall ? size.tap : 20, bw = tall ? 58 : 44, row = bh + 10, w = Math.min(size.W - 12, 270);
  const h = 44 + ROWS.length * row + bh, { x, y } = panel(w, h);
  text(ui, 'Einstellungen', x + 12, y + 10, { k: 2, col: C.amber });
  ROWS.forEach(([key, title, hint], i) => {
    const yy = y + 34 + i * row, mid = yy + Math.round(bh / 2), on = settings[key];
    text(ui, title, x + 12, mid - 9, { col: C.amber });
    text(ui, hint, x + 12, mid + 2, { col: C.sand });
    button(x + w - bw - 12, yy, bw, bh, on ? 'An' : 'Aus', () => changeSetting(key, !on), { col: on ? C.leaf : C.wine });
  });
  const cw = tall ? 150 : 80;
  button((size.W - cw) / 2, y + h - bh - 8, cw, bh, 'Fertig', () => openOverlay(null), { main: true });
}
