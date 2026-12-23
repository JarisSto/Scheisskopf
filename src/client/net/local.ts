import { ArschlochSession } from '../../shared/arschloch/session.ts';
import { DurakSession } from '../../shared/durak/session.ts';
import type { Mode, Seat } from '../../shared/protocol.ts';
import { Session } from '../../shared/session.ts';
import type { Connection } from './connection.ts';

const BOTS = ['Günter', 'Uschi', 'Kalle', 'Rosi', 'Horst', 'Elke', 'Manni']; // Reihenfolge wie FIGURES

/** Spieltisch im eigenen Browser: ein Mensch gegen Bots. `prev`: Rangfolge der letzten Runde Arschloch */
export function connectLocal(mode: Mode, opponents: number, relaxedStart: boolean, prev: readonly number[] = []): Connection {
  const seats: Seat[] = [{ name: 'Du', bot: false, avatar: -1 }, ...BOTS.slice(0, opponents).map((name, avatar) => ({ name, bot: true, avatar }))];
  const session = mode === 'durak' ? new DurakSession(seats) : mode === 'arschloch' ? new ArschlochSession(seats, prev) : new Session(seats, { relaxedStart });
  return {
    send: action => void session.act(0, action),
    onMessage(fn) { session.subscribe(0, fn); session.start(); },
    pause: on => session.pause(on),
    close: () => session.close(),
  };
}
