/** Symbole auf den Karten: flache Formen, die mit Tiefe, Lichtkante und Schatten gezeichnet werden. */
import { C, shade } from './palette.ts';
import { type Ctx, ease } from './pixels.ts';

/** Form: Nummer des Materials an einer Stelle, 0 = leer. Mitte ist 0, 0, v zeigt nach unten. */
type Shape = (u: number, v: number) => number;
interface Solid {
  /** Farbe je Material ab Nummer 1 */
  cols: readonly string[];
  /** Materialien ab dieser Nummer sind aufgemalt, ohne eigene Kante (Augen, Mund) */
  painted?: number;
  depth?: number;
  /** Richtung der Tiefe: -1 links, 1 rechts */
  side?: number;
  /** Farbe des Schattens auf der Karte */
  shadow: string;
  dx?: number; dy?: number; roll?: number; sx?: number; sy?: number;
  /** Lichtstreifen, wandert von -30 bis 30 über die Form */
  glint?: number;
}

const N = 44, H = N / 2;

/** Zeichnet eine Form als dicke Platte: Schatten, Rand, Seitenfläche, Vorderseite */
function solid(q: Ctx, cx: number, cy: number, shape: Shape, o: Solid): void {
  const { cols, painted = 99, depth = 3, side = 0.6, dx = 0, dy = 0, roll = 0, sx = 1, sy = 1 } = o, cos = Math.cos(roll), sin = Math.sin(roll);
  const front = new Uint8Array(N * N), body = new Uint8Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const a = (x - H - dx) / sx, b = (y - H - dy) / sy;
    front[y * N + x] = shape(a * cos + b * sin, b * cos - a * sin);
  }
  const at = (m: Uint8Array, x: number, y: number) => (x < 0 || y < 0 || x >= N || y >= N ? 0 : m[y * N + x]!);
  const dot = (x: number, y: number, c: string) => { q.fillStyle = c; q.fillRect(cx - H + x, cy - H + y, 1, 1); };
  for (let d = depth; d >= 0; d--) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const m = at(front, x - Math.round(d * side), y - d); if (m) body[y * N + x] = m; }
  const near = (x: number, y: number) => at(body, x - 1, y) || at(body, x + 1, y) || at(body, x, y - 1) || at(body, x, y + 1);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (!at(body, x, y) && !near(x, y) && (at(body, x - 2, y - 2) || at(body, x - 1, y - 2))) dot(x, y, o.shadow);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const m = at(front, x, y), b = at(body, x, y);
    if (!b) { if (near(x, y)) dot(x, y, C.ink); continue; }
    if (!m) { dot(x, y, shade(cols[Math.min(b, painted - 1) - 1]!, at(front, x - Math.round(side), y - 1) ? -0.38 : -0.55)); continue; }
    const col = cols[m - 1]!;
    if (m >= painted) { dot(x, y, col); continue; }
    // Andere Materialien daneben zählen als Kante, Aufgemaltes nicht
    const edge = (a: number, c: number) => { const e = at(front, a, c); return e < painted && e !== m; };
    const g = o.glint === undefined ? 99 : x - H + (y - H) * 0.6 - o.glint;
    if (g > -2 && g < 3) dot(x, y, shade(col, 0.6));
    else if (edge(x, y - 1) || edge(x - 1, y)) dot(x, y, shade(col, 0.42));
    else if (edge(x, y + 1) || edge(x + 1, y)) dot(x, y, shade(col, -0.24));
    else dot(x, y, y - H - dy < -5 ? shade(col, 0.1) : y - H - dy > 6 ? shade(col, -0.1) : col);
  }
}

const circle = (u: number, v: number, x: number, y: number, r: number, ry = r) => ((u - x) / r) ** 2 + ((v - y) / ry) ** 2 <= 1;

const heart: Shape = (u, v) => {
  const a = Math.abs(u);
  return +(circle(a, v, 5.6, -4.2, 6.5) || (v > -3 && v < 11.5 && a <= 12 * (1 - ((v + 3) / 14.5) ** 1.3)));
};
const stem = (u: number, v: number) => v > 2 && v <= 12 && Math.abs(u) <= 1.3 + Math.max(0, (v - 5) / 7) ** 2 * 4.6;
const SUIT: Shape[] = [
  heart,
  (u, v) => +((Math.abs(u) / 10.5) ** 0.9 + (Math.abs(v) / 13.5) ** 0.9 <= 1),
  (u, v) => +(!!heart(u / 0.92, (-v - 3) / 0.92) || stem(u, v)),
  (u, v) => +(circle(u, v, 0, -6.2, 5.8) || circle(Math.abs(u), v, 6.2, 2, 5.8) || circle(u, v, 0, 0, 3.4) || stem(u, v)),
];

/** Großes Farbsymbol. glint: siehe Solid */
export function drawSuitSolid(q: Ctx, s: number, cx: number, cy: number, k: number, shadow: string, glint?: number): void {
  // Schwarz etwas aufhellen, sonst sieht man die Kanten nicht
  solid(q, cx, cy, SUIT[s]!, { cols: [s < 2 ? C.red : '#3a3350'], shadow, sx: k, sy: k, glint });
}

/** Pfeil nach rechts */
const arrow: Shape = (u, v) => +((u >= -12 && u <= 1 && Math.abs(v) <= 4) || (u > 0 && u <= 12.5 && Math.abs(v) <= (12.5 - u) * 0.95));

/** Bogen im Uhrzeigersinn mit Pfeilspitze am Ende. Winkel in Grad, 0 = rechts, 90 = unten */
function bow(u: number, v: number, r: number, thick: number, from: number, to: number, tip: number): boolean {
  const d = Math.hypot(u, v), a = ((((Math.atan2(v, u) * 180) / Math.PI - from) % 360) + 360) % 360;
  if (Math.abs(d - r) <= thick && a <= to - from) return true;
  const e = (to * Math.PI) / 180, x = u - Math.cos(e) * r, y = v - Math.sin(e) * r, along = -x * Math.sin(e) + y * Math.cos(e), across = x * Math.cos(e) + y * Math.sin(e);
  return along >= -0.5 && along <= tip && Math.abs(across) <= (tip - along) * 0.95;
}

/** Tropfenform einer Flamme, h läuft von 0 (unten) bis 1 (Spitze) */
function tongue(u: number, v: number, x: number, w: number, bottom: number, top: number, bend: number): boolean {
  const h = (bottom - v) / (bottom - top);
  if (h < 0 || h > 1) return false;
  const half = h < 0.3 ? w * Math.sqrt(1 - ((h - 0.3) / 0.34) ** 2) : w * (1 - (h - 0.3) / 0.7) ** 0.85;
  return Math.abs(u - x - bend * h * h) <= half;
}

/** Dauer einer Animation in Sekunden, danach beginnt sie nahtlos von vorn */
export const LOOP = 2.4;
const TAU = Math.PI * 2;

/** Symbol einer Sonderkarte zum Zeitpunkt t (0 bis LOOP) */
export function drawSpecial(q: Ctx, r: number, cx: number, cy: number, shadow: string, t: number): void {
  const w = (t / LOOP) * TAU, sway = Math.sin(w);
  switch (r) {
    case 2: // Neustart: dreht sich einmal herum
      solid(q, cx, cy, (u, v) => +bow(u, v, 9, 2.7, -10, 270, 8.5), { cols: [C.cream], shadow, roll: ease(t, 0.7, 1.9) * TAU, side: 0.5 });
      return;
    case 3: { // Weiter: holt aus und schießt nach rechts
      const pull = ease(t, 0.5, 1) * (1 - ease(t, 1, 1.2)), push = ease(t, 1, 1.25) * (1 - ease(t, 1.4, 2.1));
      solid(q, cx, cy, arrow, { cols: [C.amber], shadow, dx: Math.round(push * 3 - pull * 2), sx: 0.96 - pull * 0.14 + push * 0.04, sy: 1 + pull * 0.1 - push * 0.08, side: 0.3 - pull * 0.6 });
      return;
    }
    case 7: { // Runter: hüpft hoch und stampft auf
      const up = ease(t, 0.5, 1) * (1 - ease(t, 1.05, 1.25)), squash = ease(t, 1.15, 1.28) * (1 - ease(t, 1.3, 1.75));
      solid(q, cx, cy, (u, v) => arrow(v, u), { cols: [C.cream], shadow, dy: Math.round(squash * 2 - up * 4), sx: 1 + squash * 0.12 - up * 0.05, sy: 1 - squash * 0.12 + up * 0.04, side: sway * 0.7 });
      return;
    }
    case 8: { // Überspringen: Der Pfeil springt über die Figur, die sich duckt
      const jump = ease(t, 0.6, 1.3) * (1 - ease(t, 1.7, 2.2)), duck = ease(t, 0.6, 0.9) * (1 - ease(t, 1.3, 1.7));
      solid(q, cx, cy + 5, (u, v) => +(circle(u, v, 0, -1.5, 4) || (v > 0 && v <= 8 && Math.abs(u) <= 1.8 + v * 0.38) || (v > 7 && v <= 11 && Math.abs(u) <= 6.6)), { cols: [C.cream], shadow, depth: 2, sy: 1 - duck * 0.2, dy: Math.round(duck * 2) });
      solid(q, cx, cy + 3, (u, v) => +bow(u, v, 11.5, 2, 180, 215 + 105 * (1 - ease(t, 0.3, 0.55) + ease(t, 0.6, 1.3)), 7), { cols: ['#6a3fa0'], shadow, depth: 2, side: 0.4, dy: -Math.round(jump) });
      return;
    }
    case 10: { // Flamme: züngelt
      const a = Math.sin(w * 2) * 3.4, b = Math.sin(w * 3 + 1) * 2.4, c = Math.sin(w * 2 + 2.4) * 2.6;
      const at = (u: number, v: number, k: number) => tongue(u, v, 0, 9.5 * k, 13, 13 - 28 * k, a) || tongue(u, v, -6 * k, 5.5 * k, 13, 13 - (17 + b) * k, -2 + b) || tongue(u, v, 6.4 * k, 5.2 * k, 13, 13 - (19 + c) * k, 2 + c);
      solid(q, cx, cy, (u, v) => (at(u, v, 0.38) ? 3 : at(u, v, 0.68) ? 2 : +at(u, v, 1)), { cols: [C.red, '#f08a2c', '#ffe08a'], shadow, depth: 2 });
      return;
    }
    default: { // Joker: wackelt, zwinkert und schaut sich um
      const squash = Math.sin(w * 2) * 0.05, blink = t > 1.9 && t < 2.1, look = t > 0.5 && t < 1.1 ? -1 : t > 1.2 && t < 1.8 ? 1 : 0;
      solid(q, cx, cy, (u0, v) => {
        const u = u0 - sway * 1.6 * Math.max(0, (8 - v) / 20) ** 1.5 * 2, e = Math.abs(u) - 5;
        if (v >= -3.5 && v <= 3 && circle(e, v, 0, -0.2, 3.3, 3.4)) return blink ? (v > -0.5 && v < 1 ? 5 : 2) : circle(u, v, (u < 0 ? -5 : 5) + look, 0.4, 1.6, 1.9) ? 5 : 4;
        if (v > 4.4 && v <= 9.6 && Math.abs(u) <= 7.6 - Math.max(0, v - 6) * 1.1) return v < 6.4 && Math.abs(u) < 6.4 ? 4 : 5;
        if (circle(u, v, 0, 8, 14, 5.6)) return 1;
        if (circle(u, v, 0, 1, 10.8, 5.4)) return 2;
        if (circle(u, v, 0.3, -5.6, 7, 4.4)) return 3;
        return tongue(u, v, 1, 4, -7, -15.5, -3) ? 1 : 0;
      }, { cols: ['#c56a30', '#d27a3a', '#dd8b48', '#fff6d8', C.ink], painted: 4, shadow, sx: 1 + squash, sy: 1 - squash, dy: Math.round(squash * 14) });
    }
  }
}
