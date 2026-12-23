/**
 * Ein Spieltisch: besitzt den echten Spielstand, prüft Aktionen, steuert Bots und Tempo
 * und schickt jedem Platz nur seine eigene Sicht. Läuft im Browser genauso wie auf dem Server.
 */
import { botStart, botSwap, botTurn } from './bot.ts';
import type { Rng } from './cards.ts';
import { Clock } from './clock.ts';
import { applyAction, checkAction, createGame, RuleError } from './game.ts';
import type { Action, GameAction, Reveal, Seat, ServerMessage, TableEvent, TableView } from './protocol.ts';
import { clearsPile, decksFor, startRanks } from './rules.ts';
import type { GameState } from './state.ts';
import { maskState } from './view.ts';

export interface SessionOptions {
  rng?: Rng;
  /** 1 = normales Tempo, 0 = ohne Wartezeiten */
  timeScale?: number;
  /** Mehr Bedenkzeit vor dem Start, z. B. in der ersten Partie */
  relaxedStart?: boolean;
}

type Listener = (msg: ServerMessage) => void;

export class Session {
  private status: TableView['status'] = 'vote';
  private votes: (1 | 2 | null)[];
  private game: GameState | null = null;
  private reveal: Reveal | null = null;
  private listeners = new Map<number, Set<Listener>>();
  private clock: Clock;
  private rng: Rng;

  constructor(private readonly seats: Seat[], private readonly opts: SessionOptions = {}) {
    this.votes = seats.map(() => null);
    this.rng = opts.rng ?? Math.random;
    this.clock = new Clock(opts.timeScale ?? 1);
  }

  /** Meldet einen Client an seinem Platz an. Rückgabe: Abmelden. */
  subscribe(seat: number, fn: Listener): () => void {
    const set = this.listeners.get(seat) ?? new Set();
    this.listeners.set(seat, set.add(fn));
    return () => { set.delete(fn); };
  }

  start(): void {
    const decks = decksFor(this.seats.length);
    if (decks !== 'vote') { this.deal(decks); return; }
    this.emit(null);
    this.bots().forEach((seat, i) => this.clock.after(700 + i * 400, () => this.act(seat, { type: 'vote', decks: this.rng() < 0.35 ? 1 : 2 })));
  }

  /** Aktion eines Platzes. Unerlaubtes ändert nichts und wird nur diesem Platz gemeldet. */
  act(seat: number, action: Action): boolean {
    try {
      if (action.type === 'vote') this.vote(seat, action.decks);
      else this.move(seat, action);
      return true;
    } catch (e) {
      if (!(e instanceof RuleError)) throw e;
      this.send(seat, { type: 'error', message: e.message });
      return false;
    }
  }

  viewFor(seat: number): TableView {
    return {
      me: seat,
      seats: this.seats,
      status: this.status,
      votes: [...this.votes],
      game: this.game && maskState(this.game, seat),
      startRanks: this.game?.phase === 'start' ? startRanks(this.game) : [],
      reveal: this.reveal,
    };
  }

  pause(on: boolean): void { this.clock.pause(on); }

  close(): void { this.clock.clear(); this.listeners.clear(); }

  // ---- Ablauf ----

  private vote(seat: number, decks: unknown): void {
    if (this.status !== 'vote' || decksFor(this.seats.length) !== 'vote' || this.votes[seat] !== null || (decks !== 1 && decks !== 2)) throw new RuleError('Abstimmen nicht möglich');
    this.votes[seat] = decks;
    this.emit({ type: 'vote', seat });
    if (this.votes.includes(null)) return;
    const two = this.votes.filter(v => v === 2).length;
    this.clock.after(1300, () => this.deal(two * 2 > this.votes.length ? 2 : 1));
  }

  private deal(decks: number): void {
    this.game = createGame(this.seats.length, decks, this.rng);
    this.status = 'game';
    this.emit({ type: 'deal' });
    for (const seat of this.bots()) this.clock.after(this.between(2500, 6000), () => {
      if (this.game!.phase !== 'start' || this.reveal) return;
      const a = botSwap(this.viewFor(seat).game!, seat);
      if (a) this.act(seat, a);
    });
    this.clock.after(this.opts.relaxedStart ? this.between(17000, 22000) : this.between(9000, 13000), () => this.botsStart());
  }

  /** Wer zuerst legt, fängt an. Hat kein Bot eine Startkarte, warten sie auf einen Menschen. */
  private botsStart(): void {
    const g = this.game!;
    if (g.phase !== 'start' || this.reveal) return;
    const starts = startRanks(g);
    const options = this.bots().flatMap(seat => {
      const a = botStart(this.viewFor(seat).game!, seat, starts);
      return a ? [{ seat, a }] : [];
    });
    const first = options[Math.floor(this.rng() * options.length)];
    if (first) this.act(first.seat, first.a);
    else this.clock.after(1000, () => this.botsStart());
  }

  private move(seat: number, a: GameAction): void {
    const g = this.game;
    if (!g || this.status !== 'game' || this.reveal) throw new RuleError('Gerade nicht möglich');
    const cards = checkAction(g, seat, a);
    if (a.type === 'flip' || (a.type === 'play' && clearsPile(g.pile, cards))) {
      this.reveal = { seat, cards };
      this.emit({ type: 'reveal', seat });
      this.clock.after((a.type === 'flip' ? 950 : 600) * Math.max(0.6, this.pace()), () => { this.reveal = null; this.commit(seat, a); });
    } else this.commit(seat, a);
  }

  private commit(seat: number, a: GameAction): void {
    const g = this.game!;
    this.emit(applyAction(g, seat, a));
    if (a.type === 'swap') return;
    if (g.phase === 'over') {
      this.clock.after(1600, () => { this.status = 'end'; this.emit({ type: 'end' }); });
    } else if (this.seats[g.cur]!.bot) {
      const bot = g.cur;
      this.clock.after(this.between(1100, 1650) * this.pace(), () => this.act(bot, botTurn(this.viewFor(bot).game!, bot, this.rng)));
    }
  }

  // ---- Hilfen ----

  private bots(): number[] { return this.seats.flatMap((s, i) => (s.bot ? [i] : [])); }

  /** Sind alle Menschen fertig, spielen die Bots schneller zu Ende. */
  private pace(): number { return this.seats.some((s, i) => !s.bot && !this.game!.players[i]!.done) ? 1 : 0.35; }

  private between(a: number, b: number): number { return a + this.rng() * (b - a); }

  private emit(event: TableEvent | null): void {
    for (const seat of this.listeners.keys()) this.send(seat, { type: 'update', view: this.viewFor(seat), event });
  }

  private send(seat: number, msg: ServerMessage): void {
    this.listeners.get(seat)?.forEach(fn => fn(msg));
  }
}
