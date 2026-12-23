/** r = Wert (2-14, 15 = Joker). r = 0 heißt: Der Betrachter kennt die Karte nicht. */
export interface Card {
  readonly id: number;
  readonly r: number;
  readonly s: number;
}

export type Rng = () => number;

export const HIDDEN = 0;
export const JOKER = 15;
export const SPECIAL: ReadonlySet<number> = new Set([2, 3, 10, JOKER]);

export function createDeck(decks: number, rng: Rng): Card[] {
  const raw: { r: number; s: number }[] = [];
  for (let d = 0; d < decks; d++) {
    for (let s = 0; s < 4; s++) for (let r = 2; r <= 14; r++) raw.push({ r, s });
    for (let j = 0; j < 3; j++) raw.push({ r: JOKER, s: j });
  }
  for (let i = raw.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [raw[i], raw[j]] = [raw[j]!, raw[i]!];
  }
  // IDs erst nach dem Mischen vergeben, damit sie nichts über die Karte verraten
  return raw.map((c, id) => ({ id, ...c }));
}
