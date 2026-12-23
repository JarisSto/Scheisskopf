/** Ton: lädt die Dateien aus sounds/, gleicht ihre Lautstärke an und spielt sie ab. */
import { settings } from './settings.ts';
import { SOUND_FILES, type SoundName } from './sounds/index.ts';

export type { SoundName };
/** Sonderkarte oder Bombe mit Ansage */
export type Special = Extract<SoundName, `ansage-${string}-1`> extends `ansage-${infer N}-1` ? N : never;

interface Clip { buffer: AudioBuffer; gain: number; start: number }

const LOUDNESS = 0.2, VOICE = 1.2, AMBIENCE = 0.16, AMBIENCE_FILE: SoundName = 'kneipe-schleife';
/** Abweichungen von der einheitlichen Lautstärke */
const MIX: Partial<Record<SoundName, number>> = {
  'karte-waehlen': 0.4, 'nachziehen': 0.4, 'austeilen': 0.7, 'ungueltig': 0.5, 'du-bist-dran': 0.6, 'abstimmung': 0.6, 'gegner-fertig': 0.7, 'bombe': 1.4,
};

let ac: AudioContext | null = null, master: GainNode | null = null;
let ambient = false;
let ambience: GainNode | null = null;
let speaking: { src: AudioBufferSourceNode; gain: GainNode } | null = null;
const clips = new Map<SoundName, Clip>();

function hush(): void {
  if (!speaking || !ac) return;
  speaking.gain.gain.setTargetAtTime(0, ac.currentTime, 0.03);
  speaking.src.stop(ac.currentTime + 0.2);
  speaking = null;
}

/** Nach einer Änderung der Einstellungen aufrufen */
export function updateSound(): void {
  if (ac && master) master.gain.setTargetAtTime(settings.sound ? 1 : 0, ac.currentTime, 0.02);
  if (!settings.voices) hush();
}

/** Die Aufnahmen sind verschieden laut und beginnen oft mit Stille. Beides hier ausgleichen. */
function measure(buffer: AudioBuffer): Clip {
  const d = buffer.getChannelData(0), win = Math.round(buffer.sampleRate / 20);
  let peak = 0, loud = 0;
  for (let i = 0; i < d.length; i += win) {
    let sum = 0;
    for (let k = i; k < Math.min(i + win, d.length); k++) { const v = d[k]!; sum += v * v; peak = Math.max(peak, Math.abs(v)); }
    loud = Math.max(loud, Math.sqrt(sum / win));
  }
  if (!peak) return { buffer, gain: 0, start: 0 };
  const first = d.findIndex(v => Math.abs(v) > peak * 0.08);
  return { buffer, gain: Math.min(LOUDNESS / loud, 0.95 / peak, 10), start: Math.max(0, first / buffer.sampleRate - 0.005) };
}

/** Schon beim Laden der Seite holen. Dekodieren geht auch ohne freigegebenen Ton. */
async function loadAll(): Promise<void> {
  const decoder = new OfflineAudioContext(1, 1, 44100);
  await Promise.all((Object.keys(SOUND_FILES) as SoundName[]).map(async name => {
    try {
      const res = await fetch(SOUND_FILES[name]);
      if (!res.ok) throw new Error(String(res.status));
      clips.set(name, measure(await decoder.decodeAudioData(await res.arrayBuffer())));
      if (name === AMBIENCE_FILE) updateAmbience();
    } catch (e) { console.warn(`Ton ${name} fehlt`, e); } // Das Spiel läuft auch ohne
  }));
}
void loadAll();

/** Browser erlauben Ton erst nach einer Eingabe. */
export function unlockAudio(): void {
  if (!ac) {
    ac = new AudioContext();
    master = ac.createGain();
    master.gain.value = settings.sound ? 1 : 0;
    // Fängt Spitzen ab, wenn mehrere Sounds zusammenfallen
    master.connect(ac.createDynamicsCompressor()).connect(ac.destination);
    updateAmbience();
  }
  if (ac.state === 'suspended') void ac.resume();
}

function start(name: SoundName, delay: number, volume: number) {
  const clip = clips.get(name);
  if (!ac || !master || ac.state !== 'running' || !settings.sound || !clip) return null;
  const src = ac.createBufferSource(), gain = ac.createGain();
  src.buffer = clip.buffer;
  gain.gain.value = clip.gain * volume * (MIX[name] ?? 1);
  src.connect(gain).connect(master);
  src.start(ac.currentTime + delay, clip.start);
  return { src, gain };
}

/** delay in Sekunden */
export function play(name: SoundName, delay = 0): void { start(name, delay, 1); }

/** Sound der Sonderkarte mit Ansage. Es spricht immer nur einer: Eine neue Ansage unterbricht die alte. */
export function announce(name: Special, voice: 1 | 2 | 3 | 4): void {
  start(name, 0, 0.6);
  hush();
  if (settings.voices) speaking = start(`ansage-${name}-${voice}`, 0.2, VOICE);
}

/** Kneipengeräusche im Hintergrund, solange man am Tisch sitzt */
export function setAmbience(on: boolean): void { ambient = on; updateAmbience(); }

function updateAmbience(): void {
  const clip = clips.get(AMBIENCE_FILE);
  if (!ac || !master || !clip) return;
  if (!ambience) {
    if (!ambient) return;
    const src = ac.createBufferSource();
    ambience = ac.createGain(); ambience.gain.value = 0;
    src.buffer = clip.buffer; src.loop = true;
    src.connect(ambience).connect(master);
    src.start();
  }
  ambience.gain.setTargetAtTime(ambient && !document.hidden ? clip.gain * AMBIENCE : 0, ac.currentTime, 0.5);
}
document.addEventListener('visibilitychange', updateAmbience);
