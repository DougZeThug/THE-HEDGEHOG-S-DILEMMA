import * as THREE from 'three';
import type { ChairShade } from './ChairShade';
import { BOUNCE, BOUNCE_MEAN, BOUNCE_SIZE, BOUNCE_TOP, CHAIR_BOUNCE, CHAIR_HEIGHTS } from './bounceMap';
import { ROOM } from './layout';
import { RELIEF_HEIGHT, RELIEF_M, RELIEF_SLOPE } from './relief';

/*
 * How the room's own surfaces take its light, beyond what three's standard material does: one
 * small addition to that material's shader, shared by everything the room is made of, so the walls,
 * the floor, the chair and the writing are all in the same light.
 */
/** The bounced light worked out for the room (scripts/bounce.ts), a layer for each surface: r from the key, g from the panel. */
function bounceTexture(): THREE.DataArrayTexture {
  const bytes = Uint8Array.from(atob(BOUNCE), (c) => c.charCodeAt(0));
  const half = Uint16Array.from(bytes, (b, i) => THREE.DataUtils.toHalfFloat((b / 255) * BOUNCE_TOP[i % 2]));
  const t = new THREE.DataArrayTexture(half, BOUNCE_SIZE, BOUNCE_SIZE, bytes.length / 2 / BOUNCE_SIZE ** 2);
  t.format = THREE.RGFormat;
  t.type = THREE.HalfFloatType;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

export const surfaceLight = {
  /** Light bounced round the room: its map, and what of it comes from the key and from the panel now (colour and strength). */
  uBounce: { value: bounceTexture() },
  uFromKey: { value: new THREE.Color(0) },
  uFromPanel: { value: new THREE.Color(0) },
  /** The room's half width, height and half depth now (m): the walls drift, and their light with them. */
  uRoom: { value: new THREE.Vector3(ROOM.halfW, ROOM.height, ROOM.halfD) },
  /** The plaster close to (relief.ts). */
  uRelief: { value: null as THREE.Texture | null },
  /** The chair's shade on the floor (ChairShade): its map, its place, and how much of it there is. */
  uShade: { value: null as THREE.Texture | null },
  uShadeAt: { value: new THREE.Vector2() },
  uShadeSpan: { value: 1 },
  uShadeOn: { value: 1 },
  /** How far the key has left its place over the chair (0..1): its shadow is then the shadow map's. */
  uKeyAway: { value: 0 },
};

export function setChairShade(shade: ChairShade, strength: number, keyAway: number) {
  surfaceLight.uShade.value = shade.target.texture;
  surfaceLight.uShadeAt.value.copy(shade.at);
  surfaceLight.uShadeSpan.value = shade.span;
  surfaceLight.uShadeOn.value = strength;
  surfaceLight.uKeyAway.value = keyAway;
}

export function setRelief(tile: THREE.Texture) {
  surfaceLight.uRelief.value = tile;
}

/** The light bounced round the room now. */
export function setBounce(fromKey: THREE.Color, fromPanel: THREE.Color, room: { halfW: number; halfD: number }) {
  surfaceLight.uFromKey.value.copy(fromKey);
  surfaceLight.uFromPanel.value.copy(fromPanel);
  surfaceLight.uRoom.value.set(room.halfW, ROOM.height, room.halfD);
}

const VERTEX_HEAD = /* glsl */ `
varying vec3 vRoom;
varying vec3 vFacing;
`;
const VERTEX = /* glsl */ `
#include <project_vertex>
vRoom = (modelMatrix * vec4(transformed, 1.0)).xyz;
vFacing = mat3(modelMatrix) * objectNormal;
`;
const vec2s = (c: readonly (readonly number[])[]) => c.map(([a, b]) => `vec2(${a.toFixed(6)}, ${b.toFixed(6)})`).join(', ');
const FRAGMENT_HEAD = /* glsl */ `
varying vec3 vRoom;
varying vec3 vFacing;
uniform sampler2DArray uBounce;
uniform vec3 uFromKey, uFromPanel, uRoom;
uniform sampler2D uShade;
uniform vec2 uShadeAt;
uniform float uShadeSpan, uShadeOn, uKeyAway;
`;

/**
 * Bounced light on the room's own surfaces: from the map, by which way they face. (While a memory
 * holds the key, or it leans to the visitor, its light is somewhere else in the room: as much of
 * it, from nowhere in particular.)
 */
const ON_SURFACE = /* glsl */ `
vec3 roomBounce() {
  vec3 n = vFacing, a = abs( n );
  vec3 q = vec3( vRoom.x / uRoom.x * 0.5 + 0.5, vRoom.y / uRoom.y, vRoom.z / uRoom.z * 0.5 + 0.5 );
  vec3 at = a.y > max( a.x, a.z ) ? vec3( q.xz, n.y > 0.0 ? 0.0 : 1.0 ) : a.z > a.x ? vec3( q.xy, n.z > 0.0 ? 2.0 : 3.0 ) : vec3( q.zy, n.x > 0.0 ? 4.0 : 5.0 );
  vec2 e = texture( uBounce, at ).rg;
  e.r = mix( e.r, ${BOUNCE_MEAN[0].toFixed(6)}, uKeyAway );
  return e.r * uFromKey + e.g * uFromPanel;
}
`;
/** And on the chair, which faces every way: from each side of it, at two heights. */
const ON_CHAIR = /* glsl */ `
const vec2 LOW[6] = vec2[6]( ${vec2s(CHAIR_BOUNCE[0])} );
const vec2 HIGH[6] = vec2[6]( ${vec2s(CHAIR_BOUNCE[1])} );
vec3 roomBounce( vec3 normal ) {
  vec3 n = inverseTransformDirection( normal, viewMatrix ), w = n * n;
  ivec3 s = ivec3( n.x > 0.0 ? 0 : 1, n.y > 0.0 ? 2 : 3, n.z > 0.0 ? 4 : 5 );
  float h = clamp( ( vRoom.y - ${CHAIR_HEIGHTS[0].toFixed(3)} ) / ${(CHAIR_HEIGHTS[1] - CHAIR_HEIGHTS[0]).toFixed(3)}, 0.0, 1.0 );
  vec2 e = w.x * mix( LOW[s.x], HIGH[s.x], h ) + w.y * mix( LOW[s.y], HIGH[s.y], h ) + w.z * mix( LOW[s.z], HIGH[s.z], h );
  e.r = mix( e.r, ${BOUNCE_MEAN[0].toFixed(6)}, uKeyAway );
  return e.r * uFromKey + e.g * uFromPanel;
}
`;

/**
 * The plaster's own relief where this is (relief.ts): xy its slope and z its height, in their usual
 * sizes. It is for close to: gone by a couple of metres on any screen, and sooner where a pixel is
 * too big to hold it. Laid on the surface and not on the room: as a wall draws back it goes with it,
 * and with what is written on it. Everything on a wall reads the same relief at the same place;
 * nothing off it (words in the air) does.
 *
 * One tile would come round again every 56 cm, and be seen to. So each part of a surface, a hand or
 * two across and shaped like nothing in particular, reads the tile from somewhere else, and each
 * goes over into the next (`part`).
 */
const RELIEF = /* glsl */ `
uniform sampler2D uRelief;
vec3 grainU, grainV;
float grainSlope;
vec3 reliefAt( vec2 q, float part, vec2 dx, vec2 dy ) {
  return textureGrad( uRelief, q + sin( vec2( 3.0, 7.0 ) * part ), dx, dy ).rgb * 2.0 - 1.0;
}
vec3 roomGrain() {
  vec3 a = abs( vFacing ), was = vRoom / uRoom * vec3( ${ROOM.halfW.toFixed(3)}, ${ROOM.height.toFixed(3)}, ${ROOM.halfD.toFixed(3)} );
  vec2 q;
  float off;
  grainV = vec3( 0.0, 1.0, 0.0 );
  if ( a.y > max( a.x, a.z ) ) {
    q = was.xz;
    grainU = vec3( 1.0, 0.0, 0.0 );
    grainV = vec3( 0.0, 0.0, 1.0 );
    // (A memory brings the key down low over the floor: at that slant half of this is plenty.)
    grainSlope = vFacing.y > 0.0 ? 0.035 - 0.015 * uKeyAway : 0.04;
    off = min( vRoom.y, uRoom.y - vRoom.y );
  } else if ( a.z > a.x ) {
    q = was.xy;
    grainU = vec3( 1.0, 0.0, 0.0 );
    // The wall with the light full on it, and the most to read, is the smoothest.
    grainSlope = vFacing.z > 0.0 ? 0.06 : 0.085;
    q.x += vFacing.z > 0.0 ? 0.0 : 0.31;
    off = uRoom.z - abs( vRoom.z );
  } else {
    q = was.zy;
    grainU = vec3( 0.0, 0.0, 1.0 );
    grainSlope = 0.085;
    q.x += vFacing.x > 0.0 ? 0.17 : 0.43;
    off = uRoom.x - abs( vRoom.x );
  }
  vec2 dx = dFdx( q ), dy = dFdy( q );
  float held = ( 1.0 - smoothstep( 0.0015, 0.004, sqrt( length( dx ) * length( dy ) ) ) ) * ( 1.0 - smoothstep( 1.3, 2.2, length( vViewPosition ) ) ) * step( off, 0.03 );
  if ( held <= 0.0 ) return vec3( 0.0 );
  float part = 6.0 + 3.0 * sin( q.x * 2.3 + 1.7 * sin( q.y * 1.9 ) ) + 3.0 * sin( q.y * 2.9 + 1.9 * sin( q.x * 1.3 + 0.8 ) );
  float over = smoothstep( 0.3, 0.7, fract( part ) );
  q /= ${RELIEF_M.toFixed(3)}, dx /= ${RELIEF_M.toFixed(3)}, dy /= ${RELIEF_M.toFixed(3)};
  // (As rough where two parts meet as in the middle of one.)
  vec3 g = ( reliefAt( q, floor( part ), dx, dy ) * ( 1.0 - over ) + reliefAt( q, floor( part ) + 1.0, dx, dy ) * over ) / length( vec2( 1.0 - over, over ) );
  return g * vec3( ${RELIEF_SLOPE.toFixed(1)}, ${RELIEF_SLOPE.toFixed(1)}, ${RELIEF_HEIGHT.toFixed(1)} ) * held;
}
`;
const RELIEF_NORMAL = /* glsl */ `
#include <normal_fragment_maps>
vec3 smoothed = normal;
normal = normalize( normal - mat3( viewMatrix ) * ( grainU * grain.x + grainV * grain.y ) * grainSlope );
`;

/** The lights' own chunk, with the chair's shade where each kind of light is added up. */
function floorLights(): string {
  const own = THREE.ShaderChunk.lights_fragment_begin;
  const swap = (s: string, find: RegExp, put: string) => {
    if (!find.test(s)) throw new Error(`three changed how it adds up its lights: ${String(find)}`);
    return s.replace(find, put);
  };
  let s = swap(own, /directLight\.color \*= (\( directLight\.visible && receiveShadow \) \? getShadow\( spotShadowMap[^;]*);/,
    'if ( uKeyAway > 0.0 ) directLight.color *= mix( 1.0 - chairShade.r, $1, uKeyAway );\n\t\telse directLight.color *= 1.0 - chairShade.r;');
  // (The panel's sheen lies on the floor as it was floated: over every grain of sand in it, a dry floor looked wet.)
  s = swap(s, /(RE_Direct_RectArea\([^;]*)geometryNormal([^;]*;)/, 'unshaded = reflectedLight;\n\t\t$1smoothed$2\n\t\treflectedLight.directDiffuse = mix( reflectedLight.directDiffuse, unshaded.directDiffuse, chairShade.g );\n\t\treflectedLight.directSpecular = mix( reflectedLight.directSpecular, unshaded.directSpecular, chairShade.g );');
  return /* glsl */ `
  vec3 chairShade = vec3( 0.0 );
  vec2 shadeAt = ( vRoom.xz - uShadeAt ) / uShadeSpan;
  if ( max( abs( shadeAt.x ), abs( shadeAt.y ) ) < 0.5 ) chairShade = texture2D( uShade, shadeAt + 0.5 ).rgb * uShadeOn;
  ReflectedLight unshaded;
  ${s}
  irradiance = ( irradiance + roomBounce() ) * ( 1.0 - chairShade.b );
  `;
}

export interface Part {
  /** It lies under the chair and takes its shade. */
  floor?: boolean;
  /** It is the chair. */
  chair?: boolean;
  /** It is plaster or concrete, or lies on it: it has the surface's own relief. */
  relief?: boolean;
  /** What else its shader does, and a name for that (for three to share the program by). */
  also?: { name: string; patch: (shader: THREE.WebGLProgramParametersWithUniforms) => void };
}

/**
 * The chair's colour and grain, read inside each of its faces. Its bars are a few centimetres thick
 * and mostly seen edge on; where a face only grazes a pixel, three reads its colour from the
 * pixel's middle, which is off the face, and gets a colour the wood doesn't have (a teal or a white
 * speck along an edge that comes and goes as you walk). Not where its fine relief is read: the
 * relief's own axes are worked out from how that changes from pixel to pixel.
 */
const INSIDE = ['color_pars_vertex', 'color_pars_fragment', 'uv_pars_vertex', 'uv_pars_fragment'] as const;
const keepInside = (source: string) => INSIDE.reduce((s, name) =>
  s.replace(`#include <${name}>`, () => THREE.ShaderChunk[name].replace(/varying (?!vec2 vNormalMapUv)/g, 'centroid varying ')), source);

/** Make a material part of the room. */
export function inTheRoom<M extends THREE.MeshStandardMaterial>(mat: M, { floor = false, chair = false, relief = false, also }: Part = {}): M {
  mat.onBeforeCompile = (shader) => {
    also?.patch(shader);
    Object.assign(shader.uniforms, surfaceLight);
    shader.vertexShader = VERTEX_HEAD + shader.vertexShader.replace('#include <project_vertex>', VERTEX);
    shader.fragmentShader = FRAGMENT_HEAD + shader.fragmentShader
      .replace('void main() {', `${chair ? ON_CHAIR : ON_SURFACE}${relief ? RELIEF : ''}\nvoid main() {${relief ? '\nvec3 grain = roomGrain();' : ''}`)
      .replace('#include <normal_fragment_maps>', relief ? RELIEF_NORMAL : '#include <normal_fragment_maps>')
      .replace('#include <lights_fragment_begin>', `${floor ? floorLights() : `#include <lights_fragment_begin>\nirradiance += roomBounce(${chair ? ' normal ' : ''});`}${relief ? '\n// (Less light finds its way down into a pore.)\nirradiance *= 1.0 + 0.015 * grain.z;' : ''}`);
    if (chair) {
      shader.vertexShader = keepInside(shader.vertexShader);
      shader.fragmentShader = keepInside(shader.fragmentShader);
    }
  };
  mat.customProgramCacheKey = () => ['room', floor && 'floor', chair && 'chair', relief && 'relief', also?.name].filter(Boolean).join('-');
  return mat;
}
