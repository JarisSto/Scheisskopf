import { BaseSession } from '../baseSession.ts';
import { RuleError } from '../game.ts';
import type { Action, DurakAction, TableView } from '../protocol.ts';
import { durakBot } from './bot.ts';
import { applyDurak, createDurak, finishBout } from './game.ts';
import { actors, boutOver } from './rules.ts';
import type { DurakState } from './state.ts';
import { maskDurak } from './view.ts';

/** Spieltisch für Durak. Gegenstück auf dem Server: server/lobby/durak.go */
export class DurakSession extends BaseSession {
  private game: DurakState | null = null;

  start(): void {
    this.game = createDurak(this.seats.length, this.rng);
    this.status = 'game';
    this.emit({ type: 'deal' });
    this.next(2600);
  }

  viewFor(seat: number): TableView {
    return {
      mode: 'durak', me: seat, seats: this.seats, status: this.status, votes: [], startRanks: [], reveal: null,
      game: null, durak: this.game && maskDurak(this.game, seat), arschloch: null,
    };
  }

  protected perform(seat: number, action: Action): void {
    if (!this.game || this.status !== 'game') throw new RuleError('Gerade nicht möglich');
    this.emit(applyDurak(this.game, seat, action as DurakAction));
    this.next();
  }

  /** Plant, was von allein passiert: Angriff abrechnen, Bot-Zug oder Endstand */
  private next(extra = 0): void {
    const g = this.game!, { turns } = g;
    if (g.phase === 'over') {
      this.clock.after(1600, () => { this.status = 'end'; this.emit({ type: 'end' }); });
      return;
    }
    if (boutOver(g)) {
      // Kurz liegen lassen, damit man die letzte Karte noch sieht
      this.clock.after(1200 * Math.max(0.6, this.pace()), () => { if (g.turns === turns) { this.emit(finishBout(g)); this.next(500); } });
      return;
    }
    const bot = actors(g).find(s => this.seats[s]!.bot);
    if (bot === undefined) return;
    this.clock.after((extra + this.between(900, 1450)) * this.pace(), () => { if (g.turns === turns) this.act(bot, durakBot(maskDurak(g, bot), bot)); });
  }

  /** Sind alle Menschen fertig, spielen die Bots schneller zu Ende. */
  private pace(): number { return this.seats.some((s, i) => !s.bot && !this.game!.players[i]!.done) ? 1 : 0.35; }
}
