import * as THREE from 'three';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { clamp } from '../../core/math';
import { ROOM } from '../layout';

/** The edge of a living painting carried out of the wall: torn (a film's, a hard ragged line), a soft brush, or a shade's (no raggedness, a wide fall). */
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
    /** How wide its edge is, in painting heights. */
    uEdge: { value: 0.05 },
    uSeed: { value: 0 },
    /** 1: the edge torn, its ragged line hard ("Almost": a soft one read as smoke, 2026-10-21). */
    uTorn: { value: 0 },
    /** 1: a shade's edge (Memory VII, The Drive Home): no raggedness, a wider fall (a ragged dark
     *  slab read as burnt paper: the reviews of 2026-11-09). */
    uShade: { value: 0 },
    /** The push in: centre (painting uv) and how far (1 = none). */
    uZoom: { value: new THREE.Vector3(0.5, 0.5, 1) },
    /** The part of the painting the render target holds (x0, y0, w, h). */
    uView: { value: new THREE.Vector4(0, 0, 1, 1) },
    /** The eye, and the screen back to a direction in the room: where on the room's surfaces each pixel is. */
    uEye: { value: new THREE.Vector3() },
    uBack: { value: new THREE.Matrix4() },
    uRoom: { value: new THREE.Vector3(ROOM.halfW, ROOM.height, ROOM.halfD) },
    /** The painting on its wall (world): its middle and its half sides. */
    uAt: { value: new THREE.Vector3() },
    uU: { value: new THREE.Vector3(1, 0, 0) },
    uV: { value: new THREE.Vector3(0, 1, 0) },
    /** How far over the room's surfaces it has come from the painting's edge (m), and how soft its front is. */
    uFront: { value: 0 },
    /** How far the room is something else already (RoomTurn): so far it takes no stain. */
    uTurned: { value: 0 },
    uSoft: { value: 0.3 },
  };
}

/**
 * Sinking into a living memory (docs/reviews/2026-10-woodland.md, docs/bleed.md). A full-screen
 * pass, after the room is tone-mapped and before the grade (so the room and the memory share one
 * grain and vignette). It draws the memory's painting (its render target) where the painting is on
 * the screen: at first exactly over its place on the wall (the four corners of the wall's quad,
 * projected), then, as `immerse` rises, spreading out from there until it covers the view, and
 * back again. One continuous homography: the wall's painting becomes the world without a cut.
 *
 * As it shows, the wall's painting (pigment in the plaster) becomes the painting's own light, at its
 * place, over a second and more; only then does it open out (cinematic and creative reviews,
 * 2026-10-17: the painting's light grows, then its frame; never a pop). And it opens over the room,
 * not over the screen: its front goes across the wall it is on, round the corners and on over the
 * ceiling, the floor and the walls beside, which take its colour before its picture gets there. (It
 * was a ragged rectangle growing on the screen: a poster held up in front of the room. Dec 2026.)
 */
const ImmersionShader = {
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse, uScene, uNoise;
    uniform mat3 uH;
    uniform float uShow, uAspect, uEdge, uSeed, uTorn, uShade, uFront, uSoft, uTurned;
    uniform vec3 uZoom;
    uniform vec4 uView;
    uniform vec3 uEye, uRoom, uAt, uU, uV;
    uniform mat4 uBack;
    varying vec2 vUv;
    void main(){
      vec4 room = texture2D(tDiffuse, vUv);
      if (uShow <= 0.0) { gl_FragColor = room; return; }
      vec3 h = uH * vec3(vUv, 1.0);
      if (h.z <= 0.0) { gl_FragColor = room; return; }
      vec2 q = h.xy / h.z, inside = 0.5 - abs(q - 0.5);
      // All the way in, and well inside its edge: the picture, and nothing to work out.
      if (uShow >= 1.0 && uFront > 14.0 && min(inside.x * uAspect, inside.y) > 1.8 * uEdge) {
        gl_FragColor = vec4(texture2D(uScene, (uZoom.xy + (q - uZoom.xy) / uZoom.z - uView.xy) / uView.zw).rgb, 1.0);
        return;
      }
      // Where this is in the room (a box), and how far that is from the painting's edge (m, less
      // inside it): round the corners it goes on over the ceiling and the walls beside, unbroken.
      vec4 to = uBack * vec4(vUv * 2.0 - 1.0, -1.0, 1.0);
      vec3 ray = normalize(to.xyz / to.w);
      vec3 tt = (mix(vec3(-uRoom.x, 0.0, -uRoom.z), uRoom, step(0.0, ray)) - uEye) / (ray + vec3(1e-6) * (step(0.0, ray) * 2.0 - 1.0));
      vec3 rel = uEye + ray * min(tt.x, min(tt.y, tt.z)) - uAt;
      float hw = length(uU), hh = length(uV);
      vec3 U = uU / hw, V = uV / hh;
      vec2 m = vec2(dot(rel, U), dot(rel, V));
      float off = abs(dot(rel, cross(U, V)));
      // (Its corners rounded by 40 cm: a square one was seen as it went back.)
      vec2 e = abs(m) - vec2(hw, hh) + 0.4;
      float d = length(vec3(max(e, 0.0), off)) + min(max(e.x, e.y), 0.0) - 0.4;
      // (Further than it can have come yet.)
      float wide = max(uSoft, 0.55);
      if (d > uFront + wide + 0.2) { gl_FragColor = room; return; }
      // The plaster's own unevenness, and only on the picture's own wall. It is a light's edge, with
      // no outline: as rough as it is wide, it was smoke on the ceiling (cinematic review, Dec 2026).
      float ragged = (1.0 - 0.85 * uShade) * (1.0 - smoothstep(0.0, 0.25, off));
      float n = texture2D(uNoise, m * 0.55 + uSeed).r, n2 = texture2D(uNoise, m * 2.3 - uSeed).r, n3 = texture2D(uNoise, m * 7.0 + uSeed).r;
      d += ((n - 0.5) * 0.24 + (n2 - 0.5) * 0.12 + (n3 - 0.5) * 0.04) * ragged;
      // The picture, as far as its own edge.
      vec2 qc = clamp(uZoom.xy + (clamp(q, 0.0, 1.0) - uZoom.xy) / uZoom.z, 0.0, 1.0);
      vec3 p = texture2D(uScene, (qc - uView.xy) / uView.zw).rgb;
      // (A shade has no corners, until it is all there is: The Drive's night drew back as a rectangle.)
      float bend = 2.5 * uEdge * uShade;
      vec2 c = bend - inside * vec2(uAspect, 1.0);
      float s = bend - length(max(c, 0.0)) - min(max(c.x, c.y), 0.0) - ((1.0 - n2) * 0.5 + (1.0 - n3) * 0.25) * uEdge * (1.0 - uShade);
      float there = mix(smoothstep(0.0, uEdge, s), smoothstep(uEdge * 0.2, uEdge * 0.32, s), uTorn);
      // Past it the room is still the room, and takes the colour of what is next to it, as plaster
      // takes a stain: its corners, its grain and its writing stay. (The picture itself carried on
      // out there, however blurred, was a television's glow: the skeptic's review.)
      vec2 near_ = clamp((clamp(q, 0.14, 0.86) - uView.xy) / uView.zw, 0.06, 0.94);
      // (And the further out, the more it is all of its colours: one carried on by itself was a beam.)
      vec3 dye = mix(textureLod(uScene, near_, 6.5).rgb, textureLod(uScene, vec2(0.5), 12.0).rgb, 0.5 + 0.5 * smoothstep(-0.1, 0.6, d));
      // (A shade is all of what is there; a colour lets the plaster through.)
      // (A room that has turned already is what is next to it.)
      p = mix(mix(room.rgb * mix(min(0.3 + dye / 0.8, vec3(1.2)), vec3(1.0), uTurned), dye, 0.5 * uShade * (1.0 - uTurned)), p, there);
      // The stain comes up as its front goes out, and has thinned away before it is back at the picture.
      float stain = (1.0 - smoothstep(uFront - wide, uFront + wide, d)) * mix(smoothstep(-0.1, 1.3, uFront), 1.0, uShade) * (1.0 - uTurned);
      float a = uShow * mix(stain, 1.0 - smoothstep(uFront - uSoft, uFront + uSoft, d), there);
      // Mixed as densities, as pigment goes in, not a sheet laid over it. (Opaque: while it covers
      // the view the room isn't drawn, and its buffer's alpha, zero after a resize, let the page's
      // paper through: QA, 2026-10-18.)
      vec3 col = exp(mix(log(room.rgb + 0.02), log(p + 0.02), a)) - 0.02;
      gl_FragColor = vec4(max(col, 0.0), 1.0);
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
   * `place`: the painting's place in the room; `front`: how far from its edge it has come (m).
   */
  set(o: { scene: THREE.Texture; wall: THREE.Vector2[] | null; immerse: number; show: number; aspect: number; paint: number; focus: [number, number]; scale?: number; zoom: THREE.Vector3; view: THREE.Vector4; seed: number; edge: Edge; camera: THREE.PerspectiveCamera; place: THREE.Object3D; room: { halfW: number; halfD: number }; front: number }): void {
    const u = this.u;
    if (o.show <= 0 || (!o.wall && o.immerse <= 0)) this.off();
    if (o.immerse <= 0 && (o.show <= 0 || !o.wall)) return;
    // (`immerse` arrives eased already: eased again, nine tenths of the opening out fell in two
    // thirds of a second, the threshold's briefest phase: cinematic review, 2026-10-18.)
    const k = clamp(o.immerse);
    // (`scale`: closer than just covering, e.g. a portrait phone's view of a drawing that is wider than tall)
    const full = coverQuad(o.aspect, o.paint, o.focus, 1.06 * (o.scale ?? 1));
    const from = o.wall ?? full.map((p) => p.clone().sub(new THREE.Vector2(0.5, 0.5)).multiplyScalar(0.3).add(new THREE.Vector2(0.5, 0.5)));
    // (It grows by so much of itself a second, not by so many pixels: evenly in pixels, a small picture
    // rushed at them at first, and shrank from them fastest as it came to rest. Dec 2026.)
    const grows = full[0].distanceTo(full[2]) / Math.max(1e-3, from[0].distanceTo(from[2]));
    const way = grows > 1.001 ? (Math.pow(grows, k) - 1) / (grows - 1) : k;
    for (let i = 0; i < 4; i++) this.quad[i].copy(from[i]).lerp(full[i], way);
    // (The room goes with it: what is beside the picture on its wall stays beside it. Opened by
    // itself, it lifted off its wall, and every line that went on past its edge broke. Dec 2026.)
    if (o.wall && k > 0) lensTo(o.camera, o.wall, this.quad);
    u.uH.value.copy(squareToQuad(this.quad).invert());
    // (In a room that has turned the lens opens alone, most of the way: the picture is in the room.
    // Returning before it had, all of that fell in one frame: cinematic review, Dec 2026.)
    if (o.show <= 0) return;
    this.pass.enabled = true;
    u.uScene.value = o.scene;
    u.uShow.value = o.show;
    u.uSeed.value = o.seed;
    u.uTorn.value = o.edge === 'torn' ? 1 : 0;
    u.uShade.value = o.edge === 'shade' ? 1 : 0;
    u.uAspect.value = o.paint;
    u.uZoom.value.copy(o.zoom);
    u.uView.value.copy(o.view);
    // Its edge is a wide brush while it grows (its corners never seen), and narrows into the
    // overscan as it settles (never a strip of plaster left at the screen's edge once inside).
    u.uEdge.value = 0.18 - 0.168 * k;
    const c = o.camera;
    c.getWorldPosition(u.uEye.value);
    u.uBack.value.copy(c.matrixWorld).setPosition(0, 0, 0).multiply(c.projectionMatrixInverse);
    u.uRoom.value.set(o.room.halfW, ROOM.height, o.room.halfD);
    const w = o.place.matrixWorld;
    u.uAt.value.setFromMatrixPosition(w);
    u.uU.value.setFromMatrixColumn(w, 0).multiplyScalar(0.5);
    u.uV.value.setFromMatrixColumn(w, 1).multiplyScalar(0.5);
    u.uFront.value = o.front;
    u.uSoft.value = 0.22 + 0.3 * k + (o.edge === 'shade' ? 0.18 : 0);
  }

  /** The painting's corners on the screen now (for the window's crossfade, tests and captures). */
  get corners(): readonly THREE.Vector2[] {
    return this.quad;
  }

  /** Screen uv → painting uv, as last set. */
  get screenToPainting(): THREE.Matrix3 {
    return this.u.uH.value;
  }
}


/** Narrower than this (width / height), a screen is upright: it sees a column of the painting. */
export const UPRIGHT = 0.9;

/** How far outside the screen each of its edges stays once it covers it (of its height): past the brush its edge ends in, which showed as a dark strip. */
const CLEAR = 0.022;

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
  const mx = Math.min((w - 1) / 2, (CLEAR / paintAspect) * w), my = Math.min((h - 1) / 2, CLEAR * h);
  const x0 = Math.min(-mx, Math.max(1 - w + mx, 0.5 - focus[0] * w));
  const y0 = Math.min(-my, Math.max(1 - h + my, 0.5 - focus[1] * h));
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

const NDC = new THREE.Matrix3().set(2, 0, -1, 0, 2, -1, 0, 0, 1), FROM_NDC = NDC.clone().invert();

/**
 * Turn a camera's lens (its projection) so that what it shows at `from` (four corners on the
 * screen) it shows at `to`, and all of the room with it: whatever lies in the plane of the four
 * goes exactly where they do. The rig sets its own lens again at each frame.
 */
export function lensTo(camera: THREE.PerspectiveCamera, from: readonly THREE.Vector2[], to: readonly THREE.Vector2[]): void {
  const n = NDC.clone().multiply(squareToQuad(to)).multiply(squareToQuad(from).invert()).multiply(FROM_NDC);
  // (Its middle stays before the eye, whichever sign the map came with.)
  const mid = new THREE.Vector3((from[0].x + from[2].x) - 1, (from[0].y + from[2].y) - 1, 1).applyMatrix3(n);
  if (mid.z < 0) n.multiplyScalar(-1);
  // Depth keeps its order along every line of sight; made small enough that nothing seen is past the far plane.
  const back = n.clone().invert(), corner = new THREE.Vector3();
  let deep = Infinity;
  for (const x of [-1, 1]) for (const y of [-1, 1]) {
    corner.set(x, y, 1).applyMatrix3(back);
    if (corner.z > 0) deep = Math.min(deep, 1 / corner.z);
  }
  if (!Number.isFinite(deep)) return;
  const e = n.elements;
  camera.projectionMatrix.premultiply(new THREE.Matrix4().set(e[0], e[3], 0, e[6], e[1], e[4], 0, e[7], 0, 0, deep, 0, e[2], e[5], 0, e[8]));
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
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
