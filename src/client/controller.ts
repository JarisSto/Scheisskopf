/** Verbindet Eingaben, Tisch und Darstellung. */
import type { Action, ServerMessage } from '../shared/protocol.ts';
import { canCombine, canLay, canSwap, mustTake, source } from '../shared/rules.ts';
import { app, type Overlay, table } from './app.ts';
import { play, setAmbience, updateSound } from './audio.ts';
import type { Connection } from './net/connection.ts';
import { connectLocal } from './net/local.ts';
import { leaveRoom, listen, online, request, resumeRoom } from './net/online.ts';
import { CardView } from './render/cardView.ts';
import { saveSetting, type Setting } from './settings.ts';
import { playEvent, resetEffects } from './table/effects.ts';
import { layout, updateLayout } from './table/layout.ts';

/** Partie auf dem Server. Raum und Verbindung verwaltet net/online.ts. */
const onlineTable: Connection = { send: action => request({ type: 'action', action }), onMessage: () => {}, close: () => {} };

export function initOnline(): void {
  let guests = 0;
  listen({
    message(msg) {
      if (msg.type === 'update' && app.conn !== onlineTable) { closeTable(); app.conn = onlineTable; app.screen = 'online'; }
      receive(msg);
    },
    room() {
      const before = guests;
      guests = online.room?.seats.filter(s => !s.bot).length ?? 0;
      if (before && guests > before && online.room?.status === 'lobby') play('spieler-beitritt');
      if (app.conn === onlineTable && online.room?.status !== 'game') closeTable();
    },
  });
  void resumeRoom();
}

export function startLocalGame(): void {
  closeTable();
  app.conn = connectLocal(app.opponents, app.games++ === 0);
  app.conn.onMessage(receive);
}

/** Partie verlassen. Online übernimmt dann ein Bot den Platz. */
export function leave(): void {
  if (app.conn === onlineTable) leaveRoom(); else closeTable();
}

function closeTable(): void {
  app.conn?.close();
  app.conn = null; app.view = null; app.sel = [];
  clearCards();
  resetEffects();
  setAmbience(false);
}

/** Regeln oder Einstellungen öffnen, null schließt. Gegen Bots pausiert die Partie solange. */
export function openOverlay(overlay: Overlay | null): void {
  app.overlay = overlay;
  app.conn?.pause?.(!!overlay);
}

export function changeSetting(key: Setting, on: boolean): void {
  saveSetting(key, on);
  updateSound();
}

export const send = (a: Action) => app.conn?.send(a);

/** Die verdeckten Karten sind in dieser Partie schon angekündigt */
let finale = false;

function receive(msg: ServerMessage): void {
  if (msg.type === 'error') { play('ungueltig'); return; }
  const old = table(), wasMyTurn = old?.myTurn ?? false, { event } = msg;
  app.view = msg.view;
  setAmbience(true);
  if (!msg.view.game) clearCards();
  else if (msg.event?.type === 'deal') { resetEffects(); dealCards(); }
  else if (msg.resync || !app.cards.size) placeCards();
  learnCards();
  const t = table();
  if (t) app.sel = app.sel.filter(id => [...t.player.hand, ...t.player.open].some(c => c?.id === id));
  if (msg.event) playEvent(msg.event, msg.view);
  if (!t) return;
  if (event?.type === 'play' && event.seat === t.me && old && t.g.draw.length < old.g.draw.length) play('nachziehen', 0.35);
  // Nur noch verdeckte Karten: einmal pro Partie ankündigen
  if (event?.type === 'deal') finale = false;
  if (!finale && !t.player.done && source(t.g, t.me) === 'hidden') { finale = true; if (event?.type === 'play') play('letzte-karten', 0.5); }
  if (t.myTurn && !wasMyTurn) play('du-bist-dran', event?.type === 'play' ? 0.4 : 0);
}

function clearCards(): void {
  for (const v of app.cards.values()) v.dispose();
  app.cards.clear();
}

/** Alle Karten auf den Nachziehstapel legen und reihum losschicken */
function dealCards(): void {
  clearCards();
  const { g } = table()!, n = g.players.length;
  updateLayout(n);
  const add = (id: number, delay: number) => {
    const v = new CardView(layout.draw.x, layout.draw.y);
    v.delay = delay; app.cards.set(id, v);
  };
  let i = 0;
  for (const zone of ['hidden', 'open', 'hand'] as const) for (let k = 0; k < g.players[0]![zone].length; k++) for (const p of g.players) add(p[zone][k]!.id, app.now + 0.2 + i++ * Math.min(0.05, 1.6 / (n * 11)));
  for (const c of g.draw) add(c.id, 0);
}

/** Alle Karten einer laufenden Partie ohne Austeilen hinlegen */
function placeCards(): void {
  clearCards();
  const { g } = table()!;
  updateLayout(g.players.length);
  for (const c of [...g.draw, ...g.pile, ...g.players.flatMap(p => [...p.hand, ...p.open, ...p.hidden])]) if (c) app.cards.set(c.id, new CardView(layout.draw.x, layout.draw.y));
}

function learnCards(): void {
  const t = table();
  if (!t) return;
  const { g, view, player } = t;
  for (const c of [...player.hand, ...g.players.flatMap(p => p.open), ...g.pile, ...g.out, ...(view.reveal?.cards ?? [])]) if (c) app.cards.get(c.id)?.learn(c);
}

// ---- Züge ----

export function canLaySelection(): boolean {
  const t = table();
  return !!t && !t.view.reveal && canLay(t.g, t.me, app.sel, t.view.startRanks);
}

export function laySelection(): void {
  if (!canLaySelection()) { if (app.sel.length) play('ungueltig'); return; }
  const cards = app.sel;
  app.sel = [];
  send({ type: 'play', cards });
}

export type Zone = 'hand' | 'open' | 'hidden';

/** Klick auf eine eigene Karte: auswählen, tauschen oder aufdecken */
export function clickCard(id: number, zone: Zone, slot: number): void {
  const t = table();
  if (!t) return;
  const { g, me, player, myTurn } = t, src = source(g, me);

  if (zone === 'hidden') {
    if (myTurn && src === 'hidden' && !mustTake(g, me)) send({ type: 'flip', slot }); else play('ungueltig');
    return;
  }
  const only = app.sel.length === 1 ? player.hand.find(c => c.id === app.sel[0]) : undefined;
  if (zone === 'open' && only && canSwap(g, me)) { app.sel = []; send({ type: 'swap', card: only.id, slot }); return; }

  const own = [...player.hand, ...player.open], rankOf = (x: number) => own.find(c => c?.id === x)?.r;
  const combine = zone === 'open' && src === 'hand';
  if (combine && !(canCombine(g, me) && rankOf(id) === player.hand[0]!.r)) { play('ungueltig'); return; }

  if (app.sel.includes(id)) app.sel = app.sel.filter(x => x !== id);
  else {
    const same = app.sel.filter(x => rankOf(x) === rankOf(id));
    // Beim Kombinieren müssen alle Handkarten mit
    app.sel = [...new Set([...(combine ? player.hand.map(c => c.id) : []), ...same, id])];
  }
  play('karte-waehlen');
}
