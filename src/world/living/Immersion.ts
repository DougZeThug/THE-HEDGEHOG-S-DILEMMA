import * as THREE from 'three';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { clamp } from '../../core/math';

/** A living painting's edge, carried out of the wall: torn (hard and ragged: a film), a soft brush, or a shadow's (no raggedness, a wide fall). */
export type Edge = 'torn' | 'soft' | 'shade';

/** The immersion's uniforms, typed (a fresh set for each pass). */
function immersionUniforms() {
  return {
    tDiffuse: { value: null as THREE.Texture | null },
    uScene: { value: null as THREE.Texture | null },
    uNoise: { value: null as THREE.Texture | null },
    /** Screen uv → painting uv (a homography). */
    uH: { value: new THREE.Matrix3() },
    /** How much of the overlay shows at all (0 = the room untouched, 1 = the painting's own light). */
    uShow: { value: 0 },
    /** The painting's aspect (w / h), for an edge the same width on all sides. */
    uAspect: { value: 16 / 9 },
    /** How wide the ragged edge is, in painting heights. */
    uEdge: { value: 0.05 },
    uSeed: { value: 0 },
    /** 1: the edge torn, its ragged line hard (a film carried out of the wall); 0: a soft brush. */
    uTorn: { value: 0 },
    /** 1: a shadow's edge (Memory VII): no raggedness, a fall twice as wide (a ragged dark slab
     *  read as burnt paper: the reviews of 2026-11-09). */
    uShade: { value: 0 },
    /** The push in: centre (painting uv) and how far (1 = none). */
    uZoom: { value: new THREE.Vector3(0.5, 0.5, 1) },
    /** The part of the painting the render target holds (x0, y0, w, h). */
    uView: { value: new THREE.Vector4(0, 0, 1, 1) },
  };
}

/**
 * Sinking into a living memory (docs/reviews/2026-10-woodland.md). A full-screen pass, after
 * the room is tone-mapped and before the grade (so the room and the memory share one grain and
 * vignette). It draws the memory's painting (its render target) where the painting is on the
 * screen: at first exactly over its place on the wall (the four corners of the wall's quad,
 * projected), then, as `immerse` rises, spreading out from there until it covers the view, and
 * back again. One continuous homography: the wall's painting becomes the world without a cut.
 *
 * Its edge is ragged and soft (the noise the wall's mask uses), or torn (hard: the film), its
 * corners rounded (no corner is ever seen: image 3 has none), wide while it grows, the wall's own
 * painting and pencil showing through it (the creative director's and the skeptic's reviews,
 * 2026-10-18). As it shows, the wall's painting (pigment in the plaster) becomes the painting's own
 * light, at its place, over a second and more; only then does it open out (cinematic and creative
 * reviews, 2026-10-17: the painting's light grows, then its frame; never a pop).
 */
const ImmersionShader = {
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse, uScene, uNoise;
    uniform mat3 uH;
    uniform float uShow, uAspect, uEdge, uSeed, uTorn, uShade;
    uniform vec3 uZoom;
    uniform vec4 uView;
    varying vec2 vUv;
    void main(){
      vec4 room = texture2D(tDiffuse, vUv);
      if (uShow <= 0.0) { gl_FragColor = room; return; }
      vec3 h = uH * vec3(vUv, 1.0);
      if (h.z <= 0.0) { gl_FragColor = room; return; }
      vec2 q = h.xy / h.z;
      // Distance in from the painting's nearest edge, in painting heights (its corners rounded as
      // wide as the edge), made ragged.
      float dx = min(q.x, 1.0 - q.x) * uAspect, dy = min(q.y, 1.0 - q.y);
      float rr = uEdge * 1.2;
      float e = (dx < rr && dy < rr) ? rr - length(vec2(rr - dx, rr - dy)) : min(dx, dy);
      float n = texture2D(uNoise, q * vec2(uAspect, 1.0) * 1.7 + uSeed).r;
      float n2 = texture2D(uNoise, q * vec2(uAspect, 1.0) * 6.3 - uSeed).r;
      e += ((n - 0.5) * uEdge * 1.1 + (n2 - 0.5) * uEdge * 0.35) * (1.0 - 0.85 * uShade);
      // (Torn: the same ragged line, its fall a fifth as wide. The film's plate is dark at its
      // edges; mixed into white plaster over the soft brush, its grey billows read as smoke, and
      // going back as burnt paper: the cinematic director's review of "Almost", 2026-10-21.)
      float colour = mix(smoothstep(uEdge * 0.35, uEdge * 1.2, e), smoothstep(uEdge * 0.62, uEdge * 0.78, e), uTorn);
      colour = mix(colour, smoothstep(0.0, uEdge * 2.0, e), uShade);
      vec2 qc = clamp(uZoom.xy + (q - uZoom.xy) / uZoom.z, 0.0, 1.0);
      vec3 p = texture2D(uScene, (qc - uView.xy) / uView.zw).rgb;
      // The painting's own light over the room (the wall's painting under it, at its place, until
      // it opens out), its edge into the wall's painting and pencil. Opaque: while it covers the
      // view the room isn't drawn, and its buffer's alpha (zero after a resize reallocates it) let
      // the page's paper through, the screen near-white (QA, 2026-10-18).
      gl_FragColor = vec4(mix(room.rgb, p, colour * uShow), 1.0);
    }
  `,
};

export class Immersion {
  readonly pass: ShaderPass;
  readonly u: ReturnType<typeof immersionUniforms>;
  /** Painting uv corners on the screen (screen uv), last computed. */
  private readonly quad = [new THREE.Vector2(), new THREE.Vector2(), new THREE.Vector2(), new THREE.Vector2()];

  constructor(noise: THREE.Texture) {
    // Built from its own material, so the uniforms keep their types (ShaderPass's are untyped).
    this.u = immersionUniforms();
    this.pass = new ShaderPass(new THREE.ShaderMaterial({
      name: 'unspecified',
      uniforms: this.u,
      vertexShader: ImmersionShader.vertexShader,
      fragmentShader: ImmersionShader.fragmentShader,
    }));
    this.u.uNoise.value = noise;
  }

  /** Nothing to draw: the pass is skipped. */
  off(): void {
    this.u.uShow.value = 0;
    this.u.uScene.value = null;
    this.pass.enabled = false;
  }

  /**
   * One frame. `wall`: the painting's corners on the screen (screen uv; 00, 10, 11, 01), or null
   * if the wall's quad is behind the eye. `immerse` 0..1. `aspect`: the screen's (w / h).
   */
  set(o: { scene: THREE.Texture; wall: THREE.Vector2[] | null; immerse: number; show: number; aspect: number; paint: number; focus: [number, number]; scale?: number; zoom: THREE.Vector3; view: THREE.Vector4; seed: number; edge: Edge }): void {
    const u = this.u;
    if (o.show <= 0 || (!o.wall && o.immerse <= 0)) {
      this.off();
      return;
    }
    this.pass.enabled = true;
    u.uScene.value = o.scene;
    u.uShow.value = o.show;
    u.uSeed.value = o.seed;
    u.uTorn.value = o.edge === 'torn' ? 1 : 0;
    u.uShade.value = o.edge === 'shade' ? 1 : 0;
    u.uAspect.value = o.paint;
    u.uZoom.value.copy(o.zoom);
    u.uView.value.copy(o.view);
    // (`immerse` arrives eased already: eased again, nine tenths of the opening out fell in two
    // thirds of a second, the threshold's briefest phase: cinematic review, 2026-10-18.)
    const k = clamp(o.immerse);
    // (`scale`: closer than just covering, e.g. a portrait phone's view of a drawing that is wider than tall)
    const full = coverQuad(o.aspect, o.paint, o.focus, 1.06 * (o.scale ?? 1));
    const from = o.wall ?? full.map((p) => p.clone().sub(new THREE.Vector2(0.5, 0.5)).multiplyScalar(0.3).add(new THREE.Vector2(0.5, 0.5)));
    for (let i = 0; i < 4; i++) this.quad[i].copy(from[i]).lerp(full[i], k);
    // The ragged edge is a wide brush while it grows (its corners never seen), and narrows into
    // the overscan as it settles (never a strip of plaster left at the screen's edge once inside).
    u.uEdge.value = 0.18 - 0.168 * k;
    const h = squareToQuad(this.quad);
    u.uH.value.copy(h.invert());
  }

  /** The painting's corners on the screen now (for the window's crossfade, tests and captures). */
  get corners(): readonly THREE.Vector2[] {
    return this.quad;
  }

  /** Screen uv → painting uv, as last set (identity-free: check `pass.enabled`). */
  get screenToPainting(): THREE.Matrix3 {
    return this.u.uH.value;
  }
}


/** Narrower than this (width / height), a screen is upright: it sees a column of the painting. */
export const UPRIGHT = 0.9;

/**
 * The painting's corners when it covers the screen (screen uv; 00, 10, 11, 01), a little over so
 * its ragged edge is never seen. `focus` (painting uv) is kept at the screen's centre, as far as
 * the painting still covers the screen: on an upright phone it says which part of the width is
 * seen, on a very wide screen which part of the height.
 */
export function coverQuad(screenAspect: number, paintAspect: number, focus: [number, number] = [0.5, 0.5], over = 1.06): THREE.Vector2[] {
  let w: number, h: number;
  if (screenAspect > paintAspect) {
    w = over;
    h = (screenAspect / paintAspect) * over;
  } else {
    h = over;
    w = (paintAspect / screenAspect) * over;
  }
  const x0 = Math.min(0, Math.max(1 - w, 0.5 - focus[0] * w));
  const y0 = Math.min(0, Math.max(1 - h, 0.5 - focus[1] * h));
  return [new THREE.Vector2(x0, y0), new THREE.Vector2(x0 + w, y0), new THREE.Vector2(x0 + w, y0 + h), new THREE.Vector2(x0, y0 + h)];
}

/**
 * What part of the painting is on the screen through `screenToPainting` (painting uv bounds of
 * the screen's corners, a little wider, clamped to the painting): what the scene needs to draw.
 */
export function visiblePart(screenToPainting: THREE.Matrix3, zoom: THREE.Vector3, out: THREE.Vector4): THREE.Vector4 {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const v = new THREE.Vector3();
  for (const [x, y] of [[0, 0], [1, 0], [1, 1], [0, 1], [0.5, 0], [0.5, 1], [0, 0.5], [1, 0.5]]) {
    v.set(x, y, 1).applyMatrix3(screenToPainting);
    if (v.z <= 0) return out.set(0, 0, 1, 1);
    let px = v.x / v.z, py = v.y / v.z;
    px = zoom.x + (px - zoom.x) / zoom.z;
    py = zoom.y + (py - zoom.y) / zoom.z;
    x0 = Math.min(x0, px);
    y0 = Math.min(y0, py);
    x1 = Math.max(x1, px);
    y1 = Math.max(y1, py);
  }
  const m = 0.01;
  x0 = Math.max(0, x0 - m);
  y0 = Math.max(0, y0 - m);
  x1 = Math.min(1, x1 + m);
  y1 = Math.min(1, y1 + m);
  if (x1 - x0 < 0.02 || y1 - y0 < 0.02) return out.set(0, 0, 1, 1);
  return out.set(x0, y0, x1 - x0, y1 - y0);
}

/**
 * The projective map taking the unit square's corners (00, 10, 11, 01) to `q` (Heckbert, 1989),
 * as a column-major Matrix3 acting on (u, v, 1).
 */
export function squareToQuad(q: readonly THREE.Vector2[]): THREE.Matrix3 {
  const [p0, p1, p2, p3] = q;
  const sx = p0.x - p1.x + p2.x - p3.x;
  const sy = p0.y - p1.y + p2.y - p3.y;
  let a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number;
  if (Math.abs(sx) < 1e-9 && Math.abs(sy) < 1e-9) {
    a = p1.x - p0.x;
    b = p2.x - p1.x;
    c = p0.x;
    d = p1.y - p0.y;
    e = p2.y - p1.y;
    f = p0.y;
    g = 0;
    h = 0;
  } else {
    const dx1 = p1.x - p2.x, dx2 = p3.x - p2.x, dy1 = p1.y - p2.y, dy2 = p3.y - p2.y;
    const den = dx1 * dy2 - dx2 * dy1;
    g = (sx * dy2 - dx2 * sy) / den;
    h = (dx1 * sy - sx * dy1) / den;
    a = p1.x - p0.x + g * p1.x;
    b = p3.x - p0.x + h * p3.x;
    c = p0.x;
    d = p1.y - p0.y + g * p1.y;
    e = p3.y - p0.y + h * p3.y;
    f = p0.y;
  }
  // x = (a u + b v + c) / (g u + h v + 1), y = (d u + e v + f) / (g u + h v + 1)
  return new THREE.Matrix3().set(a, b, c, d, e, f, g, h, 1);
}

/**
 * Where a quad on a wall is on the screen: its four corners (local ±0.5) projected, in screen uv
 * (00, 10, 11, 01). Null if any corner is behind the eye.
 */
export function projectQuad(mesh: THREE.Object3D, camera: THREE.Camera, out: THREE.Vector2[]): THREE.Vector2[] | null {
  mesh.updateWorldMatrix(true, false);
  const v = new THREE.Vector4();
  const corners = [
    [-0.5, -0.5],
    [0.5, -0.5],
    [0.5, 0.5],
    [-0.5, 0.5],
  ];
  const view = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  for (let i = 0; i < 4; i++) {
    v.set(corners[i][0], corners[i][1], 0, 1).applyMatrix4(mesh.matrixWorld).applyMatrix4(view);
    if (v.w <= 1e-4) return null;
    out[i].set((v.x / v.w) * 0.5 + 0.5, (v.y / v.w) * 0.5 + 0.5);
  }
  return out;
}
