/**
 * Verbindung zum Spielserver: anmelden, Raum, automatisch neu verbinden.
 * Der Name liegt im localStorage, dazu ein zufälliges Token als Ausweis für den eigenen Platz.
 */
import type { EmoteMessage, ListedRoom, OnlineMessage, OnlineRequest, RoomInfo, ServerMessage } from '../../shared/protocol.ts';
import { clearNotifications, pushServer } from './push.ts';

export const NAME_MAX = 12;
const KEY = { name: 'sk.name', token: 'sk.token', room: 'sk.room' };

// Im privaten Modus kann der Speicher gesperrt sein, dann gilt alles nur bis zum Neuladen
const load = (key: string) => { try { return localStorage.getItem(key); } catch { return null; } };
const save = (key: string, value: string) => { try { localStorage.setItem(key, value); } catch { /* siehe oben */ } };

export const online = {
  name: load(KEY.name) ?? '',
  room: null as RoomInfo | null,
  /** Spieleliste, null = noch nicht geladen */
  rooms: null as ListedRoom[] | null,
  /** Letzte Meldung vom Server für Menü und Lobby */
  error: '',
  busy: false,
  /** Verbindung im Raum verloren, neuer Versuch läuft */
  offline: false,
};
export const isHost = () => !!online.room && online.room.me >= 0 && online.room.me === online.room.host;

interface Listener { message(msg: ServerMessage | EmoteMessage): void; room(): void }
let listener: Listener;
export const listen = (l: Listener) => { listener = l; };

let socket: WebSocket | null = null;
/** Name, unter dem uns der Server gerade kennt. null = noch nicht angemeldet */
let known: string | null = null;
/** Wird nach der Anmeldung geschickt */
let pending: OnlineRequest | null = null;
/** Die Spieleliste ist offen. Dafür reicht eine Verbindung ohne Anmeldung. */
let browsing = false;
/** Beim Verbinden gleich anmelden */
let login = false;
let greeting = false, tries = 0, retry: ReturnType<typeof setTimeout> | undefined;

// ---- Ausweis ----

let token: Promise<string> | null = null;
let ownsName = true;

/** Ein zweiter Tab bekommt ein eigenes Token und ist damit ein eigener Spieler. */
function identity(): Promise<string> {
  return token ??= (async () => {
    const fresh = () => [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');
    let id = load(KEY.token);
    if (!id) save(KEY.token, id = fresh());
    const tabs = new BroadcastChannel('sk.tabs'), wanted = id;
    const taken = await new Promise<boolean>(resolve => {
      tabs.onmessage = e => { if (e.data === `used:${wanted}`) resolve(true); };
      tabs.postMessage(`who:${wanted}`);
      setTimeout(resolve, 150, false);
    });
    if (taken) { id = fresh(); ownsName = false; }
    tabs.onmessage = e => { if (e.data === `who:${id}`) tabs.postMessage(`used:${id}`); };
    return id;
  })();
}

export function setName(name: string): void {
  online.name = name; online.error = '';
  if (ownsName) save(KEY.name, name.trim());
}

// ---- Senden ----

const transmit = (r: OnlineRequest) => socket?.send(JSON.stringify(r));

/** Anfrage schicken. Verbindet und meldet an, falls nötig. */
export function request(r: OnlineRequest): void {
  if (r.type === 'action' || r.type === 'emote' || online.room) { if (known !== null) transmit(r); return; }
  online.error = ''; online.busy = true;
  if (known !== null && known === online.name.trim()) { transmit(r); return; }
  pending = r;
  if (socket?.readyState === WebSocket.OPEN) void greet(); else if (!socket) connect(true);
}

/** Spieleliste laden und aktuell halten. Darf in jedem Bild aufgerufen werden. */
export function browse(on: boolean): void {
  if (on === browsing) return;
  browsing = on;
  if (!on) online.rooms = null;
  if (socket?.readyState === WebSocket.OPEN) transmit({ type: 'list', on });
  else if (on && !socket) connect(false);
}

export function leaveRoom(): void {
  if (known !== null) { transmit({ type: 'leave' }); return; }
  clearTimeout(retry);
  setRoom(null);
  drop();
}

/** Nach dem Neuladen der Seite zurück in den Raum, falls es ihn noch gibt */
export async function resumeRoom(): Promise<void> {
  if (!load(KEY.room) || !online.name) return;
  await identity();
  if (ownsName && !socket) connect(true); // ein zweiter Tab gehört nicht in den Raum des ersten
}

function setRoom(room: RoomInfo | null): void {
  online.room = room; online.busy = false; online.offline = false;
  if (ownsName) save(KEY.room, room ? '1' : '');
  listener.room();
}

// ---- Verbindung ----

function drop(): void {
  const old = socket;
  pushServer(null);
  socket = null; known = null; pending = null; greeting = false; online.busy = false;
  old?.close();
}

function connect(hello: boolean): void {
  clearTimeout(retry);
  login = hello;
  const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
  socket = ws; known = null;
  ws.onopen = () => {
    if (browsing) transmit({ type: 'list', on: true });
    if (login || pending) void greet();
  };
  ws.onmessage = e => { if (socket === ws) receive(JSON.parse(e.data as string) as OnlineMessage); };
  ws.onclose = () => { if (socket === ws) lost(); };
}

document.addEventListener('visibilitychange', () => {
  if (known !== null && socket?.readyState === WebSocket.OPEN) transmit({ type: 'away', on: document.hidden });
  if (!document.hidden) void clearNotifications();
});

async function greet(): Promise<void> {
  const ws = socket, id = await identity();
  if (socket !== ws || ws?.readyState !== WebSocket.OPEN) return;
  greeting = true;
  transmit({ type: 'hello', name: online.name.trim(), token: id });
}

function lost(): void {
  const waiting = online.busy;
  drop();
  if (!online.room && waiting) online.error = 'Server nicht erreichbar';
  online.offline = !!online.room; online.rooms = null;
  if (online.room || browsing) retry = setTimeout(() => { if (!socket && (online.room || browsing)) connect(!!online.room); }, Math.min(5000, 500 * 2 ** tries++));
}

function receive(msg: OnlineMessage): void {
  switch (msg.type) {
    case 'welcome':
      known = msg.name; tries = 0;
      if (ownsName || msg.name === online.name.trim()) setName(msg.name);
      if (document.hidden) transmit({ type: 'away', on: true });
      pushServer({ key: msg.pushKey, send: transmit });
      return;
    case 'room': {
      const first = greeting, next = pending, had = online.room;
      greeting = false; pending = null;
      if (first && had && !msg.room) online.error = 'Das Spiel gibt es nicht mehr';
      setRoom(msg.room);
      if (first && next && !msg.room) { online.busy = true; transmit(next); }
      return;
    }
    case 'rooms':
      tries = 0;
      if (browsing) online.rooms = msg.rooms;
      return;
    case 'replaced':
      drop();
      browsing = false; // die Liste verbindet sich danach neu
      setRoom(null);
      online.error = 'Du spielst jetzt in einem anderen Fenster';
      return;
    case 'error':
      greeting = false; pending = null; online.busy = false;
      if (online.room?.status !== 'game') online.error = msg.message;
      listener.message(msg);
      return;
    default:
      if (online.room) listener.message(msg);
  }
}
