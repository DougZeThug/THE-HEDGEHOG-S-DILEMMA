import * as THREE from 'three';
import { clamp } from '../../core/math';
import { surfaceLight } from '../surfaceLight';
import { QUAD_VERT } from '../MemoryLight';

/**
 * A memory's light in the room (docs/bleed.md). What plays on the wall lights what is round it, the
 * ceiling over it, the wall beside it, the floor, the chair, by the colours in the picture just
 * then, and the room's own light gives way to it. Nothing is added to the room: the picture is
 * taken down to a few patches of colour on the GPU (nothing read back), and every surface adds what
 * each patch would send it (`memoryLight`, src/world/surfaceLight.ts).
 */
export interface Spill {
  /** How much of its light reaches the room. */
  light: number;
  /** How much of that soaks into the plaster next to it, on its own wall and round the corner. */
  glow: number;
  /** How far the room's own light gives way to it (0..1). */
  give: number;
  /** How far it takes the light from what is next to it instead (0..1): a night, not a lamp. */
  night: number;
}

/** What a memory does to the room unless its definition says otherwise (src/memory/defs.ts, `spill`). */
export const FILMED: Spill = { light: 1.8, glow: 0.4, give: 0.5, night: 0 };
export const PAINTED: Spill = { light: 0.7, glow: 0.24, give: 0.15, night: 0 };

/**
 * How much of a memory is in the room now, from its timeline. A film's: as much of its picture as
 * there is on the wall, and all of it once it is its own light there (`shown` 0..1, Inside.light).
 * A painted one's (`shown` null): its own light, as far as it has found anything, less what a shadow
 * in it stands in the way of (the door: someone stops outside, and the room is a little darker).
 */
export function presenceOf(v: Record<string, number>, shown: number | null): number {
  if (shown === null) {
    const past = (v['layer:shadow.x'] ?? 0) / 0.12;
    const stopped = clamp(v['layer:shadow.opacity'] ?? 0) * Math.exp(-past * past);
    return clamp(v['window.reveal'] ?? 0) * Math.max(0, v['light.intensity'] ?? 0) * (1 - 0.65 * stopped);
  }
  return onWall(v) * (0.45 + 0.55 * shown);
}

/** How much of a film's picture there is on its wall (0..1). (The lower of the two: the gentle intensity, and a letting go, are in both.) */
export function onWall(v: Record<string, number>): number {
  return clamp(v['window.reveal'] ?? 0) * clamp(Math.min(v['window.presence'] ?? 1, v['layer:scene.opacity'] ?? 1));
}

const COLS = 4, ROWS = 2;
/** How long its colours take to change in the room (s): a cut in the film is not a flash on the ceiling. */
const SETTLES = 0.2;

const FRAG = /* glsl */ `
  uniform sampler2D uScene;
  uniform vec4 uView, uOwn, uLamp;
  uniform float uLampAt, uKeep;
  varying vec2 vUv;
  void main() {
    // (From the mipmap whose one texel is about as wide as a patch: the patch's mean.)
    float lod = log2(max(1.0, float(textureSize(uScene, 0).x) / (${COLS}.0 * uView.z)));
    vec3 c = textureLod(uScene, clamp((vUv - uView.xy) / uView.zw, 0.0, 1.0), lod).rgb;
    c = mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c));
    // A dark picture lights the room further than its numbers say: the eye has opened to it.
    c *= pow(max(dot(c, vec3(0.2126, 0.7152, 0.0722)), 1e-3), -0.4);
    c = mix(c, uOwn.rgb, uOwn.a);
    // A streetlight going over the wall goes over the rest of the room with it.
    float x = (vUv.x - uLampAt) / uLamp.a;
    c += uLamp.rgb * exp(-x * x);
    gl_FragColor = vec4(c, uKeep);
  }
`;

export interface BleedFrame {
  /** The picture (sRGB, mipmapped) and the part of it that is in there (painting uv); none: `own`, a painted memory's light (linear). */
  scene: THREE.Texture | null;
  view: THREE.Vector4;
  own: THREE.Vector3 | null;
  /** A lamp's light passing over its wall: its colour, where it is and how wide (of the picture's width). */
  lamp?: { colour: THREE.Vector3; amount: number; at: number; half: number } | null;
  /** Where it is: the wall's writing group, its middle there and its size (m). */
  group: THREE.Object3D;
  rect: { cx: number; cy: number; w: number; h: number };
  /** How much of its light there is in the room (`presenceOf`), how much of its dark, and what they do there. */
  amount: number;
  dark: number;
  spill: Spill;
}

export class Bleed {
  private readonly target = new THREE.WebGLRenderTarget(COLS, ROWS, { type: THREE.HalfFloatType, depthBuffer: false });
  private readonly blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
  private readonly u = {
    uScene: { value: this.blank as THREE.Texture },
    uView: { value: new THREE.Vector4(0, 0, 1, 1) },
    /** (a: 1 when there is no picture that plays.) */
    uOwn: { value: new THREE.Vector4() },
    /** (a: how wide.) */
    uLamp: { value: new THREE.Vector4(0, 0, 0, 1) },
    uLampAt: { value: 0 },
    uKeep: { value: 1 },
  };
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.OrthographicCamera(-0.5, 0.5, 0.5, -0.5, -1, 1);
  private playing = false;

  constructor() {
    this.blank.needsUpdate = true;
    // (Laid over what was there by its alpha: the blend is the easing.)
    this.scene.add(new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
      uniforms: this.u, vertexShader: QUAD_VERT, fragmentShader: FRAG, transparent: true, depthTest: false, depthWrite: false,
    })));
    surfaceLight.uMemory.value = this.target.texture;
  }

  /** One frame of a memory's light. (The first of one starts from its own colours, not from the last memory's; so does a seek.) */
  update(renderer: THREE.WebGLRenderer, f: BleedFrame, dt: number): void {
    surfaceLight.uMemHow.value.set(f.amount * f.spill.light, f.spill.glow, clamp(f.dark) * f.spill.night);
    if (f.amount <= 0 && f.dark <= 0) return;
    f.group.updateWorldMatrix(true, false);
    const m = f.group.matrixWorld;
    surfaceLight.uMemAt.value.set(f.rect.cx, f.rect.cy, 0).applyMatrix4(m);
    surfaceLight.uMemU.value.setFromMatrixColumn(m, 0).multiplyScalar(f.rect.w / 2);
    surfaceLight.uMemV.value.setFromMatrixColumn(m, 1).multiplyScalar(f.rect.h / 2);
    this.u.uScene.value = f.scene ?? this.blank;
    this.u.uView.value.copy(f.view);
    this.u.uOwn.value.set(f.own?.x ?? 0, f.own?.y ?? 0, f.own?.z ?? 0, f.own ? 1 : 0);
    const { colour, amount, at, half } = f.lamp ?? { colour: null, amount: 0, at: 0, half: 1 };
    this.u.uLamp.value.set((colour?.x ?? 0) * amount, (colour?.y ?? 0) * amount, (colour?.z ?? 0) * amount, half);
    this.u.uLampAt.value = at;
    this.u.uKeep.value = this.playing && dt > 0 ? 1 - Math.exp(-dt / SETTLES) : 1;
    this.playing = true;
    this.draw(renderer);
  }

  /** Gone from the room. */
  off(): void {
    surfaceLight.uMemHow.value.set(0, 0, 0);
    this.u.uScene.value = this.blank;
    this.playing = false;
  }

  /** Compile what it draws with (behind the black, before anyone is in: nothing compiles later). */
  warm(renderer: THREE.WebGLRenderer): void {
    this.draw(renderer);
  }

  private draw(renderer: THREE.WebGLRenderer): void {
    const target = renderer.getRenderTarget(), clears = renderer.autoClear;
    renderer.autoClear = false;
    renderer.setRenderTarget(this.target);
    renderer.render(this.scene, this.camera);
    renderer.setRenderTarget(target);
    renderer.autoClear = clears;
  }
}
