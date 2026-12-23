import * as THREE from 'three';
import { smoothstep as sm } from '../core/math';
import { Rng } from '../core/rng';
import { timber, seatGeometry, boxOf, seatBoxes, type Cut, type Timber } from './timber';
import { inTheRoom } from './surfaceLight';
import { woodFibre, woodMaps } from './wood';

/**
 * A plain hand-made ladder-back chair, modelled at a child's chair's measurements (seat 34 cm,
 * posts 72 cm) and shown at CHAIR_SCALE, the proportion of the artist's reference (seat about
 * 44 cm, posts about 92 cm): smallish, made by someone who cared. Square legs eased at the edges, back posts
 * raked back, a top rail and two slats, square stretchers, a seat of two boards. Wear is baked
 * into vertex colour: paler where hands and bodies touched it (the seat's front edge, the top
 * rail, every arris), darker in the joints and where it meets the floor.
 */

/** Where its legs run (m, as modelled): the front pair, and the back pair up into the posts. */
const legX = (y: number) => 0.162 - 0.002 * (y / 0.33);
const legZ = (y: number) => 0.152 - 0.01 * (y / 0.33);
const postX = (y: number) => 0.152 - 0.012 * (y / 0.72);
const postZ = (y: number) => -0.165 - 0.05 * (y / 0.72);
/** The rails' heights and halves (m): where they go into the posts. */
const RAILS = [[0.665, 0.026], [0.575, 0.017], [0.485, 0.017]] as const;

/** The chair's size in the room against its modelled measurements (the reference's proportion). */
export const CHAIR_SCALE = 1.28;

export class Chair {
  readonly group = new THREE.Group();
  readonly hit: THREE.Mesh;
  /** Its parts as plain boxes, for the shade it casts on the floor (ChairShade). */
  readonly boxes: THREE.Matrix4[] = [];
  /** Where the chair is meant to be; the nudge moves it away from here. */
  readonly home = new THREE.Vector3(0, 0, 0);
  baseYaw = 0.22;

  constructor() {
    const seatTop = 0.345;
    const { map, rough, normal } = woodMaps(7);
    // Oiled, not lacquered: no clearcoat, and no sheen (a cloth lobe; it made the seat velvet).
    // The grain's relief from the scans (wood.ts), when they loaded.
    const mat = inTheRoom(new THREE.MeshStandardMaterial({
      map,
      roughnessMap: rough,
      roughness: 1,
      metalness: 0,
      vertexColors: true,
      normalMap: normal,
      normalScale: new THREE.Vector2(0.5, 0.5),
    }), { chair: { seat: seatTop * CHAIR_SCALE }, also: woodFibre() });

    const parts: THREE.BufferGeometry[] = [];
    parts.push(seatGeometry(seatTop));
    this.boxes.push(...seatBoxes(seatTop));
    const fit = (t: Timber, place = new THREE.Matrix4()) => {
      parts.push(timber(t).applyMatrix4(place));
      this.boxes.push(place.clone().multiply(boxOf(t)));
    };

    // Square legs, eased at the arrises, a little slimmer at the foot, standing on the floor (they
    // run a few millimetres into it: a raked post cut square would touch it with one edge). The
    // front pair stands straight; the back pair runs on up into the posts, raked back.
    const W = 0.036, FLOOR = -0.003;
    const at = (sx: number, front: boolean, y: number) => new THREE.Vector3(sx * (front ? legX(y) : postX(y)), y, front ? legZ(y) : postZ(y));
    // Each from its own piece of the log, turned its own way.
    const from = new Rng(23);
    const cut = (round: number): Cut => ({ u: from.next(), v: 0.006 + from.next() * Math.max(0, 0.488 - round * 2.2), flip: from.next() < 0.5 });
    const hand = 0.0006;
    for (const sx of [-1, 1]) {
      fit({ a: at(sx, true, FLOOR), b: at(sx, true, seatTop - 0.02), width: W, taper: 0.88, grain: cut(4 * W), hand });
      // Made by hand: the left post came out a little short. The posts run on above the top
      // rail and end rounded over, their end grain showing.
      const top = sx < 0 ? 0.757 : 0.769;
      fit({ a: at(sx, false, FLOOR), b: at(sx, false, top), width: W, taper: 0.9, crown: true, grain: cut(4 * W), hand });
    }

    // Back: a wider top rail and two slats, tenoned into the posts, following their rake and bent
    // back a little to take someone's.
    const lean = new THREE.Matrix4().makeRotationX(-Math.atan(0.05 / 0.716));
    const rail = (y: number, h: number, tilt = 0) => {
      const half = postX(y) + 0.005;
      const board = { a: new THREE.Vector3(-half, 0, 0), b: new THREE.Vector3(half, 0, 0), width: h, depth: 0.018, ease: 0.007, bow: 0.006, grain: cut(2 * h + 0.036), hand };
      fit(board, new THREE.Matrix4().makeTranslation(0, y, postZ(y) + 0.002).multiply(lean).multiply(new THREE.Matrix4().makeRotationZ(tilt)));
    };
    rail(0.665, 0.052);
    // Made by hand: the middle slat went in not quite level.
    rail(0.575, 0.034, 0.055);
    rail(0.485, 0.034);

    // Stretchers: square too, low at the sides, a little higher across the front and back.
    const S = 0.022;
    const stretcher = (a: THREE.Vector3, b: THREE.Vector3) => fit({ a, b, width: S, grain: cut(4 * S), hand });
    stretcher(at(-1, true, 0.14), at(1, true, 0.14));
    stretcher(at(-1, false, 0.14), at(1, false, 0.14));
    for (const sx of [-1, 1]) stretcher(at(sx, true, 0.09), at(sx, false, 0.09));

    // Merge and bake wear into vertex colour.
    const merged = mergeParts(parts);
    bakeWear(merged, seatTop);
    const mesh = new THREE.Mesh(merged, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.group.add(mesh);

    // Invisible proxy for gaze/click.
    this.hit = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.8, 0.46), new THREE.MeshBasicMaterial({ visible: false }));
    this.hit.position.set(0, 0.4, -0.015);
    this.group.add(this.hit);

    this.group.rotation.y = this.baseYaw;
    // Built at a child's chair's measurements, shown at the artist's reference's: a plain, smallish
    // chair (seat 44 cm, posts 92 cm). Everything on it (the hit proxy too) scales with it.
    this.group.scale.setScalar(CHAIR_SCALE);
  }

  /**
   * Lean toward a world point: turn part of the way to face it (at most ~20°), and if it
   * already faces it, shift a few centimetres toward it instead.
   */
  turnToward(x: number, z: number, amount: number) {
    const p = this.group.position;
    const want = Math.atan2(x - p.x, z - p.z);
    let d = want - this.group.rotation.y;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    const turn = Math.max(-0.35, Math.min(0.35, d * amount));
    this.group.rotation.y += turn;
    if (Math.abs(turn) < 0.08) {
      const len = Math.hypot(x - p.x, z - p.z) || 1;
      p.x += ((x - p.x) / len) * 0.06 * amount;
      p.z += ((z - p.z) / len) * 0.06 * amount;
    }
  }

  nudge(dx: number, dz: number, dyaw: number) {
    this.group.position.x += dx;
    this.group.position.z += dz;
    this.group.rotation.y += dyaw;
  }
}

function mergeParts(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const geos = parts.map((g) => (g.index ? g.toNonIndexed() : g));
  let n = 0;
  for (const g of geos) n += g.attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), wear = new Float32Array(n);
  let o = 0;
  for (const g of geos) {
    pos.set(g.attributes.position.array, o * 3);
    nor.set(g.attributes.normal.array, o * 3);
    uv.set(g.attributes.uv.array, o * 2);
    if (g.attributes.wear) wear.set(g.attributes.wear.array, o);
    o += g.attributes.position.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  out.setAttribute('wear', new THREE.BufferAttribute(wear, 1));
  return out;
}

const near = (d: number, r: number) => Math.exp(-((d / r) ** 2));

/** How dark the joints are here: old finish and dust gather where the stretchers go in, under the seat, where the posts come up past it and where the rails go into them. */
function jointAt(x: number, y: number, z: number, seatTop: number): number {
  // How near a leg's middle this is, across the chair.
  const leg = Math.hypot(Math.abs(x) - (z > 0 ? legX(y) : postX(y)), z - (z > 0 ? legZ(y) : postZ(y)));
  if (y < seatTop - 0.018) return (1 - sm(0.024, 0.05, leg)) * (0.24 * Math.max(near(y - 0.09, 0.017), near(y - 0.14, 0.017)) + 0.25 * near(y - (seatTop - 0.034), 0.02));
  if (y <= seatTop + 0.002) return 0;
  const rails = RAILS.reduce((s, [yr, half]) => s + Math.exp(-(((y - yr) / (half + 0.006)) ** 4)), 0);
  return 0.22 * near(y - seatTop, 0.014) + 0.2 * (1 - sm(0.021, 0.04, leg)) * rails;
}

/** Paler where touched and on the edges, darker in the joints and where it meets the floor. */
function bakeWear(g: THREE.BufferGeometry, seatTop: number) {
  const pos = g.attributes.position;
  const nor = g.attributes.normal;
  const edge = g.attributes.wear;
  const col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    // (The posts' ends take no polish, and a pale rim round one is a tube's.)
    const end = y > 0.74;
    let k = end ? 0.94 - 0.18 * edge.getX(i) : 1 + 0.35 * edge.getX(i);
    k -= jointAt(x, y, z, seatTop);
    // Every underside is darker (never handled, never polished).
    if (nor.getY(i) < -0.5) k -= 0.3;
    // Upper faces answer the skylight: paler, polished by hands and use.
    if (nor.getY(i) > 0.5 && !end) k += 0.12;
    // Seat: worn pale across the front edge and in the middle where someone sat.
    if (Math.abs(y - seatTop) < 0.03 && Math.abs(z) < 0.18) {
      k += 0.16 * near(z - 0.15, 0.035) * Math.exp(-((x / 0.17) ** 4));
      k += 0.08 * Math.exp(-(x * x + (z - 0.02) ** 2) / 0.012);
    }
    // Crest rail: where hands pulled the chair out, again and again.
    if (y > 0.62) k += 0.14 * near(x, 0.07);
    // The front stretcher's top, where a child's heels rested.
    if (z > 0 && nor.getY(i) > 0.3 && Math.abs(y - 0.15) < 0.012) k += 0.2 * near(x, 0.08);
    // Feet: darker, from the floor.
    if (y < 0.06) k -= 0.18 * (1 - y / 0.06);
    if (y < 0.3) k -= 0.1 * (1 - y / 0.3);
    col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = k;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
}
