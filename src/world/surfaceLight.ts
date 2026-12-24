import * as THREE from 'three';
import type { ChairShade } from './ChairShade';
import { BOUNCE, BOUNCE_MEAN, BOUNCE_SIZE, BOUNCE_TOP, CHAIR_BOUNCE, CHAIR_HEIGHTS } from './bounceMap';
import { ROOM } from './layout';
import { LOOK } from './Style';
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
  /** The key's pool with no edge to it (LOOK.spread): the cosine of where it has gone, and how much of it is so. */
  uSpread: { value: new THREE.Vector2(Math.cos(LOOK.spread), 0) },
  /** The plaster close to (relief.ts). */
  uRelief: { value: null as THREE.Texture | null },
  /** The chair's shade on the floor (ChairShade): its map, its place, and how much of it there is. */
  uShade: { value: null as THREE.Texture | null },
  uShadeAt: { value: new THREE.Vector2() },
  uShadeSpan: { value: 1 },
  uShadeOn: { value: 1 },
  /** How far the key has left its place over the chair (0..1): its shadow is then the shadow map's. */
  uKeyAway: { value: 0 },
  /** What a memory playing on a wall does to the light (living/Bleed.ts): its picture in patches, its middle and its half sides; and how much light it gives, how much of that comes through the plaster round it, and how much it takes. */
  uMemory: { value: null as THREE.Texture | null },
  uMemAt: { value: new THREE.Vector3() },
  uMemU: { value: new THREE.Vector3(1, 0, 0) },
  uMemV: { value: new THREE.Vector3(0, 1, 0) },
  uMemHow: { value: new THREE.Vector3() },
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

/** The room's light now: what is bounced round it, and how far the key's pool is without an edge (1) or has a lamp's (0). */
export function setRoomLight({ fromKey, fromPanel, edgeless }: { fromKey: THREE.Color; fromPanel: THREE.Color; edgeless: number }, room: { halfW: number; halfD: number }) {
  surfaceLight.uSpread.value.y = edgeless;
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
uniform sampler2D uMemory;
uniform vec3 uMemAt, uMemU, uMemV, uMemHow;
/**
 * What a memory playing on a wall does to the light here (living/Bleed.ts): what each patch of its
 * picture sends (a small lamp that faces into the room), what soaks out of it into the plaster next
 * to it, on its own wall and round the corner, and, for a night, what it takes from the light that
 * was here.
 */
void memoryLight( vec3 n, inout vec3 irradiance, inout vec3 direct ) {
  if ( uMemHow.x + uMemHow.z <= 0.0 ) return;
  vec3 out_ = normalize( cross( uMemU, uMemV ) ), rel = vRoom - uMemAt, sum = vec3( 0.0 );
  float hw = length( uMemU ), hh = length( uMemV ), area = hw * hh * 0.5, facing = dot( n, out_ ), took = 0.0;
  // (Its own wall is beside every patch, never in front of one.)
  if ( facing < 0.999 ) for ( int j = 0; j < 2; j ++ ) for ( int i = 0; i < 4; i ++ ) {
    vec3 to = uMemU * ( ( float( i ) + 0.5 ) * 0.5 - 1.0 ) + uMemV * ( float( j ) - 0.5 ) - rel;
    float r2 = max( dot( to, to ), 1e-4 );
    to /= sqrt( r2 );
    float w = max( dot( n, to ), 0.0 ) * max( - dot( out_, to ), 0.0 ) * area / ( 3.14159265 * r2 + area );
    sum += texelFetch( uMemory, ivec2( i, j ), 0 ).rgb * w;
    took += w;
  }
  // How far from its edge (m, less inside it), its corners rounded by half a metre.
  vec2 q = vec2( dot( rel, uMemU ) / ( hw * hw ), dot( rel, uMemV ) / ( hh * hh ) );
  vec2 e = ( abs( q ) - 1.0 ) * vec2( hw, hh ) + 0.5;
  float d = length( vec3( max( e, 0.0 ), dot( rel, out_ ) ) ) + min( max( e.x, e.y ), 0.0 ) - 0.5;
  float next = max( 0.0, 0.6 + 0.4 * facing );
  float glow = next * ( 1.0 - smoothstep( -0.5, 0.9, d ) );
  // (Further out it is the light of more of the picture, so its colours run together.)
  vec2 near_ = q * 0.5 / ( 1.0 + 3.0 * max( d, 0.0 ) ) + 0.5;
  sum += texture2D( uMemory, clamp( near_, vec2( 0.125, 0.25 ), vec2( 0.875, 0.75 ) ) ).rgb * glow * uMemHow.y;
  took += next * ( 1.0 - smoothstep( -0.2, 1.4, d ) );
  float kept = 1.0 - uMemHow.z * min( 1.0, took );
  irradiance = irradiance * kept + sum * uMemHow.x * 3.14159265;
  direct *= kept;
}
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
 *
 * `fleck` is the grains in it, that a floor shows and paint covers.
 */
const reliefOf = (floor: boolean) => /* glsl */ `
uniform sampler2D uRelief;
vec3 grainU, grainV;
float grainSlope, fleck = 0.0;
vec4 reliefAt( vec2 q, float part, vec2 dx, vec2 dy ) {
  return textureGrad( uRelief, q + sin( vec2( 3.0, 7.0 ) * part ), dx, dy ) * 2.0 - 1.0;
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
  float far = length( vViewPosition ), texel = sqrt( length( dx ) * length( dy ) );
  float held = ( 1.0 - smoothstep( 0.0015, 0.004, texel ) ) * ( 1.0 - smoothstep( 1.3, 2.2, far ) );
  float shown = ${floor ? '( 1.0 - smoothstep( 0.003, 0.005, texel ) ) * ( 1.0 - smoothstep( 1.8, 2.8, far ) )' : '0.0'};
  if ( held + shown <= 0.0 || off > 0.03 ) return vec3( 0.0 );
  float part = 6.0 + 3.0 * sin( q.x * 2.3 + 1.7 * sin( q.y * 1.9 ) ) + 3.0 * sin( q.y * 2.9 + 1.9 * sin( q.x * 1.3 + 0.8 ) );
  float over = smoothstep( 0.3, 0.7, fract( part ) );
  q /= ${RELIEF_M.toFixed(3)}, dx /= ${RELIEF_M.toFixed(3)}, dy /= ${RELIEF_M.toFixed(3)};
  // (As rough where two parts meet as in the middle of one.)
  vec4 g = ( reliefAt( q, floor( part ), dx, dy ) * ( 1.0 - over ) + reliefAt( q, floor( part ) + 1.0, dx, dy ) * over ) / length( vec2( 1.0 - over, over ) );
  fleck = g.a * shown;
  return g.rgb * vec3( ${RELIEF_SLOPE.toFixed(1)}, ${RELIEF_SLOPE.toFixed(1)}, ${RELIEF_HEIGHT.toFixed(1)} ) * held;
}
`;
const RELIEF_NORMAL = /* glsl */ `
#include <normal_fragment_maps>
vec3 smoothed = normal;
normal = normalize( normal - mat3( viewMatrix ) * ( grainU * grain.x + grainV * grain.y ) * grainSlope );
`;

const swap = (s: string, find: RegExp, put: string) => {
  if (!find.test(s)) throw new Error(`three changed how it adds up its lights: ${String(find)}`);
  return s.replace(find, put);
};
/**
 * How the key falls off across the floor. Three's spotlight is a stage lamp's: even in the middle, a
 * steep shoulder, and then nothing. What comes down from a skylight has no edge: there is a little
 * less of it at every step further out. The chair alone, and a light a memory holds, are a lamp's still.
 */
const SOFT_EDGE = 'uniform vec2 uSpread;\n' + swap(THREE.ShaderChunk.lights_pars_begin, /return (smoothstep\( coneCosine, penumbraCosine, angleCosine \));/,
  'return mix( $1, pow( clamp( ( angleCosine - uSpread.x ) / ( 1.0 - uSpread.x ), 0.0, 1.0 ), 3.0 ), uSpread.y );');

/** Where the key's shadow is taken off its light. */
const KEY_SHADOW = /directLight\.color \*= (\( directLight\.visible && receiveShadow \) \? getShadow\( spotShadowMap[^;]*);/;

/**
 * The lights' own chunk, on the chair: a rail or a post is narrower than the skylight is wide, so
 * some of it is always seen past them, and their shadow on the seat is never as dark as the seat's
 * own on what is under it. (A memory's lamp is small, and its shadows are whole.)
 */
const chairLights = (seat: number) => swap(THREE.ShaderChunk.lights_fragment_begin, KEY_SHADOW,
  `directLight.color *= mix( 1.0, $1, 1.0 - 0.35 * smoothstep( ${(seat - 0.032).toFixed(3)}, ${(seat - 0.007).toFixed(3)}, vRoom.y ) * ( 1.0 - uKeyAway ) );`);

/** And on the floor, with the chair's shade where each kind of light is added up. */
function floorLights(): string {
  let s = swap(THREE.ShaderChunk.lights_fragment_begin, KEY_SHADOW,
    'if ( uKeyAway > 0.0 ) directLight.color *= mix( 1.0 - chairShade.r, $1, uKeyAway );\n\t\telse directLight.color *= 1.0 - chairShade.r;');
  // (The panel's sheen lies on the floor as it was floated: over every grain of sand in it, a dry floor looked wet.)
  s = swap(s, /(RE_Direct_RectArea\([^;]*)geometryNormal([^;]*;)/, 'unshaded = reflectedLight;\n\t\t$1smoothed$2\n\t\treflectedLight.directDiffuse = mix( reflectedLight.directDiffuse, unshaded.directDiffuse, chairShade.g );\n\t\treflectedLight.directSpecular = mix( reflectedLight.directSpecular, unshaded.directSpecular, chairShade.g );');
  return /* glsl */ `
  vec3 chairShade = vec3( 0.0 );
  vec2 shadeAt = ( vRoom.xz - uShadeAt ) / uShadeSpan;
  if ( max( abs( shadeAt.x ), abs( shadeAt.y ) ) < 0.5 ) {
    chairShade = texture2D( uShade, shadeAt + 0.5 ).rgb;
    // In the lit room some of the light gets into it (\`uShadeOn\`): more of it at its open edge than
    // in under the seat and against the feet.
    float deep = mix( 0.86, 1.045, smoothstep( 0.08, 0.30, chairShade.b ) );
    chairShade.rg *= mix( 1.0, deep, smoothstep( 0.0, 0.17, 1.0 - uShadeOn ) );
    chairShade *= uShadeOn;
  }
  ReflectedLight unshaded;
  ${s}
  irradiance += roomBounce();
  memoryLight( normalize( vFacing ), irradiance, reflectedLight.directDiffuse );
  irradiance *= 1.0 - chairShade.b;
  `;
}

export interface Part {
  /** It lies under the chair and takes its shade. */
  floor?: boolean;
  /** It is the chair, and its seat is this high (m). */
  chair?: { seat: number };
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
export function inTheRoom<M extends THREE.MeshStandardMaterial>(mat: M, { floor = false, chair, relief = false, also }: Part = {}): M {
  mat.onBeforeCompile = (shader) => {
    also?.patch(shader);
    Object.assign(shader.uniforms, surfaceLight);
    shader.vertexShader = VERTEX_HEAD + shader.vertexShader.replace('#include <project_vertex>', VERTEX);
    shader.fragmentShader = FRAGMENT_HEAD + shader.fragmentShader
      .replace('void main() {', `${chair ? ON_CHAIR : ON_SURFACE}${relief ? reliefOf(floor) : ''}\nvoid main() {${relief ? '\nvec3 grain = roomGrain();' : ''}`)
      .replace('#include <normal_fragment_maps>', relief ? RELIEF_NORMAL : '#include <normal_fragment_maps>')
      .replace('#include <lights_fragment_begin>', `${floor ? floorLights() : `${chair ? chairLights(chair.seat) : '#include <lights_fragment_begin>'}\nirradiance += roomBounce(${chair ? ' normal ' : ''});\nmemoryLight( ${chair ? 'inverseTransformDirection( normal, viewMatrix )' : 'normalize( vFacing )'}, irradiance, reflectedLight.directDiffuse );`}${relief ? '\n// (Less light finds its way down into a pore.)\nirradiance *= 1.0 + 0.015 * grain.z;' : ''}`)
      .replace('#include <lights_pars_begin>', SOFT_EDGE)
      .replace('#include <map_fragment>', floor ? '#include <map_fragment>\n// (Grains of what the concrete was mixed with, for as far off as they can be seen.)\ndiffuseColor.rgb *= 1.0 + 0.1 * fleck;' : '#include <map_fragment>');
    if (chair) {
      // (Marked in the target's alpha, for what the room turns into: living/RoomTurn.ts.)
      shader.fragmentShader = shader.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor.a = 2.0;');
      shader.vertexShader = keepInside(shader.vertexShader);
      shader.fragmentShader = keepInside(shader.fragmentShader);
    }
  };
  mat.customProgramCacheKey = () => ['room', floor && 'floor', chair && 'chair', relief && 'relief', also?.name].filter(Boolean).join('-');
  return mat;
}
