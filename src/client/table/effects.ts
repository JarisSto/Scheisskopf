/** Reaktionen auf Ereignisse vom Tisch: Ton, Partikel, Einblendungen, Sprüche. */
import { type Card, JOKER } from '../../shared/cards.ts';
import type { ArschlochEvent, DurakEvent, TableEvent, TableView } from '../../shared/protocol.ts';
import { app, calm, nameOf, resultOf } from '../app.ts';
import { announce, play, type Special } from '../audio.ts';
import { art, type ArtName } from '../render/art.ts';
import { wave as startWave } from '../render/backdrop.ts';
import { text, textW } from '../render/font.ts';
import { C, shade } from '../render/palette.ts';
import { size, ui } from '../render/stage.ts';
import { settings } from '../settings.ts';
import { layout } from './layout.ts';
import { assignVoices } from './voices.ts';

interface Particle {
  x: number; y: number; vx: number; vy: number; life: number; col: string; s: number;
  /** Fallbeschleunigung, negativ = steigt auf */
  g: number;
  /** Farbverlauf über die Lebenszeit (Funken) */
  ramp?: string[]; max: number;
  art?: ArtName;
  /** Schaukelt beim Fallen */
  flutter?: number;
}
const FIRE = ['#fff6d8', C.cream, C.amber, C.copper, C.wine];

let particles: Particle[] = [];
let banner: { s: string; col: string; t: number; big: boolean } | null = null;
let flash: { col: string; a: number } | null = null;
const bubbles = new Map<number, { s: string; until: number }>();
const moods = new Map<number, { m: number; until: number }>();
const skips = new Map<number, number>();
let shake = 0;
/** Die Karten liegen schon sichtbar auf dem Stapel, ihr Aufschlag war also schon zu hören */
let revealed = false;

const SPECIAL_SOUND: Record<number, Special> = { 2: 'zwei-zuruecksetzen', 3: 'drei-weiterleiten', 7: 'sieben-runter', 8: 'acht-aussetzen', 10: 'zehn-verbrennen', [JOKER]: 'joker' };

export const shakeAmount = () => shake;
export const moodOf = (seat: number) => { const m = moods.get(seat); return m && m.until > app.now ? m.m : 0; };
export const bubbleOf = (seat: number) => { const b = bubbles.get(seat); return b && b.until > app.now ? b.s : null; };
export const isSkipped = (seat: number) => (skips.get(seat) ?? 0) > app.now;

export function resetEffects(): void { particles = []; banner = null; flash = null; bubbles.clear(); moods.clear(); skips.clear(); shake = 0; revealed = false; }

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)]!;
export const shout = (s: string, col: string, big = false) => { if (settings.shouts) banner = { s, col, t: app.now, big }; };
const add = (p: Omit<Particle, 'max' | 'g'> & { g?: number }) => { if (settings.effects) particles.push({ g: 260, ...p, max: p.life }); };
const blink = (col: string, a: number) => { if (!calm && settings.effects) flash = { col, a }; };
export const wave = (col: string, reach: number) => { if (settings.effects) startWave(col, reach); };
export const rattle = (strength: number) => { if (!calm && settings.effects) shake = strength; };

function burst(x: number, y: number, n: number, cols: string[], v = 130): void {
  for (let i = 0; i < n; i++) {
    const a = rnd(0, Math.PI * 2), q = rnd(0.2, 1) * v;
    add({ x, y, vx: Math.cos(a) * q, vy: Math.sin(a) * q - 30, life: rnd(0.4, 1.1), col: pick(cols), s: pick([1, 2, 2, 3]) });
  }
}

/** Aufsteigende Glut über den brennenden Karten */
function embers(x: number, y: number, n: number): void {
  for (let i = 0; i < n; i++) add({ x: x + rnd(-60, 24), y: y + rnd(-10, 32), vx: rnd(-14, 14), vy: rnd(-70, -15), g: -50, life: rnd(0.4, 1.3), col: C.amber, s: pick([1, 2, 2, 3]), ramp: FIRE });
}

/** Kleine Symbole, die aus dem Stapel springen */
export function icons(name: ArtName, x: number, y: number, col: string, n: number, dir: [number, number], g = 60): void {
  if (calm) return;
  for (let i = 0; i < n; i++) add({ x: x + rnd(-26, 26), y: y + rnd(-22, 22), vx: dir[0] + rnd(-25, 25), vy: dir[1] + rnd(-25, 25), g, life: rnd(0.6, 1), col, s: 1, art: name });
}

/** Regen vom oberen Rand: Konfetti oder Häufchen */
function rain(n: number, cols: string[], name?: ArtName): void {
  if (calm) return;
  for (let i = 0; i < n; i++) add({ x: rnd(0, size.W), y: rnd(-size.H * 0.9, -10), vx: rnd(-10, 10), vy: rnd(50, 110), g: name ? 90 : 14, life: rnd(3.5, 6), col: pick(cols), s: pick([2, 3, 3]), art: name, flutter: name ? undefined : rnd(2, 6) });
}

export const dust = (x: number, y: number) => { for (const d of [-1, 1]) for (let i = 0; i < 4; i++) add({ x: x + d * 24, y: y + rnd(-10, 30), vx: d * rnd(15, 55), vy: rnd(-14, 4), g: 0, life: rnd(0.2, 0.45), col: C.sand, s: pick([1, 2]) }); };

export const layCards = (count: number) => play(count > 1 ? 'karten-legen-mehrere' : 'karte-legen');

export const feel = (seat: number, m: number) => { moods.set(seat, { m, until: app.now + 2.5 }); };
export const say = (view: TableView, seat: number, lines: string[], chance = 1) => { if (settings.shouts && view.seats[seat]!.bot && Math.random() < chance) bubbles.set(seat, { s: pick(lines), until: app.now + 1.9 }); };

/** Jemand nimmt auf: Die Karten fliegen nacheinander in seine Hand */
export function pickedUp(view: TableView, seat: number, hand: readonly Card[]): void {
  play('aufnehmen'); feel(seat, -1);
  shout(seat === view.me ? 'Du nimmst auf' : `${nameOf(view, seat)} nimmt auf`, C.teal);
  hand.forEach((c, i) => { const v = app.cards.get(c.id); if (v) v.delay = Math.max(v.delay, app.now + (i % 12) * 0.025); });
}

/** Jemand ist seine letzte Karte los. Ist die Partie damit vorbei, kommt gleich der Schlusston. */
export function celebrate(view: TableView, seat: number, first: boolean, over: boolean): void {
  const me = seat === view.me;
  if (!over) play(me ? 'du-bist-fertig' : 'gegner-fertig', 0.4);
  feel(seat, 1);
  if (me) { shout('Du bist fertig!', C.leaf, true); burst(size.W / 2, size.H - 60, 80, [C.leaf, C.amber, C.cream], 200); rain(60, [C.leaf, C.amber, C.cream]); }
  else { shout(`${nameOf(view, seat)} ist fertig`, C.leaf); say(view, seat, [first ? 'Gewonnen!' : 'Puh, raus!']); }
}

export function playEvent(e: Exclude<TableEvent, DurakEvent | ArschlochEvent>, view: TableView): void {
  const { x, y } = layout.pile;

  switch (e.type) {
    case 'vote': play('abstimmung'); return;
    case 'deal': play('austeilen', 0.2); return;
    case 'reveal': {
      const { seat, cards } = view.reveal!;
      revealed = true;
      if (view.game!.players[seat]!.hidden.some(c => c?.id === cards[0]!.id)) play('aufdecken'); else layCards(cards.length);
      return;
    }
    case 'swap': if (e.seat === view.me) play('tauschen'); return;
    case 'end': {
      const { loser, ranking } = resultOf(view), arschloch = view.mode === 'arschloch';
      banner = null;
      if (loser >= 0 && loser === view.me) { play(arschloch ? 'arschloch' : 'scheisskopf'); rain(45, [C.copper], 'head'); }
      else { play(ranking[0] === view.me && loser >= 0 ? (arschloch ? 'praesident' : 'gewonnen') : 'davongekommen'); rain(130, [C.amber, C.red, C.teal, C.leaf, C.cream, C.blue]); }
      return;
    }
    case 'take': {
      revealed = false; pickedUp(view, e.seat, view.game!.players[e.seat]!.hand); say(view, e.seat, ['Mist!', 'Och nö!', 'Na toll.', 'Sauerei!'], 0.8);
      return;
    }
    case 'play': {
      if (!revealed) layCards(e.count);
      revealed = false;
      if (e.late) shout(e.seat === view.me ? 'Du wirfst dazwischen!' : `${nameOf(view, e.seat)} wirft dazwischen!`, C.amber);
      const special = e.bomb ? 'bombe' : SPECIAL_SOUND[e.r];
      // Eine 8 ohne Aussetzer (letzte Karte der Partie) wird nicht angesagt
      if (special && (special !== 'acht-aussetzen' || e.skipped.length)) announce(special, assignVoices(view.seats)[e.seat]!);
      if (e.bomb) {
        shout('Bombe!', C.red, true); burst(x, y, 110, [C.red, C.amber, C.cream, C.copper], 260); embers(x, y, 50);
        for (const c of view.game!.out) { const v = app.cards.get(c.id); if (v && !v.burning) v.blast = true; }
        wave(C.amber, size.W * 0.7); blink(C.cream, 0.7);
        rattle(9); feel(e.seat, 1); say(view, e.seat, ['Bumm!', 'Peng!']);
      } else if (e.burn) {
        shout('Stapel weg!', C.amber, true); embers(x, y, 90); wave(C.copper, 170); feel(e.seat, 1); say(view, e.seat, ['Weg damit!', 'Nochmal ich!'], 0.6);
      } else if (e.r === JOKER) {
        shout('Joker!', C.red, true); rattle(4); wave(C.red, 260); icons('head', x - 8, y - 8, C.copper, 9, [0, -90], 260); feel(e.seat, 1); say(view, e.seat, ['Nimm das!', 'Für dich!']);
      } else {
        dust(x, y);
        if (e.r === 2) icons('fresh', x, y, C.teal, 4, [0, -50], 0);
        else if (e.r === 3) icons('pass', x, y, C.leaf, 5, [110, 0], 0);
        else if (e.r === 7) icons('down', x, y, '#5b95dc', 5, [0, 60]);
        else if (e.r === 8) icons('skip', x, y, C.lilac, 3 * e.count, [0, -45], 0);
      }

      for (const s of e.skipped) { skips.set(s, app.now + 1.7); feel(s, -1); }
      if (e.skipped.length) shout(e.skipped.includes(view.me) ? 'Du setzt aus!' : 'Aussetzen!', C.lilac, e.skipped.includes(view.me));
      if (e.done) celebrate(view, e.seat, view.game!.ranking[0] === e.seat, view.game!.phase === 'over');
    }
  }
}

export function drawEffects(dt: number): void {
  shake = Math.max(0, shake - dt * 16);
  if (flash) {
    ui.globalAlpha = Math.max(0, flash.a); ui.fillStyle = flash.col; ui.fillRect(0, 0, size.W, size.H); ui.globalAlpha = 1;
    flash.a -= dt * 3.5; if (flash.a <= 0) flash = null;
  }
  particles = particles.filter(p => (p.life -= dt) > 0 && p.y < size.H + 20);
  for (const p of particles) {
    p.x += (p.vx + (p.flutter ? Math.sin(p.life * p.flutter) * 26 : 0)) * dt; p.y += p.vy * dt; p.vy += p.g * dt;
    const x = Math.round(p.x), y = Math.round(p.y), age = 1 - p.life / p.max;
    if (p.art) {
      ui.globalAlpha = Math.min(1, p.life * 4);
      art(ui, p.art, x + 1, y + 1, 1, C.ink, C.ink); art(ui, p.art, x, y, 1, p.col, p.art === 'head' ? C.amber : shade(p.col, 0.3));
      ui.globalAlpha = 1;
      continue;
    }
    ui.fillStyle = p.ramp ? p.ramp[Math.min(p.ramp.length - 1, Math.floor(age * p.ramp.length))]! : p.col;
    // Konfetti dreht sich: mal breit, mal schmal
    const w = p.flutter ? Math.max(1, Math.round(Math.abs(Math.cos(p.life * p.flutter * 1.7)) * p.s * 1.6)) : p.ramp && age > 0.6 ? Math.max(1, p.s - 1) : p.s;
    ui.fillRect(x, y, w, p.ramp ? w : p.s);
  }
  drawBanner();
}

/** Große Einblendung: Band fährt auf, Buchstaben springen nacheinander hinein */
function drawBanner(): void {
  if (!banner) return;
  const { s, col, big } = banner, age = app.now - banner.t, length = big ? 1.35 : 1.1;
  if (age > length) { banner = null; return; }
  const k = [big ? 4 : 2, 3, 2, 1].find(n => n <= (big ? 4 : 2) && textW(s, n) <= size.W - 16) ?? 1, h = 7 * k;
  const open = calm ? 1 : Math.min(1, age / 0.14), close = Math.min(1, (length - age) / 0.16), cy = layout.pile.y + (big ? 74 : 0); // Band unter dem Stapel, damit man die Karten sieht
  const top = Math.round(big ? cy - h / 2 : cy - 54 - h);
  if (big) {
    const half = Math.round((h / 2 + 9) * open * close);
    ui.fillStyle = 'rgba(16,10,24,.86)'; ui.fillRect(0, cy - half, size.W, half * 2);
    ui.fillStyle = col; ui.fillRect(0, cy - half - 2, size.W, 2); ui.fillRect(0, cy + half, size.W, 2);
  }
  ui.globalAlpha = close;
  let x = Math.round(size.W / 2 - textW(s, k) / 2);
  [...s].forEach((ch, i) => {
    const t = calm ? 1 : Math.max(0, Math.min(1, (age - 0.04 - i * 0.022) / 0.24));
    if (t > 0) text(ui, ch, x, top - Math.round((1 - t) ** 2 * 26 - Math.sin(t * Math.PI) * 4), { k, col: t < 0.6 ? C.cream : col, line: C.ink });
    x += textW(ch, k) + k;
  });
  ui.globalAlpha = 1;
}
