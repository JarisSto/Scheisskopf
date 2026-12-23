import type { Seat, TableEvent } from '../../shared/protocol.ts';

export type Emote = 'prost' | 'wuetend';
export interface Reaction { seat: number; emote: Emote }

/** Wer auf ein Ereignis mit einem Emote reagieren könnte: Aufnehmen macht wütend, fertig werden wird begossen */
export function reactionsTo(e: TableEvent, seats: readonly Pick<Seat, 'bot'>[]): Reaction[] {
  const out: Reaction[] = [];
  if (e.type === 'take' || e.type === 'pickUp') out.push({ seat: e.seat, emote: 'wuetend' });
  const finished = 'finished' in e ? e.finished : 'done' in e && e.done ? [e.seat] : [];
  for (const seat of finished) out.push({ seat, emote: 'prost' });
  return out.filter(r => seats[r.seat]!.bot);
}
