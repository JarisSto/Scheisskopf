import type { Card } from '../cards.ts';

export interface ArschlochPlayer { hand: Card[]; done: boolean }

/** Kartentausch zwischen zwei Plätzen vor der Runde. Die Karten kennen nur die beiden. */
export interface Swap {
  /** Fragt einmal nach einem Wert und sucht aus, was zurückgeht */
  high: number;
  low: number;
  /** So viele Karten wechseln höchstens */
  count: number;
  /** Gefragter Wert, 0 = noch nicht gefragt. Es gibt nur einen Versuch. */
  ask: number;
  /** Karten von `low`, schon übergeben. Leer nach der Anfrage = Pech gehabt, der Tausch fällt aus */
  got: Card[];
  /** Karten für `low`, genauso viele wie in got. Leer = noch nicht ausgesucht */
  given: Card[];
}

/** Zuletzt gelegte Karten, die es zu überbieten gilt. Es sind die letzten `count` in trick. */
export interface Top { seat: number; count: number; r: number }

/** Vollständiger Spielstand, reine Daten. Maskiert (siehe view.ts) hat er dieselbe Form. */
export interface ArschlochState {
  players: ArschlochPlayer[];
  /** Karten im laufenden Stich, immer gleich viele pro Zug */
  trick: Card[];
  top: Top | null;
  out: Card[];
  /** Wer am Zug ist. -1 = Stich vorbei, Tausch oder Ende */
  cur: number;
  /** Wer passt, ist bis zum nächsten Stich raus */
  passed: number[];
  phase: 'swap' | 'play' | 'over';
  swaps: Swap[];
  /** Rangfolge der letzten Runde, leer in der ersten */
  prev: number[];
  /** Plätze in Reihenfolge des Fertigwerdens, der Letzte ist das Arschloch */
  ranking: number[];
  /** -1 = noch offen */
  loser: number;
  turns: number;
}
