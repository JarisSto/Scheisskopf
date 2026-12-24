/**
 * Erzeugt die Spielsounds über ElevenLabs nach src/client/sounds, dazu das Verzeichnis für den Client (index.ts dort)
 * und eine Seite zum Probehören (sounds/index.html).
 *   bun scripts/sounds.ts <key-datei>            fehlende Sounds erzeugen
 *   bun scripts/sounds.ts <key-datei> bombe ...  genannte Sounds neu erzeugen
 *   bun scripts/sounds.ts <key-datei> alle       alles neu erzeugen
 * Statt der Datei geht auch die Umgebungsvariable ELEVENLABS_API_KEY (dann "-" als Datei angeben).
 */
import { existsSync, mkdirSync } from 'node:fs';

interface Sound { name: string; group: string; when: string; sec: number; prompt: string; loop?: boolean;
  /** Ansage, die zum Sound gesprochen wird (je Stimme eine Datei: ansage-<name>-<1 bis 4>.mp3) */
  say?: string;
  /** Sprechweise, sonst beiläufig */
  tone?: string; lang?: string }
const DIR = 'src/client/sounds', PREVIEW = 'sounds';
/** Ansagestimmen, Reihenfolge wie die Figuren in portraits.ts. Wer welche bekommt, regelt table/voices.ts. */
const VOICES = [
  { id: 'qUshSPhEV0CeAvEdLFJq', label: 'Günter' }, // Waldfried: tief, theatralisch
  { id: '4FAKwoQRvqLfJJP6W6Qp', label: 'Uschi' }, // DeMandy: trocken, sächsisch
  { id: 'LvlM6UD7pLIgPGDeuuxU', label: 'Kalle' }, // Kalle: rau, kratzig
  { id: 'gVOibprogMfmHVVyo5r6', label: 'Rosi' }, // Corinna Core: rauchig
];
const DRY = 'Warm, slightly low-pitched, natural dry game sound effect, no music, no voice.';

const SOUNDS: Sound[] = [
  { name: 'karte-waehlen', group: 'Karten', when: 'Eigene Karte oder einen Knopf anklicken', sec: 0.6, prompt: `Thumb pressing on a thick heavy playing card on an oak table, soft low muffled tap. ${DRY}` },
  { name: 'karte-legen', group: 'Karten', when: 'Jemand legt eine normale Karte (4, 5, 6, 9, Bube bis Ass)', sec: 0.6, prompt: `Thick heavy playing card slapped down hard on a massive oak table, deep woody thud with low body, immediate start. ${DRY}` },
  { name: 'karten-legen-mehrere', group: 'Karten', when: 'Jemand legt 2 oder 3 gleiche Karten auf einmal', sec: 0.9, prompt: `Three thick playing cards slapped one after another onto a solid oak table, crisp slaps with a woody low body, immediate start. ${DRY}` },
  { name: 'austeilen', group: 'Karten', when: 'Rundenbeginn, während die Karten zu den Plätzen fliegen', sec: 2.2, prompt: `Thick playing cards dealt quickly onto a solid oak table, steady rhythm of clearly audible card slaps and slides. ${DRY}` },
  { name: 'nachziehen', group: 'Karten', when: 'Du ziehst nach dem Legen automatisch auf 5 Karten nach', sec: 0.7, prompt: `Thick playing card pulled slowly off a heavy deck, low soft dark paper slide. ${DRY}` },
  { name: 'tauschen', group: 'Karten', when: 'Du tauschst vor dem Start eine Handkarte gegen eine offene', sec: 0.9, prompt: `Two thick playing cards slid across an oak table and set down with one low thump. ${DRY}` },
  { name: 'aufdecken', group: 'Karten', when: 'Eine verdeckte Karte wird umgedreht, bevor klar ist, ob sie passt', sec: 1.2, prompt: `Thick playing card flipped over on a wooden table, followed by a short tense low cello tremolo, unresolved. Game sound effect, no voice.` },
  { name: 'aufnehmen', group: 'Karten', when: 'Jemand muss den Stapel aufnehmen', sec: 1.4, prompt: `Big heap of heavy playing cards dragged across an oak table by a forearm, low rumbling scrape, ending in a dull deep thump. ${DRY}` },

  { name: 'zwei-zuruecksetzen', group: 'Sonderkarten', when: '2 gelegt: Der Nächste darf alles legen', sec: 1, say: 'Zwei. Alles frei.', prompt: `Broad air whoosh sweeping a table clean, ending in one warm mellow gong hit. ${DRY}` },
  { name: 'drei-weiterleiten', group: 'Sonderkarten', when: '3 gelegt: Die Aufgabe geht an den Nächsten weiter', sec: 0.8, say: 'Drei. Nee, danke.', prompt: `Fast strong whoosh passing by, like a heavy object thrown past the ear. ${DRY}` },
  { name: 'sieben-runter', group: 'Sonderkarten', when: '7 gelegt: Der Nächste muss 7 oder niedriger legen', sec: 1, say: 'Lower than seven.', lang: 'en', prompt: `Trombone glissando sliding down to a low note, ending in a solid wooden thud. Game sound effect, no voice.` },
  { name: 'acht-aussetzen', group: 'Sonderkarten', when: '8 gelegt: Mindestens ein Spieler setzt aus', sec: 1, say: 'Acht. Aussetzen.', prompt: `Heavy iron bolt slammed shut on a thick wooden door, deep and final. ${DRY}` },
  { name: 'zehn-verbrennen', group: 'Sonderkarten', when: '10 gelegt: Der Stapel verbrennt', sec: 1.6, say: 'Zehn. Weg damit.', prompt: `Fireball igniting with a strong roaring whoomp, then clearly audible crackling flames and embers. ${DRY}` },
  { name: 'bombe', group: 'Sonderkarten', when: 'Vier gleiche Karten liegen übereinander', sec: 2.4, say: 'Bombe!', tone: 'deep, powerful announcer', prompt: `Massive explosion with hard punchy crack and deep boom, then falling debris and rubble. ${DRY}` },
  { name: 'joker', group: 'Sonderkarten', when: 'Joker gelegt: Der Nächste muss aufnehmen, außer er hat eine 3', sec: 1.8, say: 'Joker! Schlucken.', prompt: `Sinister low brass stab with a drum hit and a dark mischievous bassoon motif, menacing. Game sound effect, no voice.` },

  { name: 'du-bist-dran', group: 'Spielablauf', when: 'Der Zug wechselt zu dir', sec: 0.8, prompt: `Two loud warm notes on a low marimba, second one higher, round and mellow. Game sound effect, no voice.` },
  { name: 'ungueltig', group: 'Spielablauf', when: 'Karte oder Knopf gerade nicht erlaubt', sec: 0.6, prompt: `Loud double knock with knuckles on a thick wooden table, dull. ${DRY}` },
  { name: 'letzte-karten', group: 'Spielablauf', when: 'Nur noch deine verdeckten Karten sind übrig (einmalig, zu Beginn dieser Phase)', sec: 2.2, prompt: `Tense suspense sting, cello and viola tremolo swelling with two loud tom drum hits. Game sound effect, no voice.` },
  { name: 'du-bist-fertig', group: 'Spielablauf', when: 'Du legst deine letzte Karte ab', sec: 1.8, prompt: `Powerful short low brass hit with big timpani drums, proud and triumphant, deep register. Game sound effect, no voice.` },
  { name: 'gegner-fertig', group: 'Spielablauf', when: 'Ein Gegner legt seine letzte Karte ab', sec: 1, prompt: `Heavy wooden beer mug set down on an oak table with one low thump. ${DRY}` },

  { name: 'gewonnen', group: 'Ende', when: 'Endstand: Du bist Erster', sec: 3, prompt: `Epic victory fanfare of trombones, horns and tubas in low register with thundering timpani and a final big hit. Game win sound effect, no voice.` },
  { name: 'davongekommen', group: 'Ende', when: 'Endstand: Du bist weder Erster noch Letzter', sec: 2, prompt: `Relaxed short jingle on bassoon and plucked cello, middle register, ending on a satisfied note. Game sound effect, no voice.` },
  { name: 'scheisskopf', group: 'Ende', when: 'Endstand: Du bist der Scheißkopf', sec: 3, prompt: `Mocking slow descending tuba line, very low and heavy, ending in a deep squelching splat. Funny game over sound effect, no voice.` },

  { name: 'passen', group: 'Arschloch', when: 'Jemand passt', sec: 0.6, prompt: `Two quick soft knuckle knocks on a thick oak table, card player passing his turn, low and muffled. ${DRY}` },
  { name: 'stich-abraeumen', group: 'Arschloch', when: 'Der Stich ist vorbei und kommt aus dem Spiel', sec: 1, prompt: `Small stack of thick playing cards swept together by hand and slid off an oak table, quick papery swoosh ending in a soft low tap. ${DRY}` },
  { name: 'drilling', group: 'Arschloch', when: 'Jemand legt drei gleiche Karten', sec: 1, say: 'Drilling!', prompt: `Three fast punchy low tom drum hits rising in strength, tight and woody. Game sound effect, no voice.` },
  { name: 'vierling', group: 'Arschloch', when: 'Jemand legt vier gleiche Karten', sec: 1.5, say: 'Vierling!', tone: 'deep, powerful announcer', prompt: `Four fast heavy timpani hits rising in strength, the last one huge with a low brass stab. Game sound effect, no voice.` },
  { name: 'hoechste-karte', group: 'Arschloch', when: '2 gelegt: Höher geht nicht, der Stich ist sofort vorbei', sec: 1.4, say: 'Zwei. Höher geht nicht.', prompt: `Heavy judge gavel slammed once on solid oak, with a short proud low horn chord ringing out, final and authoritative. Game sound effect, no voice.` },
  { name: 'praesident', group: 'Arschloch', when: 'Endstand: Du bist Präsident', sec: 3.5, prompt: `Pompous presidential ceremony fanfare, stately low brass band with snare drum roll and a final cymbal and timpani hit, slightly over the top. Game win sound effect, no voice.` },
  { name: 'arschloch', group: 'Arschloch', when: 'Endstand: Du bist das Arschloch', sec: 3, prompt: `Sad wobbling descending trombone, wah wah wah, ending in one long ridiculous wet fart. Funny game over sound effect, no voice.` },

  { name: 'abstimmung', group: 'Menü und Online', when: 'Jemand stimmt für 1 oder 2 Decks', sec: 0.8, prompt: `Heavy wooden token dropped once onto an oak table, low solid knock. ${DRY}` },
  { name: 'spieler-beitritt', group: 'Menü und Online', when: 'Ein Mitspieler betritt die Online-Lobby', sec: 1.3, prompt: `Old wooden tavern door creaking open and closing with a solid thump. ${DRY}` },
  { name: 'kneipe-schleife', group: 'Atmosphäre', when: 'Leise im Hintergrund während der Partie, als Endlosschleife', sec: 15, loop: true, prompt: `Cozy tavern room at night, clearly audible crackling fireplace, low murmur of men in the background, occasional mug on a wooden table. Calm seamless ambience, no music, no clear speech.` },
];

/**
 * Ansagen bei der Spielwahl im Menü, gerufen wie vom Ansager eines Kampfspiels. Schlag und Hall kommen erst im Client dazu (audio.ts).
 */
const MODE_CALLS = [
  { name: 'modus-scheisskopf', when: 'Scheißkopf im Menü gewählt', say: 'SCHEIẞKOPF!', tone: 'booming, epic fighting game announcer, shouting' },
  { name: 'modus-durak', when: 'Durak im Menü gewählt', say: 'Durak!', tone: 'deep, powerful announcer, short and punchy' },
  { name: 'modus-arschloch', when: 'Arschloch im Menü gewählt', say: 'ARSCHLOCH!', tone: 'booming, epic fighting game announcer, shouting' },
];

/** Emotes: Geräusch (emote-<name>) und Spruch je Stimme (spruch-<name>-<1 bis 4>) */
const EMOTE_VOICES = [1, 2, 3, 4];
const EMOTES = [
  { name: 'prost', when: 'Emote „Prost“: Die Krüge stoßen an', say: 'Prost!', tone: 'cheerful, hearty, loud toast in a pub', sec: 0.9, prompt: `Two heavy glass beer mugs clinking together once, solid bright clunk with a little beer slosh, immediate start. ${DRY}` },
  { name: 'wuetend', when: 'Emote „Wütend“: Die Faust trifft den Tisch', say: 'Das gibt\'s doch nicht!', tone: 'furious, shouting', sec: 0.6, prompt: `Single angry fist slammed on a massive oak table, deep hard thud with a short rattle of glasses, immediate start. ${DRY}` },
  { name: 'idiot', when: 'Emote „Idiot“: Der Mittelfinger schnellt heraus', say: 'Du Idiot!', tone: 'annoyed, insulting, shouting across a pub table', sec: 0.6, prompt: `Single quick cartoon pop with a short springy twang, like something flicking up, immediate start. ${DRY}` },
  { name: 'auslachen', when: 'Emote „Auslachen“: Die flache Hand haut vor Lachen auf den Tisch', say: 'Pfff... hahahahaha!', tone: 'gloating, bursts out laughing uncontrollably, mocking belly laugh', sec: 0.5, prompt: `Single open hand slap on a heavy oak table, short flat smack, immediate start. ${DRY}` },
];

/** Eine zu erzeugende Datei: Geräusch oder Ansage */
interface Job { name: string; url: string; body: object }
const JOBS: Job[] = [...SOUNDS.flatMap(s => [
  { name: s.name, url: 'sound-generation', body: { text: s.prompt, duration_seconds: s.sec, prompt_influence: 0.5, model_id: 'eleven_text_to_sound_v2', loop: s.loop ?? false } },
  ...(s.say ? VOICES.map((v, i) => ({ name: `ansage-${s.name}-${i + 1}`, url: `text-to-speech/${v.id}`, body: { text: `[${s.tone ?? 'casual, relaxed, deadpan'}] ${s.say}`, model_id: 'eleven_v3', language_code: s.lang ?? 'de' } })) : []),
]), ...MODE_CALLS.map(c => ({ name: c.name, url: `text-to-speech/${VOICES[0]!.id}`, body: { text: `[${c.tone}] ${c.say}`, model_id: 'eleven_v3', language_code: 'de' } })), ...EMOTES.flatMap(e => [
  { name: `emote-${e.name}`, url: 'sound-generation', body: { text: e.prompt, duration_seconds: e.sec, prompt_influence: 0.5, model_id: 'eleven_text_to_sound_v2', loop: false } },
  ...EMOTE_VOICES.map(v => ({ name: `spruch-${e.name}-${v}`, url: `text-to-speech/${VOICES[v - 1]!.id}`, body: { text: `[${e.tone}] ${e.say}`, model_id: 'eleven_v3', language_code: 'de' } })),
])];

const [keyFile, ...only] = process.argv.slice(2);
const unknown = only.filter(n => n !== 'alle' && !JOBS.some(j => j.name === n));
if (unknown.length) throw new Error(`Unbekannt: ${unknown.join(', ')}`);
const key = keyFile && keyFile !== '-' ? (await Bun.file(keyFile).text()).trim() : process.env.ELEVENLABS_API_KEY;
if (!key) throw new Error('Kein ElevenLabs-Key angegeben');
mkdirSync(DIR, { recursive: true });
const path = (name: string) => `${DIR}/${name}.mp3`;

async function generate(j: Job): Promise<void> {
  const res = await fetch(`https://api.elevenlabs.io/v1/${j.url}?output_format=mp3_44100_128`, {
    method: 'POST', headers: { 'xi-api-key': key!, 'Content-Type': 'application/json' }, body: JSON.stringify(j.body),
  });
  if (!res.ok) throw new Error(`${j.name}: ${res.status} ${(await res.text()).slice(0, 300)}`);
  console.log(`ok ${j.name} ${await Bun.write(path(j.name), await res.arrayBuffer())} Bytes`);
}

const queue = JOBS.filter(j => (only.includes('alle') || (only.length ? only.includes(j.name) : !existsSync(path(j.name)))));
let failed = false;
// Beim ersten Fehler keine weiteren Anfragen starten: meist stimmt dann der Key oder das Guthaben nicht
// Das Abo erlaubt höchstens 3 Anfragen gleichzeitig
await Promise.all([0, 1].map(async () => {
  for (let j; !failed && (j = queue.shift());) await generate(j).catch(e => { failed = true; console.error(String(e)); });
}));

// ---- Verzeichnis für den Client ----

const files = JOBS.map(j => j.name).filter(n => existsSync(path(n)));
await Bun.write(`${DIR}/index.ts`, `/** Erzeugt von scripts/sounds.ts, nicht von Hand ändern. */
${files.map((n, i) => `import s${i} from './${n}.mp3';`).join('\n')}

/** Adresse jeder Tondatei */
export const SOUND_FILES = {
${files.map((n, i) => `  '${n}': s${i},`).join('\n')}
} as const;
export type SoundName = keyof typeof SOUND_FILES;
`);

// ---- Probeseite ----

const data: Record<string, string> = {};
for (const j of JOBS) if (existsSync(path(j.name))) data[j.name] = Buffer.from(await Bun.file(path(j.name)).arrayBuffer()).toString('base64');
let html = '', group = '';
for (const s of SOUNDS) {
  if (!data[s.name]) continue;
  if (s.group !== group) html += `<h2>${group = s.group}</h2>`;
  const button = (label: string, ...names: string[]) => `<button data-play="${names.join(' ')}">${label}</button>`;
  html += `<div><b>${s.name}</b><span>${s.when}${s.say ? `<br><i>„${s.say}“</i>` : ''}</span><p>${s.say ? VOICES.map((v, i) => button(v.label, s.name, `ansage-${s.name}-${i + 1}`)).join('') + button('Nur Sound', s.name) : button('Abspielen', s.name)}</p></div>`;
}
html += '<h2>Spielwahl</h2>';
for (const c of MODE_CALLS) if (data[c.name]) html += `<div><b>${c.name}</b><span>${c.when}<br><i>„${c.say}“</i></span><p><button data-play="du-bist-fertig ${c.name}">Abspielen</button></p></div>`;
html += '<h2>Emotes</h2>';
for (const e of EMOTES) if (data[`emote-${e.name}`]) html += `<div><b>${e.name}</b><span>${e.when}<br><i>„${e.say}“</i></span><p>${EMOTE_VOICES.map(v => `<button data-play="emote-${e.name} spruch-${e.name}-${v}">${VOICES[v - 1]!.label}</button>`).join('')}<button data-play="emote-${e.name}">Nur Sound</button></p></div>`;
/** Läuft im Browser: gleicht Lautstärke an und überspringt Stille am Anfang */
const player = `
const DATA = ${JSON.stringify(data)}, LOOPS = ${JSON.stringify(SOUNDS.filter(s => s.loop).map(s => s.name))}, cache = {};
let ac, playing = [], active = null;
async function load(name) {
  if (cache[name]) return cache[name];
  const buf = await ac.decodeAudioData(Uint8Array.from(atob(DATA[name]), c => c.charCodeAt(0)).buffer), d = buf.getChannelData(0), win = 2205;
  let peak = 0, loud = 0;
  for (const v of d) peak = Math.max(peak, Math.abs(v));
  for (let i = 0; i < d.length; i += win) { let q = 0; for (let k = i; k < Math.min(i + win, d.length); k++) q += d[k] * d[k]; loud = Math.max(loud, Math.sqrt(q / win)); }
  const loop = LOOPS.includes(name), gain = Math.min((loop ? 0.05 : 0.28) / loud, 0.95 / peak, 10);
  return cache[name] = { buf, loop, gain, start: loop ? 0 : Math.max(0, d.findIndex(v => Math.abs(v) > peak * 0.08) / buf.sampleRate - 0.005) };
}
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-play]');
  if (!b) return;
  ac ??= new AudioContext(); await ac.resume();
  for (const p of playing) p.stop();
  playing = [];
  if (active === b && LOOPS.includes(b.dataset.play)) { active = null; return; }
  active = b;
  const names = b.dataset.play.split(' '), all = await Promise.all(names.map(load));
  playing = all.map((s, i) => {
    const src = ac.createBufferSource(), g = ac.createGain();
    src.buffer = s.buf; src.loop = s.loop; g.gain.value = s.gain * (all.length > 1 && i === 0 ? 0.6 : 1);
    src.connect(g).connect(ac.destination); src.start(ac.currentTime + i * 0.2, s.start);
    return src;
  });
});`;
await Bun.write(`${PREVIEW}/index.html`, `<!doctype html><html lang="de"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Scheißkopf: Sounds</title>
<style>body{font:16px/1.4 system-ui;background:#1b1626;color:#f3e6c8;max-width:900px;margin:32px auto;padding:0 16px}h2{color:#eda63a;margin:32px 0 4px}div{display:grid;grid-template-columns:190px 1fr auto;gap:16px;align-items:center;padding:8px 0;border-bottom:1px solid #3b2f4a}p{margin:0;display:flex;gap:6px;flex-wrap:wrap}button{font:inherit;padding:8px 14px;border:0;border-radius:6px;background:#eda63a;color:#1b1626;cursor:pointer}button+button{background:#3b2f4a;color:#f3e6c8}button:hover{filter:brightness(1.15)}@media(max-width:700px){div{grid-template-columns:1fr;gap:4px}}</style>
<h1>Scheißkopf: Sounds</h1>${html}<script>${player}</script></html>`);
if (failed) process.exit(1);
