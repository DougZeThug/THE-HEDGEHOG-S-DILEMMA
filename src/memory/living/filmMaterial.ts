import * as THREE from 'three';

/** The render target a living memory is drawn into (sized to what is seen; mipmapped only on the wall). */
export function livingTarget(width: number, height: number): THREE.WebGLRenderTarget {
  const t = new THREE.WebGLRenderTarget(width, height, {
    type: THREE.UnsignedByteType,
    format: THREE.RGBAFormat,
    depthBuffer: false,
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
    magFilter: THREE.LinearFilter,
  });
  t.texture.colorSpace = THREE.NoColorSpace;
  t.texture.anisotropy = 4;
  return t;
}

/** An orthographic camera over a part of the painting's uv square (the view: x0, y0, w, h). */
export function livingCamera(): THREE.OrthographicCamera {
  const c = new THREE.OrthographicCamera(0, 1, 1, 0, -1, 1);
  c.position.z = 0.5;
  return c;
}

/**
 * A film's frame as it is (src/memory/living/FilmScene.ts): its pixels in sRGB, like the
 * paintings' (the window composites in sRGB).
 */
const FILM_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;
const FILM_FRAG = /* glsl */ `
  uniform sampler2D uFilm;
  varying vec2 vUv;
  void main() { gl_FragColor = vec4(texture2D(uFilm, vUv).rgb, 1.0); }
`;
let blankFilm: THREE.DataTexture | null = null;
/**
 * A film material kept for good: while one lives, every film's material is the same program. (A
 * program goes with the last material using it: warmed and disposed, the film's was compiled again
 * on the way in: the memory playtest, 2026-10-21.)
 */
let keptFilm: THREE.ShaderMaterial | null = null;

/** The film's material, showing `texture` (a video's), or black until it has one. */
export function filmMaterial(texture: THREE.Texture | null): THREE.ShaderMaterial {
  if (!blankFilm) {
    blankFilm = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
    blankFilm.needsUpdate = true;
  }
  return new THREE.ShaderMaterial({
    vertexShader: FILM_VERT,
    fragmentShader: FILM_FRAG,
    uniforms: { uFilm: { value: texture ?? blankFilm } },
    depthTest: false,
    depthWrite: false,
  });
}

/**
 * Compile the film's program now (at boot), for the target it is really drawn into, so nothing
 * compiles when someone goes in. The material is kept for good (`keptFilm`).
 */
export function warmFilm(renderer: THREE.WebGLRenderer): void {
  const scene = new THREE.Scene();
  const quad = new THREE.PlaneGeometry(1, 1);
  quad.translate(0.5, 0.5, 0);
  keptFilm ??= filmMaterial(null);
  scene.add(new THREE.Mesh(quad, keptFilm));
  const target = livingTarget(16, 16);
  const cam = livingCamera();
  const prev = renderer.getRenderTarget();
  renderer.setRenderTarget(target);
  renderer.compile(scene, cam);
  renderer.render(scene, cam);
  renderer.setRenderTarget(prev);
  target.dispose();
  quad.dispose();
}
