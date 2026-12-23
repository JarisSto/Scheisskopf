/** Was jeder Spieltisch braucht, egal welches Spiel: Plätze, Zuhörer, Uhr, Fehler melden. */
import type { Rng } from './cards.ts';
import { Clock } from './clock.ts';
import { RuleError } from './game.ts';
import type { Action, Seat, ServerMessage, TableEvent, TableView } from './protocol.ts';

export interface SessionOptions {
  rng?: Rng;
  /** 1 = normales Tempo, 0 = ohne Wartezeiten */
  timeScale?: number;
  /** Mehr Bedenkzeit vor dem Start, z. B. in der ersten Partie */
  relaxedStart?: boolean;
}

type Listener = (msg: ServerMessage) => void;

export abstract class BaseSession {
  protected status: TableView['status'] = 'vote';
  protected clock: Clock;
  protected rng: Rng;
  private listeners = new Map<number, Set<Listener>>();

  constructor(protected readonly seats: Seat[], protected readonly opts: SessionOptions = {}) {
    this.rng = opts.rng ?? Math.random;
    this.clock = new Clock(opts.timeScale ?? 1);
  }

  abstract start(): void;
  abstract viewFor(seat: number): TableView;
  /** Führt eine Aktion aus oder wirft RuleError */
  protected abstract perform(seat: number, action: Action): void;

  /** Meldet einen Client an seinem Platz an. Rückgabe: Abmelden. */
  subscribe(seat: number, fn: Listener): () => void {
    const set = this.listeners.get(seat) ?? new Set();
    this.listeners.set(seat, set.add(fn));
    return () => { set.delete(fn); };
  }

  /** Aktion eines Platzes. Unerlaubtes ändert nichts und wird nur diesem Platz gemeldet. */
  act(seat: number, action: Action): boolean {
    try {
      this.perform(seat, action);
      return true;
    } catch (e) {
      if (!(e instanceof RuleError)) throw e;
      this.send(seat, { type: 'error', message: e.message });
      return false;
    }
  }

  pause(on: boolean): void { this.clock.pause(on); }

  close(): void { this.clock.clear(); this.listeners.clear(); }

  protected between(a: number, b: number): number { return a + this.rng() * (b - a); }

  protected emit(event: TableEvent | null): void {
    for (const seat of this.listeners.keys()) this.send(seat, { type: 'update', view: this.viewFor(seat), event });
  }

  private send(seat: number, msg: ServerMessage): void {
    this.listeners.get(seat)?.forEach(fn => fn(msg));
  }
}
