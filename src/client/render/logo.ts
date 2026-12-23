import * as THREE from 'three';
import { calm } from '../app.ts';
import { settings } from '../settings.ts';
import { ART } from './art.ts';
import { GLYPHS } from './font.ts';
import { C, shade } from './palette.ts';
import { coarse, size } from './stage.ts';
import { mouse } from './widgets.ts';

/**
 * Titel im Menü als echte Geometrie: Jeder Pixel der Schrift wird ein Klotz, die Außenkanten sind abgeschrägt
 * und fangen das Licht. Dazu ein Glanzstreifen mit Lensflare und kleines Funkeln an den Ecken.
 * Maßeinheit der Buchstaben ist ein Schriftpixel, `k` macht daraus Spielpixel.
 */
export interface LogoSpec {
  lines: string[];
  /** Ab diesem Buchstaben (über alle Zeilen gezählt) bernsteinfarben */
  split: number;
  /** Mitte des Schriftzugs in Spielpixeln */
  x: number; y: number;
  /** Spielpixel pro Schriftpixel */
  k: number;
  /** Mitte und Klotzgröße des Kopfes */
  head: { x: number; y: number; k: number };
  /** Sekunden seit dem Öffnen des Menüs */
  shown: number;
}

const DEPTH = 1.5, BEVEL = 0.28, LINE = 9;
export const lineW = (s: string) => [...s].reduce((sum, ch) => sum + GLYPHS[ch]!.w + 1, -1);
export const logoH = (lines: number) => lines * LINE - 2;

const light = { sweep: { value: -1e4 }, band: { value: 6 } };
const solid = new THREE.ShaderMaterial({
  uniforms: light,
  vertexShader: `
    attribute vec3 color; varying vec3 c,n,w;
    void main(){c=color;n=normalize(mat3(modelMatrix)*normal);vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}`,
  fragmentShader: `
    varying vec3 c,n,w; uniform float sweep,band;
    void main(){
      vec3 N=normalize(n),V=normalize(cameraPosition-w),L=normalize(vec3(-.45,.75,.6));
      float d=dot(N,L),s=pow(max(dot(N,normalize(L+V)),0.),24.);
      vec3 col=c*(.62+.62*floor(max(d,0.)*6.+.5)/6.)+vec3(1.,.93,.75)*step(.35,s)*.3;
      float x=abs(w.x+w.y*.5-sweep);
      col=mix(col,vec3(1.,.98,.9),x<band?.9:x<band*2.?.35:0.);
      gl_FragColor=vec4(col,1.);
    }`,
});

class Builder {
  private pos: number[] = []; private col: number[] = [];
  private c = new THREE.Color();
  tri(a: number[], b: number[], d: number[], col: string): void {
    this.c.set(col); this.pos.push(...a, ...b, ...d);
    for (let i = 0; i < 3; i++) this.col.push(this.c.r, this.c.g, this.c.b);
  }
  /** Ecken gegen den Uhrzeigersinn, von außen gesehen */
  quad(a: number[], b: number[], c: number[], d: number[], col: string): void { this.tri(a, b, c, col); this.tri(a, c, d, col); }
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, col: string): void {
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], col);
    this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], col);
    this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], col);
    this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], col);
    this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], col);
    this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], col);
  }
  mesh(): THREE.Mesh {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.computeVertexNormals(); // ohne Index: jede Fläche bekommt ihre eigene Normale
    return new THREE.Mesh(g, solid);
  }
}

function letterMesh(ch: string, col: string): THREE.Mesh {
  const g = GLYPHS[ch]!, b = new Builder();
  const on = (x: number, y: number) => x >= 0 && x < g.w && y >= 0 && y < 7 && !!(g.rows[y]! & (16 >> (x + g.l)));
  for (let y = 0; y < 7; y++) for (let x = 0; x < g.w; x++) {
    if (!on(x, y)) continue;
    const X = x - g.w / 2, Y = 3.5 - y - 1, face = y < 3 ? shade(col, 0.25) : y > 4 ? shade(col, -0.12) : col;
    // Vorderseite als 3×3 Felder: Punkte auf einer Außenkante liegen tiefer, so entsteht die Schräge
    const at = [0, BEVEL, 1 - BEVEL, 1];
    const point = (i: number, j: number) => {
      const dx = i === 0 ? -1 : i === 3 ? 1 : 0, dy = j === 0 ? 1 : j === 3 ? -1 : 0; // j zählt nach oben, y nach unten
      const edge = (dx && !on(x + dx, y)) || (dy && !on(x, y + dy)) || (dx && dy && !on(x + dx, y + dy));
      return [X + at[i]!, Y + at[j]!, edge ? DEPTH - BEVEL : DEPTH];
    };
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
      const p = point(i, j), q = point(i + 1, j), r = point(i + 1, j + 1), s = point(i, j + 1);
      // Der Knick läuft immer von der Ecke nach innen
      if ((i === 2) !== (j === 2) && i !== 1 && j !== 1) { b.tri(p, q, s, face); b.tri(q, r, s, face); } else b.quad(p, q, r, s, face);
    }
    const z = DEPTH - BEVEL, side = shade(col, -0.45);
    if (!on(x - 1, y)) b.quad([X, Y, -DEPTH], [X, Y, z], [X, Y + 1, z], [X, Y + 1, -DEPTH], side);
    if (!on(x + 1, y)) b.quad([X + 1, Y, z], [X + 1, Y, -DEPTH], [X + 1, Y + 1, -DEPTH], [X + 1, Y + 1, z], side);
    if (!on(x, y - 1)) b.quad([X, Y + 1, z], [X + 1, Y + 1, z], [X + 1, Y + 1, -DEPTH], [X, Y + 1, -DEPTH], side);
    if (!on(x, y + 1)) b.quad([X, Y, -DEPTH], [X + 1, Y, -DEPTH], [X + 1, Y, z], [X, Y, z], side);
    // Etwas größere Platte dahinter gibt den dunklen Rand
    const o = 0.42;
    b.box(X - o, Y - o, -DEPTH - 0.6, X + 1 + o, Y + 1 + o, 0, C.brown);
  }
  return b.mesh();
}

/** Der Kopf als Klotzfigur: jede Zeile des Pixelbilds wird rund, Gesicht und Glanzpunkte liegen vorn auf */
function headMesh(): THREE.Mesh {
  const b = new Builder(), rows = ART.head, face: Record<string, string> = { o: C.amber, w: C.cream, k: C.ink };
  rows.forEach((row, j) => {
    const l = row.search(/[^.]/), r = row.length - 1 - [...row].reverse().join('').search(/[^.]/), half = (r - l + 1) / 2, mid = l + half;
    [...row].forEach((ch, i) => {
      if (ch === '.') return;
      const d = Math.max(0.5, Math.round(Math.sqrt(Math.max(0, half ** 2 - (i + 0.5 - mid) ** 2)) * 0.85)), X = i - 8, Y = rows.length / 2 - j - 1;
      b.box(X, Y, -d, X + 1, Y + 1, d, C.copper);
      if (face[ch]) b.box(X, Y, d, X + 1, Y + 1, d + 0.15, face[ch]);
    });
  });
  return b.mesh();
}

/** Leuchtende Fläche. kind 0 = Stern mit waagerechtem Streifen, 1 = Linsenfleck */
function glow(col: string, kind: 0 | 1) {
  const uniforms = { col: { value: new THREE.Color(col) }, a: { value: 0 } };
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms, transparent: true, depthTest: false, depthWrite: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
    vertexShader: 'varying vec2 p;void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec2 p; uniform vec3 col; uniform float a;
      float b2(vec2 q){q=mod(floor(q),2.);return q.x*2.+q.y*3.-q.x*q.y*4.;}
      void main(){
        float r=length(p),f=max(0.,1.-r);
        ${kind ? 'float i=r<1.?.35+.65*smoothstep(.72,.95,r):0.; vec3 c=col;'
          : `vec2 q=abs(p); float i=f*f*f*.55+f*(.035/(q.y+.03)+.022/(q.x+.03)+.012/(abs(q.x-q.y)+.04)*f);
        vec3 c=mix(col,vec3(1.),clamp(i-.4,0.,1.));`}
        // Harte Helligkeitsstufen, dazwischen ein 4×4-Raster
        float dither=(b2(gl_FragCoord.xy)*4.+b2(gl_FragCoord.xy*.5)+.5)/16.;
        gl_FragColor=vec4(c*floor(min(1.,i)*a*6.+dither)/6.,0.);
      }`,
  }));
  m.visible = false; coarse.scene.add(m);
  return (x: number, y: number, w: number, h: number, alpha: number) => {
    m.visible = alpha > 0.01; m.position.set(x, y, 0); m.scale.set(w, h, 1); uniforms.a.value = alpha;
  };
}

const root = new THREE.Group(), word = new THREE.Group(), head = headMesh();
root.add(word, head); root.visible = false; coarse.scene.add(root);

const star = glow('#ffd98a', 0), streak = glow('#ffb85a', 0);
/** Linsenflecken auf der Achse durch die Bildmitte: Lage, Größe, Stärke */
const GHOSTS = ([[0.55, 7, 0.16, C.amber], [0.2, 4, 0.2, C.teal], [-0.35, 11, 0.1, C.skin], [-0.8, 18, 0.08, C.teal]] as const).map(([at, r, a, col]) => ({ at, r, a, draw: glow(col, 1) }));
const TWINKLES = Array.from({ length: 5 }, () => glow('#ffe9b8', 0));

interface Letter { mesh: THREE.Mesh; x: number; y: number }
let letters: Letter[] = [], built = '';
const words = new Map<string, Letter[]>();

function build({ lines, split }: LogoSpec): void {
  const key = lines.join('|');
  if (key === built) return;
  built = key; word.clear();
  let made = words.get(key);
  if (!made) {
    made = []; words.set(key, made);
    lines.forEach((line, row) => {
      let x = -lineW(line) / 2;
      for (const ch of line) {
        const w = GLYPHS[ch]!.w;
        made!.push({ mesh: letterMesh(ch, made!.length >= split ? C.amber : C.cream), x: x + w / 2, y: ((lines.length - 1) / 2 - row) * LINE });
        x += w + 1;
      }
    });
  }
  letters = made;
  word.add(...letters.map(l => l.mesh));
}

const clamp = (v: number) => Math.max(0, Math.min(1, v));
/** Kommt an, schießt etwas darüber hinaus */
const settle = (t: number) => 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2;
const random = (n: number) => Math.abs(Math.sin(n * 127.1) * 43758.5453) % 1;
const spot = new THREE.Vector3();
let tiltX = 0, tiltY = 0;

export function hideLogo(): void {
  if (!root.visible) return;
  root.visible = coarse.on = false; tiltX = tiltY = 0;
  hideGlow();
}

function hideGlow(): void {
  for (const draw of [star, streak, ...GHOSTS.map(g => g.draw), ...TWINKLES]) draw(0, 0, 1, 1, 0);
}

export function drawLogo(spec: LogoSpec): void {
  const { W, H } = size, { k, shown, lines } = spec;
  build(spec);
  root.visible = coarse.on = true;
  coarse.step = k >= 5 ? 2 : 1;
  word.position.set(spec.x - W / 2, H / 2 - spec.y, 0); word.scale.setScalar(k);

  // Wiegt sich langsam und dreht sich etwas zur Maus
  const near = !calm && mouse.x >= 0;
  tiltY += ((near ? (mouse.x / W - 0.5) * 0.5 : 0) - tiltY) * 0.08;
  tiltX += ((near ? (mouse.y / H - 0.5) * 0.25 : 0) - tiltX) * 0.08;
  const sway = calm ? 0 : Math.sin(shown * 0.9);
  word.rotation.set(-0.2 + tiltX + (calm ? 0 : Math.sin(shown * 0.7) * 0.05), sway * 0.16 + tiltY, 0);

  letters.forEach((l, i) => {
    const t = calm ? 1 : clamp((shown - 0.1 - i * 0.05) / 0.5), e = settle(t), bob = calm ? 0 : Math.sin(shown * 2 - i * 0.55) * 0.12 * t;
    l.mesh.position.set(l.x, l.y + (1 - e) * (spec.y + 80) / k + bob, 0);
    l.mesh.rotation.set((1 - e) * -1.2, 0, (1 - t) * (i % 2 ? 0.7 : -0.7));
  });

  const land = calm ? 1 : settle(clamp((shown - 0.55) / 0.5));
  head.position.set(spec.head.x - W / 2, H / 2 - spec.head.y + (1 - land) * (spec.head.y + 60), 0);
  head.scale.setScalar(spec.head.k);
  head.rotation.set(0.12 + tiltX, calm ? -0.35 : (1 - land) * 5 + Math.sin(shown * 1.1) * 0.55 + tiltY, 0);
  root.updateMatrixWorld(true);

  // Alle 5 Sekunden zieht ein Glanz über das Wort, vorn läuft der Lensflare mit
  const half = (Math.max(...lines.map(lineW)) / 2 + 3) * k, high = (logoH(lines.length) / 2) * k, reach = half + high / 2 + 4 * k;
  const p = calm || shown < 1.1 ? -1 : ((shown - 1.1) % 5) / 1.5, cx = word.position.x, cy = word.position.y;
  light.band.value = k * 0.9;
  light.sweep.value = p >= 0 && p <= 1 ? cx + cy * 0.5 - reach + 2 * reach * p : -1e4;
  if (calm || !settings.effects) { hideGlow(); return; }

  const fy = cy + high, fx = light.sweep.value - fy * 0.5, a = p >= 0 && p <= 1 ? clamp((half - Math.abs(fx - cx)) / (half * 0.35)) : 0;
  star(fx, fy, k * 5.5, k * 5.5, a);
  streak(fx, fy, k * 16, k * 1.6, a * 0.6);
  for (const g of GHOSTS) g.draw(fx * g.at, fy * g.at, g.r * (k / 5), g.r * (k / 5), a * g.a);

  // Funkeln an den oberen Ecken zufälliger Buchstaben
  TWINKLES.forEach((draw, i) => {
    const time = shown * 0.55 + i * 0.41, turn = Math.floor(time), t = (time - turn) / 0.45;
    if (shown < 1.4 || t > 1) { draw(0, 0, 1, 1, 0); return; }
    const l = letters[Math.floor(random(turn * 7 + i * 3 + 1) * letters.length)]!, g = GLYPHS[built.replace('|', '')[letters.indexOf(l)]!]!;
    const top = [0, 1, 2, 3, 4].filter(x => g.rows[0]! & (16 >> x)).map(x => x - g.l), right = random(turn + i * 5) > 0.5;
    if (!top.length) return;
    spot.set((right ? top[top.length - 1]! + 1 : top[0]!) - g.w / 2, 3.5, DEPTH);
    l.mesh.localToWorld(spot);
    const s = Math.sin(t * Math.PI), r = k * (1.4 + random(turn + i) * 1.2) * s;
    draw(spot.x, spot.y, r + 0.01, r + 0.01, s);
  });
}
