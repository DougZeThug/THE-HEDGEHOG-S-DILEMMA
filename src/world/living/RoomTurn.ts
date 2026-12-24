import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { ROOM } from '../layout';
import { must } from '../../core/must';
import { TURN_HEAD, TURN_MAIN, TURN_VERT, type Turn } from './turn/head';
import { TURNS } from './turn';

function turnUniforms() {
  return {
    tDiffuse: { value: null as THREE.Texture | null },
    tDepth: { value: null as THREE.Texture | null },
    uNoise: { value: null as THREE.Texture | null },
    uBack: { value: new THREE.Matrix4() },
    uTo: { value: new THREE.Matrix4() },
    uEye: { value: new THREE.Vector3() },
    uTurnTo: { value: new THREE.Matrix3() },
    uBox: { value: new THREE.Vector4(-3.2, 3.2, 3, 6.4) },
    uPic: { value: new THREE.Vector3(1.4, 0.45, 0.3) },
    uIn: { value: 0 },
    uOut: { value: 0 },
    uBeat: { value: 0 },
    uAmount: { value: 0 },
    uTime: { value: 0 },
    uStill: { value: 0 },
    uSeed: { value: 0 },
    uAfter: { value: 0 },
    uScene: { value: null as THREE.Texture | null },
    uView: { value: new THREE.Vector4(0, 0, 1, 1) },
    uFilm: { value: 0 },
    uOpen: { value: 0 },
    uSeam: { value: null as THREE.Texture | null },
    uStrip: { value: 0 },
    uRes: { value: new THREE.Vector2(1, 1) },
  };
}

export interface TurnFrame {
  /** Whose place it is, and its images (by the names its turn gives them). */
  id: string;
  images: Record<string, THREE.Texture>;
  /** How far the room has turned and turned back, and what answers its sound (0..1: `room.turn`, `room.back`, `room.beat`). */
  turn: number;
  back: number;
  beat: number;
  /** How much of it there is at all (0..1). */
  amount: number;
  /** Later (the woodland's dusk; a revisit), and the memory's own seconds. */
  after: number;
  time: number;
  reduced: boolean;
  /** The picture on its wall: the wall's writing group, its middle there and its size (m). */
  group: THREE.Object3D;
  rect: { cx: number; cy: number; w: number; h: number };
  /** The picture as it is now (a film's frame, a scene), and the part of it that holds; null for one that is only in the plaster. */
  scene: THREE.Texture | null;
  view: THREE.Vector4;
  /** How far it has opened over everything (0..1). */
  open: number;
  camera: THREE.PerspectiveCamera;
  room: { halfW: number; halfD: number };
}

/**
 * The room turns into the place a memory is of (docs/entrances.md): a full-screen pass over the room
 * as it is drawn, before the memory's picture opens over it (Immersion). Each memory's is its own
 * small program with its own images (`turn/`), compiled behind the black with the rest; none runs
 * while no memory plays.
 */
export class RoomTurn extends Pass {
  private readonly u = turnUniforms();
  private readonly turns = new Map<string, { mat: THREE.ShaderMaterial; images: string[] }>();
  private readonly quad = new FullScreenQuad(new THREE.MeshBasicMaterial());
  private readonly blank = new THREE.DataTexture(new Uint8Array([128, 128, 128, 0]), 1, 1);
  private readonly right = new THREE.Vector3();
  private readonly out = new THREE.Vector3();
  private readonly middle = new THREE.Vector3();
  private readonly drawn: THREE.WebGLRenderTarget;
  /** Round the picture's edge, what the room there lacks of its colours; blurred along it, for further off. */
  private readonly seam = new THREE.WebGLRenderTarget(1024, 1, {
    type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping,
  });

  constructor(drawn: THREE.WebGLRenderTarget, noise: THREE.Texture) {
    super();
    this.drawn = drawn;
    this.u.uNoise.value = noise;
    this.blank.needsUpdate = true;
    for (const [id, turn] of Object.entries(TURNS)) this.turns.set(id, { mat: this.material(id, turn), images: Object.keys(turn.images) });
    this.enabled = false;
  }

  private material(id: string, turn: Turn): THREE.ShaderMaterial {
    const own: Record<string, THREE.IUniform<THREE.Texture>> = Object.fromEntries(Object.keys(turn.images).map((k) => [k, { value: this.blank }]));
    return new THREE.ShaderMaterial({
      name: `turn-${id}`,
      uniforms: { ...this.u, ...own },
      vertexShader: TURN_VERT,
      fragmentShader: TURN_HEAD + TURN_MAIN.replace('#include <the-memory>', () => turn.glsl),
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });
  }

  /** One frame of a room turned, or turning. */
  set(f: TurnFrame): void {
    this.enabled = this.turns.has(f.id) && f.amount > 0 && f.turn > 0 && f.back < 1;
    this.drawn.resolveDepthBuffer = this.enabled;
    if (!this.enabled) return;
    const { mat, images } = must(this.turns, f.id);
    for (const name of images) mat.uniforms[name].value = f.images[name] ?? this.blank;
    this.quad.material = mat;
    const u = this.u;
    u.uIn.value = f.turn;
    u.uOut.value = f.back;
    u.uBeat.value = f.beat;
    u.uAmount.value = f.amount;
    u.uAfter.value = f.after;
    u.uTime.value = f.time;
    u.uStill.value = f.reduced ? 1 : 0;
    u.uScene.value = f.scene ?? this.blank;
    u.uFilm.value = f.scene ? 1 : 0;
    u.uView.value.copy(f.view);
    u.uOpen.value = f.open;
    this.place(f);
  }

  /** Everything is measured from the picture: along its wall, up, and out into the room. */
  private place(f: TurnFrame): void {
    const u = this.u;
    f.group.updateWorldMatrix(true, false);
    const m = f.group.matrixWorld;
    this.middle.set(f.rect.cx, f.rect.cy, 0).applyMatrix4(m);
    this.right.setFromMatrixColumn(m, 0).normalize();
    this.out.setFromMatrixColumn(m, 2).normalize();
    u.uTurnTo.value.set(this.right.x, 0, this.right.z, 0, 1, 0, this.out.x, 0, this.out.z);
    const sideways = Math.abs(this.right.z) > 0.5;
    const half = sideways ? f.room.halfD : f.room.halfW, deep = 2 * (sideways ? f.room.halfW : f.room.halfD);
    const along = this.right.dot(this.middle);
    u.uBox.value.set(-half - along, half - along, ROOM.height, deep);
    u.uPic.value.set(this.middle.y, f.rect.w / 2, f.rect.h / 2);
    const c = f.camera;
    const eye = c.getWorldPosition(u.uEye.value);
    // (From the wall's own face, wherever on it the writing's group stands.)
    const off = this.out.dot(eye) + deep / 2;
    u.uEye.value.set(this.right.dot(eye) - along, eye.y, off);
    // The screen to a direction in the world, from the eye.
    u.uBack.value.copy(c.matrixWorld).setPosition(0, 0, 0).multiply(c.projectionMatrixInverse);
    u.uTo.value.setFromMatrix3(u.uTurnTo.value).multiply(u.uBack.value).invert();
  }

  off(): void {
    this.enabled = false;
    this.drawn.resolveDepthBuffer = false;
    this.u.uScene.value = this.blank;
    for (const { mat, images } of this.turns.values()) for (const name of images) mat.uniforms[name].value = this.blank;
  }

  /** Compile every one (behind the black, before anyone is in: nothing compiles later). */
  warm(renderer: THREE.WebGLRenderer): void {
    const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
    const all = new THREE.Scene(), camera = new THREE.OrthographicCamera();
    for (const { mat } of this.turns.values()) all.add(new THREE.Mesh(new THREE.PlaneGeometry(), mat));
    const was = renderer.getRenderTarget();
    renderer.setRenderTarget(target);
    // (All asked for at once, so a browser that compiles in parallel can; then each drawn once.)
    renderer.compile(all, camera);
    this.u.tDiffuse.value = this.u.tDepth.value = this.u.uScene.value = this.u.uSeam.value = this.blank;
    for (const { mat } of this.turns.values()) {
      this.quad.material = mat;
      this.quad.render(renderer);
    }
    renderer.setRenderTarget(was);
    target.dispose();
  }

  override setSize(w: number, h: number): void {
    this.u.uRes.value.set(w, h);
  }

  override render(renderer: THREE.WebGLRenderer, write: THREE.WebGLRenderTarget, read: THREE.WebGLRenderTarget): void {
    this.u.tDiffuse.value = read.texture;
    this.u.tDepth.value = this.drawn.depthTexture;
    if (this.u.uFilm.value) {
      this.u.uSeam.value = this.blank;
      this.u.uStrip.value = 1;
      renderer.setRenderTarget(this.seam);
      this.quad.render(renderer);
      this.u.uStrip.value = 0;
      this.u.uSeam.value = this.seam.texture;
    }
    renderer.setRenderTarget(this.renderToScreen ? null : write);
    this.quad.render(renderer);
  }
}
