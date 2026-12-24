import * as THREE from 'three';
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';
import { ROOM, PANEL } from './layout';
import type { Environment } from '../state/Director';
import { approach, clamp, smoothstep } from '../core/math';
import { LOOK, neutralFor, type Look } from './Style';

/** The lights were set for a 3.1 m ceiling; from higher they fall off with distance. */
const REACH = (ROOM.height / 3.1) ** 2;
const AREA = 8 * REACH;
const KEY = 44 * REACH;
const HEMI = 1.15;
/** The key's height over the floor (m), the panel's strength with the room as it rests, and the skylight's glow in the upper air against it: what the bounced light is worked out from (scripts/bounce.ts). */
export const KEY_Y = ROOM.height - 0.06;
export const AREA_REST = AREA * LOOK.area;
export const SKY_GLOW = 0.75;
/** How much of the key's cream the skylight's own light goes without. */
const SKY_WHITE = 0.25;

/** VSM blur radius, in texels of a 512 map (the radius scales with the map, so the penumbra doesn't). */
const SHADOW_RADIUS = 5;
const shadowMapSize = (quality: 'low' | 'medium' | 'high') => (quality === 'low' ? 512 : 1024);

/** What may change before the shadow is redrawn: key and target (m), cone (rad), chair (m, rad), blur, map. */
const SIG_TOL = [0.003, 0.003, 0.003, 0.003, 0.003, 0.003, 0.002, 0.002, 0.003, 0.01, 0.5];
const UP = new THREE.Vector3(0, 1, 0);
const ease = (x: number) => smoothstep(0, 1, x);

/**
 * Where a memory takes the key when it holds the chair's shadow (Memory VII): a lamp low behind
 * the chair, this far from it on the side away from the memory's wall and this high (m), so the
 * chair's shadow is thrown up onto the wall, enlarged (the chair's back, 0.9 m, to about 2 m on a
 * wall 3.2 m away); its cone this narrow (rad: onto the wall, never a hot spot on the floor by the
 * lamp); its strength this much of the key's (the wall is further from it than the floor is from
 * the ceiling). Low, it lights the wall and leaves the floor between in its own shadow, as a lamp
 * on the floor does (the cinematic director's review, 2026-11-09).
 */
const LAMP = { out: 1.15, y: 0.42, cone: 0.36, gain: 1.4 };

/** How long the light takes to warm to the visitor, and to cool (s, to about two thirds of the way). */
const WARMING = 12, COOLING = 4;
const COOL = new THREE.Color('#dbe6f0');
const WARM = new THREE.Color('#ffdcb4');
/** Night in the room (The Drive Home): its light a cool moon-blue, against the streetlights' sodium. */
const NIGHT = new THREE.Color('#8fa6c8');
/**
 * The room's light coming to the visitor first as it returns (The Drive Home, docs/drive-home.md):
 * seconds to come, to stay, to go back to the chair; how far its cone narrows onto them.
 */
const LEAN = { attack: 6, hold: 4, release: 30, narrow: 0.3 };

/**
 * One visible source (the ceiling panel) lights the room. A soft area light gives the
 * walls their gradients; a separate shadow-casting spot gives the chair its shadow —
 * which is why the shadow can quietly stop agreeing with the light.
 */
export class Lighting {
  readonly group = new THREE.Group();
  readonly area: THREE.RectAreaLight;
  readonly key: THREE.SpotLight;
  readonly hemi: THREE.HemisphereLight;
  readonly glow: THREE.PointLight;
  /**
   * What comes back off the lit room's surfaces, from the key and from the panel (colour and
   * strength; surfaceLight.ts lays it on them by the map in bounceMap.ts). `hemi` is what the room
   * has before it is lit: never quite nothing, so the chair alone stands in a room.
   */
  readonly fromKey = new THREE.Color(0);
  readonly fromPanel = new THREE.Color(0);
  /** Warmth left behind at a place on the floor (not at the chair). */
  readonly residue: THREE.PointLight;
  private residueFade: { amount: number; start: number; seconds: number } | null = null;
  private readonly keyBase = new THREE.Vector3(PANEL.x, ROOM.height - 0.06, PANEL.z);
  private readonly cur = { intensity: 1, warmth: 0, drift: 0, glow: 0.2, extraWarm: 0, extraCold: 0 };
  private flash: { kind: 'warm' | 'cold'; amount: number; until: number; start: number } | null = null;
  /** The room's look (Style.ts): light levels and colour at rest. */
  look: Look = LOOK;
  private readonly neutral = new THREE.Color();
  private readonly col = new THREE.Color();
  private readonly white = new THREE.Color(0xffffff);
  private readonly sky = new THREE.Color();
  /**
   * The opening score's hold on each light (1 = as the room has it). The key light can start
   * narrower, so at first only the chair and the floor under it are lit — never narrower than
   * a fixture's own throw, or it reads as a stage spotlight.
   */
  readonly score = { key: 1, area: 1, hemi: 1, glow: 1, cone: 0.82 };
  /**
   * Light as a motif later in the visit: the room's own light (panel and sky) goes down until
   * only the chair is lit, as it was at the start, then comes back. The key light is untouched,
   * except by a recoil's `key` (the chair's own light dipping, docs/reviews/2026-11-core-loop.md).
   */
  private dimming: { from: number; to: number; start: number; seconds: number; rise?: number | undefined; fall?: number | undefined; glow?: number | undefined; key?: number | undefined } | null = null;
  /** How much of the chair's own glow, and of its key light, a recoil leaves (1 = all of it). */
  private glowKept = 1;
  private keyKept = 1;
  private mood = 1;
  /** How far the room's light gives way to a memory's own (0..1): set every frame one plays, eased. */
  giveWay = 0;
  private given = 0;
  /**
   * A memory's hold on the chair's shadow (Memory VII, docs/shadows.md): the room's one cast shadow
   * is the first thing to move, and the shadow puppet's lamp is the room's own key. `amount` 0 is
   * the room's light; 1 the key come down behind the chair, low, on the line from the memory's
   * place on the wall (`at`, world) through the chair, narrowed onto that place: the chair's shadow
   * crosses the floor, climbs the skirting and stands on the wall there, enlarged. `lamp` is how
   * strong that low light is (0..1: it gives way to the memory's own light while the film plays).
   * Set every frame a memory holds it; let go, it eases back on its own.
   */
  readonly memoryShadow = { amount: 0, lamp: 1, at: new THREE.Vector3(0, 1.2, -ROOM.halfD) };
  private readonly heldShadow = { amount: 0, lamp: 1 };
  /** How much the room's light is night now (0..1): set every frame a memory holds it, eased. */
  night = 0;
  private nightHeld = 0;
  /**
   * The room's light come to the visitor (`leanTo`): the key's aim taken off the chair onto a point
   * (world) by them, its cone narrowed a little, and given back to the chair by itself. Its own
   * clock: it outlives the memory that began it.
   */
  private lean: { at: THREE.Vector3; start: number; back?: { from: number; at: number; over: number } } | null = null;
  /** How far the light has come to the visitor now (0..1). */
  leanNow = 0;

  constructor(quality: 'low' | 'medium' | 'high') {
    RectAreaLightUniformsLib.init();
    this.area = new THREE.RectAreaLight(0xfff8ee, AREA, 0.9, 0.9);
    this.area.position.set(PANEL.x, ROOM.height - 0.02, PANEL.z);
    this.area.lookAt(PANEL.x, 0, PANEL.z);
    this.group.add(this.area);

    this.hemi = new THREE.HemisphereLight(0xeef1f4, 0xd8d0c4, HEMI);
    this.group.add(this.hemi);

    this.key = new THREE.SpotLight(0xfff8ee, KEY, 0, 0.82, 1, 2);
    this.key.position.copy(this.keyBase);
    this.key.target.position.set(0, 0, 0);
    this.key.castShadow = true;
    const size = shadowMapSize(quality);
    this.key.shadow.mapSize.set(size, size);
    // Only the chair casts a shadow, so the shadow's camera looks at the middle of the cone,
    // not all of it (a 115° frustum spent most of the map on bare floor): its texels shrink
    // from about 18 mm to 5 mm on a phone, and the chair's shadow keeps its seat and legs.
    this.key.shadow.focus = 0.4;
    // Soft, frosted-source shadow (VSM blur): a penumbra of a few centimetres at the floor,
    // the same on every device (the blur is in texels, so it scales with the map).
    this.key.shadow.bias = -0.0006;
    this.key.shadow.normalBias = 0.01;
    this.key.shadow.radius = SHADOW_RADIUS * (size / 512);
    this.key.shadow.blurSamples = 20;
    this.key.shadow.camera.near = 0.5;
    this.key.shadow.camera.far = 8;
    this.group.add(this.key, this.key.target);

    this.glow = new THREE.PointLight(0xffd2a6, 0.0, 2.0, 1.8);
    this.glow.position.set(0, 0.7, 0.25);
    this.group.add(this.glow);
    this.residue = new THREE.PointLight(0xffcf9c, 0, 1.4, 2);
    this.residue.position.set(0, 0.22, 0);
    this.group.add(this.residue);
  }

  triggerFlash(kind: 'warm' | 'cold', amount: number, seconds: number, now: number) {
    this.flash = { kind, amount, until: now + seconds, start: now };
  }

  /** Take the room back to the chair alone (area and sky to `to`) for `seconds`, then return. */
  dimToChair(to: number, seconds: number, now: number, o: { fall?: number; rise?: number; delay?: number; glow?: number; key?: number } = {}) {
    // From wherever the light is now: a second dim during a first never lifts the room first.
    // (A recoil: `delay` after its sound, quicker down (`fall`), the chair's glow taken with it.)
    this.dimming = { from: this.mood, to: Math.min(to, this.mood), start: now + (o.delay ?? 0), seconds, rise: o.rise, fall: o.fall, glow: o.glow, key: o.key };
  }

  /** A dim let go early (a vignette interrupted; a held silence left): the room's light comes back over `seconds`, from where it is. */
  liftDim(now: number, seconds = 4) {
    if (!this.dimming) return;
    this.dimming = { from: this.mood, to: this.mood, start: now, seconds, rise: seconds };
  }

  /** Back to the room's own light at once (returning after leaving). */
  cancelDim() {
    this.dimming = null;
    this.mood = 1;
    this.giveWay = this.given = 0;
    this.night = this.nightHeld = 0;
    this.cancelLean();
  }

  /** The room's light comes to `at` (world: by the visitor) first, then back to the chair by itself. */
  leanTo(at: THREE.Vector3, now: number) {
    this.lean = { at: at.clone(), start: now };
  }

  /**
   * The light goes back to the chair from wherever it is, over `over` s (another memory begins
   * while it is still on its way back: no jump of the key, QA 2026-11-09).
   */
  leanHome(now: number, over = 2.5) {
    const l = this.lean;
    if (!l || this.leanNow <= 0) return this.cancelLean();
    l.back = { from: this.leanNow, at: now, over };
  }

  /** At once, the light is the chair's again (reduced motion turned on, leaving). */
  cancelLean() {
    this.lean = null;
    this.leanNow = 0;
  }

  /** The room's light, apart from the key, as a fraction of itself (for tests). */
  get roomLight() {
    return Math.min(this.mood, 1 - this.given);
  }

  /** How much of the lit room there is (the opening's hold and the dim): the look belongs to it. */
  get lit() {
    return clamp(this.score.area) * this.mood;
  }

  /** How far the key's pool is without a lamp's edge (0..1): with the room lit, and the light in its place. */
  get edgeless() {
    return this.lit * (1 - this.keyAway);
  }

  /** Leave a faint warmth at a floor point (world x, z) that fades over `seconds`. */
  leaveResidue(x: number, z: number, amount: number, seconds: number, now: number) {
    this.residue.position.set(x, 0.22, z);
    this.residueFade = { amount, start: now, seconds };
  }

  update(dt: number, env: Environment, now: number, chairPos: THREE.Vector3, chairYaw = 0) {
    if (this.residueFade) {
      const f = this.residueFade;
      const t = (now - f.start) / f.seconds;
      // Rises over a few seconds, then thins away slowly.
      const e = t >= 1 ? 0 : Math.min(1, (now - f.start) / 4) * (1 - t) * (1 - t);
      this.residue.intensity = f.amount * 1.1 * e;
      if (t >= 1) this.residueFade = null;
    }
    let mood = this.dimming && now < this.dimming.start ? this.mood : 1;
    let glowKept = 1;
    let keyKept = 1;
    if (this.dimming && now >= this.dimming.start) {
      const d = this.dimming;
      const t = now - d.start;
      if (t >= d.seconds) this.dimming = null;
      else {
        // Down over 3 s, held, back over 4 s: slow enough to read as the room, not a fault.
        const down = ease(t / (d.fall ?? 3)), up = ease((d.seconds - t) / (d.rise ?? 4));
        const level = d.from + (d.to - d.from) * down;
        mood = 1 - (1 - level) * up;
        if (d.glow) glowKept = 1 - d.glow * down * up;
        if (d.key) keyKept = 1 - d.key * down * up;
      }
    }
    this.mood = mood;
    this.given = approach(this.given, clamp(this.giveWay), dt, 0.6);
    // (The lower of the two: a memory that dims the room itself is not dimmed twice. And only the
    // light gives way: the look, which goes with the lit room, stays with it.)
    const level = this.roomLight, left = mood > 0 ? level / mood : 1;
    // (Eased, so a dim that replaces a recoil's never snaps the chair's glow or key back in a frame.)
    this.glowKept = approach(this.glowKept, glowKept, dt, 0.25);
    this.keyKept = approach(this.keyKept, keyKept, dt, 0.25);
    const c = this.cur;
    c.intensity = approach(c.intensity, env.lightIntensity, dt, 3);
    // Warmth is slow to earn and quick to lose: the visitor sees it only by having stayed.
    c.warmth = approach(c.warmth, env.lightWarmth, dt, env.lightWarmth > c.warmth ? WARMING : COOLING);
    c.drift = approach(c.drift, env.shadowDrift, dt, 6);
    c.glow = approach(c.glow, env.chairGlow, dt, 3);

    let fw = 0, fc = 0;
    if (this.flash) {
      const f = this.flash;
      if (now > f.until) this.flash = null;
      else {
        const t = (now - f.start) / (f.until - f.start);
        const env2 = Math.sin(Math.PI * Math.min(1, t)) * f.amount;
        if (f.kind === 'warm') fw = env2;
        else fc = env2;
      }
    }
    c.extraWarm = approach(c.extraWarm, fw, dt, 1.5);
    c.extraCold = approach(c.extraCold, fc, dt, 1.5);

    const w = clamp(c.warmth + c.extraWarm - c.extraCold, -1, 1);
    // (Night comes as dusk does and lifts as morning does; the memory sets where it goes.)
    this.nightHeld = approach(this.nightHeld, clamp(this.night), dt, 0.8);
    const sc = this.score;
    const L = this.look;
    // How much of the room's own light there is: none while the opening holds only the chair lit,
    // less in a dim (the room going back to the chair alone). The look belongs to the lit room:
    // its cream and its balance come with the room and go with it, so the chair-alone image (the
    // opening's, and the dim's quotation of it) is white light on a dark room, as it always was.
    const lit = this.lit;
    // At rest the light is the look's colour. As the Director cools it (the visitor close, the
    // room hardening) the cream goes first: by lightWarmth -0.6 the light is exactly as cool as it
    // was before the look, so a warmer room has lost none of its range.
    this.warmthNow = L.warmth * lit * clamp(1 + w / 0.6);
    const tint = (out: THREE.Color, warmth: number) => {
      out.copy(neutralFor(warmth, this.neutral));
      if (w > 0) out.lerp(WARM, w * 0.75);
      else out.lerp(COOL, -w * 0.85);
      if (this.nightHeld > 1e-3) out.lerp(NIGHT, 0.6 * this.nightHeld);
      return out;
    };
    const col = tint(this.col, this.warmthNow);
    // The glass lets in the whole sky; the key is what comes of the sun through it. So the room at
    // large rests a shade less cream than the pool, and a corner isn't only the pool gone dark.
    // (Only at rest: what the Director and the memories do to the light they do to all of it.)
    const sky = tint(this.sky, this.warmthNow * (1 - SKY_WHITE * (1 - clamp(w))));

    const I = c.intensity * (1 + c.extraCold * 0.15);
    // The key on the chair: weighted by the opening only (a dim never touches the key; a recoil's `key` dips it, keyKept).
    const room = clamp(sc.area);
    const as = (m: number) => 1 + (m - 1) * room;
    // The room's own light: weighted by the dim (the area light's own level is already zero while
    // the opening holds it dark, so its ramp keeps the opening's curve).
    const asLit = (m: number, by: number) => 1 + (m - 1) * by;
    this.area.color.copy(sky);
    this.area.intensity = AREA * I * sc.area * level * asLit(L.area, mood);
    this.key.color.copy(col);
    this.key.intensity = KEY * I * (1 + c.extraCold * 0.4) * sc.key * as(L.key) * this.keyKept;
    this.key.angle = sc.cone * as(L.cone);
    this.hemi.color.copy(col).lerp(this.white, 0.4);
    this.hemi.intensity = HEMI * (0.75 + 0.25 * I) * sc.hemi * level * (1 - room) ** 2;
    // The bounced light belongs to the lit room and goes down with it: in a dim the key still lights
    // the chair, but the room is let go. (A recoil in the chair takes the key's light from the chair
    // and leaves the room as it is: `keyKept` is not in it.)
    this.fromKey.copy(col).lerp(this.white, 0.2).multiplyScalar(L.bounce * KEY * I * sc.key * L.key * lit * left);
    this.fromPanel.copy(sky).lerp(this.white, 0.2).multiplyScalar(L.bounce * AREA * I * L.area * lit * left);
    this.glow.intensity = (0.1 + c.glow * 0.7 + c.extraWarm * 1.2) * sc.glow * as(L.glow) * this.glowKept;

    // The shadow drifts: the key light orbits the chair a little, the visible panel does not.
    const ang = c.drift * (1 + 0.25 * Math.sin(now * 0.05));
    const rel = this.rel.copy(this.keyBase).sub(this.flat.copy(chairPos).setY(0));
    rel.applyAxisAngle(UP, ang);
    this.key.position.copy(chairPos).setY(0).add(rel);
    this.key.target.position.copy(chairPos);
    this.key.target.position.z -= this.look.aim;
    // The cone is aimed past the chair (`aim`), so the shadow's camera must see that much further
    // forward, or the chair's shadow ends in a straight edge just in front of its front legs.
    this.key.shadow.focus = 0.4 * (1 + Math.max(0, this.look.aim));
    this.leanToward(now);
    this.holdShadow(dt, chairPos);
    this.glow.position.set(chairPos.x, 0.7, chairPos.z + 0.25);
    // The shadow map is redrawn only when what it shows changes: the light moved or widened, or
    // the chair moved or turned (its blur reads a million texels twenty times on every redraw).
    // Tolerances are what the eye can't see: 3 mm of key light moves the shadow under 1 mm.
    const kp = this.key.position, tg = this.key.target.position;
    this.key.shadow.radius = SHADOW_RADIUS * (this.key.shadow.mapSize.x / 512) * as(this.look.shadowSoft);
    const cur = this.sigNow;
    cur[0] = kp.x; cur[1] = kp.y; cur[2] = kp.z; cur[3] = tg.x; cur[4] = tg.z;
    cur[5] = this.key.angle; cur[6] = chairPos.x; cur[7] = chairPos.z; cur[8] = chairYaw;
    cur[9] = this.key.shadow.radius; cur[10] = this.key.shadow.mapSize.x;
    const sig = this.shadowSig;
    let dirty = false;
    for (let i = 0; i < cur.length; i++) if (!(Math.abs(cur[i] - sig[i]) <= SIG_TOL[i])) dirty = true;
    this.shadowDirty = dirty;
    if (dirty) sig.set(cur);
  }

  /**
   * A memory's hold on the chair's shadow, eased (quick to follow its timeline, slow to let go if
   * it ends early): the key moved from where the room has it to the lamp's place behind the chair,
   * its cone narrowed and aimed at the memory's place on the wall, its shadow's camera fitted to the
   * cone. (Its own light, moved, not a new lamp: no warmth of its own; the skeptic's review.)
   */
  private holdShadow(dt: number, chairPos: THREE.Vector3) {
    const m = this.memoryShadow, h = this.heldShadow;
    const amt = clamp(m.amount);
    h.amount = approach(h.amount, amt, dt, amt > h.amount ? 0.3 : 2.5);
    h.lamp = approach(h.lamp, clamp(m.lamp), dt, 0.3);
    this.lampLevel = 1;
    if (h.amount < 1e-3) return;
    const e = ease(h.amount);
    const away = this.flat.copy(chairPos).sub(m.at).setY(0);
    if (away.lengthSq() < 1e-6) away.set(0, 0, 1);
    away.normalize();
    // Round the chair, not through it: angle, reach and height each eased (a straight line from
    // overhead passed over the chair for a north wall, its shadow shrinking to nothing and
    // flipping: the technical artist's review, 2026-11-09).
    const k = this.key.position;
    const dx = k.x - chairPos.x, dz = k.z - chairPos.z;
    const a0 = Math.atan2(dz, dx), r0 = Math.hypot(dx, dz);
    const a1 = Math.atan2(away.z, away.x);
    let da = a1 - a0;
    da -= Math.round(da / (2 * Math.PI)) * 2 * Math.PI;
    const a = a0 + da * e, r = r0 + (LAMP.out - r0) * e;
    k.set(chairPos.x + Math.cos(a) * r, k.y + (LAMP.y - k.y) * e, chairPos.z + Math.sin(a) * r);
    this.key.target.position.lerp(m.at, e);
    this.key.angle += (LAMP.cone - this.key.angle) * e;
    this.key.shadow.focus += (1 - this.key.shadow.focus) * e;
    this.lampLevel = 1 + (LAMP.gain * h.lamp - 1) * e;
    this.key.intensity *= this.lampLevel;
  }

  /**
   * The room's light come to the visitor (`leanTo`): its aim eased off the chair onto their point,
   * held, then back; the cone a little narrower while it is there, so what it falls on is seen to
   * be lit, and the shadow's camera fitted to it as it moves (a cut-off edge otherwise: the
   * technical artist's review, 2026-11-09).
   */
  private leanToward(now: number) {
    const l = this.lean;
    if (!l) return;
    const t = now - l.start;
    const b = l.back;
    const whole = LEAN.attack + LEAN.hold + LEAN.release;
    if ((b && now - b.at >= b.over) || t >= whole) return this.cancelLean();
    const e = b ? b.from * ease(1 - (now - b.at) / b.over) : ease(t / LEAN.attack) * ease((whole - t) / LEAN.release);
    this.leanNow = e;
    this.key.target.position.lerp(l.at, e);
    this.key.angle *= 1 - LEAN.narrow * e;
    this.key.shadow.focus += (1 - this.key.shadow.focus) * e;
  }

  /** How much of the room's usual key light falls on the chair now (1 = as the room has it). */
  get keyLevel() {
    return this.look.key > 0 ? this.key.intensity / this.lampLevel / (KEY * 0.85 * this.look.key) : 0;
  }

  /** How far the key has left its place over the chair (0..1): a memory holds it, or it leans to the visitor. */
  get keyAway() {
    return clamp(Math.max(this.heldShadow.amount, this.leanNow) * 10);
  }

  /**
   * How wide the light over the chair is, as the chair's shadow sees it (m). The skylight's glass is
   * 0.9 m across; at that width the seat's edge would be 13 cm of blur and the shadow's slow drift,
   * about 6 cm, could not be seen in it. At 0.4 the seat's edge is some 5 cm soft, the stretchers'
   * under two, and the legs meet the floor in a line. As the room hardens to the visitor so does the
   * chair's shadow, and as it warms the shadow softens: with the warmth, and as slowly. (In steps
   * of 2 cm, which can't be seen, so that it isn't redrawn on every frame of a change.)
   */
  get keyWidth() {
    const w = clamp(this.cur.warmth / 0.6, -1, 1);
    return Math.round((w < 0 ? 0.4 + 0.2 * w : 0.4 + 0.16 * w) * 50) / 50;
  }

  /** What a memory's hold has done to the key's strength (1: nothing). */
  private lampLevel = 1;

  /** The look's warmth as it is now (0 white … 1 cream): the panel's glass and the ceiling follow it. */
  warmthNow = 0;

  /** How much of the room's usual panel (area) light there is now (1 = as the room has it). */
  get panelLevel() {
    return Math.min(1, this.score.area * this.roomLight);
  }

  /**
   * The key's shadow at another size. Three makes the map again when it is gone, and the target it
   * is blurred through only with it: left at its old size, that one laid a comb across the shadow.
   */
  setQuality(quality: 'low' | 'medium' | 'high') {
    const size = shadowMapSize(quality), { shadow } = this.key;
    if (shadow.mapSize.x === size) return;
    shadow.mapSize.set(size, size);
    shadow.map?.dispose();
    shadow.mapPass?.dispose();
    shadow.map = shadow.mapPass = null;
    this.invalidateShadow();
  }

  /** Draw the shadow map again next frame, whatever moved (quality changed, GL context restored). */
  invalidateShadow() {
    this.shadowSig.fill(Infinity);
    this.shadowDirty = true;
  }

  /** The key light or the chair changed since the shadow map was last drawn. */
  shadowDirty = true;
  private readonly shadowSig = new Float64Array(11).fill(Infinity);
  private readonly sigNow = new Float64Array(11);
  private readonly rel = new THREE.Vector3();
  private readonly flat = new THREE.Vector3();
}
