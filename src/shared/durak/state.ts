import type { Card } from '../cards.ts';

export interface DurakPlayer { hand: Card[]; done: boolean }

/** Angriffskarte und die Karte, die sie schlägt */
export interface Pair { a: Card; d: Card | null }

/** Vollständiger Spielstand, reine Daten. Maskiert (siehe view.ts) hat er dieselbe Form. */
export interface DurakState {
  players: DurakPlayer[];
  /** Gezogen wird vom Ende. draw[0] ist die offene Trumpfkarte und kommt als letzte dran. */
  draw: Card[];
  /** Bleibt stehen, auch wenn die Karte längst gezogen ist */
  trump: Card;
  pairs: Pair[];
  out: Card[];
  attacker: number;
  defender: number;
  /** Direkte Nachbarn des Verteidigers: Nur sie dürfen nachlegen. Der Angreifer steht vorn. */
  throwers: number[];
  /** Nachbarn, die gerade nicht nachlegen wollen oder können. Jede neue Karte auf dem Tisch hebt das auf. */
  passed: number[];
  /** Der Verteidiger nimmt auf, die Nachbarn dürfen noch dazulegen */
  taking: boolean;
  /** So viele Angriffskarten sind in diesem Angriff höchstens erlaubt */
  limit: number;
  phase: 'play' | 'over';
  /** Plätze in Reihenfolge des Fertigwerdens, der Letzte ist der Durak (außer bei Unentschieden) */
  ranking: number[];
  /** -1 = noch offen oder unentschieden */
  loser: number;
  turns: number;
}
