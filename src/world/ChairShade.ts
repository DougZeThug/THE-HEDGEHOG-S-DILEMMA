import * as THREE from 'three';
import { ROOM, PANEL } from './layout';

/** How much of the floor the map holds (m, square), and its size. */
const SPAN = 1.7;
const SIZE = 384;
const VERTEX = /* glsl */ `
  uniform mat4 uBoxes[BOXES];
  uniform mat4 uChair;
  uniform vec3 uKey;
  uniform float uWide;
  uniform vec2 uAt;
  flat out vec3 vAdds;
  void main() {
    int s = gl_InstanceID / BOXES;
    int set = s / SAMPLES;
    vec3 p = (uChair * uBoxes[gl_InstanceID % BOXES] * vec4(position, 1.0)).xyz;
    p.y = max(p.y, 0.0);
    // Evenly spread, never in rows (rows would show as steps along the seat's edge).
    vec2 h = fract(vec2(0.7548776662, 0.5698402910) * float(s - set * SAMPLES) + 0.5);
    vec2 disc = sqrt(h.x) * vec2(cos(6.2831853 * h.y), sin(6.2831853 * h.y));
    vec2 q;
    if (set == 2) {
      // From all round: a direction for each sample, as many as each part of the room's light counts for.
      disc *= 0.97;
      q = p.xz - disc * p.y / sqrt(1.0 - dot(disc, disc));
    } else {
      vec3 l = set == 0 ? uKey + vec3(disc.x, 0.0, disc.y) * uWide * 0.5 : vec3(PANEL_X, HEIGHT, PANEL_Z) + 0.9 * vec3(h.x - 0.5, 0.0, h.y - 0.5);
      q = l.xz + (p.xz - l.xz) * l.y / max(l.y - p.y, 0.05);
    }
    vAdds = vec3(set == 0, set == 1, set == 2) / float(SAMPLES);
    // Each sample nearer than the one before, and flat: where its boxes overlap it counts once.
    float z = 1.0 - 2.0 * (float(s) + 0.5) / float(3 * SAMPLES);
    // (Where a foot stands every sample falls in the same place: each a little aside, or its edge is a stair.)
    gl_Position = vec4((q - uAt) / (SPAN * 0.5) + (h - 0.5) * 3.0 / float(SIZE), z, 1.0);
  }
`;
const FRAGMENT = /* glsl */ `
  flat in vec3 vAdds;
  void main() { gl_FragColor = vec4(vAdds, 1.0); }
`;

/**
 * The chair's shade on the floor, worked out from the chair: how much of each light it keeps from
 * each point (r: the key, from the drifting light over it; g: the skylight's panel; b: the light
 * that comes from all round). Its bars and boards are laid flat on the floor from many points
 * across each source and added up, so a shadow is as sharp as its height makes it. Three small
 * sets of boxes, drawn once and kept until the light over it or the chair moves (`update`).
 */
export class ChairShade {
  readonly target: THREE.WebGLRenderTarget;
  /** The middle of the map (world x, z). */
  readonly at = new THREE.Vector2();
  readonly span = SPAN;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.Camera();
  private readonly material: THREE.ShaderMaterial;
  private readonly key = new THREE.Vector3();
  private readonly wide = { value: 0 };
  private readonly chair = new THREE.Matrix4();
  private readonly was = new THREE.Color();
  /** The chair's place (x, z) and turn when it was last drawn. */
  private readonly stood = new THREE.Vector3(Infinity, 0, 0);

  /** `boxes`: the chair's parts, each a unit cube carried to its place in the chair. */
  constructor(boxes: THREE.Matrix4[], quality: 'low' | 'medium' | 'high') {
    const samples = quality === 'low' ? 32 : 64;
    this.target = new THREE.WebGLRenderTarget(SIZE, SIZE, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: true });
    this.material = new THREE.ShaderMaterial({
      defines: { BOXES: boxes.length, SAMPLES: samples, SPAN, SIZE, HEIGHT: (ROOM.height - 0.02).toFixed(3), PANEL_X: PANEL.x.toFixed(3), PANEL_Z: PANEL.z.toFixed(3) },
      uniforms: { uBoxes: { value: boxes }, uChair: { value: this.chair }, uKey: { value: this.key }, uWide: this.wide, uAt: { value: this.at } },
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      side: THREE.DoubleSide,
      transparent: true,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
      depthFunc: THREE.LessDepth,
    });
    const box = new THREE.BoxGeometry(1, 1, 1);
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = box.index;
    geo.setAttribute('position', box.attributes.position);
    geo.instanceCount = boxes.length * samples * 3;
    const mesh = new THREE.Mesh(geo, this.material);
    mesh.frustumCulled = false;
    this.scene.add(mesh);
  }

  /**
   * Draw it again if what it shows has changed: the light over the chair, at `key` (world) and
   * `wide` metres across, or the chair. (Where that light points, and how wide a beam, are nothing
   * to it; and while the light is `away`, held by a memory, its part of this isn't used.)
   */
  update(renderer: THREE.WebGLRenderer, key: THREE.Vector3, wide: number, away: boolean, chair: THREE.Object3D) {
    const { x, z } = chair.position, turn = chair.rotation.y;
    const moved = Math.abs(x - this.stood.x) > 0.001 || Math.abs(z - this.stood.y) > 0.001 || Math.abs(turn - this.stood.z) > 0.002;
    if (!moved && (away || (wide === this.wide.value && key.distanceTo(this.key) < 0.005))) return;
    this.stood.set(x, z, turn);
    this.draw(renderer, key, wide, chair);
  }

  /** Draw it next time, whatever moved (the GL context came back without it). */
  invalidate() {
    this.stood.set(Infinity, 0, 0);
  }

  private draw(renderer: THREE.WebGLRenderer, key: THREE.Vector3, wide: number, chair: THREE.Object3D) {
    chair.updateMatrixWorld();
    this.key.copy(key);
    this.wide.value = wide;
    this.chair.copy(chair.matrixWorld);
    // The shadow falls away from the light: the map is set that way from the chair.
    this.at.set(chair.position.x, chair.position.z);
    const away = new THREE.Vector2(chair.position.x - key.x, chair.position.z - key.z).multiplyScalar(0.2).clampLength(0, 0.3);
    this.at.add(away);
    const target = renderer.getRenderTarget();
    renderer.getClearColor(this.was);
    const alpha = renderer.getClearAlpha();
    renderer.setRenderTarget(this.target);
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    renderer.render(this.scene, this.camera);
    renderer.setRenderTarget(target);
    renderer.setClearColor(this.was, alpha);
  }
}
