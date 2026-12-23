import type { Seat } from '../../shared/protocol.ts';

export type Voice = 1 | 2 | 3 | 4;

/**
 * Ansagestimme für jeden Platz. Stimmen 1 und 3 sind Männer, 2 und 4 Frauen, passend zu den Figuren.
 * Bis vier Spieler hat jeder eine eigene, danach werden sie gleichmäßig doppelt vergeben.
 */
export function assignVoices(seats: readonly Pick<Seat, 'avatar'>[]): Voice[] {
  const used = [0, 0, 0, 0];
  return seats.map(({ avatar }) => {
    const own = (avatar + 4) % 4; // Standardbild (-1) bekommt die vierte
    const v = [own, (own + 2) % 4, (own + 1) % 4, (own + 3) % 4].reduce((a, b) => (used[b]! < used[a]! ? b : a));
    used[v]!++;
    return (v + 1) as Voice;
  });
}
