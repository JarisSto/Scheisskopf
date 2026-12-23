import * as THREE from 'three';

/**
 * Bühne: Die Szene wird klein gerendert und pixelgenau vergrößert.
 * Alle Koordinaten im Client sind Spielpixel, Ursprung oben links.
 */
THREE.ColorManagement.enabled = false;
const DIST = 700;

/** Größe in Spielpixeln; scale = Gerätepixel pro Spielpixel, tap = fingergroße Knopfhöhe im Hochformat */
export const size = { W: 640, H: 360, scale: 2, dpr: 1, tall: false, tap: 36 };

const renderer = new THREE.WebGLRenderer({ antialias: false });
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
renderer.setPixelRatio(1);
export const canvas = renderer.domElement;
export const scene = new THREE.Scene();
/**
 * Alles, was auf dem Tisch liegt. Schrägprojektion: Höhe über dem Tisch schiebt nach oben. So sieht man die
 * Vorderkante der Karten, ihre Bilder bleiben aber unverzerrt auf dem Pixelraster.
 */
export const SLANT = 2 / 3;
export const board = new THREE.Group();
board.matrixAutoUpdate = false;
board.matrix.elements[9] = SLANT;
scene.add(board);
const cam = new THREE.PerspectiveCamera(30, 1, 50, 3000);
const target = new THREE.WebGLRenderTarget(2, 2, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
const VS = 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}';
const quad = new THREE.PlaneGeometry(2, 2), flat = new THREE.Camera();
export function pass<U extends Record<string, THREE.IUniform>>(frag: string, uniforms: U) {
  const passScene = new THREE.Scene(), material = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false });
  const mesh = new THREE.Mesh(quad, material); mesh.frustumCulled = false; passScene.add(mesh); return { scene: passScene, uniforms, mesh };
}
const blit = pass('varying vec2 v; uniform sampler2D t; void main(){gl_FragColor=vec4(texture2D(t,v).rgb,1.);}', { t: { value: target.texture } });

/** 2D-Ebene für Text und Knöpfe, liegt in derselben Auflösung über der Szene */
const uiCanvas = document.createElement('canvas');
export const ui = uiCanvas.getContext('2d')!;
let uiTex = new THREE.CanvasTexture(uiCanvas);
const uiMat = new THREE.MeshBasicMaterial({ transparent: true, depthTest: false, depthWrite: false });
const uiMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), uiMat);
uiMesh.renderOrder = 1e5;
scene.add(uiMesh);

function resize(): void {
  const dpr = window.devicePixelRatio || 1;
  const dw = Math.max(200, innerWidth * dpr), dh = Math.max(200, innerHeight * dpr), tall = dh > dw * 1.1;
  const scale = Math.max(1, Math.floor(tall ? Math.min(dw / 270, dh / 460) : Math.min(dw / 440, dh / 290)));
  const W = Math.ceil(dw / scale / 2) * 2, H = Math.ceil(dh / scale / 2) * 2;
  Object.assign(size, { W, H, scale, dpr, tall, tap: Math.max(34, Math.min(46, Math.round((44 * dpr) / scale))) });

  renderer.setSize(W * scale, H * scale, false);
  canvas.style.width = `${(W * scale) / dpr}px`;
  canvas.style.height = `${(H * scale) / dpr}px`;
  target.setSize(W, H);
  cam.aspect = W / H;
  cam.fov = (2 * Math.atan(H / 2 / DIST) * 180) / Math.PI;
  cam.position.z = DIST;
  cam.updateProjectionMatrix();

  uiCanvas.width = W; uiCanvas.height = H; uiMesh.scale.set(W, H, 1);
  uiTex.dispose();
  uiTex = new THREE.CanvasTexture(uiCanvas);
  uiTex.magFilter = uiTex.minFilter = THREE.NearestFilter;
  uiTex.generateMipmaps = false;
  uiMat.map = uiTex; uiMat.needsUpdate = true;
}
addEventListener('resize', resize);
resize();

export function render(shake: number): void {
  const jitter = () => Math.round((Math.random() * 2 - 1) * shake);
  cam.position.x = jitter(); cam.position.y = jitter();
  uiMesh.position.set(cam.position.x, cam.position.y, 0);
  uiTex.needsUpdate = true;
  renderer.setRenderTarget(target); renderer.render(scene, cam);
  renderer.setRenderTarget(null); renderer.render(blit.scene, flat);
  // Bildschirmwechsel oder Browserzoom melden sich nicht immer per resize
  if ((window.devicePixelRatio || 1) !== size.dpr) resize();
}
