import { openOverlay } from '../controller.ts';
import { online } from '../net/online.ts';
import { text } from '../render/font.ts';
import { C } from '../render/palette.ts';
import { size, ui } from '../render/stage.ts';
import { button, clearButtons, panel } from '../render/widgets.ts';

/** Auge mit der Zahl der Zuschauer, ein Tipp zeigt ihre Namen. Rückgabe: Es schaut jemand zu. */
export function eyeButton(x: number, y: number, w: number, h: number): boolean {
  const n = online.room?.watchers.length ?? 0;
  if (n) button(x, y, w, h, 'Zuschauer', () => openOverlay('watchers'), { col: C.plum, icon: 'eye', tag: String(n) });
  return n > 0;
}

/** Dasselbe in der rechten oberen Ecke eines Fensters */
export function panelEye(x: number, y: number, w: number): void {
  eyeButton(x + w - 42, y + 6, 36, size.big ? 26 : 16);
}

const COLUMN = 84, ROW = 12;

export function drawWatchers(): void {
  const names = online.room?.watchers ?? [];
  if (!names.length) { openOverlay(null); return; }
  clearButtons(); // Knöpfe darunter sperren
  const { W, big, tap } = size, cols = names.length > 8 ? 3 : 1, rows = Math.ceil(names.length / cols);
  const bh = big ? Math.min(tap, 40) : 18, bw = big ? 120 : 80, w = Math.min(W - 8, 264), { x, y } = panel(w, 50 + rows * ROW + bh);
  text(ui, 'Zuschauer', W / 2, y + 10, { k: 2, a: 0.5, col: C.amber });
  names.forEach((name, i) => {
    const mine = online.room?.me === -1 && name === online.name.trim();
    text(ui, name, x + w / 2 + ((i % cols) - (cols - 1) / 2) * COLUMN, y + 34 + Math.floor(i / cols) * ROW, { a: 0.5, col: mine ? C.amber : C.cream });
  });
  button((W - bw) / 2, y + 40 + rows * ROW, bw, bh, 'Schließen', () => openOverlay(null), { main: true });
}
