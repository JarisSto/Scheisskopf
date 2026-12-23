import { calm } from '../app.ts';
import { ART, art, type ArtName } from './art.ts';
import { text, textW } from './font.ts';
import { C, shade } from './palette.ts';
import { size, ui } from './stage.ts';

/** Mausposition in Spielpixeln */
export const mouse = { x: -99, y: -99 };

export interface Button { x: number; y: number; w: number; h: number; fn: () => void; on: boolean; main: boolean; /** Der Knopf für den eigenen Zug, auch mit der Leertaste */ space: boolean }
/** Knöpfe des aktuellen Bildes. Werden beim Zeichnen angemeldet. */
let buttons: Button[] = [];
export const clearButtons = () => { buttons = []; for (const f of fields.values()) f.used = false; };
export const mainButton = () => buttons.find(b => b.main && b.on);
/** Knopf für die Leertaste: der eigene Zug, sonst der Hauptknopf des Fensters */
export const spaceButton = () => buttons.find(b => b.space && b.on) ?? mainButton();

/** Mit Maus gibt es wohl auch eine Tastatur */
const desktop = matchMedia('(hover: hover) and (pointer: fine)');

/** Kleine Leertaste, 13x9 */
function spaceKey(x: number, y: number, col: string): void {
  ui.fillStyle = col;
  ui.fillRect(x + 1, y, 11, 1); ui.fillRect(x + 1, y + 8, 11, 1); ui.fillRect(x, y + 1, 1, 7); ui.fillRect(x + 12, y + 1, 1, 7);
  ui.fillRect(x + 3, y + 3, 1, 3); ui.fillRect(x + 9, y + 3, 1, 3); ui.fillRect(x + 3, y + 5, 7, 1);
}

const inside = (b: { x: number; y: number; w: number; h: number }) => mouse.x >= b.x && mouse.x < b.x + b.w && mouse.y >= b.y && mouse.y < b.y + b.h;
export const hoveredButton = () => buttons.find(inside);

export function box(x: number, y: number, w: number, h: number, fill: string, line: string = C.ink): void {
  ui.fillStyle = line; ui.fillRect(x + 1, y, w - 2, h); ui.fillRect(x, y + 1, w, h - 2);
  ui.fillStyle = fill; ui.fillRect(x + 1, y + 1, w - 2, h - 2);
}

const LIGHT: ReadonlySet<string> = new Set([C.amber, C.leaf, C.teal, C.sand, C.skin]);

export function button(x: number, y: number, w: number, h: number, label: string, fn: () => void, { on = true, main = false, col = C.amber as string, icon = null as ArtName | null, /** Kurzer Text neben dem Symbol */ tag = '', /** Schrift nie vergrößern, damit Knöpfe einer Reihe gleich aussehen */ small = false, space = false } = {}): void {
  const b = { x: Math.round(x), y: Math.round(y), w, h, fn, on, main, space };
  buttons.push(b);
  const hot = on && inside(b), light = LIGHT.has(col), dy = hot ? 1 : 0;
  const base = !on ? C.plum : hot ? shade(col, 0.18) : col;
  ui.fillStyle = C.ink; ui.fillRect(b.x + 1, b.y + 3, w - 2, h + 1);
  box(b.x, b.y + dy, w, h, base);
  ui.fillStyle = shade(base, on ? 0.35 : 0.1); ui.fillRect(b.x + 2, b.y + dy + 1, w - 4, 1);
  ui.fillStyle = shade(base, -0.25); ui.fillRect(b.x + 1, b.y + dy + h - 3, w - 2, 2);
  if (icon) {
    const a = ART[icon], z = h >= 30 && !tag ? 2 : 1, aw = a[0]!.length * z, col = !on ? C.mauve : light ? C.ink : C.cream;
    const ax = b.x + Math.round((w - aw - (tag ? textW(tag) + 4 : 0)) / 2);
    art(ui, icon, ax, b.y + dy + Math.round((h - 1 - a.length * z) / 2), z, col, icon === 'eye' ? base : undefined);
    if (tag) text(ui, tag, ax + aw + 4, b.y + dy + Math.round((h - 8) / 2), { col });
    return;
  }
  const key = space && desktop.matches ? 17 : 0; // Platz für das Zeichen der Leertaste
  const k = !small && h >= 30 && (w >= 80 || label.length === 1) && textW(label, 2) + key <= w - 12 ? 2 : 1;
  const ink = on ? (light ? C.ink : C.cream) : C.mauve;
  text(ui, label, b.x + (w - key) / 2, b.y + dy + Math.round((h - 1 - 7 * k) / 2), { k, a: 0.5, col: ink });
  if (key) spaceKey(Math.round(b.x + (w - key + textW(label, k)) / 2) + 4, b.y + dy + Math.round((h - 10) / 2), ink);
}

/** Klickfläche ohne eigenes Bild, z. B. ein Kartenplatz. Rückgabe: Maus ist darüber. */
export function hotspot(x: number, y: number, w: number, h: number, fn: () => void): boolean {
  const b = { x, y, w, h, fn, on: true, main: false, space: false };
  buttons.push(b);
  return inside(b);
}

const fields = new Map<string, { el: HTMLInputElement; used: boolean }>();

export interface FieldOptions { value: string; max: number; hint?: string; label: string; onInput: (s: string) => void; onEnter?: () => void }

/**
 * Textfeld: gezeichnet im Spiel, getippt wird in ein unsichtbares <input> genau darüber.
 * So funktionieren Handytastatur, Einfügen und Tab von allein.
 */
export function field(id: string, x: number, y: number, w: number, h: number, o: FieldOptions): void {
  let f = fields.get(id);
  if (!f) {
    const el = document.createElement('input');
    el.maxLength = o.max; el.autocomplete = 'off'; el.spellcheck = false; el.setAttribute('aria-label', o.label);
    document.body.appendChild(el);
    fields.set(id, f = { el, used: true });
  }
  const { el } = f, px = size.scale / size.dpr, active = document.activeElement === el;
  f.used = true;
  el.oninput = () => o.onInput(el.value);
  el.onkeydown = e => { if (e.key === 'Enter') { el.blur(); o.onEnter?.(); } else if (e.key === 'Escape') el.blur(); };
  if (el.value !== o.value) el.value = o.value;
  Object.assign(el.style, { display: 'block', left: `${x * px}px`, top: `${y * px}px`, width: `${w * px}px`, height: `${h * px}px` });
  box(x, y, w, h, C.ink, active ? C.amber : C.copper);
  const ty = y + Math.round((h - 7) / 2);
  text(ui, o.value || (active ? '' : o.hint ?? ''), x + 6, ty, { col: o.value ? C.cream : C.mauve });
  if (active && performance.now() % 1000 < 550) {
    ui.fillStyle = C.amber;
    ui.fillRect(x + 6 + (o.value ? textW(o.value.slice(0, el.selectionStart ?? undefined)) + 1 : 0), ty - 1, 1, 9);
  }
}

/** Am Ende jedes Bildes: Felder ausblenden, die nicht mehr gezeichnet werden */
export function syncFields(): void {
  for (const { el, used } of fields.values()) if (!used && el.style.display !== 'none') { el.blur(); el.style.display = 'none'; }
}

let panelFrom = 0, panelLast = 0;

/** Fenster in der Mitte, gleitet beim Öffnen herein und dunkelt den Rest ab. Rückgabe: linke obere Ecke. */
export function panel(w: number, h: number): { x: number; y: number } {
  const now = performance.now();
  if (now - panelLast > 150) panelFrom = now;
  panelLast = now;
  const left = calm ? 0 : (1 - Math.min(1, (now - panelFrom) / 260)) ** 3;
  const x = Math.round((size.W - w) / 2), y = Math.round((size.H - h) / 2 - left * 60);
  ui.fillStyle = `rgba(12,8,20,${0.68 * (1 - left)})`; ui.fillRect(0, 0, size.W, size.H);
  ui.fillStyle = 'rgba(0,0,0,.4)'; ui.fillRect(x + 3, y + 5, w, h);
  box(x, y, w, h, C.amber); box(x + 2, y + 2, w - 4, h - 4, C.plum, C.brown);
  ui.fillStyle = shade(C.plum, 0.14); ui.fillRect(x + 3, y + 3, w - 6, 1);
  return { x, y };
}
