/**
 * Mitteilungen, wenn man online dran ist und die App nicht offen hat.
 * Der Server schickt seinen Schlüssel bei jeder Anmeldung und bekommt dafür die Adresse dieses Geräts.
 */
import type { OnlineRequest } from '../../shared/protocol.ts';
import { saveSetting, settings } from '../settings.ts';

const supported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
/** Schlüssel des Servers und Weg dorthin, solange wir angemeldet sind */
let server: { key: string; send: (r: OnlineRequest) => void } | null = null;

export const pushOn = () => supported && settings.push && Notification.permission === 'granted';

/** Warum es hier nicht geht, sonst null */
export function pushProblem(): string | null {
  // iOS erlaubt Mitteilungen nur der installierten App
  if (!supported) return (navigator as { standalone?: boolean }).standalone === false ? 'Erst zum Home-Bildschirm' : 'Geht hier nicht';
  return Notification.permission === 'denied' ? 'Im Browser gesperrt' : null;
}

export function togglePush(): void {
  if (pushOn()) {
    saveSetting('push', false);
    server?.send({ type: 'push', sub: null });
    void navigator.serviceWorker.getRegistration().then(async r => (await r?.pushManager.getSubscription())?.unsubscribe()).catch(() => {});
    return;
  }
  // Knöpfe reagieren schon auf pointerdown. Am Handy darf man erst beim Klick danach um Erlaubnis fragen.
  addEventListener('click', () => void (async () => {
    if (await Notification.requestPermission() !== 'granted') return;
    saveSetting('push', true);
    await subscribe();
  })(), { once: true });
}

export function pushServer(to: typeof server): void {
  server = to;
  void subscribe();
}

async function subscribe(): Promise<void> {
  const to = server;
  if (!to || !pushOn()) return;
  try {
    const { pushManager } = await navigator.serviceWorker.ready;
    let sub = await pushManager.getSubscription();
    // Nach einem Neustart hat der Server einen neuen Schlüssel, die alte Anmeldung gilt dann nicht mehr
    if (sub && base64url(sub.options.applicationServerKey) !== to.key) { await sub.unsubscribe(); sub = null; }
    sub ??= await pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: to.key });
    if (server === to && pushOn()) to.send({ type: 'push', sub: sub.toJSON() });
  } catch (e) { console.warn('Mitteilungen gehen nicht', e); }
}

const base64url = (b: ArrayBuffer | null) => btoa(String.fromCharCode(...new Uint8Array(b ?? new ArrayBuffer(0)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

/** Wer wieder da ist, braucht die Mitteilung nicht mehr */
export async function clearNotifications(): Promise<void> {
  if (!supported) return;
  const reg = await navigator.serviceWorker.getRegistration();
  for (const n of await reg?.getNotifications() ?? []) n.close();
}
