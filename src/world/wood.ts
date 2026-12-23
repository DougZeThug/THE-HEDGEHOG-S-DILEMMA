import * as THREE from 'three';
import { makeNoise } from './noise';
import { canvas } from './textures';
import { Rng } from '../core/rng';
import type { Part } from './surfaceLight';
import { scanDetail, scanNormal, sampleDetail, type NormalTile } from './scans';

/**
 * Wood for a small hand-made chair: oiled walnut, long grain that wanders, the occasional
 * ring figure, open pores. The grain runs along the texture's U axis, so parts are UV-mapped
 * with their length along U.
 *
 * The figure is broad enough to survive at room distance (a chair 3 m away is a few hundred
 * pixels tall; fine grain mips away to a flat colour). The top half of the texture (v 0.5–1)
 * is the seat's own: two boards glued side by side, one a shade lighter, the joint a faint
 * line, the edges darker where hands and years have not polished them.
 */
export const SEAT_V0 = 0.5;
/** Beside the seat's boards, the wood cut across: the posts' tops and the ends of the seat's boards. */
export const END_GRAIN = { u: 0.82, v: 0.52, w: 0.16, h: 0.46 };

/**
 * Where an atlas pixel is on the wood, in metres: the legs' half runs 2.2 units of u per metre
 * along the grain and 2.2 of v per metre round the bar (timber.ts); the seat's quarter is
 * the seat's top, about 0.375 m by 0.35 m.
 */
function atlasMetres(x: number, y: number, W: number, H: number, seatH: number, seatW: number): { seat: boolean; a: number; b: number } {
  if (y < seatH && x < seatW) return { seat: true, a: (x / seatW) * 0.375, b: (y / seatH) * 0.35 };
  return { seat: false, a: x / W / 2.2, b: (1 - y / H) / 2.2 };
}

/** A tile's pixel at metres (it tiles), nearest. */
function tileAt(t: NormalTile, xm: number, ym: number, out: number[]): number[] {
  const x = ((Math.floor((xm / t.metres) * t.w) % t.w) + t.w) % t.w;
  const y = ((Math.floor((ym / t.metres) * t.h) % t.h) + t.h) % t.h;
  const i = (y * t.w + x) * 4;
  out[0] = t.rgba[i];
  out[1] = t.rgba[i + 1];
  out[2] = t.rgba[i + 2];
  return out;
}

export function woodMaps(seed = 7): { map: THREE.CanvasTexture; rough: THREE.CanvasTexture; normal: THREE.CanvasTexture | null } {
  const W = 1024, H = 512;
  const [c, g] = canvas(W, H);
  const [rc, rg] = canvas(W, H);
  const img = g.createImageData(W, H);
  const rimg = rg.createImageData(W, H);
  const warp = makeNoise(seed), fig = makeNoise(seed + 1), fine = makeNoise(seed + 3);
  const light = [172, 141, 111], dark = [122, 93, 73], deep = [62, 45, 33];
  // Real wood's fine structure (scans.ts): the members' straight grain, the seat's worn board.
  // The members' scan has its grain running down the image, so it is turned to run along U.
  const grainScan = scanDetail('wood-grain'), seatScan = scanDetail('wood-seat');
  // The seat occupies canvas rows 0..seatH (v from 1 down to SEAT_V0; the canvas is flipped).
  const seatH = Math.round(H * (1 - SEAT_V0));
  const seatW = Math.round(W * 0.8);
  for (let y = 0; y < H; y++) {
    const inSeat = y < seatH;
    // The seat: two boards, the joint across the middle of its depth; the back board's grain
    // starts elsewhere in the log and is a shade lighter.
    let board = -1;
    if (inSeat) board = y < seatH * 0.55 ? 0 : 1;
    for (let x = 0; x < W; x++) {
      // Long, calm grain: lines run along U and only drift slowly.
      const yy = y + (board === 1 ? 157 : 0);
      const w = warp.fbm(x / 1400, yy / 260, 3) * 2.6 + warp.fbm(x / 90, yy / 40, 2) * 0.12;
      // Rings at uneven spacing (fast and slow years), not a regular stripe.
      const across = (yy + 26 * fig.fbm(x / 700, yy / 70, 2)) / 40 + w;
      const ring = 0.5 + 0.5 * Math.sin(across * Math.PI * 2);
      const late = Math.pow(ring, 2.6); // latewood lines
      const figure = fig.fbm(x / 160, yy / 140, 3);
      // A year's growth is a few millimetres, wide in good years and close in poor ones: seen near
      // to, inside the broad figure that carries across the room.
      const years = across * 5.3 + (inSeat ? 4 : 2.2) * fine.fbm(yy / 34, x / 1900, 2);
      const year = Math.pow(0.5 + 0.5 * Math.sin(years * Math.PI * 2), 3) * (0.35 + 0.9 * fine.fbm(x / 420, yy / 26, 2));
      // The seat is wide, flat-sawn board: quieter latewood (a regular stripe across it read as
      // corduroy), and its figure drawn out along the grain (in round patches it read as stains).
      // Turned and bent parts keep the strong rings.
      const t = Math.min(1, Math.max(0, inSeat && x < seatW
        ? 0.28 + 0.2 * late + 0.18 * year + 0.34 * (fig.fbm(x / 620, yy / 46, 3) - 0.5)
        : 0.26 + 0.2 * late + 0.26 * year + 0.4 * (figure - 0.5)));
      let shade = 1;
      let rough = 0.5 + 0.14 * late + 0.08 * (figure - 0.5);
      if (inSeat && x < seatW) {
        // Sat on and handled for years: the seat's top is paler, honey rather than walnut.
        shade *= board === 1 ? 0.74 : 0.7;
        // The glue line, faint.
        const joint = Math.abs(y - seatH * 0.55);
        if (joint < 1) shade *= 0.72;
        // Edges darker and rougher: dust and old finish where nobody sits or holds. Not the front
        // one, which every pair of legs has gone over.
        const ex = Math.min(x, seatW - x) / seatW, ey = y / seatH;
        const edge = 1 - Math.min(1, Math.min(ex / 0.12, ey / 0.16));
        shade *= 1 - 0.12 * edge;
        // Polished where people sat: smoother at the middle, so the key leaves a sheen there.
        rough += 0.12 * edge - 0.12 * (1 - edge);
      }
      const a = t < 0.6 ? t / 0.6 : 1;
      const b = t < 0.6 ? 0 : (t - 0.6) / 0.4;
      const i = (y * W + x) * 4;
      const at = atlasMetres(x, y, W, H, seatH, seatW);
      let sz = 0;
      if (at.seat) sz = seatScan ? 0.05 * sampleDetail(seatScan, at.a, at.b) : 0;
      else if (grainScan) sz = 0.08 * sampleDetail(grainScan, -at.b, -at.a);
      shade *= 1 + sz;
      // The seat's top has gone amber (oil and years), the legs stay the darker, redder walnut.
      const amber = inSeat && x < seatW ? [1, 1.06, 1.06] : [1, 1.02, 1.03];
      for (let k = 0; k < 3; k++) img.data[i + k] = (light[k] + (dark[k] - light[k]) * a + (deep[k] - dark[k]) * b) * shade * amber[k];
      img.data[i + 3] = 255;
      rimg.data[i] = rimg.data[i + 1] = rimg.data[i + 2] = Math.round(Math.min(1, rough) * 255);
      rimg.data[i + 3] = 255;
    }
  }
  endGrain(img, rimg, makeNoise(seed + 4));
  g.putImageData(img, 0, 0);
  rg.putImageData(rimg, 0, 0);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  // Along the grain it goes on, turned back on itself (a repeat would start again at a step half
  // way up a post); across it, never (the legs' rows must not wrap into the seat's).
  map.wrapS = THREE.MirroredRepeatWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  map.anisotropy = 8;
  const rough = new THREE.CanvasTexture(rc);
  rough.wrapS = THREE.MirroredRepeatWrapping;
  return { map, rough, normal: woodNormal(W, H, seatH, seatW) };
}

/** The fibre tile's sides (m, along the grain and across it) and its texels. */
const FIBRE = { along: 0.16, across: 0.05, w: 256, h: 256 };
/**
 * What the atlas is too coarse for, close to: the fibres, and the pores as fine dark dashes, a few
 * millimetres long and a hair wide, all along the grain. One tile, read twice at two scales so that
 * it doesn't come round again; 128 is the wood as the atlas has it, darker is a pore.
 */
function fibreTexture(seed = 41): THREE.DataTexture {
  const { w, h } = FIBRE;
  const r = new Rng(seed);
  const v = new Float32Array(w * h);
  // Each fibre: a row or so wide, laid end to end round the tile, fading at both ends.
  const lay = (n: number, long: [number, number], wide: [number, number], deep: [number, number]) => {
    for (let k = 0; k < n; k++) {
      const x0 = r.next() * w, y0 = r.next() * h, len = r.range(...long), half = r.range(...wide), d = r.range(...deep);
      for (let dy = -Math.ceil(half * 2); dy <= Math.ceil(half * 2); dy++) {
        const row = Math.floor(y0 + dy), off = (row + 0.5 - y0) / half, a = d * Math.exp(-off * off);
        for (let dx = 0; dx < len; dx++) v[(((row % h) + h) % h) * w + (Math.floor(x0 + dx) % w)] += a * Math.min(1, dx / 5, (len - dx) / 5);
      }
    }
  };
  lay(900, [40, 160], [0.5, 1.6], [-0.1, 0.1]);
  lay(520, [5, 20], [0.45, 0.8], [-0.55, -0.2]);
  const mean = v.reduce((s, a) => s + a, 0) / v.length;
  const t = new THREE.DataTexture(Uint8Array.from(v, (a) => Math.round(128 + 127 * THREE.MathUtils.clamp(a - mean, -1, 1))), w, h, THREE.RedFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

/** The chair's material takes its fibres here: from where the atlas is read, turned into metres (`atlasMetres`). */
export function woodFibre(): NonNullable<Part['also']> {
  const uFibre = { value: fibreTexture() };
  return {
    name: 'fibre',
    patch: (shader) => {
      shader.uniforms.uFibre = uFibre;
      shader.fragmentShader = shader.fragmentShader
        .replace('void main() {', 'uniform sampler2D uFibre;\nvoid main() {')
        .replace('#include <map_fragment>', /* glsl */ `
#include <map_fragment>
// (Its place, and how fast that changes, from the one the relief is read by: see keepInside.)
#ifdef USE_NORMALMAP
  vec2 grown = vNormalMapUv;
#else
  vec2 grown = vMapUv;
#endif
vec2 along = grown.y > ${SEAT_V0.toFixed(3)} ? grown * vec2( ${(0.375 / 0.8).toFixed(4)}, ${(0.35 / (1 - SEAT_V0)).toFixed(4)} ) : grown / 2.2;
along /= vec2( ${FIBRE.along.toFixed(3)}, ${FIBRE.across.toFixed(3)} );
vec2 fibreX = dFdx( along ), fibreY = dFdy( along );
// (A hair is too fine to see from further off, and none in the end grain.)
float fibre = grown.y > ${SEAT_V0.toFixed(3)} && grown.x > 0.803 ? 0.0 : 1.0 - smoothstep( 1.3, 1.8, length( vViewPosition ) );
if ( fibre > 0.0 ) fibre *= ( textureGrad( uFibre, along, fibreX, fibreY ).r + textureGrad( uFibre, along * vec2( 0.71, 0.63 ) + 0.37, fibreX * vec2( 0.71, 0.63 ), fibreY * vec2( 0.71, 0.63 ) ).r ) * 255.0 / 128.0 - 2.0;
diffuseColor.rgb *= 1.0 + 0.55 * fibre;
`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = min( roughnessFactor - 0.3 * min( fibre, 0.0 ), 1.0 );');
    },
  };
}

/**
 * The wood cut across, in its own corner of the atlas: the log's years as shallow arcs about a
 * heart some way off the piece, open pores, a dry check or two running out from it. Darker than the
 * faces, as end grain is (it drinks the oil), but only a little: a dark end in a pale rim is a tube. And rough.
 */
function endGrain(img: ImageData, rimg: ImageData, noise: ReturnType<typeof makeNoise>) {
  const { width: W, height: H } = img;
  const x0 = Math.floor((END_GRAIN.u - 0.015) * W), y0 = Math.floor((1 - END_GRAIN.v - END_GRAIN.h - 0.015) * H), y1 = Math.ceil((1 - END_GRAIN.v) * H);
  for (let y = y0; y < y1; y++)
    for (let x = x0; x < W; x++) {
      // Metres on the piece, from the heart of the log.
      const mx = (x - x0) / W / 2.2 + 0.075, my = (y - (y0 + y1) / 2) / H / 2.2 + 0.03;
      const r = Math.hypot(mx, my), a = Math.atan2(my, mx);
      const years = (r + 0.004 * (noise.fbm(mx * 40, my * 40, 2) - 0.5)) / 0.0055;
      const year = Math.pow(0.5 + 0.5 * Math.sin(years * Math.PI * 2), 2);
      const ray = noise.noise(a * 160, r * 60), check = noise.noise(a * 34, 3.3);
      let k = 0.8 - 0.06 * year + 0.1 * (ray - 0.5) + 0.12 * (noise.fbm(mx * 900, my * 900, 2) - 0.5);
      if (check > 0.93) k *= 0.62;
      const i = (y * W + x) * 4;
      for (let c = 0; c < 3; c++) img.data[i + c] = [152, 119, 94][c] * k;
      rimg.data[i] = rimg.data[i + 1] = rimg.data[i + 2] = Math.round(255 * 0.78);
    }
}

/**
 * The scans' relief, laid out as the atlas is. The members' scan is turned a quarter (its grain
 * runs down the image): its up becomes +u, its left +v, and its normals turn with it.
 */
function woodNormal(W: number, H: number, seatH: number, seatW: number): THREE.CanvasTexture | null {
  const grain = scanNormal('wood-grain'), seat = scanNormal('wood-seat');
  if (!grain || !seat) return null;
  const [c, g] = canvas(W, H);
  const img = g.createImageData(W, H);
  const px = [0, 0, 0];
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const at = atlasMetres(x, y, W, H, seatH, seatW);
      const i = (y * W + x) * 4;
      if (at.seat) {
        tileAt(seat, at.a, at.b, px);
        img.data[i] = px[0];
        img.data[i + 1] = px[1];
      } else {
        // Image column = -v (left), image row = -u (up).
        tileAt(grain, -at.b, -at.a, px);
        img.data[i] = px[1];
        img.data[i + 1] = 255 - px[0];
      }
      img.data[i + 2] = px[2];
      img.data[i + 3] = 255;
    }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.MirroredRepeatWrapping;
  t.wrapT = THREE.ClampToEdgeWrapping;
  t.anisotropy = 8;
  return t;
}
