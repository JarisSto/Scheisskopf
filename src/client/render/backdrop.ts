import * as THREE from 'three';
import { art, SUITS } from './art.ts';
import { C } from './palette.ts';
import { pass, scene, size } from './stage.ts';

/**
 * Der Spieltisch: ein stehendes Pixelbild, das nur bei neuer Fenstergröße neu gemalt wird.
 * Bewegt wird allein, was eine Bedeutung hat: Ring um den Stapel (liegende Karte),
 * Leiste am unteren Rand (du bist dran) und Druckwellen bei großen Zügen.
 */
const bg = pass(`
  varying vec2 v; uniform sampler2D t; uniform vec2 res,pile; uniform vec3 mood,waveCol;
  uniform float ring,power,turn,rail,waveR,waveA;
  void main(){
    vec3 c=texture2D(t,v).rgb;
    vec2 p=vec2(gl_FragCoord.x,res.y-gl_FragCoord.y);
    float d=length(p-pile),felt=step(p.y,rail);
    if(ring>.5&&felt>.5){
      if(d<54.)c+=.018;
      c=mix(c,mood,power*(d<54.?.20:d<66.?.16:d<80.?.08:0.));
      if(d>=54.&&d<56.)c=mix(c,mood,.35+.65*power);
      if(d>=59.&&d<60.)c=mix(c,mood,.2+.3*power);
    }
    if(d<waveR&&d>waveR-22.)c=mix(c,waveCol,waveA*(d>waveR-5.?.8:d>waveR-12.?.4:.15));
    float up=rail-p.y;
    if(up>0.&&up<15.)c=mix(c,vec3(.93,.65,.23),turn*(up<4.?.32:up<9.?.18:.08));
    if(up<=0.&&up>-2.)c=mix(c,vec3(.93,.65,.23),turn);
    gl_FragColor=vec4(c,1.);
  }`, {
  t: { value: null as THREE.Texture | null }, res: { value: new THREE.Vector2() }, pile: { value: new THREE.Vector2() },
  mood: { value: new THREE.Color(C.sand) }, waveCol: { value: new THREE.Color() },
  ring: { value: 0 }, power: { value: 0 }, turn: { value: 0 }, rail: { value: 0 }, waveR: { value: 0 }, waveA: { value: 0 },
});
bg.mesh.renderOrder = -10; bg.scene.remove(bg.mesh); scene.add(bg.mesh);

const FELT = ['#12302e', '#163a35', '#1a453c', '#1f5043'];
const WOOD = { base: '#43252a', dark: '#321a22', light: '#50302f' };

function paint(cx: number, cy: number, rail: number): HTMLCanvasElement {
  const { W, H } = size, c = document.createElement('canvas');
  c.width = W; c.height = H;
  const q = c.getContext('2d')!, R = (x: number, y: number, w: number, h: number, col: string) => { q.fillStyle = col; q.fillRect(x, y, w, h); };

  // Filz mit Lichtkegel in klaren Stufen
  R(0, 0, W, H, FELT[0]!);
  [1.02, 0.76, 0.5].forEach((k, i) => {
    const a = W * 0.56 * k, b = H * 0.66 * k;
    for (let y = 0; y < H; y++) {
      const s = 1 - ((y - cy) / b) ** 2;
      if (s > 0) { const w = Math.round(a * Math.sqrt(s)); R(cx - w, y, w * 2, 1, FELT[i + 1]!); }
    }
  });
  // Eingewebtes Muster aus Kartenfarben
  for (let j = 0, y = 14; y < H; y += 26, j++) for (let i = 0, x = j % 2 ? 6 : 22; x < W; x += 32, i++) art(q, SUITS[(i + j) % 4]!, x, y, 1, 'rgba(255,255,255,.04)');

  // Schmaler Holzrahmen mit Messingkante
  const frame = (x: number, y: number, w: number, h: number) => { R(x, y, w, h, WOOD.base); };
  frame(0, 0, W, 3); frame(0, 0, 3, H); frame(W - 3, 0, 3, H);
  R(3, 3, W - 6, 1, C.copper); R(3, 3, 1, H, C.copper); R(W - 4, 3, 1, H, C.copper);
  R(4, 4, W - 8, 2, 'rgba(0,0,0,.25)');

  // Holzablage für die eigenen Karten
  if (rail < H) {
    R(0, rail - 3, W, 3, 'rgba(0,0,0,.28)');
    R(0, rail, W, H - rail, WOOD.base);
    for (let y = rail + 5, row = 0; y < H; y += 19, row++) {
      R(0, y + 18, W, 1, WOOD.dark);
      for (let x = (row * 97) % 170; x < W; x += 170) R(x, y, 1, 18, WOOD.dark);
      for (let i = 0; i < W / 26; i++) {
        const s = Math.abs(Math.sin(i * 12.9 + row * 78.2) * 43758.5) % 1;
        R(Math.floor(s * W), y + 2 + ((i * 5 + row) % 15), 8 + Math.floor(s * 260) % 24, 1, i % 3 ? WOOD.light : WOOD.dark);
      }
    }
    R(0, rail, W, 2, C.copper); R(0, rail + 2, W, 2, C.brown); R(0, rail + 4, W, 1, WOOD.dark);
  }
  return c;
}

const MOODS: Record<number, string> = { 15: C.red, 7: '#5b95dc', 10: C.amber, 8: C.lilac, 2: C.teal };
const goal = new THREE.Color();
let painted = '', waveT = 9, waveSize = 0;

/** Druckwelle vom Spielstapel aus */
export function wave(col: string, reach: number): void { bg.uniforms.waveCol.value.set(col); waveT = 0; waveSize = reach; }

export interface BackdropState {
  dt: number; rank: number; myTurn: boolean;
  /** Mitte des Spielstapels, null im Menü */
  pile: { x: number; y: number } | null;
  /** Ring um den Stapel, nur wo es einen gibt */
  ring: boolean;
  /** Oberkante der Kartenablage */
  rail: number;
}

export function updateBackdrop({ dt, rank, myTurn, pile, ring, rail }: BackdropState): void {
  const { W, H } = size, u = bg.uniforms, x = pile?.x ?? W / 2, y = pile?.y ?? Math.round(H / 2), edge = pile ? rail : H;
  const key = [W, H, x, y, edge].join();
  if (key !== painted) {
    painted = key;
    u.t.value?.dispose();
    const t = new THREE.CanvasTexture(paint(x, y, edge));
    t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false;
    u.t.value = t; u.res.value.set(W, H); u.pile.value.set(x, y); u.rail.value = edge;
  }
  const k = 1 - Math.exp(-dt * 7), m = pile ? MOODS[rank] : undefined;
  u.ring.value = pile && ring ? 1 : 0;
  u.mood.value.lerp(goal.set(m ?? C.sand), k);
  u.power.value += ((m ? 1 : 0) - u.power.value) * k;
  u.turn.value += ((myTurn ? 1 : 0) - u.turn.value) * k;
  waveT += dt / 0.65;
  u.waveA.value = pile && waveT < 1 ? 1 - waveT : 0;
  u.waveR.value = 30 + waveSize * (1 - (1 - Math.min(1, waveT)) ** 2);
}
