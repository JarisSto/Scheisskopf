/** Auswahl der Emotes neben den anderen Knöpfen */
import { C } from '../render/palette.ts';
import { button } from '../render/widgets.ts';
import { EMOTES, emoteReady, emoteSelf, emotesOn } from '../table/emotes.ts';
import type { Emote } from '../../shared/protocol.ts';

let open = false;
export const closeEmotes = () => { open = false; };

/** Knopf bei x, y. Die Auswahl klappt nach oben auf, rechtsbündig mit `right`. */
export function emoteButton(x: number, y: number, w: number, h: number, right: number): void {
  if (!emotesOn()) { open = false; return; }
  const on = emoteReady();
  if (!on) open = false;
  button(x, y, w, h, 'Emotes', () => { open = !open; }, { on, col: open ? C.copper : C.plum, icon: 'mug' });
  // Reicht die Höhe bis zu den Gegnern nicht, geht es links daneben weiter
  const rows = Math.max(1, Math.floor((y - 80) / (h + 4)));
  if (open) (Object.keys(EMOTES) as Emote[]).forEach((e, i) => button(right - 84 - Math.floor(i / rows) * 88, y - ((i % rows) + 1) * (h + 4), 84, h, EMOTES[e].label, () => { open = false; emoteSelf(e); }, { small: true }));
}
