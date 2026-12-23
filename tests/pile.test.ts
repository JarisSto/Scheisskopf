import { expect, test } from 'bun:test';
import { restPile } from '../src/client/table/pile.ts';

const ids = (n: number) => Array.from({ length: n }, (_, i) => ({ id: i * 7 + 3, r: i % 5 === 4 ? 3 : 9 }));

test('Die erste Karte liegt flach auf dem Tisch, die zweite auf ihr', () => {
  const [a, b] = restPile(ids(2), 3);
  expect(a!.z).toBeCloseTo(0); expect(a!.sx).toBeCloseTo(0); expect(a!.sy).toBeCloseTo(0);
  expect(b!.z).toBeGreaterThan(2); expect(b!.z).toBeLessThanOrEqual(3.001);
});

test('Keine Karte steckt in einer anderen, und jede liegt auf', () => {
  const T = 1, poses = restPile(ids(60), T);
  poses.forEach((p, i) => {
    let least = Infinity;
    for (let u = -24; u <= 24; u += 8) for (let v = -32; v <= 32; v += 8) {
      const dx = u * Math.cos(p.rz) - v * Math.sin(p.rz), dy = u * Math.sin(p.rz) + v * Math.cos(p.rz);
      const bottom = p.z + p.sx * dx + p.sy * dy;
      let top = 0;
      for (const q of poses.slice(0, i)) {
        const ex = p.x + dx - q.x, ey = p.y + dy - q.y, c = Math.cos(q.rz), s = Math.sin(q.rz);
        if (Math.abs(ex * c + ey * s) <= 24 && Math.abs(ey * c - ex * s) <= 32) top = Math.max(top, q.z + q.sx * ex + q.sy * ey + T);
      }
      least = Math.min(least, bottom - top);
    }
    expect(least).toBeGreaterThan(-0.001);
    expect(least).toBeLessThan(0.5);
  });
  expect(poses.at(-1)!.z).toBeLessThan(66); // Schräg aufliegende Karten hebeln sich etwas hoch
});

test('Zwei Decks auf dem Stapel sind schnell gerechnet', () => {
  const start = performance.now();
  restPile(ids(108), 0.2);
  expect(performance.now() - start).toBeLessThan(150);
});

test('Unter bis zu drei Dreiern bleiben Wert und Farbe der zählenden Karte sichtbar', () => {
  const T = 3, SLANT = 2 / 3;
  for (let id = 0; id < 108; id++) for (let n = 1; n <= 3; n++) {
    const poses = restPile([{ id: id + 200, r: 5 }, { id, r: 13 }, ...Array.from({ length: n }, (_, i) => ({ id: id + i + 1, r: 3 }))], T), a = poses[1]!;
    // Wert (oben) und Farbe (darunter) in der linken Ecke des Kartenbilds
    for (let px = 4; px <= 14; px += 2) for (let py = 5; py <= (px <= 11 ? 29 : 19); py += 2) {
      const u = px - 24, v = 32 - py, dx = u * Math.cos(a.rz) - v * Math.sin(a.rz), dy = u * Math.sin(a.rz) + v * Math.cos(a.rz);
      const x = a.x + dx, y = a.y + dy + (a.z + a.sx * dx + a.sy * dy) * SLANT;
      for (const q of poses.slice(2)) {
        const ex = x - q.x, ey = y - q.y - q.z * SLANT, c = Math.cos(q.rz), s = Math.sin(q.rz);
        expect(Math.abs(ex * c + ey * s) < 24 && Math.abs(ey * c - ex * s) < 32).toBe(false);
      }
    }
  }
});
