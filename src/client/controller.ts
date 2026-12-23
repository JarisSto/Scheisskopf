/** Verbindet Eingaben, Tisch und Darstellung. */
import { canAsk, canFollow, canGive, canPlayCards, fitsTrick, openSwap } from '../shared/arschloch/rules.ts';
import { beats, canAttack, canDefend, canTransfer, openPairs } from '../shared/durak/rules.ts';
import type { Action, ArschlochEvent, DurakEvent, EmoteMessage, ServerMessage, TableEvent } from '../shared/protocol.ts';
import { canCombine, canLay, canSwap, mustTake, source } from '../shared/rules.ts';
import { app, arschlochTable, durakTable, type Overlay, table } from './app.ts';
import { play, setAmbience, updateSound } from './audio.ts';
import type { Connection } from './net/connection.ts';
import { connectLocal } from './net/local.ts';
import { leaveRoom, listen, online, request, resumeRoom } from './net/online.ts';
import { CardView } from './render/cardView.ts';
import { saveSetting, type Setting } from './settings.ts';
import { announceTitle, playArschlochEvent } from './table/arschlochEffects.ts';
import { playEvent, resetEffects } from './table/effects.ts';
import { playDurakEvent } from './table/durakEffects.ts';
import { react, resetEmotes, showEmote } from './table/emotes.ts';
import { layout, updateLayout } from './table/layout.ts';

/** Partie auf dem Server. Raum und Verbindung verwaltet net/online.ts. */
const onlineTable: Connection = { send: action => request({ type: 'action', action }), emote: emote => request({ type: 'emote', emote }), onMessage: () => {}, close: () => {} };

export function initOnline(): void {
  let guests = 0;
  listen({
    message(msg) {
      if (msg.type === 'update' && app.conn !== onlineTable) { closeTable(); app.conn = onlineTable; if (app.screen === 'menu') app.screen = 'online'; }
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
  // Nochmal am selben Tisch: Bei Arschloch entscheidet die letzte Runde über den Tausch
  const prev = app.view?.status === 'end' ? app.view.arschloch?.ranking : undefined;
  closeTable();
  app.conn = connectLocal(app.mode, app.opponents, app.games++ === 0, prev);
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
  resetEffects(); resetEmotes();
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

function receive(msg: ServerMessage | EmoteMessage): void {
  if (msg.type === 'error') { play('ungueltig'); return; }
  if (msg.type === 'emote') { showEmote(msg); return; }
  if (msg.event) react(msg.event, msg.view);
  if (msg.view.mode === 'durak') { receiveDurak(msg); return; }
  if (msg.view.mode === 'arschloch') { receiveArschloch(msg); return; }
  const old = table(), wasMyTurn = old?.myTurn ?? false, { event } = msg;
  app.view = msg.view;
  setAmbience(true);
  if (!msg.view.game) clearCards();
  else if (msg.event?.type === 'deal') { resetEffects(); dealCards(); }
  else if (msg.resync || !app.cards.size) placeCards();
  learnCards();
  const t = table();
  if (t) app.sel = app.sel.filter(id => [...t.player.hand, ...t.player.open].some(c => c?.id === id));
  if (msg.event) playEvent(msg.event as Exclude<TableEvent, DurakEvent | ArschlochEvent>, msg.view);
  if (!t) return;
  if (event?.type === 'play' && event.seat === t.me && old && t.g.draw.length < old.g.draw.length) play('nachziehen', 0.35);
  // Nur noch verdeckte Karten: einmal pro Partie ankündigen
  if (event?.type === 'deal') finale = false;
  if (!finale && !t.player.done && source(t.g, t.me) === 'hidden') { finale = true; if (event?.type === 'play') play('letzte-karten', 0.5); }
  if (t.myTurn && !wasMyTurn) play('du-bist-dran', event?.type === 'play' ? 0.4 : 0);
}

function receiveDurak({ view, event, resync }: Extract<ServerMessage, { type: 'update' }>): void {
  const old = durakTable();
  app.view = view;
  setAmbience(true);
  const { g, player, me, myTurn } = durakTable()!;
  updateLayout(view);
  if (event?.type === 'deal') {
    resetEffects(); clearCards();
    let i = 0;
    for (let k = 0; k < g.players[0]!.hand.length; k++) for (const p of g.players) addCard(p.hand[k]!.id, app.now + 0.2 + i++ * 0.045);
    for (const c of g.draw) addCard(c.id, 0);
  } else if (resync || !app.cards.size) {
    clearCards();
    for (const c of [...g.draw, ...g.pairs.flatMap(p => [p.a, p.d]), ...g.players.flatMap(p => p.hand)]) if (c) addCard(c.id, 0);
  }
  for (const c of [...player.hand, ...g.draw, ...g.pairs.flatMap(p => [p.a, p.d])]) if (c) app.cards.get(c.id)?.learn(c, c.s === g.trump.s ? 'trump' : 'plain');
  app.sel = app.sel.filter(id => player.hand.some(c => c.id === id));
  if (event?.type === 'deal' || event?.type === 'end') playEvent(event, view);
  else if (event) playDurakEvent(event as DurakEvent, view);
  const bout = event?.type === 'beaten' || event?.type === 'pickUp';
  if (bout && old && g.draw.length < old.g.draw.length && !(event.type === 'pickUp' && event.seat === me)) play('nachziehen', 0.35);
  if (myTurn && !old?.myTurn && view.status === 'game') play('du-bist-dran', event?.type === 'deal' ? 1.6 : 0.4);
}

function receiveArschloch({ view, event, resync }: Extract<ServerMessage, { type: 'update' }>): void {
  const old = arschlochTable();
  app.view = view;
  setAmbience(true);
  const { g, player, myTurn } = arschlochTable()!;
  updateLayout(view);
  if (event?.type === 'deal') {
    app.ask = 0;
    resetEffects(); clearCards();
    let i = 0;
    for (let k = 0; k < Math.max(...g.players.map(p => p.hand.length)); k++) for (const p of g.players) if (p.hand[k]) addCard(p.hand[k].id, app.now + 0.2 + i++ * 0.035);
    announceTitle(view);
  } else if (resync || !app.cards.size) {
    clearCards();
    for (const c of [...g.trick, ...g.players.flatMap(p => p.hand)]) addCard(c.id, 0);
  }
  for (const c of [...player.hand, ...g.trick]) app.cards.get(c.id)?.learn(c, 'plain');
  app.sel = app.sel.filter(id => player.hand.some(c => c.id === id));
  // Vorab Gewähltes passt vielleicht nicht mehr zum Stich. Bliebe es liegen, fehlte der Knopf zum Passen.
  if (!fitsTrick(g, player.hand, app.sel)) app.sel = [];
  if (event?.type === 'deal' || event?.type === 'end') playEvent(event, view);
  else if (event) playArschlochEvent(event as ArschlochEvent, view);
  if (myTurn && !old?.myTurn && view.status === 'game') play('du-bist-dran', event?.type === 'deal' ? 1.6 : 0.4);
}

function addCard(id: number, delay: number): void {
  const v = new CardView(layout.draw.x, layout.draw.y);
  v.delay = delay;
  app.cards.set(id, v);
}

function clearCards(): void {
  for (const v of app.cards.values()) v.dispose();
  app.cards.clear();
}

/** Alle Karten auf den Nachziehstapel legen und reihum losschicken */
function dealCards(): void {
  clearCards();
  const { g, view } = table()!, n = g.players.length;
  updateLayout(view);
  let i = 0;
  for (const zone of ['hidden', 'open', 'hand'] as const) for (let k = 0; k < g.players[0]![zone].length; k++) for (const p of g.players) addCard(p[zone][k]!.id, app.now + 0.2 + i++ * Math.min(0.05, 1.6 / (n * 11)));
  for (const c of g.draw) addCard(c.id, 0);
}

/** Alle Karten einer laufenden Partie ohne Austeilen hinlegen */
function placeCards(): void {
  clearCards();
  const { g, view } = table()!;
  updateLayout(view);
  for (const c of [...g.draw, ...g.pile, ...g.players.flatMap(p => [...p.hand, ...p.open, ...p.hidden])]) if (c) addCard(c.id, 0);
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

/** Karten, die ich gerade zwischenwerfen darf, obwohl ein anderer dran ist */
export function lateCards(): number[] {
  const t = table();
  return t && !t.view.reveal && t.g.phase === 'play' && t.g.cur !== t.me && t.g.late?.seat === t.me ? t.g.late.cards : [];
}

/** Durak: Angriff, den die gewählte Karte schlagen würde. Bei mehreren der höchste, Trumpf zuerst. */
function defendSlot(): number {
  const t = durakTable(), card = t?.player.hand.find(c => c.id === app.sel[0]);
  if (!t || !card || app.sel.length !== 1) return -1;
  const { g } = t, worth = (c: typeof card) => c.r + (c.s === g.trump.s ? 20 : 0);
  const best = openPairs(g).filter(p => beats(g, card, p.a)).sort((x, y) => worth(y.a) - worth(x.a))[0];
  const slot = best ? g.pairs.indexOf(best) : -1;
  return canDefend(g, t.me, card.id, slot) ? slot : -1;
}

/** Durak: Was die gewählten Karten gerade bewirken würden. Passt beides, geht Schlagen vor Weiterleiten. */
export function durakMove(): 'attack' | 'defend' | 'transfer' | null {
  const t = durakTable();
  if (!t) return null;
  if (t.me !== t.g.defender) return canAttack(t.g, t.me, app.sel) ? 'attack' : null;
  return defendSlot() >= 0 ? 'defend' : canTransferSelection() ? 'transfer' : null;
}

export function canTransferSelection(): boolean {
  const t = durakTable();
  return !!t && canTransfer(t.g, t.me, app.sel);
}

export function transferSelection(): void {
  if (!canTransferSelection()) return;
  const cards = app.sel;
  app.sel = [];
  send({ type: 'transfer', cards });
}

export function layDurak(): void {
  const move = durakMove();
  if (!move) { if (app.sel.length) play('ungueltig'); return; }
  if (move === 'transfer') { transferSelection(); return; }
  const cards = app.sel, slot = defendSlot();
  app.sel = [];
  send(move === 'defend' ? { type: 'defend', card: cards[0]!, slot } : { type: 'attack', cards });
}

/** Durak: Handkarte auswählen oder die gewählte Karte auf einen Angriff legen */
function clickDurakCard(id: number, zone: Zone, slot: number): void {
  const { g, me, player } = durakTable()!, defending = me === g.defender;
  if (zone === 'attack') {
    const card = app.sel[0];
    if (card === undefined || !canDefend(g, me, card, slot)) { play('ungueltig'); return; }
    app.sel = [];
    send({ type: 'defend', card, slot });
    return;
  }
  const rank = (x: number) => player.hand.find(c => c.id === x)?.r;
  if (app.sel.includes(id)) app.sel = app.sel.filter(x => x !== id);
  // Nachlegen geht mit verschiedenen Werten, solange alle erlaubt sind. Eröffnet wird mit einem Wert.
  // Weiterleiten geht auch mit mehreren Karten.
  else if ((defending ? canTransfer : canAttack)(g, me, [...app.sel, id])) app.sel = [...app.sel, id];
  else app.sel = [...(defending || g.pairs.length ? [] : app.sel.filter(x => rank(x) === rank(id))), id];
  play('karte-waehlen');
}

/** Arschloch: Darf die Auswahl gerade gelegt oder beim Tausch abgegeben werden? */
export function canArschlochMove(): boolean {
  const t = arschlochTable();
  return !!t && (openSwap(t.g, t.me) ? canGive : canPlayCards)(t.g, t.me, app.sel);
}

export function layArschloch(): void {
  const t = arschlochTable();
  if (!t || !canArschlochMove()) { if (app.sel.length) play('ungueltig'); return; }
  const cards = app.sel;
  app.sel = [];
  send({ type: openSwap(t.g, t.me) ? 'give' : 'play', cards });
}

export function canAskArschloch(): boolean {
  const t = arschlochTable();
  return !!t && canAsk(t.g, t.me, app.ask);
}

/** Arschloch: beim Tausch nach dem gewählten Wert fragen, das geht nur einmal */
export function askArschloch(): void {
  if (canAskArschloch()) send({ type: 'ask', r: app.ask });
}

/** Arschloch: Handkarte auswählen. Beim Überbieten kommen gleich so viele gleiche mit, wie nötig sind. */
function clickArschlochCard(id: number): void {
  const { g, me, player: { hand } } = arschlochTable()!, swap = openSwap(g, me), r = hand.find(c => c.id === id)?.r;
  if (r === undefined || (g.phase === 'swap' && !swap?.ask)) { play('ungueltig'); return; }
  const same = hand.filter(c => c.r === r).map(c => c.id);
  if (swap) app.sel = app.sel.includes(id) ? app.sel.filter(x => x !== id) : [...app.sel, id].slice(-swap.got.length);
  else if (g.top) {
    // Abwählen geht immer
    if (!app.sel.includes(id) && !canFollow(g, hand, r)) { play('ungueltig'); return; }
    app.sel = app.sel.includes(id) ? [] : [id, ...same.filter(x => x !== id)].slice(0, g.top.count);
  } else app.sel = app.sel.includes(id) ? app.sel.filter(x => x !== id) : [...app.sel.filter(x => same.includes(x)), id];
  play('karte-waehlen');
}

/** 'attack': bei Durak eine ungeschlagene Karte auf dem Tisch */
export type Zone = 'hand' | 'open' | 'hidden' | 'attack';

/** Klick auf eine eigene Karte: auswählen, tauschen oder aufdecken */
export function clickCard(id: number, zone: Zone, slot: number): void {
  if (app.view?.mode === 'durak') { clickDurakCard(id, zone, slot); return; }
  if (app.view?.mode === 'arschloch') { clickArschlochCard(id); return; }
  const t = table();
  if (!t) return;
  const { g, me, player, myTurn } = t, src = source(g, me);

  // Zwischenwerfen muss schnell gehen: ein Klick reicht
  if (lateCards().includes(id)) { app.sel = app.sel.filter(x => x !== id); send({ type: 'play', cards: [id] }); return; }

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
