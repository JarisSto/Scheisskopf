import type { Card } from './cards.ts';

export type Slot = Card | null;

export interface Player {
  hand: Card[];
  open: Slot[];
  hidden: Slot[];
  swapped: boolean;
  played: boolean;
  done: boolean;
}

/** Vollständiger Spielstand, reine Daten. Maskiert (siehe view.ts) hat er dieselbe Form. */
export interface GameState {
  decks: number;
  players: Player[];
  draw: Card[];
  pile: Card[];
  out: Card[];
  cur: number;
  phase: 'start' | 'play' | 'over';
  /** Plätze in Reihenfolge des Fertigwerdens, der Letzte ist der Scheißkopf */
  ranking: number[];
  loser: number;
  turns: number;
  /** Zwischenwerfen: gerade gezogene Karten (IDs) vom selben Wert wie die eben gelegten. Nur `seat` sieht das. */
  late: { seat: number; cards: number[] } | null;
}
