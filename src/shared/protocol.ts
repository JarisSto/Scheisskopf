/**
 * Alles, was zwischen Spieltisch und Client ausgetauscht wird. Reines JSON,
 * damit es später unverändert über einen WebSocket laufen kann.
 */
import type { ArschlochState } from './arschloch/state.ts';
import type { Card } from './cards.ts';
import type { DurakState } from './durak/state.ts';
import type { GameState } from './state.ts';

export type Mode = 'scheisskopf' | 'durak' | 'arschloch';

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

export type DurakAction =
  /** Angreifen oder nachlegen */
  | { type: 'attack'; cards: number[] }
  /** Angriff an Stelle `slot` schlagen */
  | { type: 'defend'; card: number; slot: number }
  /** Angriff mit demselben Wert an den nächsten Spieler weiterleiten */
  | { type: 'transfer'; cards: number[] }
  | { type: 'take' }
  /** Nichts mehr nachlegen */
  | { type: 'pass' };

export type ArschlochAction =
  /** Gleiche Karten legen, zum Eröffnen oder Überbieten */
  | { type: 'play'; cards: number[] }
  /** Bis zum nächsten Stich aussetzen */
  | { type: 'pass' }
  /** Kartentausch: einmal nach einem Wert fragen */
  | { type: 'ask'; r: number }
  /** Kartentausch: dafür diese Karten zurückgeben */
  | { type: 'give'; cards: number[] };

export type Action = GameAction | DurakAction | ArschlochAction | { type: 'vote'; decks: 1 | 2 };

// ---- Tisch -> Client ----
export type GameEvent =
  | { type: 'swap'; seat: number }
  | { type: 'take'; seat: number; count: number }
  | { type: 'play'; seat: number; r: number; count: number; bomb: boolean; burn: boolean; skipped: number[]; done: boolean; /** Zwischengeworfen, ohne dran zu sein */ late: boolean };

export type DurakEvent =
  | { type: 'attack'; seat: number; count: number; first: boolean; done: boolean }
  /** trump: mit Trumpf auf eine andere Farbe geschlagen */
  | { type: 'defend'; seat: number; trump: boolean; done: boolean }
  /** Angriff weitergeleitet, `to` muss sich jetzt verteidigen */
  | { type: 'transfer'; seat: number; to: number; count: number; done: boolean }
  /** Der Verteidiger gibt auf, die Nachbarn dürfen noch dazulegen */
  | { type: 'giveUp'; seat: number }
  | { type: 'pass'; seat: number }
  /** Angriff vorbei, seat = Verteidiger: alles geschlagen oder alles aufgenommen */
  | { type: 'beaten' | 'pickUp'; seat: number; count: number; finished: number[] };

export type ArschlochEvent =
  /** seat fragt to nach r und bekommt count Karten, 0 = Pech gehabt */
  | { type: 'ask'; seat: number; to: number; r: number; count: number }
  | { type: 'give'; seat: number; to: number; count: number }
  | { type: 'lay'; seat: number; count: number; r: number; first: boolean; done: boolean }
  | { type: 'pass'; seat: number }
  /** Stich vorbei, seat hat ihn gewonnen */
  | { type: 'trick'; seat: number; count: number };

export type TableEvent =
  | GameEvent
  | DurakEvent
  | ArschlochEvent
  | { type: 'vote'; seat: number }
  | { type: 'deal' }
  /** Karten liegen kurz sichtbar auf dem Stapel, bevor der Zug ausgewertet wird */
  | { type: 'reveal'; seat: number }
  | { type: 'end' };

/** Figur, die ein Spieler oder Zuschauer kurz groß zeigt. Ändert nichts am Spiel. */
export type Emote = 'prost' | 'wuetend' | 'idiot' | 'auslachen';

export interface Reveal { seat: number; cards: Card[] }

/** Der Tisch aus Sicht eines Platzes. Unbekannte Karten haben r = 0. */
export interface TableView {
  mode: Mode;
  /** Eigener Platz, -1 = Zuschauer: alle Hände sind verdeckt */
  me: number;
  seats: Seat[];
  status: 'vote' | 'game' | 'end';
  votes: (1 | 2 | null)[];
  /** Spielstand bei Scheißkopf */
  game: GameState | null;
  /** Spielstand bei Durak */
  durak: DurakState | null;
  /** Spielstand bei Arschloch */
  arschloch: ArschlochState | null;
  startRanks: number[];
  reveal: Reveal | null;
}

export type ServerMessage =
  /** resync: ganzer Tisch nach einer Unterbrechung, Ereignisse dazwischen fehlen */
  | { type: 'update'; view: TableView; event: TableEvent | null; resync?: boolean }
  | { type: 'error'; message: string };

/** Emote am Online-Tisch. seat -1 = Zuschauer, dann sagt nur der Name, wer es war. */
export interface EmoteMessage { type: 'emote'; seat: number; name: string; emote: Emote }

// ---- Online: Räume auf dem Server (server/lobby) ----
export interface RoomSeat extends Seat { online: boolean }

export interface RoomInfo {
  mode: Mode;
  /** Eigener Platz, -1 = Zuschauer */
  me: number;
  host: number;
  max: number;
  status: 'lobby' | 'game';
  seats: RoomSeat[];
  /** Namen der Zuschauer */
  watchers: string[];
}

/** Ein Raum in der Spieleliste */
export interface ListedRoom {
  /** Über diesen Namen tritt man bei oder schaut zu */
  host: string;
  mode: Mode;
  status: 'lobby' | 'game';
  seats: number;
  max: number;
  watchers: number;
  /** Hier wartet noch ein Platz auf mich */
  mine: boolean;
}

export type OnlineRequest =
  /** Das Token kennt nur dieser Browser. Damit findet man nach einem Abbruch auf seinen Platz zurück. */
  | { type: 'hello'; name: string; token: string }
  | { type: 'host'; max: number; mode: Mode }
  | { type: 'mode'; mode: Mode }
  | { type: 'join' | 'watch'; name: string }
  /** Spieleliste abonnieren oder abbestellen, geht auch ohne Anmeldung */
  | { type: 'list'; on: boolean }
  | { type: 'leave' | 'addBot' | 'start' | 'lobby' }
  | { type: 'remove'; seat: number }
  /** App nicht zu sehen: Statt Ton und Bild gibt es Mitteilungen */
  | { type: 'away'; on: boolean }
  /** Adresse für Mitteilungen, null = keine mehr */
  | { type: 'push'; sub: PushSubscriptionJSON | null }
  /** An alle im Raum, auch Zuschauer dürfen das */
  | { type: 'emote'; emote: Emote }
  | { type: 'action'; action: Action };

export type OnlineMessage =
  | ServerMessage
  | EmoteMessage
  | { type: 'welcome'; name: string; pushKey: string }
  | { type: 'room'; room: RoomInfo | null }
  | { type: 'rooms'; rooms: ListedRoom[] }
  /** Derselbe Spieler hat sich woanders angemeldet */
  | { type: 'replaced' };
