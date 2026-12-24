/** Was die Figuren bei einem Emote tun. Jede Pose gilt für alle Figuren, gezeichnet werden sie in figure.ts. */
import type { Emote } from '../../shared/protocol.ts';
import { C } from './palette.ts';
import { blob, clamp, type Ctx, ease, mix, rect, sleeve, tint } from './pixels.ts';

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
  /** Mund breit aufgerissen, nur mit mouth */
  wide?: boolean;
  /** Lachtränen spritzen aus den Augen */
  tears?: boolean;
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
export const CLINK = 0.95, HITS = [0.75, 1.2, 1.65], FINGER = 0.9, SLAPS = [1.7, 2.05, 2.4, 3.1, 3.45, 3.8];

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

function insult(t: number): Pose {
  // Faust hoch, sie bleibt stehen und spannt sich an, dann fährt der Mittelfinger aus. Zwei Stöße, am Ende als Faust wieder runter
  const up = ease(t, 0.1, 0.4), down = ease(t, 2.5, 2.8), talk = t > 0.3 && t < 1.5, tense = t > 0.6 && t < FINGER - 0.1 ? Math.round(Math.sin(t * 60)) : 0;
  const thrust = Math.max(0, ...[1.35, 1.7].map(at => ease(t, at - 0.12, at) * (1 - ease(t, at, at + 0.2))));
  const grown = ease(t, FINGER - 0.1, FINGER + 0.12) * (1 - ease(t, 2.35, 2.5)), over = Math.max(0, 1 - Math.abs(t - FINGER - 0.16) / 0.07);
  return {
    x: -Math.round(thrust), y: Math.round(thrust), anger: ease(t, 0.05, 0.3) * 0.8, flush: ease(t, 0.1, 0.5) * 0.35,
    mouth: talk ? 3 + Math.round(Math.abs(Math.sin(t * 13)) * 3) : 0, smile: t >= 1.5,
    props(q, { skin, dark, jacket, nails }) {
      const fx = 53 + tense, fy = Math.round(mix(mix(46, 31, up), 46, down) - thrust * 3), len = Math.round(grown * 15 + over * 2);
      sleeve(q, 49, 48, fx, fy + 11, jacket);
      // Handrücken
      blob(q, fx - 5, fy + 3, 11, 9, C.ink, 2); blob(q, fx - 4, fy + 2, 9, 9, dark, 2);
      blob(q, fx - 8, fy - 5, 16, 13, C.ink, 3); blob(q, fx - 7, fy - 4, 14, 11, skin, 3);
      // Eingeklappte Finger links und rechts, der Daumen liegt an der Seite
      for (const kx of [-4, 1, 4]) rect(q, fx + kx, fy - 4, 1, 4, dark);
      rect(q, fx - 6, fy + 6, 12, 1, dark);
      blob(q, fx - 9, fy, 5, 7, C.ink, 2); blob(q, fx - 8, fy + 1, 4, 5, skin, 1);
      if (len > 0) {
        blob(q, fx - 4, fy - 5 - len, 6, len + 4, C.ink, 2); blob(q, fx - 3, fy - 4 - len, 4, len + 5, skin, 1);
        rect(q, fx, fy - 2 - len, 1, len + 2, dark);
        if (len > 6) { rect(q, fx - 2, fy - 3 - len, 2, 3, nails ?? tint(skin, C.cream, 0.6)); rect(q, fx - 2, fy - 4 - Math.round(len * 0.35), 2, 1, dark); }
      }
      // Kurze Striche, wenn der Finger herausschnellt
      const pop = t - FINGER;
      if (pop > 0 && pop < 0.3) for (const [a, b, w, h] of [[-9, -17, 3, 1], [5, -17, 3, 1], [-7, -22, 2, 2], [4, -22, 2, 2]] as const) rect(q, fx + a + Math.sign(a) * pop * 8, fy + b, w, h, C.cream);
    },
  };
}

function mock(t: number): Pose {
  // Prustet hinter vorgehaltener Hand, platzt heraus und zeigt mit dem Finger, haut dann vor Lachen auf den Tisch, holt Luft und haut weiter
  const BURST = 0.55, burst = t >= BURST, slapping = ease(t, 1.4, 1.6) * (1 - ease(t, 2.55, 2.7) * (1 - ease(t, 2.9, 3.05))), ha = Math.abs(Math.sin((t - BURST) * 13));
  const sinceSlap = Math.min(9, ...SLAPS.map(s => t - s).filter(d => d >= 0)), jolt = sinceSlap < 0.12;
  return {
    x: burst ? Math.round(Math.sin(t * 8) * 1.4) : Math.round(Math.sin(t * 55) * 0.8),
    // Kopf in den Nacken, danach vornüber
    y: burst ? Math.round(mix(-2, 3, slapping) - ha * 2) + (jolt ? 1 : 0) : 1,
    hop: burst ? Math.round(sinceSlap < 0.3 ? Math.sin((sinceSlap / 0.3) * Math.PI) * 5 : ha * 2) : 0,
    flush: ease(t, 0.1, 0.6) * 0.45, laugh: burst, cheeks: true, smile: true, wide: true, tears: t > 0.9, mouth: burst ? 4 + Math.round(ha * 3) : 0,
    props(q, { skin, dark, jacket, nails }) {
      if (!burst) {
        // Hand vor dem Mund, ein Kichern entweicht
        const up = ease(t, 0, 0.2), hx = Math.round(mix(46, 33, up)), hy = Math.round(mix(45, 36, up) + Math.sin(t * 55) * 0.8);
        sleeve(q, 48, 47, hx + 7, hy + 5, jacket);
        blob(q, hx - 7, hy - 4, 16, 10, C.ink, 3); blob(q, hx - 6, hy - 3, 14, 8, skin, 3);
        for (const d of [-1, 1, 3]) rect(q, hx - 6, hy + d, 8, 1, dark);
        if (nails) for (const d of [-2, 0, 2]) rect(q, hx - 6, hy + d, 2, 1, nails);
        return;
      }
      if (t < 1.45) {
        // Ausgestreckter Zeigefinger, wippt im Takt des Lachens
        const out = ease(t, BURST, BURST + 0.15), fx = Math.round(mix(52, 46, out) + Math.sin(t * 22) * 1.5), fy = 45;
        sleeve(q, 56, 45, fx + 7, fy + 1, jacket);
        blob(q, fx - 5, fy - 5, 13, 12, C.ink, 3); blob(q, fx - 4, fy - 4, 11, 10, skin, 2);
        for (const d of [1, 3]) rect(q, fx - 3, fy + d, 6, 1, dark);
        blob(q, fx - 20, fy - 5, 19, 6, C.ink, 2); blob(q, fx - 19, fy - 4, 20, 4, skin, 1); rect(q, fx - 17, fy - 1, 15, 1, dark);
        rect(q, fx - 19, fy - 3, 2, 2, nails ?? tint(skin, C.cream, 0.6));
        return;
      }
      // Flache Hand: ausholen und auf den Tisch
      let lift = 0;
      for (const s of SLAPS) lift = Math.max(lift, ease(t, s - 0.28, s - 0.1) * (1 - clamp((t - s + 0.07) / 0.07)));
      const hx = 50, hy = Math.round(46 - lift * 17);
      sleeve(q, 48, 47, hx + 2, hy + 3, jacket);
      blob(q, hx - 9, hy - 2, 18, 8, C.ink, 3); blob(q, hx - 8, hy - 1, 16, 6, skin, 2);
      for (const d of [1, 3]) rect(q, hx - 8, hy + d, 7, 1, dark);
      if (nails) for (const d of [0, 2, 4]) rect(q, hx - 8, hy + d, 2, 1, nails);
      if (jolt) for (const [a, b, w, h] of [[34, 47, 4, 1], [60, 45, 4, 1], [57, 39, 2, 2], [61, 40, 2, 2]] as const) rect(q, a, b, w, h, C.cream);
    },
  };
}

/** Haltung zum Zeitpunkt t (Sekunden seit Beginn) */
export const POSES: Record<Emote, (t: number) => Pose> = { prost: toast, wuetend: rage, idiot: insult, auslachen: mock };
