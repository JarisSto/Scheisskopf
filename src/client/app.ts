import type { TableView } from '../shared/protocol.ts';
import type { GameState, Player } from '../shared/state.ts';
import type { Connection } from './net/connection.ts';
import type { CardView } from './render/cardView.ts';

export type Overlay = 'rules' | 'settings';

/** Zustand des Clients. Was am Tisch gilt, steht allein in `view` und kommt vom Tisch. */
export const app = {
  opponents: 3,
  /** Ansicht ohne laufende Partie; in einem Raum erscheint immer die Lobby */
  screen: 'menu' as 'menu' | 'online',
  /** Fenster über dem Spiel */
  overlay: null as Overlay | null,
  games: 0,
  /** Sekunden seit Start */
  now: 0,
  conn: null as Connection | null,
  view: null as TableView | null,
  cards: new Map<number, CardView>(),
  /** IDs der ausgewählten Karten */
  sel: [] as number[],
};

export const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

export interface Table { view: TableView; g: GameState; me: number; player: Player; /** Ich bin am Zug und darf handeln */ myTurn: boolean }

/** Die laufende Partie aus eigener Sicht, oder null */
export function table(): Table | null {
  const view = app.view, g = view?.game;
  if (!view || !g) return null;
  return { view, g, me: view.me, player: g.players[view.me]!, myTurn: g.phase === 'play' && g.cur === view.me && !view.reveal };
}

/** Name im Satzanfang: "Du" für den eigenen Platz */
export const nameOf = (view: TableView, seat: number) => (seat === view.me ? 'Du' : view.seats[seat]!.name);
