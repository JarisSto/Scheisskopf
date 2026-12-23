/**
 * Spieltisch für Scheißkopf: besitzt den echten Spielstand, prüft Aktionen, steuert Bots und Tempo
 * und schickt jedem Platz nur seine eigene Sicht. Läuft im Browser genauso wie auf dem Server.
 */
import { BaseSession, type SessionOptions } from './baseSession.ts';
import { botLate, botStart, botSwap, botTurn } from './bot.ts';
import { applyAction, checkAction, createGame, RuleError } from './game.ts';
import type { Action, GameAction, Reveal, Seat, TableView } from './protocol.ts';
import { clearsPile, decksFor, startRanks } from './rules.ts';
import type { GameState } from './state.ts';
import { maskState } from './view.ts';

export class Session extends BaseSession {
  private votes: (1 | 2 | null)[];
  private game: GameState | null = null;
  private reveal: Reveal | null = null;

  constructor(seats: Seat[], opts: SessionOptions = {}) {
    super(seats, opts);
    this.votes = seats.map(() => null);
  }

  start(): void {
    const decks = decksFor(this.seats.length);
    if (decks !== 'vote') { this.deal(decks); return; }
    this.emit(null);
    this.bots().forEach((seat, i) => this.clock.after(700 + i * 400, () => this.act(seat, { type: 'vote', decks: this.rng() < 0.35 ? 1 : 2 })));
  }

  protected perform(seat: number, action: Action): void {
    if (action.type === 'vote') this.vote(seat, action.decks);
    else this.move(seat, action as GameAction);
  }

  viewFor(seat: number): TableView {
    return {
      mode: 'scheisskopf',
      durak: null,
      arschloch: null,
      me: seat,
      seats: this.seats,
      status: this.status,
      votes: [...this.votes],
      game: this.game && maskState(this.game, seat),
      startRanks: this.game?.phase === 'start' ? startRanks(this.game) : [],
      reveal: this.reveal,
    };
  }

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
    } else this.botMoves();
  }

  /** Plant den Zug des Bots, der dran ist, und das Zwischenwerfen. Wer schneller ist, macht den anderen Plan hinfällig. */
  private botMoves(): void {
    const g = this.game!, { cur, turns, late } = g;
    const plan = (ms: number, seat: number, choose: (view: GameState) => GameAction | null) => this.clock.after(ms * this.pace(), () => {
      const a = g.turns === turns && !this.reveal && choose(this.viewFor(seat).game!);
      if (a) this.act(seat, a);
    });
    // Einem Menschen, der zwischenwerfen kann, lassen Bots Zeit dafür
    const wait = late && !this.seats[late.seat]!.bot ? this.between(2600, 3200) : this.between(1100, 1650);
    if (this.seats[cur]!.bot) plan(wait, cur, view => botTurn(view, cur, this.rng));
    if (late && this.seats[late.seat]!.bot) plan(this.between(700, 1800), late.seat, view => botLate(view, late.seat));
  }

  // ---- Hilfen ----

  private bots(): number[] { return this.seats.flatMap((s, i) => (s.bot ? [i] : [])); }

  /** Sind alle Menschen fertig, spielen die Bots schneller zu Ende. */
  private pace(): number { return this.seats.some((s, i) => !s.bot && !this.game!.players[i]!.done) ? 1 : 0.35; }
}
