/** Zuschauer haben keinen Platz und keine Figur. Für ihre Emotes bekommen sie beides geliehen. */

/** Figur zum Namen, bei allen am Tisch dieselbe */
export const guestAvatar = (name: string) => [...name].reduce((sum, c) => (sum * 31 + c.charCodeAt(0)) % 9973, 7) % 7;

/** Freier Stehplatz -1 bis -slots. Sind alle besetzt, muss weichen, wer am längsten da steht. */
export function freeSlot(taken: ReadonlyMap<number, { start: number }>, slots: number): number {
  const all = Array.from({ length: slots }, (_, i) => -1 - i);
  return all.find(s => !taken.has(s)) ?? all.reduce((a, b) => (taken.get(b)!.start < taken.get(a)!.start ? b : a));
}
