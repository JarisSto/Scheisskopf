/** Durak: Reaktionen auf Ereignisse vom Tisch. */
import type { DurakEvent, TableView } from '../../shared/protocol.ts';
import { nameOf } from '../app.ts';
import { play } from '../audio.ts';
import { art, SUITS } from '../render/art.ts';
import { C } from '../render/palette.ts';
import { ui } from '../render/stage.ts';
import { celebrate, dust, feel, icons, layCards, pickedUp, rattle, say, shout, wave } from './effects.ts';
import { pairPos } from './layout.ts';

/** Farbsymbol, auf dunklem Grund lesbar */
export const drawSuit = (s: number, x: number, y: number, k: number) => art(ui, SUITS[s]!, x, y, k, s < 2 ? C.red : C.cream);

export function playDurakEvent(e: DurakEvent, view: TableView): void {
  const g = view.durak!, me = e.seat === view.me, name = nameOf(view, e.seat), n = g.pairs.length;
  switch (e.type) {
    case 'attack': {
      layCards(e.count);
      for (let i = n - e.count; i < n; i++) { const p = pairPos(i, n); dust(p.x, p.y); }
      if (!e.first && g.defender === view.me) shout(`${name} legt nach`, C.amber);
      say(view, e.seat, e.first ? ['Na los!', 'Bitte sehr!', 'Mach was!'] : ['Hier, noch was!', 'Nachschlag!', 'Die auch noch!'], e.first ? 0.3 : 0.6);
      break;
    }
    case 'transfer': {
      layCards(e.count); play('drei-weiterleiten');
      for (let i = n - e.count; i < n; i++) { const p = pairPos(i, n); dust(p.x, p.y); icons('pass', p.x, p.y, C.leaf, 4, [110, 0], 0); }
      feel(e.seat, 1); feel(e.to, -1);
      shout(e.to === view.me ? `${name} leitet an dich weiter!` : me ? 'Weitergeleitet!' : `${name} leitet weiter`, C.leaf);
      say(view, e.seat, ['Nee, danke.', 'Weiter!', 'Für dich!'], 0.7);
      break;
    }
    case 'defend': {
      layCards(1);
      const slot = g.pairs.findLastIndex(p => p.d), { x, y } = pairPos(slot, n);
      dust(x + 14, y + 10);
      if (e.trump) { shout('Trumpf!', C.amber); wave(C.amber, 150); rattle(3); icons(SUITS[g.trump.s]!, x, y, C.amber, 5, [0, -55], 0); feel(e.seat, 1); }
      say(view, e.seat, e.trump ? ['Trumpf!', 'Zack!'] : ['Kein Problem.', 'Geht doch.'], 0.35);
      break;
    }
    case 'giveUp':
      play('ungueltig'); feel(e.seat, -1); say(view, e.seat, ['Mist!', 'Och nö!', 'Na toll.', 'Sauerei!'], 0.8);
      if (me) shout('Du nimmst auf', C.teal);
      return;
    case 'pass': say(view, e.seat, ['Reicht.', 'Fertig.', 'Nichts mehr.'], 0.7); return;
    case 'beaten':
      play('tauschen'); feel(e.seat, 1); shout('Abgewehrt!', C.leaf);
      break;
    case 'pickUp': pickedUp(view, e.seat, g.players[e.seat]!.hand); break;
  }
  const finished = 'finished' in e ? e.finished : e.done ? [e.seat] : [];
  for (const seat of finished) celebrate(view, seat, g.ranking[0] === seat, g.phase === 'over');
}
