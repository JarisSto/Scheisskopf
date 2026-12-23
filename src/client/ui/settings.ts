import { changeSetting, openOverlay } from '../controller.ts';
import { pushOn, pushProblem, togglePush } from '../net/push.ts';
import { text } from '../render/font.ts';
import { C } from '../render/palette.ts';
import { size, ui } from '../render/stage.ts';
import { button, clearButtons, panel } from '../render/widgets.ts';
import { type Setting, settings } from '../settings.ts';

const ROWS: [Setting, string, string][] = [
  ['sound', 'Ton', 'Geräusche und Kneipe'],
  ['voices', 'Ansagen', 'Spielwahl und Sonderkarten'],
  ['shouts', 'Ausrufe', 'Einblendungen und Sprüche'],
  ['emotes', 'Emotes', 'Große Figuren mit Spruch'],
  ['effects', 'Effekte', 'Funken, Wackeln, Blitze'],
  ['push', 'Mitteilungen', 'Wenn du online dran bist'],
];

export function drawSettings(): void {
  clearButtons(); // Knöpfe darunter sperren
  const { big } = size, bh = big ? Math.min(size.tap, Math.floor((size.H - 110) / (ROWS.length + 1))) : 20, bw = big ? 58 : 44, row = bh + 10, w = Math.min(size.W - 12, 270);
  const h = 44 + ROWS.length * row + bh, { x, y } = panel(w, h);
  text(ui, 'Einstellungen', x + 12, y + 10, { k: 2, col: C.amber });
  ROWS.forEach(([key, title, info], i) => {
    const yy = y + 34 + i * row, mid = yy + Math.round(bh / 2), push = key === 'push';
    const on = push ? pushOn() : settings[key], problem = push ? pushProblem() : null, hint = problem ?? info;
    text(ui, title, x + 12, mid - 9, { col: C.amber });
    text(ui, hint, x + 12, mid + 2, { col: C.sand });
    button(x + w - bw - 12, yy, bw, bh, on ? 'An' : 'Aus', () => (push ? togglePush() : changeSetting(key, !on)), { on: !problem, col: on ? C.leaf : C.wine });
  });
  const cw = big ? 150 : 80;
  button((size.W - cw) / 2, y + h - bh - 8, cw, bh, 'Fertig', () => openOverlay(null), { main: true });
}
