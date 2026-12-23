/** Was die Figuren bei einem Emote tun. Jede Pose gilt für alle Figuren, gezeichnet werden sie in figure.ts. */
import type { Emote } from '../../shared/protocol.ts';
import { C } from './palette.ts';
import { blob, clamp, type Ctx, ease, mix, rect, sleeve } from './pixels.ts';

/** Farben der Figur für Arme und Hände. nails: Nagellack */
export interface Paint { skin: string; dark: string; jacket: string; nails: string | null }

/** Haltung zu einem Zeitpunkt. Was fehlt, bleibt neutral. */
export interface Pose {
  /** Versatz des Kopfes in Pixeln */
  x?: number; y?: number;
  /** So viele Pixel hüpfen Hut, Dutt und Brille nach oben (0 bis 5) */
  hop?: number;
  /** Rot anlaufen samt Hintergrund, 0 bis 1 */
  flush?: number;
  /** Zornige Brauen und Striche im Hintergrund, 0 bis 1. Fehlt es, sind die Brauen entspannt. */
  anger?: number;
  /** Zugekniffene, lachende Augen */
  laugh?: boolean;
  cheeks?: boolean;
  /** Mund offen, Höhe 3 bis 6. 0 = zu */
  mouth?: number;
  /** Mundwinkel des geschlossenen Munds nach oben statt nach unten */
  smile?: boolean;
  /** Schaum auf der Oberlippe */
  foam?: boolean;
  /** Dampf aus den Ohren */
  steam?: boolean;
  /** Rechter Arm und alles vor der Figur. Die Tischkante (y = 50) liegt schon da, die Schulter ist bei etwa 48, 47. */
  props(q: Ctx, paint: Paint): void;
}

/** Sekunden, in denen der Krug anstößt und die Faust aufschlägt. Danach richten sich auch die Töne. */
export const CLINK = 0.95, HITS = [0.75, 1.2, 1.65];

function mug(q: Ctx, x: number, y: number, full: boolean): void {
  blob(q, x + 9, y + 4, 6, 8, C.ink, 2); rect(q, x + 10, y + 6, 3, 4, C.teal);
  blob(q, x - 1, y - 1, 13, 15, C.ink, 1);
  rect(q, x, y, 11, 13, C.teal);
  const top = full ? 2 : 7;
  rect(q, x + 1, y + top, 9, 12 - top, C.amber); rect(q, x + 7, y + top, 3, 12 - top, C.copper); rect(q, x + 2, y + top + 1, 1, 10 - top, C.cream);
  if (full) { blob(q, x - 1, y - 3, 13, 5, C.cream, 2); rect(q, x + 1, y + 2, 2, 2, C.cream); }
}

function toast(t: number): Pose {
  const drinking = t > 1.35 && t < 2, drunk = t >= 2;
  return {
    // Wippt, beim Trinken geht der Kopf in den Nacken
    y: Math.round(Math.sin(t * 7)) - (drinking ? 1 : 0),
    laugh: drinking || drunk || (t > 0.45 && t < 1.1), cheeks: true, mouth: t > 0.3 && t < 0.95 ? 4 : 0, smile: true, foam: drunk,
    props(q, { skin, dark, jacket, nails }) {
      // Krug: hoch, anstoßen, an den Mund, zurück auf den Tisch
      const up = ease(t, 0.25, 0.55), knock = ease(t, CLINK - 0.12, CLINK) * (1 - ease(t, CLINK, CLINK + 0.2)), sip = ease(t, 1.15, 1.4), down = ease(t, 2, 2.3);
      const mx = Math.round(mix(mix(mix(45, 44, up), 27, sip), 45, down) + knock * 4), my = Math.round(mix(mix(mix(36, 13, up), 27, sip), 36, down) - knock * 3);
      sleeve(q, 48, 47, mx + 11, my + 12, jacket);
      mug(q, mx, my, t < 1.6);
      blob(q, mx + 7, my + 4, 8, 8, C.ink, 2); blob(q, mx + 8, my + 5, 6, 6, skin, 2); rect(q, mx + 8, my + 7, 5, 1, dark); rect(q, mx + 8, my + 9, 5, 1, dark);
      if (nails) for (const d of [6, 8, 10]) rect(q, mx + 8, my + d, 1, 1, nails);
      const splash = t - CLINK;
      if (splash > 0 && splash < 0.4) for (let i = 0; i < 6; i++) rect(q, mx + 5 + (i - 2.5) * splash * 20, my - 5 - Math.sin((splash / 0.4) * Math.PI) * (4 + (i % 3) * 2), 2, 2, i % 2 ? C.cream : C.amber);
    },
  };
}

function rage(t: number): Pose {
  const sinceHit = Math.min(9, ...HITS.map(h => t - h).filter(d => d >= 0)), jolt = sinceHit < 0.12, heat = ease(t, 0.05, 0.7);
  return {
    x: Math.round(Math.sin(t * 45) * heat * 0.9), y: jolt ? 2 : 0,
    hop: sinceHit < 0.3 ? Math.round(Math.sin((sinceHit / 0.3) * Math.PI) * 5) : 0,
    flush: heat, anger: heat, steam: heat > 0.6, mouth: t > 0.3 && t < 1.8 ? 3 + Math.round(Math.abs(Math.sin(t * 14)) * 3) : 0,
    props(q, { skin, dark, jacket }) {
      // Faust: ausholen, dann schnell nach unten
      let lift = 0;
      for (const h of HITS) lift = Math.max(lift, ease(t, h - 0.4, h - 0.12) * (1 - clamp((t - h + 0.08) / 0.08)));
      const fx = 50, fy = Math.round(45 - lift * 27);
      sleeve(q, 47, 47, fx, fy + 5, jacket);
      blob(q, fx - 6, fy - 5, 13, 11, C.ink, 3); blob(q, fx - 5, fy - 4, 11, 9, skin, 2);
      for (let i = 0; i < 3; i++) rect(q, fx - 3 + i * 3, fy - 4, 1, 5, dark);
      rect(q, fx - 5, fy + 1, 8, 1, dark);
      if (jolt) for (const [a, b, w, h] of [[38, 45, 4, 1], [58, 44, 5, 1], [40, 41, 2, 2], [59, 39, 2, 2]] as const) rect(q, a, b, w, h, C.cream);
    },
  };
}

/** Haltung zum Zeitpunkt t (Sekunden seit Beginn) */
export const POSES: Record<Emote, (t: number) => Pose> = { prost: toast, wuetend: rage };
