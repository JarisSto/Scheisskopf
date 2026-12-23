/**
 * Ruhelage der Karten im Spielstapel.
 * Jede Karte fällt auf alles, was schon liegt, und kommt dort zur Ruhe, wo ihr Schwerpunkt am tiefsten ist, ohne
 * etwas zu durchdringen. Das ist die echte Gleichgewichtslage: Sie liegt auf drei Punkten auf und kippt über Kanten.
 * Die Lage hängt nur von den Karten ab, deshalb zittert nichts und nach einer Unterbrechung liegt alles wieder gleich.
 * Eine 3 leitet nur weiter. Sie legt sich schräg nach rechts versetzt an, damit Wert und Farbe der Karte lesbar
 * bleiben, auf die geantwortet werden muss.
 * Achsen: x nach rechts, y nach oben, z zum Betrachter, Mitte des Stapels ist 0.
 */
import type { Card } from '../../shared/cards.ts';

export interface Pose { x: number; y: number; rz: number; /** Höhe der Unterseite in der Kartenmitte */ z: number; /** Steigung in x und y */ sx: number; sy: number }

type Contact = [x: number, y: number, z: number];
const HW = 24, HH = 32;
const CORNERS = [[-HW, -HH], [HW, -HH], [HW, HH], [-HW, HH]] as const;
/** Punkte der Unterseite, die aufliegen können. Die ersten drei umschließen die Mitte. */
const SAMPLES: (readonly [number, number])[] = [[-HW, -HH], [HW, -HH], [0, HH]];
for (let i = -3; i <= 3; i++) for (let j = -4; j <= 4; j++) SAMPLES.push([i * 8, j * 8]);

/** Pseudozufall zwischen -1 und 1, fest für jede Karte */
const noise = (id: number, salt: number) => { const v = Math.sin(id * 127.1 + salt * 311.7) * 43758.5453; return (v - Math.floor(v)) * 2 - 1; };

/** Gewichte, mit denen drei Punkte den Punkt (x, y) ergeben */
function weights([a, b, c]: Contact[], x: number, y: number): number[] {
  const d = (b![0] - a![0]) * (c![1] - a![1]) - (c![0] - a![0]) * (b![1] - a![1]);
  const v = ((x - a![0]) * (c![1] - a![1]) - (c![0] - a![0]) * (y - a![1])) / d, w = ((b![0] - a![0]) * (y - a![1]) - (x - a![0]) * (b![1] - a![1])) / d;
  return [1 - v - w, v, w];
}

/** Tiefste Ebene über allen Kontakten: drei Auflagepunkte um den Schwerpunkt, getauscht, bis nichts mehr durchdringt */
function settle(points: Contact[]): { z: number; sx: number; sy: number } {
  const on = points.slice(0, 3);
  let z = 0, sx = 0, sy = 0, over = 0;
  for (let round = 0; round < 60; round++) {
    const at = (x: number, y: number) => weights(on, x, y).reduce((sum, w, i) => sum + w * on[i]![2], 0);
    z = at(0, 0); sx = at(1, 0) - z; sy = at(0, 1) - z; over = 1e-6;
    let worst: Contact | null = null;
    for (const p of points) { const gap = p[2] - (z + sx * p[0] + sy * p[1]); if (gap > over) { over = gap; worst = p; } }
    if (!worst) return { z, sx, sy };
    const center = weights(on, 0, 0), toward = weights(on, worst[0], worst[1]);
    let out = -1, least = Infinity;
    for (let i = 0; i < 3; i++) if (toward[i]! > 1e-9 && center[i]! / toward[i]! < least) { least = center[i]! / toward[i]!; out = i; }
    on[out] = worst;
  }
  return { z: z + over, sx, sy };
}

/** Lage der n-ten 3 (ab 0) auf der Karte, die zählt: jede weitere dreht sich weiter im Uhrzeigersinn */
function beside(a: Pose, n: number, id: number): Pick<Pose, 'x' | 'y' | 'rz'> {
  const right = 17 + n * 4, up = -n * 2, c = Math.cos(a.rz), s = Math.sin(a.rz);
  return { x: a.x + right * c - up * s, y: a.y + right * s + up * c, rz: a.rz - 0.34 - n * 0.2 + noise(id, 3) * 0.03 };
}

export function restPile(cards: readonly Pick<Card, 'id' | 'r'>[], thickness: number): Pose[] {
  const poses: Pose[] = [];
  /** Die Karte, auf die geantwortet wird, und wie viele Dreier schon darauf liegen */
  let answer: Pose | null = null, passes = 0;
  for (const { id, r } of cards) {
    const { x, y, rz }: Pick<Pose, 'x' | 'y' | 'rz'> = r === 3 && answer ? beside(answer, passes++, id) : { x: noise(id, 1) * 7, y: noise(id, 2) * 5, rz: noise(id, 3) * 0.2 };
    const cos = Math.cos(rz), sin = Math.sin(rz);
    const contacts: Contact[] = [];
    /** Oberkante des Stapels unter einem Punkt relativ zur Kartenmitte */
    const touch = (dx: number, dy: number) => {
      let top = 0;
      for (const p of poses) {
        const ex = x + dx - p.x, ey = y + dy - p.y, c = Math.cos(p.rz), s = Math.sin(p.rz);
        if (Math.abs(ex * c + ey * s) <= HW + 1e-6 && Math.abs(ey * c - ex * s) <= HH + 1e-6) top = Math.max(top, p.z + p.sx * ex + p.sy * ey + thickness);
      }
      contacts.push([dx, dy, top]);
    };
    for (const [u, v] of SAMPLES) touch(u * cos - v * sin, u * sin + v * cos);
    // Auch Ecken tieferer Karten können von unten drücken
    for (const p of poses) for (const [u, v] of CORNERS) {
      const dx = p.x + u * Math.cos(p.rz) - v * Math.sin(p.rz) - x, dy = p.y + u * Math.sin(p.rz) + v * Math.cos(p.rz) - y;
      if (Math.abs(dx * cos + dy * sin) <= HW && Math.abs(dy * cos - dx * sin) <= HH) touch(dx, dy);
    }
    const pose: Pose = { x, y, rz, ...settle(contacts) };
    poses.push(pose);
    if (r !== 3) { answer = pose; passes = 0; }
  }
  return poses;
}
