import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import type { Pass } from 'three/examples/jsm/postprocessing/Pass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { approach } from '../core/math';
import type { Environment } from '../state/Director';

/** The grade's uniforms, typed (a fresh set for each pass). */
function gradeUniforms() {
  return {
    tDiffuse: { value: null as THREE.Texture | null },
    uSaturation: { value: 1 },
    uDarkness: { value: 0 },
    uWhite: { value: 0 },
    uBlack: { value: 1 },
    uVignette: { value: 0.32 },
    uVigLow: { value: 0 },
    uVigOut: { value: 0 },
    uContrast: { value: 0 },
    uGrain: { value: 0.035 },
    uTime: { value: 0 },
    uRes: { value: new THREE.Vector2(1, 1) },
  };
}

/**
 * One quiet grading pass: saturation, a vignette that deepens at extremes, film grain,
 * near-black when the room needs it, and the white-out of arrival. It runs after OutputPass,
 * in display space (tone-mapped, sRGB), where its thresholds were tuned: luma rather than
 * luminance, which is what grain and vignette want. (Folding OutputPass into this pass would
 * save one full-screen pass; deferred until it can be measured on a real phone.)
 */
const GradeShader = {
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uSaturation, uDarkness, uWhite, uBlack, uVignette, uGrain, uTime, uContrast, uVigLow, uVigOut;
    uniform vec2 uRes;
    varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main(){
      vec4 c = texture2D(tDiffuse, vUv);
      float l = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
      c.rgb = mix(vec3(l), c.rgb, uSaturation);
      vec2 d = vUv - 0.5;
      d.x *= uRes.x / uRes.y;
      // (Close up inside a living memory it falls off further out: the picture's corners, not a face.)
      float r0 = mix(0.25, 0.45, uVigOut), r1 = mix(0.95, 1.1, uVigOut);
      float v = smoothstep(r1, r0, length(d));
      // The look's own vignette can sit lower (centred at 0.42 of the height) and spare the
      // highlights; the Director's darkness keeps the plain one.
      vec2 dl = vUv - vec2(0.5, 0.5 - 0.08 * uVigLow);
      dl.x *= uRes.x / uRes.y;
      float vl = mix(smoothstep(r1, r0, length(dl)), 1.0, smoothstep(0.85, 0.95, l) * uVigLow);
      float vk = uVignette + uDarkness * 0.6;
      c.rgb *= mix(1.0, mix(v, vl, uVignette / max(vk, 1e-4)), vk);
      c.rgb *= 1.0 - uDarkness * 0.92;
      // A gentle S on luminance (hue kept): fuller lights, deeper darks, mid-greys where they were.
      float ls = clamp(l, 0.0, 1.0);
      ls = ls * ls * (3.0 - 2.0 * ls);
      c.rgb *= mix(1.0, ls / max(l, 1e-4), uContrast);
      float g = h(vUv * uRes + fract(uTime) * 91.7) - 0.5;
      // Grain belongs to light: none on black (it would read as static on a title card).
      c.rgb += g * uGrain * (0.6 + 0.4 * (1.0 - l)) * smoothstep(0.0, 0.08, l);
      c.rgb = mix(c.rgb, vec3(0.955, 0.952, 0.945), uWhite);
      c.rgb = mix(c.rgb, vec3(0.043, 0.043, 0.047), uBlack);
      // A still, triangular dither of one step: the dark frames (the title, the dims, leaving)
      // have no grain to hide banding in their gradients. Interleaved gradient noise (no sin()
      // hash, which shows structure on some mobile GPUs at large coordinates).
      float ign1 = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
      float ign2 = fract(52.9829189 * fract(dot(gl_FragCoord.xy + 17.0, vec2(0.06711056, 0.00583715))));
      c.rgb += (ign1 + ign2 - 1.0) * (1.0 / 255.0);
      // (The canvas is always opaque: the page behind it never shows through.)
      gl_FragColor = vec4(c.rgb, 1.0);
    }
  `,
};

/**
 * The tone curve's toe, taken off the light and not off each channel. Khronos Neutral darkens its
 * shadows by subtracting the same amount from red, green and blue; from a dark colour that takes
 * most of the blue and little of the red, so the walnut's shaded side came out orange (red to blue
 * 5.6 where the wood is 1.9) and the skirting brown. Here the colour is scaled to the same
 * luminance the curve gives it: every pixel is exactly as light as it was, and the hue is its own.
 */
export function keepHueInShadow(fragmentShader: string): string {
  const curve = THREE.ShaderChunk.tonemapping_pars_fragment;
  const own = curve.replace('color -= offset;', 'float lum = dot( color, vec3( 0.2126, 0.7152, 0.0722 ) );\n\tcolor *= max( lum - offset, 0.0 ) / max( lum, 1e-6 );');
  if (own === curve) throw new Error('three changed its Neutral tone mapping: the toe is no longer where Post expects it');
  return fragmentShader.replace('#include <tonemapping_pars_fragment>', own);
}

/**
 * The room is drawn into a target of its own, the only one that is antialiased: what follows are
 * whole-screen passes with no edges in them, and samples there would only cost (on both of the
 * composer's own targets, and a resolve after every pass).
 */
class RoomPass extends RenderPass {
  readonly drawn: THREE.WebGLRenderTarget;
  constructor(scene: THREE.Scene, camera: THREE.Camera, drawn: THREE.WebGLRenderTarget) {
    super(scene, camera);
    this.drawn = drawn;
  }
  override render(...[renderer, write, , dt, mask]: Parameters<RenderPass['render']>) {
    super.render(renderer, write, this.drawn, dt, mask);
  }
}
class RoomOutput extends OutputPass {
  private readonly drawn: THREE.WebGLRenderTarget;
  constructor(drawn: THREE.WebGLRenderTarget) {
    super();
    this.drawn = drawn;
  }
  override render(...[renderer, write, , dt, mask]: Parameters<OutputPass['render']>) {
    super.render(renderer, write, this.drawn, dt, mask);
  }
}

/** What the room is drawn into. Its depth is in the 24 bits its samples have: a depth of any other kind can't be resolved into. */
function roomTarget(w: number, h: number, samples: number): THREE.WebGLRenderTarget {
  return new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples, resolveDepthBuffer: false, depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType) });
}

/** Whether this device hands over the depth of an antialiased picture: asked once, of a very small one. */
function depthResolves(renderer: THREE.WebGLRenderer): boolean {
  const gl = renderer.getContext(), small = roomTarget(4, 4, 2), was = renderer.getRenderTarget();
  small.resolveDepthBuffer = true;
  for (let i = 0; i < 8 && gl.getError() !== gl.NO_ERROR; i++); // (an older one isn't this one's)
  renderer.setRenderTarget(small);
  renderer.render(new THREE.Scene(), new THREE.Camera());
  const ok = gl.getError() === gl.NO_ERROR;
  renderer.setRenderTarget(was);
  small.dispose();
  return ok;
}

export class Post {
  readonly composer: EffectComposer;
  private readonly grade: ShaderPass;
  private readonly u = gradeUniforms();
  private readonly cur = { sat: 1, dark: 0 };
  /** 1 = full white, 0 = the room. */
  white = 0;
  /** 1 = the black of the title card (the opening), 0 = the room. */
  black = 1;
  /** Extra darkening the opening holds while the room is still dim (0..1). */
  scoreDark = 0;
  /** Extra darkness for departure (0..1). */
  depart = 0;
  reducedMotion = false;
  intensityScale = 1;
  /** Film grain and vignette strengths (the look's). */
  grain = 0.032;
  vignette = 0.32;
  /** The vignette's shape (Look.vigLow). */
  vigLow = 0;
  /** The look's tonal S-curve (0 none); App weights it by the room's light. */
  contrast = 0;
  /**
   * Inside a living memory (0..1): the room's own grading (its saturation, its darkness, its
   * S-curve) lets go of the painting, and the grain is held still with the painting's drawings
   * (twelve a second) and lighter. The vignette stays: it is what the room and the memory share.
   */
  immersed = 0;
  /**
   * The two of them close (0..1, the App's, from the shot): inside, the vignette is centred again
   * (the room's sits low for its unlit ceiling) and falls off further out, so it frames the
   * picture's corners and not a face near its edge: his, upper left in the two-shot, was 13%
   * darker there than in the wide (the directors' evaluations, 2026-10-18). Only then: the wides
   * and the dusk keep the vignette they were reviewed with (the cut hides the change).
   */
  close = 0;
  private readonly roomPass: RoomPass;
  private readonly outputPass: RoomOutput;
  private turn: Pass | null = null;
  private readonly resolves: boolean;

  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, samples: number) {
    const size = renderer.getSize(new THREE.Vector2());
    // (Its depth is for drawing it, and is read afterwards only while the room is turned into a
    // memory's place: living/RoomTurn.ts asks for it then. Where antialiased depth can't be read,
    // the room does without the antialiasing, not without the places.)
    this.resolves = depthResolves(renderer);
    const drawn = roomTarget(size.x, size.y, this.resolves ? samples : 0);
    this.composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, depthBuffer: false }));
    this.roomPass = new RoomPass(scene, camera, drawn);
    this.outputPass = new RoomOutput(drawn);
    this.outputPass.material.fragmentShader = keepHueInShadow(this.outputPass.material.fragmentShader);
    this.composer.addPass(this.roomPass);
    this.composer.addPass(this.outputPass);
    // Built from its own material, so the uniforms keep their types (ShaderPass's are untyped).
    this.grade = new ShaderPass(new THREE.ShaderMaterial({
      name: 'unspecified',
      uniforms: this.u,
      vertexShader: GradeShader.vertexShader,
      fragmentShader: GradeShader.fragmentShader,
    }));
    this.composer.addPass(this.grade);
  }

  /** What is drawn over the room before the grade: what the room turns into, then the immersion into a living memory. */
  addOverlays(turn: Pass, immersion: Pass) {
    this.composer.insertPass(turn, 2);
    this.composer.insertPass(immersion, 3);
    this.turn = turn;
  }

  /** The room isn't seen at all (a living memory covers the whole view): don't draw it, nor what it has turned into. */
  set roomHidden(hidden: boolean) {
    this.roomPass.enabled = this.outputPass.enabled = !hidden;
    if (hidden && this.turn) this.turn.enabled = false;
  }
  get hidden(): boolean {
    return !this.roomPass.enabled;
  }

  /** What the room is drawn into, before the tone mapping. */
  get drawn() {
    return this.roomPass.drawn;
  }

  setSamples(asked: number) {
    const rt = this.roomPass.drawn, n = this.resolves ? asked : 0;
    if (rt.samples === n) return;
    rt.samples = n;
    rt.dispose();
  }

  setSize(w: number, h: number, pr: number) {
    this.composer.setPixelRatio(pr);
    this.composer.setSize(w, h);
    this.roomPass.drawn.setSize(w * pr, h * pr);
    this.u.uRes.value.set(w * pr, h * pr);
  }

  update(dt: number, env: Environment, time: number) {
    this.cur.sat = approach(this.cur.sat, env.saturation, dt, 3);
    // Gentle mode keeps the darkest extremes in reserve.
    const darkTarget = Math.max(env.darkness * (0.55 + 0.45 * this.intensityScale), this.depart, this.scoreDark);
    this.cur.dark = approach(this.cur.dark, darkTarget, dt, this.depart > 0 ? 2.5 : 4);
    const u = this.u;
    const im = this.immersed;
    u.uSaturation.value = this.cur.sat + (1 - this.cur.sat) * im;
    u.uDarkness.value = this.cur.dark * (1 - im);
    u.uWhite.value = this.white;
    u.uBlack.value = this.black;
    const grainTime = im > 0.5 ? Math.floor(time * 12) / 12 : time;
    u.uTime.value = this.reducedMotion ? 0.5 : grainTime * 0.25;
    u.uGrain.value = (this.reducedMotion ? this.grain * 0.625 : this.grain) * (1 - 0.6 * im);
    u.uVignette.value = this.vignette;
    const close = this.close * im;
    u.uVigLow.value = this.vigLow * (1 - close);
    u.uVigOut.value = close;
    u.uContrast.value = this.contrast * (1 - im);
  }

  render() {
    this.composer.render();
  }
}
