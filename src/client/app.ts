import { arschlochActors } from '../shared/arschloch/rules.ts';
import type { ArschlochPlayer, ArschlochState } from '../shared/arschloch/state.ts';
import { actors } from '../shared/durak/rules.ts';
import type { DurakPlayer, DurakState } from '../shared/durak/state.ts';
import type { Mode, TableView } from '../shared/protocol.ts';
import type { GameState, Player } from '../shared/state.ts';
import type { Connection } from './net/connection.ts';
import type { CardView } from './render/cardView.ts';

export type Overlay = 'rules' | 'settings' | 'watchers';

/** Zustand des Clients. Was am Tisch gilt, steht allein in `view` und kommt vom Tisch. */
export const app = {
  /** Im Menü gewähltes Spiel. Am Tisch gilt `view.mode`. */
  mode: 'scheisskopf' as Mode,
  opponents: 3,
  /** Ansicht ohne laufende Partie; in einem Raum erscheint immer die Lobby */
  screen: 'menu' as 'menu' | 'online' | 'games',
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
  /** Arschloch: Wert, nach dem ich beim Tausch fragen will, 0 = keiner */
  ask: 0,
};

export const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Statt eines eigenen Platzes, wenn man nur zuschaut */
const NOBODY: Player = { hand: [], open: [], hidden: [], swapped: true, played: true, done: true };
export const watching = (view: TableView) => view.me < 0;

export interface Table { view: TableView; g: GameState; me: number; player: Player; /** Ich bin am Zug und darf handeln */ myTurn: boolean }

/** Die laufende Scheißkopf-Partie aus eigener Sicht, oder null */
export function table(): Table | null {
  const view = app.view, g = view?.game;
  if (!view || !g) return null;
  return { view, g, me: view.me, player: g.players[view.me] ?? NOBODY, myTurn: g.phase === 'play' && g.cur === view.me && !view.reveal };
}

export interface DurakTable { view: TableView; g: DurakState; me: number; player: DurakPlayer; /** Das Spiel wartet (auch) auf mich */ myTurn: boolean }

/** Die laufende Durak-Partie aus eigener Sicht, oder null */
export function durakTable(): DurakTable | null {
  const view = app.view, g = view?.durak;
  if (!view || !g) return null;
  return { view, g, me: view.me, player: g.players[view.me] ?? NOBODY, myTurn: actors(g).includes(view.me) };
}

export interface ArschlochTable { view: TableView; g: ArschlochState; me: number; player: ArschlochPlayer; /** Das Spiel wartet (auch) auf mich */ myTurn: boolean }

/** Die laufende Runde Arschloch aus eigener Sicht, oder null */
export function arschlochTable(): ArschlochTable | null {
  const view = app.view, g = view?.arschloch;
  if (!view || !g) return null;
  return { view, g, me: view.me, player: g.players[view.me] ?? NOBODY, myTurn: arschlochActors(g).includes(view.me) };
}

/** Rangfolge und Verlierer, egal welches Spiel */
export const resultOf = (view: TableView): Pick<GameState, 'ranking' | 'loser'> => (view.durak ?? view.arschloch ?? view.game)!;

/** Name im Satzanfang: "Du" für den eigenen Platz */
export const nameOf = (view: TableView, seat: number) => (seat === view.me ? 'Du' : view.seats[seat]!.name);
