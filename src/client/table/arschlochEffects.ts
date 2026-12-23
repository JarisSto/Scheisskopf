/** Arschloch: Reaktionen auf Ereignisse vom Tisch. */
import { titleOf, unbeatable } from '../../shared/arschloch/rules.ts';
import type { ArschlochEvent, TableView } from '../../shared/protocol.ts';
import { nameOf } from '../app.ts';
import { announce, play } from '../audio.ts';
import { rankPlural } from '../render/cardFaces.ts';
import { C } from '../render/palette.ts';
import { celebrate, dust, feel, layCards, rattle, say, shout, wave } from './effects.ts';
import { layout } from './layout.ts';
import { assignVoices } from './voices.ts';

/** Ab der zweiten Runde: den eigenen Titel einblenden */
export function announceTitle(view: TableView): void {
  const { prev } = view.arschloch!, place = prev.indexOf(view.me);
  if (place >= 0) shout(`Du bist ${titleOf(place, prev.length)}`, place === prev.length - 1 ? C.skin : C.amber);
}

export function playArschlochEvent(e: ArschlochEvent, view: TableView): void {
  const g = view.arschloch!, { x, y } = layout.pile, name = nameOf(view, e.seat), me = e.seat === view.me;
  switch (e.type) {
    case 'ask': {
      const mine = me || e.to === view.me;
      say(view, e.seat, [`Hast du ${rankPlural(e.r)}?`], 1);
      say(view, e.to, e.count ? ['Na gut, hier.', 'Mist!', 'Menno.'] : ['Hab ich nicht!', 'Pech gehabt!', 'Nö!'], 1);
      if (mine) { play(e.count ? 'tauschen' : 'ungueltig'); shout(e.count ? `${e.count}× ${rankPlural(e.r)}!` : `Keine ${rankPlural(e.r)}!`, (e.count > 0) === me ? C.leaf : C.skin); }
      return;
    }
    case 'give':
      if (me || e.to === view.me) play('tauschen');
      say(view, e.seat, ['Bitte sehr!', 'Viel Spaß damit!', 'Mehr gibts nicht.'], 0.7);
      return;
    case 'lay':
      layCards(e.count); dust(x, y + 8);
      if (unbeatable(e.r) || e.count > 2) announce(unbeatable(e.r) ? 'hoechste-karte' : e.count === 3 ? 'drilling' : 'vierling', assignVoices(view.seats)[e.seat]!);
      if (unbeatable(e.r)) { shout('Höher geht nicht!', C.amber); wave(C.amber, 170); rattle(3); feel(e.seat, 1); }
      else if (e.count > 2) { shout(e.count === 3 ? 'Drilling!' : 'Vierling!', C.amber); wave(C.copper, 150); }
      say(view, e.seat, e.first ? ['Na los!', 'Bitte sehr!', 'Wer kann das?'] : ['Hier!', 'Geht doch.', 'Zack!'], 0.3);
      if (e.done) celebrate(view, e.seat, g.ranking[0] === e.seat, g.phase === 'over');
      return;
    case 'pass': play('passen'); say(view, e.seat, ['Passe.', 'Ohne mich.', 'Nee, danke.', 'Weiter!'], 0.8); return;
    case 'trick':
      play('stich-abraeumen'); feel(e.seat, 1);
      shout(me ? 'Dein Stich!' : `Stich für ${name}`, me ? C.leaf : C.sand);
  }
}
