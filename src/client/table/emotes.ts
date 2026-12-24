/** Emotes: Die Figur eines Spielers wächst aus ihrem Platz, macht etwas und spricht dazu. Nur Bild und Ton, das Spiel läuft weiter. */
import type { Emote, EmoteMessage, TableEvent, TableView } from '../../shared/protocol.ts';
import { app, calm } from '../app.ts';
import { play, speak } from '../audio.ts';
import { text, textW } from '../render/font.ts';
import { drawFigure, FIGURE } from '../render/figure.ts';
import { C } from '../render/palette.ts';
import { CLINK, FINGER, HITS, SLAPS } from '../render/poses.ts';
import { size, ui } from '../render/stage.ts';
import { box } from '../render/widgets.ts';
import { settings } from '../settings.ts';
import { rattle } from './effects.ts';
import { layout, relativeSeat } from './layout.ts';
import { reactionsTo } from './reactions.ts';
import { assignVoices, type Voice } from './voices.ts';
import { freeSlot, guestAvatar } from './guests.ts';

interface Cue { at: number; fn: () => void }
/** Den Spruch (spruch-<emote>-<Stimme>) gibt es zu jedem Emote, cues sind die Geräusche dazu, still ist der Zeitpunkt des Standbilds ohne Bewegung. line ohne Apostroph, die Pixelschrift hat keinen. */
export const EMOTES: Record<Emote, { label: string; line: string; length: number; still?: number; cues: Cue[] }> = {
  prost: { label: 'Prost!', line: 'Prost!', length: 2.7, cues: [{ at: CLINK, fn: () => play('emote-prost') }] },
  wuetend: { label: 'Wütend', line: 'Das gibts doch nicht!', length: 2.4, cues: HITS.map(at => ({ at, fn: () => { play('emote-wuetend'); rattle(3); } })) },
  idiot: { label: 'Idiot!', line: 'Du Idiot!', length: 2.9, still: 1.4, cues: [{ at: FINGER, fn: () => play('emote-idiot') }] },
  auslachen: { label: 'Auslachen', line: 'Hahaha!', length: 4.2, still: 1, cues: SLAPS.map(at => ({ at, fn: () => { play('emote-auslachen'); rattle(2); } })) },
};
/** Sekunden zwischen zwei eigenen Emotes. Der Server verlangt etwas weniger (emotePause in hub.go). */
const PAUSE = 4;
/** Der Spruch beginnt, sobald die Figur groß ist */
const SPEAK = 0.25;

/** Abstand der Zuschauer am linken Rand, so breit wie der längste Spruch */
const GUEST_STEP = 124;

/** Laufende und gleich beginnende Emotes nach Platz, Zuschauer (guest = Name) haben -1, -2 ... cue: nächster Ton, spoken: Spruch ist gestartet */
const active = new Map<number, { emote: Emote; start: number; cue: number; spoken: boolean; guest?: string }>();
let ready = 0;

const frame = document.createElement('canvas');
frame.width = FIGURE.w; frame.height = FIGURE.h;
const pen = frame.getContext('2d')!;

export function resetEmotes(): void { active.clear(); ready = 0; }
export const isEmoting = (seat: number) => { const a = active.get(seat); return !!a && a.start <= app.now; };

export const emotesOn = () => settings.emotes && !!app.conn;
/** Ein langes Emote muss erst zu Ende sein, sonst ginge das nächste verloren */
export const emoteReady = () => app.now >= ready && !(app.view && app.view.me >= 0 && active.has(app.view.me));

function begin(seat: number, emote: Emote, delay: number): void {
  if (!active.has(seat)) active.set(seat, { emote, start: app.now + delay, cue: 0, spoken: false });
}

/** Stimme wie bei den Ansagen. Wer noch keine Figur hat, steht als Günter da und spricht auch so. */
const voiceOf = (seat: number, view: TableView, guest?: string): Voice => guest !== undefined ? assignVoices([{ avatar: guestAvatar(guest) }])[0]! : (view.seats[seat]!.avatar < 0 ? 1 : assignVoices(view.seats)[seat]!);

/** Emote von jemandem am Online-Tisch, auch das eigene. Zuschauer stehen links nebeneinander. */
export function showEmote({ seat, name, emote }: EmoteMessage): void {
  if (!emotesOn() || app.view?.status !== 'game') return;
  if (seat >= 0) { begin(seat, emote, 0); return; }
  const slots = Math.max(1, Math.min(3, Math.floor((size.W - 140) / GUEST_STEP)));
  active.set(freeSlot(active, slots), { emote, start: app.now, cue: 0, spoken: false, guest: name });
}

/** Eigenes Emote. Online verteilt es der Server. Gegen Bots: Auf ein Prost stoßen ein oder zwei Bots mit an, nacheinander, damit man jeden versteht. */
export function emoteSelf(emote: Emote): void {
  const { view } = app;
  if (!view || !emotesOn() || !emoteReady()) return;
  ready = app.now + PAUSE;
  if (app.conn?.emote) { app.conn.emote(emote); return; }
  begin(view.me, emote, 0);
  if (emote !== 'prost') return;
  const bots = view.seats.flatMap((s, seat) => (seat !== view.me && s.bot && !active.has(seat) ? [{ seat, order: Math.random() }] : [])).sort((a, b) => a.order - b.order);
  bots.slice(0, Math.random() < 0.5 ? 1 : 2).forEach(({ seat }, i) => begin(seat, 'prost', 1.7 + i * 1.3));
}

/** Bots reagieren ab und zu auf das, was ihnen passiert. Nur lokal, online sähe sonst jeder etwas anderes. */
export function react(e: TableEvent, view: TableView): void {
  if (e.type === 'deal') resetEmotes();
  if (!emotesOn() || !app.conn?.pause) return;
  for (const { seat, emote } of reactionsTo(e, view.seats)) {
    // Schadenfreude kommt seltener und erst, wenn sich der andere ausgeärgert hat
    const mocking = emote === 'auslachen';
    if (Math.random() < (mocking ? 0.2 : 0.35)) begin(seat, emote, mocking ? 2.6 : 0.6);
  }
}

/** Platz der großen Figur: Gegner wachsen aus ihrem Namensschild, man selbst steht rechts über den Knöpfen, Zuschauer schauen von links herein */
function place(seat: number, view: TableView) {
  const { pile } = layout, gap = 36;
  const bottom = size.tall ? layout.buttonY - size.tap - 8 : layout.msgY - 4;
  if (seat < 0) {
    const { w, h } = FIGURE, x = (GUEST_STEP - w) / 2 + (-1 - seat) * GUEST_STEP, y = Math.max(16, bottom - h);
    return { x, y, w, h, fromX: -w / 2, fromY: y + h / 2, above: true };
  }
  if (seat === view.me) {
    const k = size.W - pile.x - gap >= FIGURE.w * 2 + 4 ? 2 : 1, w = FIGURE.w * k, h = FIGURE.h * k;
    const x = size.W - w - 4, y = Math.max(16, bottom - h);
    return { x, y, w, h, fromX: x + w / 2, fromY: y + h, above: true };
  }
  const o = layout.opp[relativeSeat(seat, view.me, view.seats.length)]!, w = FIGURE.w * 2, h = FIGURE.h * 2;
  // Nicht bis auf den Stapel, darunter braucht noch die Sprechblase Platz
  return { x: Math.max(2, Math.min(size.W - w - 2, o.x - 26 - w / 2)), y: Math.max(1, Math.min(o.y - 5, pile.y - gap - h - 12)), w, h, fromX: o.x - 26, fromY: o.y + 12, above: false };
}

export function drawEmotes(view: TableView): void {
  for (const [seat, a] of active) {
    const { emote, start, guest } = a, { length, still = 0.6, cues, line } = EMOTES[emote], t = app.now - start;
    if (t < 0) continue;
    if (t > length) { active.delete(seat); continue; }
    if (!a.spoken && t >= SPEAK) { a.spoken = true; speak(`spruch-${emote}-${voiceOf(seat, view, guest)}`); }
    while (a.cue < cues.length && t >= cues[a.cue]!.at) cues[a.cue++]!.fn();

    const p = place(seat, view), grow = Math.min(1, t / 0.2), shrink = Math.min(1, (length - t) / 0.16);
    // Beim Wachsen kurz über das Ziel hinaus
    const s = calm ? 1 : Math.min(shrink, grow < 1 ? grow * (1.35 - 0.25 * grow) : 1 + Math.max(0, 0.1 - (t - 0.2)));
    const w = Math.round(p.w * s), h = Math.round(p.h * s), mid = Math.min(1, s);
    const cx = p.fromX + (p.x + p.w / 2 - p.fromX) * mid, cy = p.fromY + (p.y + p.h / 2 - p.fromY) * mid;
    drawFigure(pen, guest === undefined ? view.seats[seat]!.avatar : guestAvatar(guest), emote, calm ? still : t); // ohne Bewegung: ein Standbild mitten im Emote
    ui.imageSmoothingEnabled = false;
    ui.drawImage(frame, Math.round(cx - w / 2), Math.round(cy - h / 2), w, h);

    if (guest !== undefined && s >= 1) {
      const nw = textW(guest) + 8, nx = Math.round(p.x + (p.w - nw) / 2);
      box(nx, p.y + p.h - 10, nw, 12, C.plum);
      text(ui, guest, nx + 4, p.y + p.h - 7, { col: C.amber });
    }
    if (!settings.shouts || t < 0.25 || length - t < 0.2) continue;
    const bw = textW(line) + 12, bx = Math.round(Math.max(2, Math.min(size.W - bw - 2, p.x + (p.w - bw) / 2))), by = p.above ? p.y - 13 : p.y + p.h - 1;
    box(bx, by, bw, 15, C.cream);
    text(ui, line, bx + 6, by + 4, { col: C.ink });
  }
}
