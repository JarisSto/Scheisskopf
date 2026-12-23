import type { Seat } from '../../shared/protocol.ts';
import { Session } from '../../shared/session.ts';
import type { Connection } from './connection.ts';

const BOTS = ['Günter', 'Uschi', 'Kalle', 'Rosi', 'Horst', 'Elke', 'Manni']; // Reihenfolge wie FIGURES
export const MAX_OPPONENTS = BOTS.length;

/** Spieltisch im eigenen Browser: ein Mensch gegen Bots. */
export function connectLocal(opponents: number, relaxedStart: boolean): Connection {
  const seats: Seat[] = [{ name: 'Du', bot: false, avatar: -1 }, ...BOTS.slice(0, opponents).map((name, avatar) => ({ name, bot: true, avatar }))];
  const session = new Session(seats, { relaxedStart });
  return {
    send: action => void session.act(0, action),
    onMessage(fn) { session.subscribe(0, fn); session.start(); },
    pause: on => session.pause(on),
    close: () => session.close(),
  };
}
