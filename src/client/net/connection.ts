import type { Action, Emote, ServerMessage } from '../../shared/protocol.ts';

/**
 * Verbindung zu einem Spieltisch. Der Client kennt nur diese Schnittstelle.
 * Für Multiplayer kommt hier eine WebSocket-Variante dazu.
 */
export interface Connection {
  send(action: Action): void;
  onMessage(fn: (msg: ServerMessage) => void): void;
  /** Nur online: Emote an alle am Tisch, es kommt als Nachricht zurück */
  emote?(emote: Emote): void;
  /** Nur bei lokalen Tischen vorhanden */
  pause?(on: boolean): void;
  close(): void;
}
