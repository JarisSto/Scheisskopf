import { BaseSession, type SessionOptions } from '../baseSession.ts';
import { RuleError } from '../game.ts';
import type { Action, ArschlochAction, Seat, TableView } from '../protocol.ts';
import { arschlochBot } from './bot.ts';
import { applyArschloch, createArschloch, finishTrick } from './game.ts';
import { arschlochActors, trickOver } from './rules.ts';
import type { ArschlochState } from './state.ts';
import { maskArschloch } from './view.ts';

/** Spieltisch für eine Runde Arschloch. Gegenstück auf dem Server: server/lobby/arschloch.go */
export class ArschlochSession extends BaseSession {
  private game: ArschlochState | null = null;

  /** `prev`: Rangfolge der letzten Runde am selben Tisch, leer = erste Runde */
  constructor(seats: Seat[], private readonly prev: readonly number[] = [], opts: SessionOptions = {}) { super(seats, opts); }

  start(): void {
    this.game = createArschloch(this.seats.length, this.prev, this.rng);
    this.status = 'game';
    this.emit({ type: 'deal' });
    this.next(2600);
  }

  viewFor(seat: number): TableView {
    return {
      mode: 'arschloch', me: seat, seats: this.seats, status: this.status, votes: [], startRanks: [], reveal: null,
      game: null, durak: null, arschloch: this.game && maskArschloch(this.game, seat),
    };
  }

  protected perform(seat: number, action: Action): void {
    if (!this.game || this.status !== 'game') throw new RuleError('Gerade nicht möglich');
    this.emit(applyArschloch(this.game, seat, action as ArschlochAction));
    this.next();
  }

  /** Plant, was von allein passiert: Stich abräumen, Bot-Zug oder Endstand */
  private next(extra = 0): void {
    const g = this.game!, { turns } = g;
    if (g.phase === 'over') {
      this.clock.after(1600, () => { this.status = 'end'; this.emit({ type: 'end' }); });
      return;
    }
    if (trickOver(g)) {
      // Kurz liegen lassen, damit man die letzten Karten noch sieht
      this.clock.after(1300 * Math.max(0.6, this.pace()), () => { if (g.turns === turns) { this.emit(finishTrick(g)); this.next(300); } });
      return;
    }
    const bot = arschlochActors(g).find(s => this.seats[s]!.bot);
    if (bot === undefined) return;
    this.clock.after((extra + this.between(900, 1450)) * this.pace(), () => { if (g.turns === turns) this.act(bot, arschlochBot(maskArschloch(g, bot), bot)); });
  }

  /** Sind alle Menschen fertig, spielen die Bots schneller zu Ende. */
  private pace(): number { return this.seats.some((s, i) => !s.bot && !this.game!.players[i]!.done) ? 1 : 0.35; }
}
