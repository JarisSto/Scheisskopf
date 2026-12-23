/**
 * Alles, was zwischen Spieltisch und Client ausgetauscht wird. Reines JSON,
 * damit es später unverändert über einen WebSocket laufen kann.
 */
import type { Card } from './cards.ts';
import type { GameState } from './state.ts';

export interface Seat {
  name: string;
  bot: boolean;
  /** Index der Figur, -1 = Standardbild */
  avatar: number;
}

// ---- Client -> Tisch ----
export type GameAction =
  | { type: 'play'; cards: number[] }
  | { type: 'flip'; slot: number }
  | { type: 'take' }
  | { type: 'swap'; card: number; slot: number };

export type Action = GameAction | { type: 'vote'; decks: 1 | 2 };

// ---- Tisch -> Client ----
export type GameEvent =
  | { type: 'swap'; seat: number }
  | { type: 'take'; seat: number; count: number }
  | { type: 'play'; seat: number; r: number; count: number; bomb: boolean; burn: boolean; skipped: number[]; done: boolean };

export type TableEvent =
  | GameEvent
  | { type: 'vote'; seat: number }
  | { type: 'deal' }
  /** Karten liegen kurz sichtbar auf dem Stapel, bevor der Zug ausgewertet wird */
  | { type: 'reveal'; seat: number }
  | { type: 'end' };

export interface Reveal { seat: number; cards: Card[] }

/** Der Tisch aus Sicht eines Platzes. Unbekannte Karten haben r = 0. */
export interface TableView {
  me: number;
  seats: Seat[];
  status: 'vote' | 'game' | 'end';
  votes: (1 | 2 | null)[];
  game: GameState | null;
  startRanks: number[];
  reveal: Reveal | null;
}

export type ServerMessage =
  /** resync: ganzer Tisch nach einer Unterbrechung, Ereignisse dazwischen fehlen */
  | { type: 'update'; view: TableView; event: TableEvent | null; resync?: boolean }
  | { type: 'error'; message: string };

// ---- Online: Räume auf dem Server (server/lobby) ----
export interface RoomSeat extends Seat { online: boolean }

export interface RoomInfo {
  me: number;
  host: number;
  max: number;
  status: 'lobby' | 'game';
  seats: RoomSeat[];
}

export type OnlineRequest =
  /** Das Token kennt nur dieser Browser. Damit findet man nach einem Abbruch auf seinen Platz zurück. */
  | { type: 'hello'; name: string; token: string }
  | { type: 'host'; max: number }
  | { type: 'join'; name: string }
  | { type: 'leave' | 'addBot' | 'start' | 'lobby' }
  | { type: 'remove'; seat: number }
  | { type: 'action'; action: Action };

export type OnlineMessage =
  | ServerMessage
  | { type: 'welcome'; name: string }
  | { type: 'room'; room: RoomInfo | null }
  /** Derselbe Spieler hat sich woanders angemeldet */
  | { type: 'replaced' };
