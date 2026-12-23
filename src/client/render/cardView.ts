import * as THREE from 'three';
import { type Card, SPECIAL } from '../../shared/cards.ts';
import { BACK, face, type Faces, type FaceStyle } from './cardFaces.ts';
import { C } from './palette.ts';
import { app, calm } from '../app.ts';
import { settings } from '../settings.ts';
import { board, size, SLANT } from './stage.ts';

export interface Target {
  x: number; y: number;
  /** Zeichenreihenfolge */
  o: number;
  /** Höhe der Unterlage über dem Tisch */
  z?: number;
  /** Dicke der Karte */
  th?: number;
  s?: number; rx?: number; ry?: number; rz?: number;
  dim?: boolean; slow?: boolean; vis?: boolean;
  /** Stärke des Schattens, 0 bis 1 */
  shade?: number;
  /** Fällt auf den Stapel, prallt ab und wackelt aus */
  bounce?: boolean;
  /** Leuchtender Rand */
  glow?: boolean;
  /** Karte verbrennt und verschwindet */
  burn?: boolean;
  /** Ausblenden, sobald die Karte angekommen ist */
  hideRest?: boolean;
  /** Ruhelage für die Mausabfrage, wenn die Karte angehoben ist */
  baseY?: number;
}

const FLYING = 3000; // Karten in Bewegung liegen über allen anderen
const BURN_TIME = 0.75;
/** Dicke einer Karte. In der Schrägansicht ist ihre Kante damit 2 Pixel hoch, bei den kleinen Karten 1. */
export const THICK = 3;
const GRAVITY = 900, FLIGHT = 60, SHADOW = 0.32;
const geo = new THREE.PlaneGeometry(48, 64), glowGeo = new THREE.PlaneGeometry(52, 68);
const mesh = (o: THREE.MeshBasicMaterialParameters = {}, g: THREE.BufferGeometry = geo) =>
  new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: BACK.big, transparent: true, depthTest: false, depthWrite: false, ...o }));

/** Kante rundherum, folgt den abgeschrägten Ecken des Kartenbilds. Licht kommt von oben links. */
const sideGeo = (() => {
  const outline = [[-22, -32], [22, -32], [24, -30], [24, 30], [22, 32], [-22, 32], [-24, 30], [-24, -30]] as const;
  const pos: number[] = [], uv: number[] = [], light: number[] = [], index: number[] = [];
  outline.forEach(([x, y], i) => {
    const [x2, y2] = outline[(i + 1) % outline.length]!, n = i * 4, len = Math.hypot(x2 - x, y2 - y), nx = (y2 - y) / len, ny = -(x2 - x) / len;
    pos.push(x, y, -0.5, x2, y2, -0.5, x2, y2, 0.5, x, y, 0.5);
    for (const [u, v] of [[x, y], [x2, y2], [x2, y2], [x, y]] as const) uv.push(u / 48 + 0.5, v / 64 + 0.5);
    for (let k = 0; k < 4; k++) light.push(0.84 - nx * 0.12 + ny * 0.08);
    index.push(n, n + 1, n + 2, n, n + 2, n + 3);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('light', new THREE.Float32BufferAttribute(light, 1)); g.setIndex(index);
  return g;
})();

/** Verbrennen: löst die Karte in groben Pixeln von unten her auf */
const BURN = (uv: string) => `if(burn>0.){
          vec2 cell=floor(${uv}*vec2(24.,32.));
          float n=fract(sin(dot(cell,vec2(12.9898,78.233)))*43758.5453)*.32+${uv}.y*.68-burn*1.25;
          if(n<-.2)diffuseColor.a=0.;
          else if(n<-.13)diffuseColor.rgb=vec3(.48,.12,.24);
          else if(n<-.06)diffuseColor.rgb=vec3(.93,.65,.23);
          else if(n<0.)diffuseColor.rgb=vec3(.96,.9,.76);
        }`;

const sideMaterial = (fx: Fx) => new THREE.ShaderMaterial({
  transparent: true, depthTest: false, depthWrite: false,
  uniforms: { burn: fx.burn, paper: { value: new THREE.Color(C.cream) }, bright: { value: 1 } },
  vertexShader: 'attribute float light;varying float l;varying vec2 p;void main(){l=light;p=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `varying float l;varying vec2 p;uniform float burn,bright;uniform vec3 paper;
    void main(){vec4 diffuseColor=vec4(paper*l*bright,1.);${BURN('p')}gl_FragColor=diffuseColor;}`,
});

interface Fx { sheen: { value: number }; burn: { value: number } }

/** Erweitert das Kartenmaterial um Glanzstreifen und Verbrennen */
function withFx(m: THREE.MeshBasicMaterial, fx: Fx): void {
  m.onBeforeCompile = shader => {
    shader.uniforms.sheen = fx.sheen; shader.uniforms.burn = fx.burn;
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', 'uniform float sheen,burn;\nvoid main() {')
      .replace('#include <map_fragment>', `#include <map_fragment>
        float b=vMapUv.x+vMapUv.y*.45-sheen;
        if((b>0.&&b<.16)||(b>.22&&b<.27))diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.,.97,.86),.5);
        ${BURN('vMapUv')}`);
  };
}

let made = 0;

/** Eine Karte auf dem Bildschirm, ein flacher Quader. Sie federt zu ihrem Ziel, das jedes Bild neu gesetzt wird. */
export class CardView {
  target: Target | null = null;
  delay = 0;
  ry = Math.PI; rz = 0; rx = 0; s = 1;
  /** Von einer Bombe weggeschleudert */
  blast = false;
  /** Höhe der Unterseite über dem Tisch */
  z = 0;
  /** Aufprall in diesem Bild, sonst 0 */
  impact = 0;
  private vx = 0; private vy = 0; private vz = 0;
  /** Nachwackeln nach dem Aufprall */
  private wx = 0; private wy = 0; private wvx = 0; private wvy = 0;
  private flying = false;
  /** Höhe der Fläche unter der Karte, darauf liegt der Schatten */
  private ground = 0;
  private th = THICK;
  private shade = 1;
  /** Kanten abwechselnd hell und dunkel, damit man im Stapel die Lagen sieht */
  private tone = made++ % 2 ? 1 : 0.78;
  private bright = 1;
  private special = false;
  /** Versatz in Sekunden, damit sich nicht alle Karten gleichzeitig bewegen */
  private phase = (made * 1.37) % 60;
  private glowing = false;
  private faces: Faces | null = null;
  private fx: Fx = { sheen: { value: 9 }, burn: { value: 0 } };
  private group = new THREE.Group();
  private front = mesh();
  private back = mesh();
  private side = new THREE.Mesh(sideGeo, sideMaterial(this.fx));
  private glow = mesh({ map: null, color: C.amber }, glowGeo);
  private shadow = mesh({ color: 0x000000, opacity: SHADOW, side: THREE.DoubleSide });

  constructor(public x: number, public y: number, card?: Card, style?: FaceStyle) {
    this.back.rotation.y = Math.PI;
    withFx(this.front.material, this.fx); withFx(this.back.material, this.fx);
    this.group.add(this.glow, this.front, this.back, this.side);
    board.add(this.shadow, this.group);
    if (card) this.learn(card, style);
  }

  /** Verbrennt schon oder ist verbrannt */
  get burning(): boolean { return this.fx.burn.value > 0; }

  /** Bild merken, sobald die Karte bekannt ist */
  learn(card: Card, style: FaceStyle = 'special'): void {
    if (this.faces || !card.r) return;
    this.faces = face(card, style);
    this.special = style === 'trump' || (style === 'special' && (SPECIAL.has(card.r) || card.r === 7 || card.r === 8));
  }

  /** Glanzstreifen einmal über die Karte laufen lassen */
  shine(): void { if (settings.effects && this.fx.sheen.value > 1.6) this.fx.sheen.value = -0.3; }

  /** Stoß von einer Karte, die daneben oder darauf landet */
  jolt(v: number): void { this.vz += v; this.wobble(v); }

  private wobble(v: number): void {
    if (calm || !settings.effects) return;
    const a = Math.random() * Math.PI * 2;
    this.wvx += Math.cos(a) * v * 0.012; this.wvy += Math.sin(a) * v * 0.012;
  }

  /** Ohne Bewegung ans Ziel */
  snap(): void {
    const t = this.target;
    if (!t) return;
    this.x = t.x; this.y = t.y; this.vx = this.vy = this.vz = this.wx = this.wy = this.wvx = this.wvy = this.delay = 0;
    this.z = this.ground = t.z ?? 0; this.th = t.th ?? THICK; this.shade = t.shade ?? 1;
    this.s = t.s ?? 1; this.rx = t.rx ?? 0; this.ry = t.ry ?? 0; this.rz = t.rz ?? 0;
    if (t.burn) this.fx.burn.value = 1;
  }

  step(dt: number, now: number): void {
    const t = this.target;
    if (!t) return;
    const s = t.s ?? 1, rz = t.rz ?? 0, base = t.z ?? 0;
    this.impact = 0;
    let far = Math.hypot(t.x - this.x, t.y - this.y);
    if (now >= this.delay) {
      const w = t.slow ? 6 : 17, k = 1 - Math.exp(-dt * 13);
      this.vx += ((t.x - this.x) * w * w - this.vx * 1.7 * w) * dt; this.vy += ((t.y - this.y) * w * w - this.vy * 1.7 * w) * dt;
      this.x += this.vx * dt; this.y += this.vy * dt;
      far = Math.hypot(t.x - this.x, t.y - this.y);
      this.s += (s - this.s) * k;
      // Im Flug neigt sich die Karte in Flugrichtung
      const lean = (v: number) => (calm || !settings.effects || far < 14 ? 0 : Math.max(-500, Math.min(500, v)) * 0.0007);
      this.ry += ((t.ry ?? 0) + lean(this.vx) - this.ry) * k; this.rx += ((t.rx ?? 0) + lean(this.vy) - this.rx) * k;
      this.th += ((t.th ?? THICK) - this.th) * k; this.ground += (base - this.ground) * k; this.shade += ((t.shade ?? 1) - this.shade) * k;
      this.fall(dt, far, base, t);
      this.rz += (rz - Math.max(-600, Math.min(600, this.vx)) * 0.0005 - this.rz) * k;
      this.bright += ((t.dim ? 0.5 : 1) - this.bright) * k;
      if (t.burn) this.fx.burn.value = Math.min(1, this.fx.burn.value + dt / BURN_TIME);
    }
    if (this.fx.sheen.value < 9) this.fx.sheen.value = this.fx.sheen.value > 1.6 ? 9 : this.fx.sheen.value + dt * 3.6;
    // In Ruhe genau auf dem Pixelraster einrasten
    const rest = far < 0.6 && Math.hypot(this.vx, this.vy) < 20;
    if (rest) { this.x = t.x; this.y = t.y; this.vx = this.vy = 0; if (Math.abs(s - this.s) < 0.01) this.s = s; }
    if (Math.abs(this.rz - rz) < 0.006) this.rz = rz;
    this.glowing = !!t.glow;
    const gone = this.fx.burn.value >= 1;
    this.place(!gone && (rest ? !t.hideRest && t.vis !== false : true), t.o + (far > 14 && !t.burn ? FLYING : 0), this.fx.burn.value < 0.3);
  }

  /** Bogen über den Tisch, dann freier Fall bis zum Aufprall */
  private fall(dt: number, far: number, base: number, t: Target): void {
    // Federndes Auspendeln der Neigung
    this.wvx -= (this.wx * 900 + this.wvx * 13) * dt; this.wvy -= (this.wy * 900 + this.wvy * 13) * dt;
    this.wx += this.wvx * dt; this.wy += this.wvy * dt;
    if (Math.abs(this.wx) + Math.abs(this.wy) < 0.002 && Math.abs(this.wvx) + Math.abs(this.wvy) < 0.05) this.wx = this.wy = this.wvx = this.wvy = 0;
    if (far > 14) {
      this.flying = true; this.vz = 0;
      this.z += (base + 10 + Math.min(1, far / 140) * FLIGHT - this.z) * (1 - Math.exp(-dt * 14));
      return;
    }
    // Solange die Karte schräg steht, berührt schon eine Kante die Unterlage
    const tilt = (a: number, half: number) => Math.abs(Math.sin(a)) * half * this.s;
    const floor = base + tilt(this.rx - (t.rx ?? 0) + this.wx, 32) + tilt(this.ry - (t.ry ?? 0) + this.wy, 24);
    this.vz -= GRAVITY * dt; this.z += this.vz * dt;
    if (this.z > floor) return;
    this.z = floor;
    const hit = -this.vz;
    this.vz = 0;
    if (this.flying) {
      this.flying = false; this.impact = hit;
      if (t.bounce) { this.wobble(hit); if (!calm && settings.effects) this.vz = hit * 0.35; }
      if (this.special && this.s > 0.9 && Math.abs(t.ry ?? 0) < 1) this.shine();
    }
  }

  place(visible: boolean, order: number, shadow = true): void {
    this.group.visible = visible;
    this.shadow.visible = visible && shadow && this.shade > 0.02;
    if (!visible) return;
    const mini = this.s < 0.75, kind = mini ? 'mini' : 'big';
    const faces = this.faces ?? BACK, still = mini || calm || !settings.effects || Math.cos(this.ry) <= 0;
    this.front.material.map = (still ? null : faces.moving?.(app.now + this.phase)) ?? faces[kind];
    this.back.material.map = BACK[kind];
    this.front.material.color.setScalar(this.bright); this.back.material.color.setScalar(this.bright);
    this.side.material.uniforms.bright!.value = this.bright * this.tone;
    this.glow.visible = this.glowing;
    this.front.position.z = this.th / 2; this.back.position.z = -this.th / 2; this.side.scale.z = this.th;
    const x = this.x - size.W / 2, y = size.H / 2 - this.y, rx = this.rx + this.wx, ry = this.ry + this.wy;
    // Gerade liegende Karten so rücken, dass ihr Bild genau auf dem Pixelraster sitzt
    const up = (this.z + this.th * this.s) * SLANT, snap = this.rz === 0 && Math.abs(rx) < 0.01 && Math.abs(Math.sin(ry)) < 0.01 ? Math.round(up) - up : 0;
    this.group.position.set(x, y + snap, this.z + (this.th * this.s) / 2);
    this.group.rotation.set(rx, ry, this.rz);
    this.group.scale.setScalar(this.s);
    // Der Schatten liegt flach auf der Unterlage und rückt mit der Höhe weiter weg
    const t = this.target, drop = (mini ? 1 : 2) + Math.max(0, this.z - this.ground) * 0.3, flat = Math.abs(t?.ry ?? 0) < 1;
    this.shadow.position.set(x + drop, y - drop, this.ground);
    this.shadow.rotation.set(t?.burn ? 0 : t?.rx ?? 0, flat ? t?.ry ?? 0 : 0, this.rz);
    this.shadow.scale.set(this.s * Math.max(0.1, Math.abs(Math.cos(ry))), this.s * Math.max(0.1, Math.abs(Math.cos(rx))), 1);
    this.shadow.material.opacity = SHADOW * this.shade;
    this.front.renderOrder = this.back.renderOrder = this.side.renderOrder = order; this.glow.renderOrder = order - 0.2; this.shadow.renderOrder = order - 0.5;
  }

  dispose(): void {
    board.remove(this.group, this.shadow);
    for (const m of [this.front, this.back, this.shadow, this.glow, this.side]) m.material.dispose();
  }
}
