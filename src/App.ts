import { STATIC_DRAWINGS } from './content/drawings';
import * as THREE from 'three';
import { Room } from './world/Room';
import { loadScans, releaseScans } from './world/scans';
import { Chair } from './world/Chair';
import { ChairShade } from './world/ChairShade';
import { setChairShade, setRoomLight } from './world/surfaceLight';
import { Lighting } from './world/Lighting';
import { LOOK, BASE_EXPOSURE } from './world/Style';
import { MemoryLight } from './world/MemoryLight';
import { SODIUM, StreetLight, STREET_GENTLE } from './world/StreetLight';
import { MemoryWindow } from './world/MemoryWindow';
import { Immersion, UPRIGHT } from './world/living/Immersion';
import { Inside } from './world/living/Inside';
import { letsGo, type Watching } from './world/living/watching';
import { Bleed, FILMED, onWall, PAINTED, presenceOf } from './world/living/Bleed';
import { RoomTurn } from './world/living/RoomTurn';
import { colourLeft } from './world/living/turn';
import { washInputs, washOf } from './world/living/wash';
import { warmFilm } from './memory/living/filmMaterial';
import { MemoryClock } from './memory/clock';
import { fetchBlob } from './memory/fetched';
import type { Lifecycle } from './memory/types';
import type { Announcement } from './memory/defs';
import type { LivingMemory } from './memory/runtime';
import type { MemoryAudioHost } from './memory/MemoryAudio';
import { VignettePlayer, type VignetteHost } from './memory/VignettePlayer';
import { isSpot, type AnyPlace, type SpotPlace } from './memory/cueSheet';
import { VIGNETTE_BY_ID, VIGNETTES, vignetteKeys, spokenLines, lineKey, type Effect, type GapKind } from './content/vignettes';
import { allVersions, chooseVoices, versionKeys, voicesEnd, voicesId, voicesStart } from './content/memory-voices';
import { WallText, wallClock, type TextItem } from './world/WallText';
import { CameraRig } from './world/CameraRig';
import { Post } from './world/Post';
import { FONTS_TO_LOAD } from './world/textures';
import { ROOM } from './world/layout';
import { Director, returnYaw } from './state/Director';
import type { Cue, VoicePosition } from './state/cues';
import type { Surface } from './content/types';
import { PHRASE_BY_ID } from './content/phrases';
import { THRESHOLD_LINES } from './content/relations';
import { AudioEngine } from './audio/AudioEngine';
import { Ambience } from './audio/Ambience';
import { Music } from './audio/Music';
import { Voices, type VoicePlacement, type Played, type SfxKind } from './audio/Voices';
import { openingScore, levelsAt, stageAt, ROOM_LEVELS, OPENING_WRITTEN, OPENING_SPOKEN, OPENING_UNFINISHED, type Score, type Levels, type Stage, type ScoreEvent } from './state/OpeningScore';
import VOICE_TIMINGS from './content/voice-timings.json';
import { Captions, SOUND } from './ui/Captions';
import { clearHint, flashHint } from './ui/hint';
import { loadPrefs, savePrefs, readVisits, writeVisits, forgetVisits, readOpeningSeen, writeOpeningSeen, readMemoryCounts, writeMemoryCounts, readTrace, writeTrace, readHeartAnswer, writeHeartAnswer, firstTouchHint, type Prefs } from './ui/prefs';
import { SCENE_BY_PHRASE, SCENE_MEMORIES, seenFrom } from './content/memories';
import { interpret } from './interpret/interpret';
import { clamp, smoothstep } from './core/math';
import { Pace } from './core/pace';
import { hashString } from './core/rng';
import { present } from './core/must';
import type * as MemoryRuntime from './memory/runtime';

/** An element of the page by its id (index.html has every one the room asks for). */
const $ = (id: string) => present(document.getElementById(id), `#${id}`);
/** An element of the page of a known kind (an input, a select, a form). */
function $of<T extends HTMLElement>(id: string, kind: new () => T): T {
  const el = document.getElementById(id);
  if (!(el instanceof kind)) throw new Error(`#${id} is not a ${kind.name}`);
  return el;
}
/** The room on the page, for the playtests and the artist's console. */
interface DebugWindow extends Window {
  __hedgehog?: unknown;
}
/** iOS Safari's audio session (not in the DOM's types yet). */
interface AudioSessionNavigator extends Navigator {
  audioSession?: { type: string };
}
// JSON's inferred types are wider than these (arrays, not pairs): read through `unknown`, once.
const VOICE_TIMING: unknown = VOICE_TIMINGS;
const TIMINGS = VOICE_TIMING as Record<string, { chars: [number, number][] } | undefined>;
/** When the page is idle (Safari has no requestIdleCallback: soon, then). */
const whenIdle = (f: () => void) => (window.requestIdleCallback ? window.requestIdleCallback(f, { timeout: 400 }) : setTimeout(f, 30));
/** Keys held to walk and turn (they repeat; every other key acts once). */
const WALK_KEYS = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'ShiftLeft', 'ShiftRight'];
/** The settings' checkboxes and the preference each sets. */
const CHECKS = [['opt-mute', 'muted'], ['opt-captions', 'captions'], ['opt-speech', 'speech'], ['opt-motion', 'reducedMotion']] as const;
/** Antialiasing samples for each quality setting. */
const SAMPLES: Record<Prefs['quality'], number> = { low: 2, medium: 4, high: 4 };
/** How far the room goes down while the visitor is inside a living memory's painting (−26 dB). */
const DEEP_HUSH = 0.95;

type Mode = 'threshold' | 'room' | 'settings' | 'contribute' | 'departed';

/** Where a vignette's places in the room are measured from (fixed as it begins). */
interface SpotFrame {
  eye: THREE.Vector3;
  fwd: THREE.Vector3;
  right: THREE.Vector3;
  anchor: THREE.Vector3 | null;
}

/** What a tab hidden for long, or a sound stopped for long, holds of a playing memory or vignette. */
interface Held {
  /** When the tab was hidden (performance.now()), or null. */
  hiddenSince: number | null;
  /** A `?memory=` / `?vignette=` preview: never counted, nothing persisted. */
  preview: boolean;
}

/** A living memory playing (at most one), and the writing it formed round. */
interface Living extends Held, Watching {
  memory: LivingMemory;
  id: string;
  key: string;
  anchor: Anchor;
  bled: boolean;
  /** Held at a position of its sequence (`heldAt`). */
  held: boolean;
  /** The room's light has come to the visitor at its end (The Drive Home: `room.lean`). */
  leaned: boolean;
  minHold: number;
  seenAt?: number | undefined;
  reached: number;
  deep: boolean;
  /** They look at its picture now, not past its edge. */
  facing: boolean;
  /** The room's own sound has been let back. */
  unhushed: boolean;
  /** Why it was let go. */
  why: string | null;
  /** Let go early (a film's `leave`): the film held on the frame it cut to, to the end. */
  leftEarly: boolean;
  /** How many of its later descriptions are told. */
  told: number;
  /** The room's writing its painting has washed out (given back when it goes). */
  washed: Set<string>;
  /** Since when its sound has been stopped while it was visible; let go for it. */
  downSince: number | null;
  gaveUp: boolean;
  /** Its line where the painting was, if it has one: tried (once). */
  coda: boolean;
}

/**
 * The vignette playing (src/content/vignettes.ts): heard, not painted. `frame` is where the
 * visitor was and faced when it began, so its voices stay where they were placed.
 */
interface Vignette extends Held {
  player: VignettePlayer;
  id: string;
  key: string | null;
  frame: SpotFrame;
  /** Seconds moving away from where it began; let go before its end (not counted as heard to the end). */
  leaving: number;
  cutShort: boolean;
  uncounted: boolean;
  /** Since when settings were open over it, or its sound stopped (wall-clock seconds), or null. */
  heldSince: number | null;
}

interface LivingFrame { t: number; state: Lifecycle; position: number; final: Record<string, number> }

/**
 * `?vignette=<id>[&variant=<v>]`, or `?memory=<id>[&variant=<v>][&voices=<version>]` (a painted
 * memory with its overheard voices): played as a preview (the audition sheet's links), recorded
 * or not: an unrecorded line is a wordless voice with its caption.
 */
type Preview = ({ kind: 'vignette'; id: string; variant: string } | { kind: 'memory'; id: string; variant: string; voices: string | null }) & { at: number | null };

function previewFromUrl(): Preview | null {
  const p = new URLSearchParams(location.search);
  const memory = p.get('memory'), vignette = p.get('vignette');
  if (memory) {
    const variant = p.get('variant') ?? (SCENE_MEMORIES.find((m) => m.id === memory)?.variants.first ?? 'first');
    const voices = p.get('voices') ?? chooseVoices(memory, variant, { seen: 0, visits: 1, field: {}, motifs: [], withdrew: false });
    return { kind: 'memory', id: memory, variant, voices, at: null };
  }
  return vignette ? { kind: 'vignette', id: vignette, variant: p.get('variant') ?? 'first', at: null } : null;
}

type Anchor = NonNullable<ReturnType<WallText['anchorOf']>>;

export class App {
  renderer!: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  room!: Room;
  chair!: Chair;
  private shade!: ChairShade;
  lighting!: Lighting;
  text!: WallText;
  rig!: CameraRig;
  post!: Post;
  director!: Director;
  audio: AudioEngine | null = null;
  ambience: Ambience | null = null;
  music: Music | null = null;
  voices: Voices | null = null;
  captions = new Captions($('captions'));
  prefs: Prefs = loadPrefs();
  mode: Mode = 'threshold';
  visits = readVisits();
  private readonly clock = new THREE.Clock();
  private time = 0;
  private gazeId: string | null = null;
  private gazeChair = false;
  private readonly raycaster = new THREE.Raycaster();
  /** Frames per second, smoothed (read by the browser playtests). */
  private fps = 60;
  private readonly pace = new Pace();
  /**
   * A room that has turned is two to three plain frames' work. Where it comes too slowly (`needed`:
   * once, for the visit) it is drawn at three quarters of its size, from a memory's beginning to its
   * end (`now`). Captures that play in real time switch it off (`on`).
   */
  readonly easing = { on: true, needed: false, now: false };
  /** The hints already shown (each at most once a visit). */
  private readonly hinted = new Set<'controls' | 'walk' | 'touch'>();
  /** The visitor has touched writing or the chair at least once. */
  private touched = false;
  /** The visitor has dragged on the screen (so knows how to move). */
  private dragged = false;
  private readonly touch = matchMedia('(pointer: coarse)').matches;
  private tabIndex = 0;
  private departTimer = 0;
  /** When the visitor left (wall clock): leaving plays the opening backwards. */
  private departedAt = 0;
  /** A memory's light on a wall, and the writing it falls across. */
  readonly memoryLight = new MemoryLight();
  /** Streetlights passing across a living memory's wall (The Drive Home, docs/drive-home.md). */
  readonly street = new StreetLight();
  /** A living memory in the plaster (src/memory): neutral and on the wall from boot, so it is compiled with the room. */
  readonly memoryWindow = new MemoryWindow();
  /** What a memory playing on a wall does to the room's light. */
  private readonly bleed = new Bleed();
  /** What the room turns into while one plays (src/world/living/RoomTurn.ts). */
  private turn!: RoomTurn;
  /** The living memory playing now (at most one), and the writing it formed round. */
  private living: Living | null = null;
  /** Going into a living memory and back (src/world/living/Inside.ts). */
  private inside!: Inside;
  private readonly memoryClock = new MemoryClock();
  private memoryGen = 0;
  private vignette: Vignette | null = null;
  private readonly vignetteClock = new MemoryClock(1);
  private vignetteGen = 0;
  /** A preview asked for in the address (`previewFromUrl`), and when it plays (wall clock), once the room is open. */
  private preview = previewFromUrl();
  private readonly prefetched = new Set<string>();
  private memoryRuntime: Promise<typeof MemoryRuntime> | null = null;
  private memoryKey: string | null = null;
  /** How far the memory's light washes its line this frame. */
  private lightWash = 0;
  /** The piece of writing last touched (the memory's light falls where the visitor touched). */
  private lastTappedKey: string | null = null;
  readonly look = LOOK;
  /** The visitor asked to be forgotten: nothing of this visit is written from then on. */
  private forgotten = false;
  /** The opening while it plays: its score, when it started (wall clock), what has been done. */
  private opening: { score: Score; start: number; fired: Set<number>; skip?: { at: number; from: Levels } } | null = null;
  /** When the room was handed to the Director (scene time), for hints. */
  private handoffAt = Infinity;

  /** For tests: where the opening is. */
  get score() {
    const o = this.opening;
    if (!o) return { t: null, stage: (this.handoffAt < Infinity ? 'done' : 'invite') as Stage | 'invite', handoffAt: this.handoffAt };
    const t = wallClock() - o.start;
    // The hand-off waits for the voice: until it has happened, the opening is still in its last stage.
    let stage: Stage = stageAt(o.score, t);
    if (stage === 'handoff' || stage === 'done') stage = 'voice';
    return { t, stage, handoffAt: o.score.handoff, name: o.score.name };
  }

  async boot() {
    const params = new URLSearchParams(location.search);
    const seedParam = Number(params.get('seed'));
    // Each visit its own draw (`?seed=` fixes it): by visit count alone, every first visit anyone
    // ever made drew the same room (docs/reviews/2026-11-core-loop.md).
    const seed = Number.isFinite(seedParam) && seedParam > 0 ? seedParam : 1 + Math.floor(Math.random() * 2 ** 30);
    $('threshold-line').textContent = THRESHOLD_LINES[Math.min(THRESHOLD_LINES.length - 1, this.visits)];

    // The fonts (at most four seconds), then the material scans the room's surfaces are baked with
    // (scans.ts), which get at most a second and a half more: on a slow connection the room bakes
    // without them, as before, rather than keep the visitor at the threshold.
    const scans = loadScans();
    await Promise.race([
      Promise.all(FONTS_TO_LOAD.map((f) => document.fonts.load(f).catch(() => null))),
      new Promise((r) => setTimeout(r, 4000)),
    ]);
    await Promise.race([scans, new Promise((r) => setTimeout(r, 1500))]);

    this.setupRenderer();
    this.room = new Room(this.prefs.quality);
    this.chair = new Chair();
    this.shade = new ChairShade(this.chair.boxes, this.prefs.quality);
    releaseScans();
    this.lighting = new Lighting(this.prefs.quality);
    this.text = new WallText(this.room, 4242);
    this.scene.add(this.room.group, this.chair.group, this.lighting.group, this.text.air);
    // Words in the air rubbed out by someone coming close: an eraser where they were, and a breath.
    this.text.onAirGone = (how, at) => {
      if (how !== 'approach' || !this.voices || !this.audio) return;
      const place = { from: [at.x, at.y, at.z] as [number, number, number] };
      void this.voices.sound('eraser', place, 0.35).then((dur) => {
        if (dur > 0 && !this.captions.speaking) this.captions.show('[rubbed out]', Math.max(1.4, dur), SOUND);
      });
      setTimeout(() => void this.voices?.playLine('breath', null, place, 0.12, 'vf-breath'), 200);
    };
    // Nothing is outside the room. (Its corners meet to a hair, not exactly, and a pixel can fall between:
    // it is dark there, as a joint is. It was near-white, and in the dark they were a row of stars.)
    this.scene.background = new THREE.Color(0x0c0b0a);
    this.rig = new CameraRig(innerWidth / innerHeight);
    const forced = params.get('situations')?.split(',').map((s) => s.trim()).filter(Boolean);
    const trace = this.visits > 0 ? readTrace() : null;
    this.director = new Director({
      seed,
      visits: this.visits + 1,
      trace,
      // What the last visit's heart left is found beside the first line again.
      answer: this.visits > 0 ? readHeartAnswer() : null,
      memoryCounts: readMemoryCounts(),
      situations: forced,
      // Is a piece of writing in view (the heart's line is found, never written in front of them).
      inView: (id) => {
        // (The heart's answer is read once it is all there: not while the hand is still writing it.)
        if (id.startsWith('heart:') && this.text.writing(id)) return false;
        const c = this.text.centreOf(id);
        if (!c) return false;
        const p = c.project(this.rig.camera);
        return p.z < 1 && Math.abs(p.x) < 1.15 && Math.abs(p.y) < 1.15;
      },
      // Where each piece of writing is, for situations that relate place to memory.
      geometry: (id) => {
        const w = this.text.whereIs(id);
        return w ? { surface: w.surface, x: w.centre.x, y: w.centre.y, z: w.centre.z } : undefined;
      },
    });
    // Until the voices' manifest says which are recorded, no vignette speaks.
    this.director.scenes.setAvailable(new Set());
    // How the last visit left the chair, set in the dark before anything is seen: the only change
    // to it on return (docs/reviews/2026-10-emotional-depth.md).
    const yaw = returnYaw(trace, this.chair.baseYaw);
    if (yaw !== null) this.chair.group.rotation.y = yaw;
    for (const [id, st] of this.director.visible) if (st.base) this.text.setShown(id);
    // The hand that wrote what is already there left its marks under it.
    this.room.handMarks(
      [...this.director.visible]
        .filter(([, st]) => st.base)
        .map(([id]) => this.text.placementOf(id))
        .filter((p): p is NonNullable<typeof p> => !!p && p.surface !== 'floor' && p.surface !== 'ceiling'),
    );

    this.post = new Post(this.renderer, this.scene, this.rig.camera, SAMPLES[this.prefs.quality]);
    const immersion = new Immersion(this.memoryWindow.noise);
    this.turn = new RoomTurn(this.post.drawn, this.memoryWindow.noise);
    this.post.addOverlays(this.turn, immersion.pass);
    this.inside = new Inside(this.rig, this.memoryWindow, immersion, this.post);
    this.lighting.look = this.look;
    this.room.setLook(this.look);
    Object.assign(this.post, { grain: this.look.grain, vignette: this.look.vignette, vigLow: this.look.vigLow });
    this.applyPrefs();
    this.onResize();
    addEventListener('resize', () => this.onResize());
    this.bindInput();
    this.bindUI();
    (window as DebugWindow).__hedgehog = this;

    // Warm up behind the black threshold: compile every shader now (with every light present,
    // so nothing recompiles when the light comes on), then render one black frame.
    this.post.black = 1;
    this.lighting.score.key = this.lighting.score.area = this.lighting.score.hemi = this.lighting.score.glow = 0;
    this.room.setLit(0);
    this.rig.update(0.016, this.room, this.chair.group.position);
    // Compiled for the target the scene is really drawn into (the post's own, linear, before
    // tone mapping), not the screen: three keys programs on the bound target. The memory's light
    // is in the scene, unseen, so it is compiled here too.
    this.room.frames.north.writing.add(this.memoryLight.mesh);
    this.room.frames.north.writing.add(this.memoryWindow.mesh);
    // (The streetlights' quad too, lit by nothing, so its program is compiled now.)
    this.street.place(this.text.anchorOf('stay') ?? { group: this.room.frames.north.writing, minX: -3, maxX: 3, minY: -1.7, maxY: 1.7 });
    this.street.mesh.visible = true;
    this.renderer.setRenderTarget(this.post.drawn);
    this.renderer.compile(this.scene, this.rig.camera);
    this.renderer.setRenderTarget(null);
    // A living memory's painting and the way into it: compiled now, kept (never compiled again).
    warmFilm(this.renderer);
    this.bleed.warm(this.renderer);
    this.turn.warm(this.renderer);
    immersion.pass.enabled = true;
    this.post.render();
    immersion.off();
    this.street.release();
    const enter = $of('enter', HTMLButtonElement);
    enter.disabled = false;
    enter.textContent = this.visits > 0 ? 'go in again' : 'go in';
    enter.focus();
    this.renderer.setAnimationLoop(() => this.frame());
  }

  private setupRenderer() {
    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.VSMShadowMap;
    // Redrawn when the light or the chair moves (Lighting.shadowDirty), not every frame.
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    $('stage').appendChild(this.renderer.domElement);
    this.renderer.domElement.tabIndex = -1;
    // A phone may drop the GL context (a backgrounded tab); when it comes back, so must the
    // chair's shadow, which is otherwise only redrawn when something moves.
    this.renderer.domElement.addEventListener('webglcontextrestored', () => {
      this.lighting?.invalidateShadow();
      this.shade.invalidate();
      this.renderer.shadowMap.needsUpdate = true;
      // (And a film the frame it was at, which is otherwise sent once.)
      this.living?.memory.prepared.living?.scene.sendAgain();
    });
  }

  private pixelRatio() {
    const dpr = devicePixelRatio || 1;
    // Phones have small, dense screens: writing at ratio 1 is soft, so 'low' still renders at up to 1.5 there.
    const most = { low: this.touch ? 1.5 : 1, medium: 1.5, high: 2 }[this.prefs.quality], full = Math.min(dpr, most);
    return this.easing.now ? Math.max(0.75 * full, Math.min(full, 0.85)) : full;
  }

  /** Draw a room that turns a little coarser, if it comes too slowly here (`easing`). */
  private easeFrames(dt: number, running: boolean) {
    const e = this.easing;
    if (!e.on) return;
    if (running && this.living && this.turn.enabled) e.needed ||= this.pace.tooSlow(dt);
    else this.pace.reset();
    const now = e.needed && this.living !== null;
    if (now === e.now) return;
    e.now = now;
    this.onResize();
  }

  /** The screen's size, in the pixels it is drawn at. */
  private pixels() {
    const pr = this.pixelRatio();
    return { width: innerWidth * pr, height: innerHeight * pr };
  }

  private onResize() {
    const w = innerWidth, h = innerHeight;
    const pr = this.pixelRatio();
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(w, h);
    this.post.setSize(w, h, pr);
    this.rig.camera.aspect = w / h;
    this.rig.setAspect(w / h);
    this.rig.camera.updateProjectionMatrix();
    this.living?.memory.prepared.living?.scene.fit(this.prefs.quality, this.pixels());
  }

  // ─────────────────────────────── entering ───────────────────────────────

  enter() {
    if (this.mode !== 'threshold') return;
    this.mode = 'room';
    this.visits++;
    writeVisits(this.visits);
    try {
      // iOS: let the room be heard even with the ringer switched to silent.
      const session = (navigator as AudioSessionNavigator).audioSession;
      if (session) session.type = 'playback';
      this.audio = new AudioEngine();
      // Never let a stuck audio session hold the visitor at the door.
      void this.audio.resume().catch(() => undefined);
      this.ambience = new Ambience(this.audio);
      this.music = new Music(this.audio);
      const voices = new Voices(this.audio);
      this.voices = voices;
      // What the opening needs comes first.
      void voices.loadManifest().then(() => {
        voices.preload(['sfx:switch', 'sfx:chair-creak', 'sfx:graphite', 'dialogue/crumbs--laughing.mp3']);
        // Vignettes speak only once their voices are recorded and kept (the rest wait, or play voiceless).
        this.director.scenes.setAvailable(this.vignettesAvailable());
      });
    } catch (e) {
      console.warn('[hedgehog] audio unavailable; continuing in silence', e);
      this.audio = null;
    }
    this.applyPrefs();
    // Focus the room itself (a labelled region a screen reader names); Skip is a tab away.
    $('skip').hidden = false;
    $('stage').tabIndex = -1;
    $('stage').focus({ preventScroll: true });
    void this.keepAwake();
    // A phone's back gesture (an edge swipe, easily made while walking) pauses instead of leaving.
    history.pushState({ room: 1 }, '');
    this.beginOpening();
  }

  // ─────────────────────────────── the opening ───────────────────────────────

  // ─────────────────────────────── living memories ───────────────────────────────

  /** The memories' runtime (the controller and the memory's audio): a lazy chunk, loaded once. */
  private memoryChunk() {
    return (this.memoryRuntime ??= import('./memory/runtime'));
  }

  /**
   * The memory's audio, for a living memory and a vignette alike. `previewing`: may an unrecorded
   * line still be said (previews only, and only while it plays); `scored`: its sounds are captioned
   * beneath the words still on screen, never dropped.
   */
  private audioHost(previewing: () => boolean, scored: () => boolean): MemoryAudioHost | null {
    const a = this.audio, voices = this.voices;
    if (!a || !voices) return null;
    const mesh = this.memoryWindow.mesh;
    const where = (p: AnyPlace): [number, number, number] => {
      if (isSpot(p)) return this.spotWorld(p);
      // Window-local (u, v across it; d metres behind the wall) → the room.
      mesh.updateWorldMatrix(true, false);
      const w = mesh.localToWorld(new THREE.Vector3(p.u, p.v, -p.d / Math.max(1e-3, mesh.scale.z)));
      return [w.x, w.y, w.z];
    };
    return {
      ctx: a.ctx,
      out: a.buses.memory,
      load: async (asset, take) => {
        if (asset === 'synth:air') return (await import('./memory/synthAir')).synthAir(a.ctx.sampleRate, 7 + (take ?? 0));
        if (asset.startsWith('synth:')) {
          const w = await import('./memory/synthWoods');
          const kind = asset.slice(6) as (typeof w.WOODS_KINDS)[number];
          if (w.WOODS_KINDS.includes(kind)) return w.synthWoods(a.ctx, kind);
          const { synthSound, SYNTH_KINDS } = await import('./memory/synthSounds');
          const other = asset.slice(6) as (typeof SYNTH_KINDS)[number];
          return SYNTH_KINDS.includes(other) ? synthSound(a.ctx, other, 1 + (take ?? 0)) : null;
        }
        if (!asset.startsWith('music/')) return voices.raw(asset, take);
        try {
          // (Fetched ahead with the memory's art, when its line was armed.)
          return await a.ctx.decodeAudioData(await (await fetchBlob('./' + asset)).arrayBuffer());
        } catch {
          return null;
        }
      },
      impulse: (sec, decay, seed) => a.impulse(sec, decay, seed),
      get intensity() {
        return a.intensity;
      },
      where,
      // Spoken lines arrive at whatever level they were generated; brought level here, so a
      // score's gains are relative to one voice speaking normally.
      level: (asset, buf) => (asset.startsWith('vig:') || asset.startsWith('phrase:') ? voices.voicedLevel(buf) : 1),
      caption: (text, seconds, words) => {
        if (words) this.captions.show(text, Math.max(1.4, seconds), { kind: 'words', side: words.side, vignette: true });
        else if (scored()) this.captions.show(text, Math.max(1.6, seconds), { kind: 'sound', vignette: true });
        else if (!this.captions.speaking) this.captions.show(text, Math.max(1.6, seconds), SOUND);
      },
      // Previews only: a visitor hears kept takes or nothing (a kept take that failed to load stays
      // silent, not a synthetic whisper). Not recorded yet: the words in a voice without words, and
      // the caption; never once it has been let go.
      fallback: (cue, delay) => {
        const text = cue.text ?? '';
        setTimeout(() => {
          if (!previewing()) return;
          void voices.playLine('whisper', text, { from: where(cue.place) }, 0.7, undefined, { synth: true, priority: true }).then((pl) => {
            if (pl.duration > 0) this.captions.show(text, pl.duration, { kind: 'words', side: cue.side });
          });
        }, delay * 1000);
      },
    };
  }

  /**
   * The version of a painted memory's overheard voices it may speak: every line kept by the
   * artist, or (a preview) taken so far, kept or not. Otherwise null: wordless, as it always was.
   */
  private memoryVoices(id: string, variant: string, version: string | null | undefined, preview: boolean): string | null {
    const voices = this.voices;
    if (!version || !voices) return null;
    const keys = versionKeys(id, variant, version);
    if (!keys.length) return null;
    return keys.every((k) => (preview ? voices.filesOf(k).length > 0 : voices.hasAsset(k))) || preview ? version : null;
  }

  /**
   * Play a living memory round the line it belongs to (on whatever wall it is written).
   * Returns false if the line isn't on a wall or the memory couldn't be prepared.
   */
  async playMemory(id: string, phraseId: string, variant = 'first', voiced?: string | null, preview = false): Promise<boolean> {
    let a = this.text.anchorOf(phraseId, this.gazeId ?? this.lastTappedKey);
    // A memory that opens from a drawing can begin from the drawing alone.
    const opensFrom = SCENE_BY_PHRASE.get(phraseId)?.id === 'door' ? 'ghost-door' : null;
    const drawn = opensFrom ? this.text.anchorOfKey(opensFrom) : null;
    if (drawn && a?.group !== drawn.group) a = drawn;
    if (!a) return false;
    this.endLivingMemory('switch');
    // (The Drive Home's light, if it is still on its way back to the chair, goes back now.)
    this.lighting.leanHome(this.time);
    // Only the latest request plays (two overlapping ones would otherwise both load).
    const gen = ++this.memoryGen;
    let mine: Living | null = null;
    const host = this.audioHost(
      () => !!mine && this.living === mine && mine.preview && (mine.memory.state === 'emerging' || mine.memory.state === 'active'),
      () => !!this.living?.memory.prepared.voices,
    );
    let rt: typeof MemoryRuntime;
    let prepared: Awaited<ReturnType<typeof rt.prepare>>;
    try {
      rt = await this.memoryChunk();
      prepared = await rt.prepare(id, variant, {
        renderer: this.renderer,
        audio: host,
        quality: this.prefs.quality,
        screen: this.pixels(),
        noise: this.memoryWindow.noise,
        reduced: this.prefs.reducedMotion,
        voices: { version: this.memoryVoices(id, variant, voiced, preview), filesOf: (k) => this.voices?.filesOf(k) ?? [] },
      });
    } catch (e) {
      console.warn('memory could not be prepared', e);
      return false;
    }
    // Asked for and then superseded, or the visitor has gone to write or to leave meanwhile.
    if (gen !== this.memoryGen || this.mode !== 'room') {
      prepared.dispose();
      prepared.audio?.dispose(0);
      return false;
    }
    // A switch released the one before: let it go at once rather than overlap.
    const before = this.living;
    if (before) {
      before.memory.dispose(0.3);
      // (Disposed, it completes, and its completion lets go of the window and gives the room its
      // words back (memoryState). Read after that, `this.living` was null: QA, 2026-10-18.)
      if (this.living === before) this.giveWallBack(before);
    }
    // Opening from a drawing already on the wall: the painting's own drawn shape lies on it.
    let fixed: { cx: number; cy: number; w: number } | null = null;
    const from = prepared.def.opensFrom ? this.text.anchorOfKey(prepared.def.opensFrom) : null;
    if (from && prepared.register && from.group === a.group) {
      const scale = from.h / prepared.register.h;
      fixed = { cx: from.x - prepared.register.x * scale, cy: from.y - prepared.register.y * scale, w: prepared.size[0] * scale };
    }
    this.memoryWindow.place(a, hashString(a.key), fixed);
    // Anything already drawn on that wall is kept clear of (a painting never lands on a drawing).
    this.memoryWindow.avoid = fixed ? [] : this.drawingsOn(a.group);
    this.memoryWindow.setLayers(prepared.layers, prepared.size, prepared.band);
    this.memoryWindow.setLiving(prepared.living ? { crop: prepared.living.crop, size: prepared.size, order: prepared.living.order, feather: prepared.living.feather } : null, !prepared.living && !!prepared.def.living);
    // (Over the whole of its wall: it shows only while a streetlight crosses it.)
    this.street.place(a);
    this.street.reducedMotion = this.prefs.reducedMotion;
    this.street.strength = this.gentle(STREET_GENTLE);
    this.inside.begin(hashString(a.key), this.prefs.reducedMotion);
    const memory = new rt.LivingMemory(prepared, {
      reduced: this.prefs.reducedMotion,
      gentle: this.prefs.intensity === 'gentle',
      onState: (s, why) => {
        if (why && this.living) this.living.why ??= why;
        this.memoryState(s);
      },
    });
    const sm = SCENE_BY_PHRASE.get(phraseId);
    const minHold = Math.max(sm?.minHold ?? 8, prepared.voices ? voicesEnd(id, prepared.variant, prepared.voices.version) + 1 : 0);
    this.living = mine = { memory, id, key: a.key, anchor: a, bled: false, hiddenSince: null, held: false, leaned: false, awayFor: 0, watched: 0, from: Infinity, minHold, seenAt: seenFrom(sm?.seenAt, memory.controller.sections.exit),
      reached: 0, deep: false, facing: false, unhushed: false, why: null, leftEarly: false, away: false, told: 0, washed: new Set(), downSince: null, gaveUp: false, coda: false, preview };
    this.memoryClock.reset();
    // The room hushes round it (and its music stops), until it lets go. For the door the white
    // room itself goes to evening, so the landing's light is the brightest thing there. Nothing
    // passes outside and the drone keeps its chord while it plays (a swell or a chord change under
    // it is a score cue: the sound designer's and the skeptic's reviews, 2026-10-18).
    this.audio?.memoryHush(prepared.def.hush, 3);
    this.ambience?.hold(this.time + prepared.def.sections.end);
    // A memory whose music is the room's last: no chord of the room's under it (its reverb isn't
    // hushed, and four of its five chords are a semitone from the woodland's key).
    if (this.ambience && (prepared.def.lastMusic === prepared.variant || prepared.def.drone === false)) this.ambience.score.drone = 0;
    if (prepared.def.roomDim) this.lighting.dimToChair(prepared.def.roomDim, Math.max(prepared.def.maxHold, prepared.def.sections.exit) + (prepared.def.roomDimOut ?? 4), this.time);
    if (this.director.scenes.active?.id !== id) this.director.memoryExternal(id, !!prepared.voices);
    // Its position 0 is this instant on the audio clock, for its first sounds and its first frame
    // alike (the clock measures its first frame from here: QA, 2026-10-19).
    const ctx = this.audio?.ctx;
    this.memoryClock.prime(performance.now() / 1000, ctx?.currentTime ?? 0, ctx?.state === 'running');
    memory.start(ctx?.currentTime);
    return true;
  }

  /** The room's own sound comes back, slowly: from when it begins to be the room again. */
  private unhush(l: Living) {
    if (l.unhushed) return;
    l.unhushed = true;
    this.audio?.memoryHush(0, 20);
  }

  /** A memory's wall as it was: its window and streetlights gone, its writing given back. */
  private giveWallBack(l: Living) {
    this.memoryWindow.release();
    this.bleed.off();
    this.turn.off();
    this.inside.immersion.u.uTurned.value = 0;
    this.lighting.giveWay = 0;
    this.street.release();
    for (const k of l.washed) this.text.wash(k, 0);
    this.living = null;
  }

  /** `k` under the gentle intensity setting, else 1. */
  private gentle(k: number) {
    return this.prefs.intensity === 'gentle' ? k : 1;
  }

  /** Gentle intensity keeps half the room's light in any dim. */
  private dimFloor(to: number) {
    return this.prefs.intensity === 'gentle' ? Math.max(to, 0.5) : to;
  }

  /** The memory's light, about to fall across the writing `key`. */
  private memoryLightOn(key: string, strength: number) {
    this.memoryLight.reducedMotion = this.prefs.reducedMotion;
    this.memoryLight.strength = this.gentle(0.6) * strength;
    this.memoryKey = key;
    return this.memoryLight;
  }

  private memoryState(s: Lifecycle) {
    const l = this.living;
    if (!l) return;
    // What the picture is, for a screen reader (not shown: the captions are for sounds).
    if (s === 'active') this.say(l.memory.prepared.def.describe(l.memory.prepared.variant));
    // The room's own light comes back as it goes: about 4 s, or as long as its own way back takes
    // (`roomDimOut`); let go early, with the last of it, not that long after.
    const { roomDim, roomDimOut = 4 } = l.memory.prepared.def, early = l.memory.controller.goesEarlyIn;
    // (Let go of by them, it said nothing: what they had been told of was simply no longer there.)
    if (s === 'withdrawing' && early !== null && l.memory.controller.t >= l.memory.controller.sections.active && (l.why === 'interrupt' || l.why === 'look-away' || l.why === 'walk-away')) this.say('It goes back into the wall.');
    if (s === 'withdrawing' && roomDim) this.lighting.dimToChair(roomDim, early === null ? roomDimOut : Math.min(roomDimOut, Math.max(4, early + 2)), this.time);
    // The room comes back as the memory lets go (issued now, never precomputed; sooner where the room has begun to: `turnRoom`).
    if (s === 'residue' || s === 'complete') this.unhush(l);

    if (s === 'complete') {
      // Its line where the painting was, if one long frame went past its moment (QA, 2026-10-20).
      this.writeCoda(l);
      // (A living memory that was never entered, only seen on its wall, hasn't been seen: it is
      // offered again. Interaction review, 2026-10-17.)
      const entered = this.inside.entered || !l.memory.prepared.living?.immerse;
      // Whoever was carried in is back where they stood.
      this.inside.end();
      this.captions.dim = this.captions.turned = false;
      this.giveWallBack(l);
      // Its recordings are let go too (a phone keeps little decoded audio; they load again if it returns).
      const p = l.memory.prepared;
      this.voices?.forget(Object.values(p.def.cues(p.variant).cues).map((c) => c.asset).filter((a) => a.startsWith('mem:')));
      l.memory.prepared.dispose();
      // Seen: watched past its first moments (or, if it says where its heart is, played to there).
      // It ran to its end if nobody let it go early. (A tab hidden for long ends it uncounted, as a
      // vignette: it comes back, the same, another time.)
      const seen = l.why !== 'hidden' && entered && (l.seenAt !== undefined ? l.reached >= l.seenAt : l.watched >= Math.min(l.minHold, 8));
      this.ended(l, seen, l.why === null || l.why === 'complete');
      // Its music was the room's last: seen, the room's own never comes back this visit (the
      // drone stays away, and the Director plays nothing); let go before then, the drone returns.
      const last = p.def.lastMusic === p.variant;
      if (last && seen) this.director.withdrawMusic();
      if ((last || p.def.drone === false) && this.ambience && !this.director.musicWithdrawn) this.ambience.score.drone = 1;
      this.ambience?.hold(this.time + Math.max(12, this.director.aftermathLeft()));
    }
  }

  /**
   * What stays: as a memory withdraws naturally, its sun comes into the room. It starts while the
   * painted sun is still half there, at the painted pane's size, place and slant, so one becomes
   * the other; then it is the kitchen-light memory's own light, fading on its own time.
   */
  private bleedMemory(l: Living, frame: LivingFrame) {
    const def = l.memory.prepared.def;
    if (l.bled || def.bleed !== 'kitchen-light' || this.memoryLight.active) return;
    const c = l.memory.controller;
    if (frame.state !== 'withdrawing' || frame.position < c.sections.exit + (def.bleedAt ?? 2)) return;
    l.bled = true;
    const spill = frame.final['light.roomSpill'] ?? 1;
    if (spill <= 0) return;
    const pane = l.memory.prepared.pane;
    if (!pane) return;
    const at = this.memoryWindow.toWall(pane.x + (frame.final['layer:sun.x'] ?? 0), pane.y + (frame.final['layer:sun.y'] ?? 0));
    this.memoryLightOn(l.key, spill).startPane(l.anchor.group, at.x, at.y, (pane.w / 2) * at.scale, (pane.h / 2) * at.scale, pane.transom * at.scale, pane.mullion * at.scale, { attack: 3, hold: 4, release: 6 }, this.time, 0);
  }

  /**
   * A living memory's hold on the chair's shadow (Memory VII, docs/shadows.md: `room.shadow` and
   * `room.lamp`), from its last frame: the lamp is aimed at its painting's place on the wall, a
   * little under its middle. Nothing playing, or nothing held, and the shadow goes home by itself.
   */
  private holdChairShadow() {
    const m = this.lighting.memoryShadow;
    const l = this.living;
    const f = l?.memory.controller.frame?.final;
    // (And its night, The Drive Home's: nothing playing, the room's light comes back by itself.)
    this.lighting.night = f?.['room.night'] ?? 0;
    m.amount = f?.['room.shadow'] ?? 0;
    m.lamp = f?.['room.lamp'] ?? 1;
    if (!l || m.amount <= 0 || !this.memoryWindow.isPlaced) return;
    const p = this.memoryWindow.painting;
    l.anchor.group.updateWorldMatrix(true, false);
    l.anchor.group.localToWorld(m.at.set(p.cx, p.cy - 0.15 * p.h, 0));
  }

  /**
   * The Drive Home's end (docs/drive-home.md): as the indicator stops, the room's light comes to
   * the visitor first, before the chair: onto where they are looking, a little over a metre up, on
   * the wall they face or the floor before them, taken once and never following them; then back to
   * the chair by itself over half a minute (Lighting.leanTo). Not if they are already by the chair
   * (the light is there), never after a let go (compose: `lean`).
   */
  private leanToVisitor(l: Living, lean: number) {
    if (l.leaned || lean < 0.5) return;
    l.leaned = true;
    const eye = this.rig.restingEye;
    const chair = this.chair.group.position;
    if (Math.hypot(eye.x - chair.x, eye.z - chair.z) < 1.5) return;
    // Under reduced motion the room's light does not travel (as the kitchen's: light, not movement).
    if (this.prefs.reducedMotion) return;
    const dir = this.rig.camera.getWorldDirection(new THREE.Vector3()).setY(0);
    if (dir.lengthSq() < 1e-6) return;
    dir.normalize();
    // Where the look meets a wall (the room's box), at most 3 m ahead: the floor short of it.
    const hx = ROOM.halfW - 0.05, hz = ROOM.halfD - 0.05;
    let t = 3;
    if (dir.x > 1e-6) t = Math.min(t, (hx - eye.x) / dir.x);
    if (dir.x < -1e-6) t = Math.min(t, (-hx - eye.x) / dir.x);
    if (dir.z > 1e-6) t = Math.min(t, (hz - eye.z) / dir.z);
    if (dir.z < -1e-6) t = Math.min(t, (-hz - eye.z) / dir.z);
    const at = new THREE.Vector3(eye.x + dir.x * t, t < 2.95 ? 1.2 : 0, eye.z + dir.z * t);
    this.lighting.leanTo(at, this.time);
    this.say('The light moves a little toward you.');
  }

  /** Let the playing memory go: gracefully, or (switch, depart, hidden) at once. */
  endLivingMemory(why: 'complete' | 'look-away' | 'walk-away' | 'interrupt' | 'switch' | 'depart' | 'hidden') {
    this.living?.memory.release(why);
    // A vignette: leaving cuts it; turning to write lets the sentence being said finish (the
    // writing may be an answer to it), and nothing more is said.
    if (why === 'depart' || why === 'hidden' || why === 'switch') this.vignette?.player.release('interrupt');
    else if (why === 'interrupt' && this.vignette) {
      this.vignette.cutShort = true;
      this.vignette.player.release('natural');
    }
  }

  // ─────────────────────────────── vignettes ───────────────────────────────

  /** Where the visitor is and faces as a vignette begins: its places in the room are fixed from it. */
  private spotFrame(anchorKey: string | null): SpotFrame {
    const cam = this.rig.camera;
    const eye = cam.position.clone();
    const fwd = cam.getWorldDirection(new THREE.Vector3()).setY(0);
    if (fwd.lengthSq() < 1e-6) fwd.set(0, 0, -1);
    fwd.normalize();
    const right = new THREE.Vector3(-fwd.z, 0, fwd.x);
    const c = anchorKey ? this.text.centreOf(anchorKey) : null;
    return { eye, fwd, right, anchor: c ? new THREE.Vector3(c.x, c.y, c.z) : null };
  }

  /** A place in the room (a vignette's) → world position. */
  spotWorld(p: SpotPlace): [number, number, number] {
    const f = this.vignette?.frame ?? this.spotFrame(null);
    const head = p.h ?? Math.max(1.2, f.eye.y);
    const c = this.chair.group.position;
    const hw = this.room.halfW, hd = this.room.halfD;
    const clampIn = (v: THREE.Vector3) => v.set(clamp(v.x, -hw + 0.2, hw - 0.2), v.y, clamp(v.z, -hd + 0.2, hd - 0.2));
    switch (p.at) {
      case 'chair':
        // Someone sitting on it (h 0.6: lying down, a child in bed).
        return [c.x, p.h ?? 1.1, c.z];
      case 'left':
      case 'right': {
        // Two people a little ahead of the visitor, on either side: the space between them is
        // what is heard (d: how far apart each is from the middle).
        const s = p.at === 'left' ? -1 : 1;
        const v = clampIn(f.eye.clone().addScaledVector(f.fwd, 1.3).addScaledVector(f.right, s * (p.d ?? 1.2)));
        return [v.x, head, v.z];
      }
      case 'close': {
        // Just beside the head, as a phone held to the ear.
        const v = f.eye.clone().addScaledVector(f.right, p.d ?? 0.3).addScaledVector(f.fwd, 0.05);
        return [v.x, f.eye.y, v.z];
      }
      case 'self': {
        // The one remembering: a step ahead, centred (neither ear), at head height.
        const v = clampIn(f.eye.clone().addScaledVector(f.fwd, p.d ?? 0.7));
        return [v.x, f.eye.y, v.z];
      }
      case 'beyond': {
        // Past the wall where its line is (or the one ahead): another room.
        const a = f.anchor ?? f.eye.clone().addScaledVector(f.fwd, 10);
        const out = new THREE.Vector3(a.x, 0, a.z);
        const k = Math.abs(out.x) / hw > Math.abs(out.z) / hd ? 'x' : 'z';
        const v = new THREE.Vector3(clamp(a.x, -hw, hw), head, clamp(a.z, -hd, hd));
        if (k === 'x') v.x = Math.sign(a.x || 1) * (hw + (p.d ?? 2));
        else v.z = Math.sign(a.z || 1) * (hd + (p.d ?? 2));
        return [v.x, v.y, v.z];
      }
      case 'door':
        return [0.9, p.h ?? 1.25, ROOM.halfD - 0.1];
      case 'anchor': {
        const a = f.anchor ?? f.eye.clone().addScaledVector(f.fwd, 2);
        return [a.x, a.y, a.z];
      }
    }
  }

  /** `isRun`: whether the vignette playing now is the run this was made for, and not the same one played again. */
  private vignetteHost(isRun: () => boolean): VignetteHost | null {
    const base = this.audioHost(() => isRun() && !!this.vignette?.preview, () => true);
    if (!base || !this.voices) return null;
    const voices = this.voices;
    return {
      ...base,
      filesOf: (k) => voices.filesOf(k),
      effect: (fx, delay) => {
        setTimeout(() => {
          if (isRun()) this.vignetteEffect(fx);
        }, delay * 1000);
      },
      gap: (kind, seconds, caption) => this.vignetteGap(kind, seconds, caption),
      // Interrupted, or let go early (walking off, turning to write): the room's light comes back
      // (over a few seconds, never a jump).
      letGo: (mode) => {
        if (mode === 'interrupt' || this.vignette?.cutShort) this.lighting.liftDim(this.time);
      },
    };
  }

  /** What the room does during a vignette (never a figure, never a cutscene). */
  private vignetteEffect(fx: Effect) {
    const key = this.vignette?.key;
    switch (fx.kind) {
      case 'sun': {
        const a = key ? this.text.anchorOfKey(key) : null;
        if (a && !this.memoryLight.active) this.memoryLightOn(a.key, fx.strength ?? 1).start(a.group, a.x, a.y, a.w, a.h, a.minX, a.maxX, a.maxY, fx, this.time, 0);
        break;
      }
      case 'dim':
        this.lighting.dimToChair(this.dimFloor(fx.to), fx.seconds, this.time);
        break;
      case 'loseWord':
      case 'recede':
        this.absence(fx);
        break;
    }
  }

  /**
   * A gap in a vignette. Pauses, waits and silences are not captioned (an empty caption is what
   * a deaf visitor has of nothing being said); only a sound that defines a silence is, as a sound.
   */
  private vignetteGap(kind: GapKind, seconds: number, caption?: string) {
    // Waiting for an answer: the unanswered line stays on screen, dimmed, through the wait.
    if (kind === 'wait') setTimeout(() => this.captions.linger(seconds), 300);
    if (caption && !this.captions.speaking) this.captions.show(caption, Math.max(2, seconds * 0.6), SOUND);
    // A chosen silence: the white room's own sound goes further down too, for its length, so what
    // is left is nearly nothing (a pause or a wait leaves the room as it was).
    const v = this.vignette;
    if (kind === 'silence' && v) {
      const hush = v.player.def.hush;
      this.audio?.memoryHush(Math.min(0.95, hush + 0.35), 1.2);
      setTimeout(() => {
        if (this.vignette === v && !v.player.releasedHow) this.audio?.memoryHush(hush, 2);
      }, Math.max(0.5, seconds - 1) * 1000);
    }
  }

  /** What a vignette leaves on the walls: a word gone, a line that withdraws as one comes close. */
  private absence(fx: Effect) {
    if (fx.kind === 'loseWord') for (const k of this.text.keysOf(fx.phraseId)) this.text.loseWord(k, fx.word, fx.seconds);
    else if (fx.kind === 'recede') for (const k of this.text.keysOf(fx.phraseId)) this.text.recede(k, fx.amount);
  }

  /**
   * Play a vignette. From the Director (its line was read, or the chair was stayed with), or a
   * preview (`?vignette=<id>&variant=<v>`, the audition sheet's links): a preview plays whether or
   * not its voices are recorded (an unrecorded line is a wordless voice with its caption). `line`:
   * which of its lines opened it (it is placed beside that one); its own, by default.
   */
  async playVignette(id: string, variant: string, preview = false, line?: string): Promise<boolean> {
    const def = VIGNETTE_BY_ID.get(id);
    if (!def || this.living || this.mode !== 'room') return false;
    // (`player` is made below, before anything of the host's can fall due.)
    const host = this.vignetteHost(() => this.vignette?.player === player);
    if (!host) return false;
    this.vignette?.player.dispose(0.2);
    this.vignette = null;
    // A hint on screen goes (on a phone it sits where the vignette's words will be).
    clearHint($('hint'));
    const gen = ++this.vignetteGen;
    // A preview shows its line, if the room hasn't written it (so what it leaves there is seen).
    const opens = line && (line === def.anchor.phrase || def.anchor.also?.includes(line)) ? line : def.anchor.phrase;
    if (preview && opens && !this.text.anchorOf(opens)) this.text.setShown(opens);
    // Placed by the line read; if it has gone, its own line only where they face it; else round them.
    const own = def.anchor.phrase && opens !== def.anchor.phrase ? this.text.anchorOf(def.anchor.phrase) : null;
    // (Where its own line is written now: an offer writes it on whichever wall they faced.)
    const a = (opens ? this.text.anchorOf(opens, this.gazeId ?? this.lastTappedKey) : null) ?? (own?.group === this.room.frames[this.director.facing]?.writing ? own : null);
    const frame = this.spotFrame(a?.key ?? null);
    const player: VignettePlayer = new VignettePlayer(def, variant, host, hashString(def.id + variant));
    // Its places are fixed from now (the frame is read while preparing, too).
    this.vignette = { player, id, key: a?.key ?? null, frame, hiddenSince: null, preview, leaving: 0, cutShort: false, uncounted: false, heldSince: null };
    try {
      await player.prepare();
    } catch (e) {
      console.warn('vignette could not be prepared', e);
    }
    if (gen !== this.vignetteGen || this.mode !== 'room' || this.living) {
      player.dispose(0);
      if (this.vignette?.player === player) this.vignette = null;
      return false;
    }
    // A voice of the room still speaking: the vignette waits for it (a few seconds at most).
    const wait = Math.min(4, Math.max(0, (this.voices?.busyUntil ?? 0) - performance.now() / 1000));
    // A cold open (B) cuts straight in: no settling hush first.
    const pre = def.coldOpen ? 0.05 : 1.2;
    this.audio?.memoryHush(def.hush, def.coldOpen ? 0.2 : 1.6);
    // The room waits with it (a preview too, though a preview is never counted).
    if (this.director.scenes.active?.id !== id) this.director.memoryExternal(id);
    this.say(def.describe);
    setTimeout(() => {
      if (this.vignette?.player !== player) return;
      this.vignetteClock.reset();
      player.start();
    }, (wait + pre) * 1000);
    return true;
  }

  /** Told to a screen reader (not shown: the captions are for sounds). */
  private say(text: string) {
    $('memory-sr').textContent = text;
  }

  /** A preview, a few seconds after the room is open: it hears the takes generated so far, kept or not (visitors only ever the kept). */
  private stepPreview() {
    const pr = this.preview;
    if (!pr || this.mode !== 'room' || this.opening || this.living) return;
    pr.at ??= wallClock() + 4;
    if (wallClock() < pr.at) return;
    this.preview = null;
    const loaded = this.voices?.loadPreview() ?? Promise.resolve();
    if (pr.kind === 'vignette') {
      void loaded.then(() => this.playVignette(pr.id, pr.variant, true));
      return;
    }
    const phraseId = SCENE_MEMORIES.find((m) => m.id === pr.id)?.phraseId;
    if (!phraseId) return;
    if (!this.text.anchorOf(phraseId)) this.text.setShown(phraseId);
    setTimeout(() => {
      // Walk to where it is seen whole and face it.
      const a = this.text.anchorOf(phraseId);
      const c = a && this.text.centreOf(a.key);
      if (c) this.rig.attend(c, 2.4);
      void loaded.then(() => this.playMemory(pr.id, phraseId, pr.variant, pr.voices, true));
    }, 600);
  }

  private stepVignette() {
    this.stepPreview();
    const v = this.vignette;
    if (!v) return;
    const p = v.player;
    // (Paused until the sound is running again too: a sentence said into a suspended context is lost.)
    const paused = this.mode === 'settings' || document.hidden || (!!this.audio && this.audio.ctx.state !== 'running');
    const dt = this.stepClock(p, this.vignetteClock, paused, this.audio?.ctx.currentTime);
    // In settings, or with the sound stopped (a phone's call, a locked screen), for long: let it go
    // (its light runs on scene time and wouldn't wait).
    const held = this.mode === 'settings' || (!!this.audio && this.audio.ctx.state !== 'running');
    v.heldSince = held ? v.heldSince ?? wallClock() : null;
    if (v.heldSince !== null && wallClock() - v.heldSince > 10 && !p.releasedHow) this.dropVignette(v);
    // Turning away (toward a voice, often) or touching the walls never ends it. Walking off
    // does (well away from where it began, for a moment, whether still moving or not): the
    // sentence being said is finished, nothing more is said. Coming back within 2.5 m forgives.
    const dist = this.rig.camera.position.distanceTo(v.frame.eye);
    if (dist > 3) v.leaving += dt;
    else if (dist < 2.5) v.leaving = 0;
    if (v.leaving > 1.5 && p.position > 4 && !p.releasedHow) {
      v.cutShort = true;
      p.release('natural');
    }
    p.step(dt);
    if (!p.done) return;
    this.vignette = null;
    p.dispose(0.3);
    // (The room's sound comes back slowly, over about 20 s: no swell after a memory.)
    this.audio?.memoryHush(0, 20);
    this.voices?.forget(vignetteKeys(p.def));
    this.ended(v, p.seen && !v.uncounted, p.releasedHow === 'natural' && !v.cutShort);
    if (!v.preview) this.ambience?.hold(this.time + Math.max(12, this.director.aftermathLeft()));
  }

  /** A memory or vignette over: the Director is told, and a counted one is kept for the next visit. */
  private ended(h: Held & { id: string }, seen: boolean, whole: boolean) {
    if (h.preview) return this.director.memoryPreviewEnded(h.id);
    if (!this.director.memoryEnded(h.id, seen, whole) || this.forgotten) return;
    const counts = readMemoryCounts();
    counts[h.id] = (counts[h.id] ?? 0) + 1;
    writeMemoryCounts(counts);
  }

  /** A playing memory's or vignette's pause kept in step with the room's; the seconds of it this frame (`now`: the audio clock's reading). */
  private stepClock(p: { isPaused: boolean; pause(): void; resume(now?: number): void }, clock: MemoryClock, paused: boolean, now: number | undefined) {
    if (paused !== p.isPaused) paused ? p.pause() : p.resume(now);
    return clock.tick(performance.now() / 1000, now ?? 0, this.audio?.ctx.state === 'running', paused);
  }

  /** A vignette let go before its end, uncounted (it comes back, the same, another time). */
  private dropVignette(v: Vignette) {
    v.uncounted = true;
    v.player.release('interrupt');
  }

  /**
   * A tab hidden pauses what plays; back, it plays on (no stale time); away for more than 10 s, it
   * ends (uncounted). Here, not in the frame loop: a background tab runs no frames.
   */
  private hiddenFor(h: Held, clock: MemoryClock, pause: () => void, end: () => void) {
    if (document.hidden) {
      h.hiddenSince = performance.now();
      pause();
      return;
    }
    if (h.hiddenSince === null) return;
    const away = performance.now() - h.hiddenSince;
    h.hiddenSince = null;
    clock.reset();
    if (away > 10000) end();
  }

  /** Which vignettes may speak: every line of every version recorded and kept by the artist. */
  private vignettesAvailable(): Set<string> {
    const out = new Set<string>();
    for (const def of VIGNETTES) {
      const lines = new Set(Object.keys(def.variants).flatMap((k) => spokenLines(def, k)));
      if ([...lines].every((l) => this.voices?.hasAsset(lineKey(def, l)))) out.add(def.id);
    }
    // And the painted memories' voices: a version only once every line of it is kept.
    for (const { id, variant, version } of allVersions()) if (this.memoryVoices(id, variant, version, false)) out.add(voicesId(id, variant, version));
    return out;
  }

  /**
   * Hold the playing memory at a position of its sequence (a capture): it is shown as
   * if played there, nothing sounds, and it stays until `heldAt(null)` lets it play on.
   */
  heldAt(position: number | null) {
    const l = this.living;
    if (!l) return null;
    l.held = position !== null;
    if (position === null) {
      this.memoryClock.reset();
      return null;
    }
    const f = l.memory.controller.scrub(position);
    this.showLiving(l, f, 0);
    return { state: f.state, position: f.position, final: f.final };
  }

  /**
   * Is the visitor still with the memory? Judged by the painting, not by which line the gaze
   * rests on (a painting larger than its words is still being watched when the eye wanders
   * over it). Looking away lets it go after its minimum hold (2 s, or 3 s on a touch screen,
   * looking back cancels it); walking off lets it go; stepping back to see it whole, or coming
   * closer, never does. Looked away from for 6 s before anyone saw it: it withdraws, unspent.
   * Once the room has turned into its place, they may look anywhere in it (`letsGo`).
   */
  private judgeMemoryAttention(l: Living, dt: number) {
    const c = l.memory.controller;
    if (dt <= 0 || (c.state !== 'emerging' && c.state !== 'active')) return;
    const cam = this.rig.camera;
    const mesh = this.memoryWindow.mesh;
    const centre = mesh.getWorldPosition(new THREE.Vector3());
    const to = centre.clone().sub(cam.position);
    const dist = to.length();
    const fwd = cam.getWorldDirection(new THREE.Vector3());
    const f = c.frame?.final;
    const look = { angle: fwd.angleTo(to), half: Math.atan2(mesh.scale.x / 2, Math.max(0.1, dist)), dist, turned: l.memory.prepared.turn && f ? (f['turn.in'] ?? 0) * (1 - (f['turn.out'] ?? 0)) : 0 };
    l.facing = look.angle < Math.max(0.35, look.half);
    // Inside it, it is all there is: watched, never looked away from (leaving is a turn: Inside.ts).
    const why = letsGo(l, this.inside.eff > 0.02 ? { ...look, angle: 0 } : look, dt, { early: c.t < l.minHold, touch: this.touch });
    if (why) this.endLivingMemory(why);
  }

  /**
   * A memory's line is on a wall: fetch the runtime and its art now (at idle), so that when it is
   * asked for it begins without a wait.
   */
  private prefetchMemories() {
    if (this.mode !== 'room' || (this.frameCount++ & 31) !== 0) return;
    const soon = new Set(this.director.scenes.comingSoon(this.director.now, this.director.memoryPlayed).map((m) => m.id));
    for (const [phraseId, m] of SCENE_BY_PHRASE) {
      // Its line on a wall, or its offer near (a reserved line is written only as it is offered).
      if (this.prefetched.has(m.id) || !(this.text.anchorOf(phraseId) || soon.has(m.id))) continue;
      this.prefetched.add(m.id);
      const variant = (readMemoryCounts()[m.id] ?? 0) > 0 ? m.variants.revisit[0] ?? m.variants.first : m.variants.first;
      whenIdle(() => void this.memoryChunk().then((rt) => rt.prefetch(m.id, variant, { quality: this.prefs.quality, screen: { width: innerWidth, height: innerHeight } })));
    }
  }
  private frameCount = 0;

  private stepLivingMemory() {
    this.prefetchMemories();
    const l = this.living;
    if (!l) return;
    if (l.held) {
      const f = l.memory.controller.frame;
      if (f) this.showLiving(l, f, 0);
      return;
    }
    // One reading of the audio clock for the frame: the memory's clock and every sound it schedules
    // (or resumes, or brings back) use the same, so the picture and its sound never part.
    const ctx = this.audio?.ctx;
    const now = ctx?.currentTime, running = ctx?.state === 'running';
    // With its sound stopped (a phone's call; the context still resuming after a hidden tab, or
    // not yet running as it begins) it waits for it, so the two come back together: on real time
    // it would run on ahead of its sound, which never finds it again. Stopped ten seconds while
    // visible, it is let go uncounted, as a vignette is (QA, 2026-10-20).
    const down = !!ctx && !running && !l.gaveUp;
    if (down && !document.hidden && this.mode !== 'settings') {
      l.downSince ??= performance.now();
      if (performance.now() - l.downSince > 10000) {
        l.gaveUp = true;
        this.endLivingMemory('hidden');
      }
    } else l.downSince = null;
    const paused = this.mode === 'settings' || document.hidden || (down && !l.gaveUp);
    const dt = this.stepClock(l.memory.controller, this.memoryClock, paused, now);
    this.judgeMemoryAttention(l, dt);
    const frame = l.memory.step(dt, now);
    if (frame) this.showLiving(l, frame, dt);
  }

  /** A living memory's frame on its wall, its streetlights, the light that comes to the visitor, its painting, its sun in the room. */
  private showLiving(l: Living, f: LivingFrame, dt: number) {
    const { turn, def, living } = l.memory.prepared;
    this.memoryWindow.left = turn && living ? colourLeft(def.id, f.final['turn.in'] ?? 0) : 1;
    this.memoryWindow.update(f.final);
    const band = this.street.update(f.final['room.street'] ?? 0);
    this.memoryWindow.setBand(band);
    this.leanToVisitor(l, f.final['room.lean'] ?? 0);
    this.drawLiving(l, f, dt);
    this.lightRoom(l, f, band, dt);
    this.turnRoom(l, f);
    this.bleedMemory(l, f);
  }

  /**
   * A living memory's frame: how far in (the carry, the settle), then its scene drawn for the
   * part of the painting on the screen. The window is placed first (its painting's place is
   * where the visitor is carried to).
   */
  private drawLiving(l: Living, f: LivingFrame, dt: number) {
    const pl = l.memory.prepared.living;
    // (How far it has played, for variants with no scene too: their seenAt is judged by it.)
    l.reached = Math.max(l.reached, f.position);
    if (!pl) {
      // (A living memory's revisit stays on the wall, as any memory, but lies under its writing as
      // the scene did. Every other memory keeps its words on bare plaster, legible: washInputs.)
      this.washUnderPainting(l, f.final);
      // Of what it would have told, a still tells only its going back into the wall (a film that
      // could not be had left a screen reader with its opening line alone: QA, 2026-10-22).
      const exit = l.memory.prepared.def.sections.exit;
      this.tellLater(l, f, (line) => line.at >= exit && !line.inside && line.shot === undefined);
      return;
    }
    const aspect = innerWidth / innerHeight;
    const upright = aspect < UPRIGHT;
    // The shot on now, chosen first so the view frames it from its first frame. A film cuts itself:
    // it says which shot is on the screen, by the frame being shown, and is framed for it.
    const shot = pl.scene.choose();
    this.post.close = shot > 0 ? 1 : 0;
    // (A film's close shot is framed by its own focus, from its first frame to its last: a reframe on
    // its cut, never a move; upright, the face whose shot it is: src/memory/living/woodlandFilm.ts.
    // Upright, a film that moves its focus by its own clock says where: src/memory/living/drive.ts.)
    const close = shot > 0 ? pl.spec.close : undefined;
    let focus: [number, number];
    if (close) focus = upright ? close.upright : close.coverAt(aspect);
    else if (upright) focus = pl.spec.uprightAt?.(f.final['scene.film'] ?? 0, this.prefs.reducedMotion) ?? pl.spec.cover.upright;
    else focus = pl.spec.coverAt?.(aspect) ?? (aspect > 2.0 ? pl.spec.cover.ultra : pl.spec.cover.wide);
    const go = this.inside.step(dt, {
      immerse: f.final['scene.immerse'] ?? 0,
      focus,
      held: l.held,
      enter: pl.immerse,
      away: l.away,
      late: l.facing && f.position < (l.memory.prepared.def.takesUntil ?? 0),
      leavingNaturally: f.state === 'withdrawing' || f.state === 'residue',
      approach: f.final['scene.approach'] ?? 0,
      edge: pl.edge,
      turned: this.turnedBy(l, f),
      scale: upright ? pl.spec.cover.uprightScale ?? 1 : 1,
    }, { aspect, scene: pl.scene.target.texture, group: l.anchor.group, room: this.room });
    // The window was placed before the spread changed: place it again for this frame.
    this.memoryWindow.update(f.final);
    // Inside the painting the white room's hum goes further down (it is not in the clearing), and
    // comes back as the painting goes back to the wall (the sound designer's review, 2026-10-18).
    const deep = this.inside.entered && this.inside.locked && (f.final['scene.immerse'] ?? 0) >= 0.9;
    if (deep !== l.deep && !l.unhushed && f.state !== 'residue' && f.state !== 'complete') {
      l.deep = deep;
      this.audio?.memoryHush(deep ? DEEP_HUSH : l.memory.prepared.def.hush, deep ? 2.5 : 4.5);
    }
    this.washUnderPainting(l, f.final);
    // (Its dusk is dark: a sound's caption over it, while it fills the view, is light words, not a
    // pale pill; on the wall, in the white room, the pill.)
    this.captions.dim = this.inside.entered && (f.final['scene.immerse'] ?? 0) >= 0.6 && (f.final['scene.after'] ?? 0) >= 0.5;
    pl.scene.reduced = this.prefs.reducedMotion;
    // (A film let go early cuts to the frame its wall's pencil draws and holds it as it goes back:
    // src/memory/living/woodlandFilm.ts `leave`.)
    const leave = pl.spec.leave;
    if (leave && (f.state === 'withdrawing' || f.state === 'residue') && f.position < leave.before) l.leftEarly = true;
    const values = l.leftEarly && leave ? { ...f.final, 'scene.film': leave.to } : f.final;
    pl.scene.update(this.renderer, values, { view: this.inside.view, aspect });
    // (A close-up's line only while it is shown; what happens inside only to someone taken in;
    // the wall's own line only to someone it stayed on the wall for.)
    this.tellLater(l, f, (line) => {
      if (line.shot !== undefined) return shot === line.shot;
      if (line.inside) return this.inside.entered;
      return line.wall ? !this.inside.entered : true;
    });
    const coda = l.memory.prepared.def.coda;
    if (coda && dt > 0 && f.position >= coda.at) this.writeCoda(l);
    if (go) this.endLivingMemory('interrupt');
  }

  /** What it does to the room it plays in (living/Bleed.ts): its light on every surface, and the room's own giving way to it. */
  private lightRoom(l: Living, f: LivingFrame, band: ReturnType<StreetLight['update']>, dt: number) {
    const { living, def } = l.memory.prepared;
    const spill = { ...(living ? FILMED : PAINTED), ...def.spill };
    const amount = presenceOf(f.final, living ? this.inside.light : null);
    const dark = living ? onWall(f.final) : 0;
    const rect = this.memoryWindow.rect;
    this.lighting.giveWay = spill.give * Math.min(1, amount);
    this.bleed.update(this.renderer, {
      scene: living?.scene.target.texture ?? null,
      view: this.inside.view,
      own: living ? null : this.memoryWindow.light,
      lamp: band && { colour: SODIUM, amount: band.amount, at: (band.x - rect.cx) / rect.w + 0.5, half: band.half / rect.w },
      group: l.anchor.group,
      rect, amount, dark, spill,
    }, dt);
  }

  /** How far the room is the memory's own place (0..1). */
  private turnedBy(l: Living, f: LivingFrame): number {
    return l.memory.prepared.turn ? (f.final['turn.in'] ?? 0) * (1 - (f.final['turn.out'] ?? 0)) : 0;
  }

  /** The room turned into the memory's own place (docs/entrances.md), its picture's rectangle still its own. */
  private turnRoom(l: Living, f: LivingFrame) {
    const { turn, def, variant } = l.memory.prepared;
    if (!turn) return;
    const { presence: faint } = l.memory.controller.weights, reduced = this.prefs.reducedMotion;
    const into = f.final['turn.in'] ?? 0, back = f.final['turn.out'] ?? 0;
    if (back > 0 && f.state !== 'emerging' && f.state !== 'active') this.unhush(l);
    // (Under the gentle setting it is fainter, until its picture opens: they come up to their full strength together.)
    const presence = faint + (1 - faint) * smoothstep(0, 0.6, this.inside.open);
    this.turn.set({
      id: def.id,
      images: turn,
      // (With motion reduced it is all there at once, and only fades: nothing travels.)
      turn: reduced && into > 0 ? 1 : into,
      back: reduced && back < 1 ? 0 : back,
      amount: presence * (reduced ? into * (1 - back) : 1),
      beat: f.final['turn.beat'] ?? 0,
      after: variant === def.variants[0] ? f.final['scene.after'] ?? 0 : 1,
      time: f.position,
      reduced,
      group: l.anchor.group,
      rect: this.memoryWindow.rect,
      scene: l.memory.prepared.living?.scene.target.texture ?? null,
      view: this.inside.view,
      open: this.inside.open,
      camera: this.rig.camera,
      room: this.room,
    });
    this.captions.turned = this.turn.enabled;
    if (this.post.hidden) this.turn.enabled = false;
    this.inside.immersion.u.uTurned.value = this.turn.enabled ? this.turnedBy(l, f) : 0;
  }

  /** What changes later, told to a screen reader when it happens (not before: the cut is not given away). */
  private tellLater(l: Living, f: LivingFrame, told: (line: Announcement) => boolean) {
    const later = l.memory.prepared.def.announce?.(l.memory.prepared.variant) ?? [];
    while (l.told < later.length && f.position >= later[l.told].at && f.state !== 'emerging') {
      const line = later[l.told++];
      if (told(line)) this.say(line.text);
    }
  }

  /**
   * Its line where the painting was (decisions 119–123): once, while it plays on unbroken to there,
   * for someone taken all the way in; in the hand and size of its own line, under it, silently. A
   * line whose own place is beside it is kept off the walls for the rest of the visit (137). As its
   * position passes the line's moment, or, if no frame was drawn there (one long frame), as it ends.
   */
  private writeCoda(l: Living): void {
    const coda = l.memory.prepared.def.coda;
    if (!coda || l.coda || l.held || coda.variant !== l.memory.prepared.variant || !this.inside.entered || !(l.why === null || l.why === 'complete') || this.mode !== 'room') return;
    l.coda = true;
    const own = this.text.items.get(l.key);
    const waiting = own ? this.text.writeWithin({ key: `coda:${l.id}`, text: coda.text, hand: own.hand, size: own.size, under: l.key, within: this.memoryWindow.painting,
      purpose: 'annotation', now: this.time, source: this.text.phraseOf(l.key) ?? undefined }) : null;
    if (waiting) {
      this.director.keepBack(waiting);
      this.say(`Written on the wall where the painting was: ${coda.text}`);
    }
  }

  /**
   * The room's writing under a living memory's painting, its own line too (`washOf`: each piece
   * goes to a trace just ahead of the colour, and comes back with the pencil, or as the painting
   * goes if it is let go early; reviews of 2026-10-17 and 18). A revisit without its own scene (no
   * order map) has the colour everywhere at once, at the reveal's half way.
   */
  private washUnderPainting(l: Living, final: Record<string, number>) {
    const m = washInputs(l.memory.prepared.def, l.memory.prepared.living, final, l.memory.controller.weights.presence);
    if (!m) return;
    for (const it of this.text.items.values()) {
      const a = this.text.anchorOfKey(it.key);
      if (a?.group !== l.anchor.group) continue;
      const w = washOf(a, this.memoryWindow.rect, m.colourAt, m.reveal, m.presence, m.hold);
      if (w <= 0 && !l.washed.has(it.key)) continue;
      // (Its own line may be in the memory's light as well: the more washed of the two.)
      this.text.wash(it.key, it.key === this.memoryKey ? Math.max(w, this.lightWash) : w);
      l.washed.add(it.key);
    }
  }

  private bakeOldDrawings() {
    const pending = STATIC_DRAWINGS.filter((d) => !this.text.items.has(d.id));
    const next = () => {
      const d = pending.shift();
      if (!d) return;
      this.text.setShown(d.id);
      whenIdle(next);
    };
    whenIdle(next);
  }

  /** One word for the next visit about how this one left the chair; nothing after a forget. */
  private keepTrace() {
    if (this.forgotten) return;
    writeTrace(this.director.leaving());
    // What the heart left, written on the wall yet or not; a visit whose heart wasn't seen leaves
    // the last one where it was. (A tab closed in the heart's memory, already played past its
    // heart, closed on a heart that was seen: the memory never ended, but it counts.)
    const l = this.living;
    const watched = l && !l.preview && l.seenAt !== undefined && l.reached >= l.seenAt && (this.inside.entered || !l.memory.prepared.living?.immerse) ? l.id : undefined;
    const answer = this.director.heartLeft(watched);
    if (answer) writeHeartAnswer(answer);
  }

  private beginOpening() {
    this.bakeOldDrawings();
    const returning = readOpeningSeen();
    const score = openingScore({ returning, touch: this.touch });
    this.opening = { score, start: wallClock(), fired: new Set() };
    this.director.hold();
    this.rig.frameOpening(innerWidth / innerHeight);
    this.rig.enabled = false;
    this.rig.walk = false;
    if (this.ambience) this.ambience.score.drone = 0;
    document.body.classList.add('dark-room');
    // The threshold becomes the title card: everything but the title goes; the score shows it.
    const th = $('threshold');
    th.classList.add('titling');
    $of('title', HTMLElement).style.opacity = returning ? '0' : '1';
    if (returning) th.hidden = true;
  }

  /** Apply the opening's levels for this moment, perform what is due, and hand over at the end. */
  private playOpening() {
    const o = present(this.opening, 'opening');
    const t = wallClock() - o.start;
    let lv = levelsAt(o.score, t);
    if (o.skip) {
      // Skipping eases everything to the room as it will be, never a hard cut.
      const k = Math.min(1, (wallClock() - o.skip.at) / 1.2);
      const e = k * k * (3 - 2 * k);
      const mix = {} as Levels;
      for (const key of Object.keys(ROOM_LEVELS) as (keyof Levels)[]) mix[key] = o.skip.from[key] + (ROOM_LEVELS[key] - o.skip.from[key]) * e;
      mix.title = o.skip.from.title * (1 - Math.min(1, k * 3));
      lv = mix;
      if (k >= 1) return this.finishOpening();
    }
    this.applyLevels(lv);
    if (lv.title <= 0.001 && t > 1) $('threshold').hidden = true;
    if (o.skip) return;
    for (const [i, ev] of o.score.events.entries()) {
      if (o.fired.has(i) || t < ev.at) continue;
      if (ev.kind === 'handoff' && wallClock() < this.voiceUntil) continue;
      // The laugh only after the hand has stopped and the stop has been held.
      if (ev.kind === 'voice' && ev.afterStop !== undefined && wallClock() < this.writeDoneAt + ev.afterStop) continue;
      o.fired.add(i);
      this.performOpening(ev);
    }
    // Nobody is held: whatever happens, the room is theirs within 40 s.
    if (t > Math.max(40, o.score.handoff + 5)) this.finishOpening();
  }

  private performOpening(ev: ScoreEvent, skipping = false) {
    switch (ev.kind) {
      case 'prepare': {
        this.text.prepare(ev.phrases);
        // The voiced line is made now too, in the dark: making writing costs a moment, and that
        // moment must not fall where the voice begins.
        const v = this.opening?.score.events.find((e) => e.kind === 'voice');
        if (v?.kind === 'voice') this.prepareVoiceLine(v);
        break;
      }
      case 'sound': {
        if (skipping || !this.voices || !this.audio) break;
        const c = this.chair.group.position;
        let place: VoicePlacement = { from: [0, ROOM.height - 0.1, -0.95] };
        if (ev.where === 'chair') place = { from: [c.x, 0.45, c.z] };
        else if (ev.where === 'door') place = { from: [0.9, 1.25, ROOM.halfD - 0.1] };
        const kind = ev.key.replace('sfx:', '') as SfxKind;
        void this.voices.sound(kind, place, ev.gain).then((dur) => {
          if (dur > 0 && ev.caption) this.captions.show(ev.caption, Math.max(1.6, dur), SOUND);
        });
        break;
      }
      case 'write': {
        // The pencil is heard while the hand writes and nobody speaks: word by word, from where the
        // hand is. (The hand waits for the sound to come out, which on wireless headphones is a while.)
        const heard = !skipping && ev.sound ? this.audio : null;
        const done = this.text.writeOn(ev.phrase, { upto: ev.upto, instant: skipping, after: heard?.latency ?? 0 });
        this.writeDoneAt = done;
        if (heard && done - wallClock() > 0.5) void this.voices?.pencil(this.text.handPath(ev.phrase), 0.32);
        break;
      }
      case 'voice': {
        if (skipping) break;
        const key = this.prepareVoiceLine(ev);
        // The hand-off waits for the voice (it may start late on a slow phone).
        this.voiceUntil = wallClock() + 30;
        void this.speakAndWrite(key, ev.phrase, ev.text, ev.file).finally(() => {
          this.voiceUntil = Math.min(this.voiceUntil, wallClock() + 0.8);
        });
        break;
      }
      case 'handoff':
        this.finishOpening();
        break;
    }
  }

  /** Until when the opening's voice (and its writing) is still going, wall clock. */
  private voiceUntil = 0;
  /** When the opening's first hand stops (wall clock). */
  private writeDoneAt = 0;

  /** The opening's levels (the room's own, `ROOM_LEVELS`, after it): title, image, light, sound, and what the visitor may do. */
  private applyLevels(lv: Levels) {
    $('title').style.opacity = String(lv.title);
    this.post.black = lv.black;
    this.post.scoreDark = lv.dark;
    Object.assign(this.lighting.score, { key: lv.key, area: lv.area, hemi: lv.hemi, glow: lv.glow, cone: lv.cone });
    this.room.setLit(lv.panel);
    if (this.ambience) Object.assign(this.ambience.score, { hum: lv.hum, vent: lv.vent, outside: 0.35 + 0.65 * lv.vent });
    this.rig.enabled = lv.look > 0.5;
    this.rig.walk = lv.walk > 0.5;
    document.body.classList.toggle('dark-room', lv.area < 0.5);
  }

  /** The writing a voice will write in the opening: made once, in advance. */
  private prepareVoiceLine(ev: Extract<ScoreEvent, { kind: 'voice' }>): string | null {
    const key = `opening:${ev.phrase}`;
    if (this.text.items.has(key)) return key;
    // To the right of the chair at about eye height, well below the cornice: in frame from the
    // door on a phone held upright (the wall's u runs west to east from its west end).
    const c = this.chair.group.position;
    const near = { u: c.x + ROOM.halfW + 1.0, v: 1.35 };
    for (const size of ['m', 's'] as const) {
      if (this.text.write({ key, text: ev.text, hand: ev.hand, size, surface: 'north', near, purpose: 'recall', ttl: 0, now: this.time, source: ev.phrase, start: false })) return key;
    }
    return null;
  }

  /** A voice from where its words are written, and the words written as they are heard. */
  private async speakAndWrite(writeKey: string | null, phraseId: string, text: string, file: string) {
    let played: Played = { duration: 0 };
    // The room draws breath just before the laugh.
    this.audio?.silence(0.3, 2.6, 0.3);
    if (this.voices && this.audio) {
      played = await this.voices.playLine('tender', text, this.place(writeKey ? { kind: 'surface', phraseId: writeKey } : { kind: 'chair' }), 0.9, `phrase:${phraseId}`, {
        performances: [file], priority: true,
      });
    }
    const writtenBy = writeKey ? this.writeWithVoice(writeKey, played) : 0;
    // When the words are being written in view, the wall is their caption; the caption follows
    // once the hand has finished, rather than giving the line away first.
    if (writeKey) setTimeout(() => this.captions.show(text, 3), Math.max(0, writtenBy - wallClock()) * 1000);
    else this.captions.show(text, played.duration > 0 ? played.duration : 3.5);
    // Wait for the voice to end and the hand to finish, then a breath.
    const voiceEnd = wallClock() + Math.max(0, played.duration) ;
    await new Promise((r) => setTimeout(r, Math.max(0, Math.max(voiceEnd, writtenBy) - wallClock()) * 1000));
  }

  /** The recording just played, its letters' times, and when it is heard (wall clock), if both are known. */
  private heard(played: Played): { chars: [number, number][]; start: number } | null {
    const timing = played.file ? TIMINGS[played.file] : undefined;
    if (!timing || played.startAt === undefined || !this.audio) return null;
    return { chars: timing.chars, start: wallClock() + (played.startAt - this.audio.ctx.currentTime) + this.audio.latency };
  }

  /** Write a piece of writing following the recording just played (or at the hand's own pace if there is none). */
  private writeWithVoice(key: string, played: Played): number {
    const h = this.heard(played);
    return h ? this.text.writeOn(key, { speech: h.chars, audioStart: h.start }) : this.text.writeOn(key);
  }

  /** Finish an unfinished line: the hand goes on as the first missing word is heard. */
  private finishWithVoice(id: string, played: Played) {
    const h = this.heard(played);
    const at = h ? this.text.nextWordStart(id) : null;
    const when = h && at !== null && h.chars[at] ? h.start + h.chars[at][0] - wallClock() : 0.6;
    this.text.finish(id, Math.max(0, when));
  }

  /** Skip (Esc, the Skip button, a hidden tab): what was to be written is written; the light eases up. */
  skipOpening() {
    const o = this.opening;
    if (!o || o.skip) return;
    const t = wallClock() - o.start;
    for (const [i, ev] of o.score.events.entries()) {
      if (o.fired.has(i)) continue;
      o.fired.add(i);
      if (ev.kind === 'prepare' || ev.kind === 'write') this.performOpening(ev, true);
    }
    o.skip = { at: wallClock(), from: levelsAt(o.score, t) };
  }

  /** A tap during the title: the title goes now (it has been read), the rest keeps its time. */
  private advanceTitle() {
    const o = this.opening;
    if (!o) return;
    const t = wallClock() - o.start;
    const dark = o.score.stages.find(([st]) => st === 'dark')?.[1] ?? t;
    // Skip forward to a second before the dark, never backwards, never past the title's own fade.
    const to = Math.max(t, dark - 1.0);
    o.start -= to - t;
  }

  private finishOpening() {
    if (!this.opening) return;
    this.opening = null;
    this.applyLevels(ROOM_LEVELS);
    if (this.ambience) this.ambience.score.drone = 1;
    this.rig.enabled = this.mode === 'room';
    $('threshold').hidden = true;
    $('skip').hidden = true;
    $('menu-btn').hidden = false;
    $('write-btn').hidden = false;
    if (this.mode === 'room') this.renderer.domElement.focus();
    this.director.release({ written: OPENING_WRITTEN, spoken: OPENING_SPOKEN, unfinished: OPENING_UNFINISHED.filter((id) => this.text.unfinished(id)) });
    this.handoffAt = this.time;
    this.rig.endOpeningFrame();
    writeOpeningSeen();
  }

  private wakeLock: { release(): Promise<void> } | null = null;
  /** The room rewards standing still; the screen shouldn't go dark for it. */
  private async keepAwake() {
    try {
      // (Not every browser has a wake lock.)
      const wl = 'wakeLock' in navigator ? navigator.wakeLock : undefined;
      if (wl && !this.wakeLock) this.wakeLock = await wl.request('screen');
    } catch {
      /* refused or unsupported: the screen may sleep */
    }
  }

  // ─────────────────────────────── frame ───────────────────────────────

  private frame() {
    const dt = Math.min(0.1, this.clock.getDelta());
    this.time += dt;
    this.fps = this.fps * 0.95 + (1 / Math.max(dt, 1e-3)) * 0.05;
    // (A memory held at a position, as a capture holds it, holds the room too.)
    const running = (this.mode === 'room' || this.mode === 'contribute') && !this.living?.held;
    this.easeFrames(dt, running);

    // The opening holds light, image, sound and what the visitor may do; afterwards the room
    // is the Director's. Hints only once the room is theirs, and only if they haven't found out.
    if (this.mode !== 'threshold') {
      if (this.ambience) this.ambience.fade = 1;
      if (this.mode === 'departed') this.playLeaving();
      else if (this.opening) this.playOpening();
      else {
        // The room's light, when the Director takes it back to the chair alone: the fixture goes
        // down with it (a blazing panel over a darkening room reads as a brownout), never out.
        const m = this.lighting.roomLight;
        this.room.setLit(0.08 + 0.92 * m ** 1.5);
        this.text.airShadowLight = this.lighting.score.key / ROOM_LEVELS.key;
        // (No hint while a memory is forming or playing, painted or heard: it waits. On a phone a
        // hint would sit where a vignette's captions are.)
        if (!this.living && !this.vignette) this.hints(this.time - this.handoffAt);
      }
    }

    // (Inside a living memory, looking and walking are the memory's: src/world/living/Inside.ts.)
    // (Nothing is written on a wall that is out of sight, and touching the pen there ended the film.)
    document.body.classList.toggle('in-film', this.inside.locked);
    if (!this.opening) this.rig.enabled = this.mode === 'room' && !this.inside.locked;
    else if (this.mode !== 'room') this.rig.enabled = false;
    this.rig.update(dt, this.room, this.chair.group.position);

    const cam = this.rig.camera;
    this.gazeId = this.text.attention(cam);
    const gazePhrase = this.text.phraseOf(this.gazeId);
    this.raycaster.setFromCamera(new THREE.Vector2(0, 0), cam);
    this.gazeChair = this.raycaster.intersectObject(this.chair.hit, false).length > 0 && this.rig.distanceToChair() < 6;

    if (running) {
      for (const c of this.tickDirector(dt, gazePhrase, this.gazeChair, this.inside.carrying)) {
        this.apply(c.cue);
        // The way out is told to a screen reader as it is seen: the room going, and what keeps or takes it.
        if (c.rule === 'leaving' && c.cue.type === 'silence') this.say('The room begins to let you go. Walk on to leave; turn back, or wait, to stay.');
        else if (c.rule === 'leaving-kept') this.say('The room comes back.');
      }
    }

    const env = this.director.env;
    const v = this.director.visitor;
    const scaleTarget = this.prefs.reducedMotion ? 1 + (env.roomScale - 1) * 0.3 : env.roomScale;
    this.room.setScale(this.room.scale + (scaleTarget - this.room.scale) * (1 - Math.exp(-dt / 6)));
    this.holdChairShadow();
    this.lighting.update(dt, env, this.time, this.chair.group.position, this.chair.group.rotation.y);
    if (this.lighting.shadowDirty) this.renderer.shadowMap.needsUpdate = true;
    this.shade.update(this.renderer, this.lighting.key.position, this.lighting.keyWidth, this.lighting.keyAway === 1, this.chair.group);
    setChairShade(this.shade, 1 - (1 - this.look.contact) * this.lighting.lit, this.lighting.keyAway);
    setRoomLight(this.lighting, this.room);
    // Exposure, like the look's light, comes and goes with the room's own light (the opening, a dim).
    const room = this.lighting.lit;
    this.renderer.toneMappingExposure = BASE_EXPOSURE + (this.look.exposure - BASE_EXPOSURE) * room;
    this.text.faintBoost = 1 + (this.look.faint - 1) * room;
    this.post.contrast = this.look.contrast * room;
    this.room.setWarmth(this.lighting.warmthNow);
    this.lightWash = 0;
    if (this.memoryKey) {
      // The light washes the words out a little (to about half their strength), then gives them back.
      const m = this.memoryLight.update(this.time);
      this.lightWash = 0.35 * m;
      this.text.wash(this.memoryKey, this.lightWash);
      if (!this.memoryLight.active) this.memoryKey = null;
    }
    this.stepLivingMemory();
    this.stepVignette();
    this.text.update(dt, this.time, cam, env, this.gazeId, v.gazeId === gazePhrase ? v.gazeFor : 0);
    this.post.update(dt, env, this.time);

    if (this.audio) {
      const p = cam.position;
      const f = cam.getWorldDirection(new THREE.Vector3());
      this.audio.updateListener(p.x, p.y, p.z, f.x, f.y, f.z);
      this.ambience?.update(env, this.time);
    }

    this.post.render();
  }

  /** The Director's moment: where the visitor is, from the chair, and what they look at. */
  private tickDirector(dt: number, gazePhraseId: string | null, gazeChair: boolean, carried: boolean | undefined) {
    const { pos, yaw, pitch, kneeling } = this.rig;
    const c = this.chair.group.position;
    const input = { x: pos.x - c.x, z: pos.z - c.z, yaw, pitch, gazePhraseId, gazeChair, nearSurface: this.room.nearWall(pos.x, pos.z), kneeling, carried };
    return this.director.tick(dt, input, this.room.facing(yaw));
  }

  // ─────────────────────────────── cues ───────────────────────────────

  private apply(cue: Cue) {
    switch (cue.type) {
      case 'reveal':
        this.text.reveal(cue.phraseId, cue.seconds * (this.prefs.reducedMotion ? 0.7 : 1));
        break;
      case 'hide':
        this.text.hide(cue.phraseId, cue.seconds);
        break;
      case 'redraw':
        this.text.writeOn(cue.key ?? cue.phraseId);
        break;
      case 'write': {
        const c = this.chair.group.position;
        let near: { u: number; v: number } | undefined;
        if (cue.nearPoint && cue.surface === 'floor') near = { u: c.x + cue.nearPoint.x + ROOM.halfW, v: c.z + cue.nearPoint.z + ROOM.halfD };
        else if (cue.surface && !cue.beside) near = this.viewPointOn(cue.surface, cue.purpose === 'recall');
        const size = this.touch && cue.size === 'xs' && cue.purpose === 'recall' ? 's' : cue.size;
        // A memory's line by the drawing it opens from; looking at the drawing is reading it too.
        if (cue.under && cue.source) this.text.drawingMeans(cue.under, cue.source);
        const ok = this.text.write({ key: cue.key, text: cue.text, hand: cue.hand, size, beside: cue.beside, surface: cue.surface, near, by: cue.under, purpose: cue.purpose, ttl: cue.ttl, now: this.time, source: cue.source, start: !cue.found });
        if (ok && cue.found) this.text.appear(cue.key, 5);
        if (ok && cue.strike) this.text.strike(cue.strike, this.time, cue.ttl);
        if (!ok) this.director.writeFailed(cue.key);
        break;
      }
      case 'link':
        this.text.link(cue.a, cue.b, cue.ttl, this.time);
        break;
      case 'voice':
        void this.playVoice(cue);
        break;
      case 'music':
        if (this.music && this.audio) {
          if (cue.melody?.length) this.music.playMelody(cue.melody, cue.stopAt);
          else this.music.play(cue.mood, cue.notes, cue.truncate);
        }
        break;
      case 'sound':
        if (this.voices && this.audio) void this.voices.sound(cue.kind, this.place(cue.position), cue.gain);
        break;
      case 'stopVoice':
        this.voices?.stop(cue.tag, cue.fade);
        break;
      case 'glow': {
        const c = this.chair.group.position;
        this.lighting.leaveResidue(c.x + cue.x, c.z + cue.z, cue.amount * this.gentle(0.6), cue.seconds, this.time);
        break;
      }
      case 'chairTurn': {
        const c = this.chair.group.position;
        this.chair.turnToward(c.x + cue.x, c.z + cue.z, cue.amount);
        break;
      }
      case 'erode':
        this.text.erode(cue.key, cue.keep, this.time);
        break;
      case 'vignette': {
        void this.playVignette(cue.id, cue.variant, false, cue.phraseId).then((ok) => {
          if (!ok) this.director.memoryFailed(cue.id);
        });
        break;
      }
      case 'memory-scene': {
        void this.playMemory(cue.id, cue.phraseId, cue.variant, cue.voices).then((ok) => {
          if (!ok) this.director.memoryFailed(cue.id);
        });
        break;
      }
      case 'memory': {
        const a = this.text.anchorOf(cue.phraseId, this.gazeId ?? this.lastTappedKey);
        if (!a) break;
        // The room hushes first; 0.8 s later the light arrives; the present comes back only after it has gone.
        const lead = 0.8, total = cue.attack + cue.hold + cue.release;
        this.memoryLightOn(a.key, 1).start(a.group, a.x, a.y, a.w, a.h, a.minX, a.maxX, a.maxY, cue, this.time, lead);
        this.audio?.silence(0.55, lead + total, 1.4, 2.5);
        // And the room's own light gives way a little: the memory is brighter than the present.
        this.lighting.dimToChair(0.93, lead + total, this.time);
        break;
      }
      case 'draw':
        if (!this.text.draw(cue.id)) this.director.drawFailed(cue.id);
        break;
      case 'air': {
        // Between the chair and the visitor, nearer the chair, facing where they stand.
        const c = this.chair.group.position;
        const p = this.rig.camera.getWorldPosition(new THREE.Vector3());
        const dir = new THREE.Vector3(p.x - c.x, 0, p.z - c.z);
        if (dir.lengthSq() < 1e-4) break;
        dir.normalize();
        // To the visitor's left, so the chair stands at the end of the line rather than under its middle.
        const at = new THREE.Vector3(c.x + dir.x * cue.toward - dir.z * cue.aside, cue.height, c.z + dir.z * cue.toward + dir.x * cue.aside);
        this.text.writeInAir({ key: `air:${cue.phraseId}`, phraseId: cue.phraseId, at, face: p, light: this.lighting.key.position, now: this.time });
        break;
      }
      case 'silence': {
        const depth = cue.depth * this.gentle(0.8);
        // A silence dimmed for its whole length (at the chair): its sound starts back a few seconds
        // before its light does (heard, then seen).
        if (cue.dim !== undefined && cue.dimSeconds === cue.seconds) this.audio?.silence(depth, Math.max(1, cue.seconds - 8), cue.fall ?? 1.4, cue.rise ?? 2.5);
        else this.audio?.silence(depth, cue.seconds, cue.fall, cue.rise);
        if (cue.dim !== undefined) this.lighting.dimToChair(this.dimFloor(cue.dim), Math.min(cue.seconds, cue.dimSeconds ?? 11), this.time);
        break;
      }
      case 'lift':
        // The room is heard coming back first; its light follows two seconds later.
        this.audio?.lift(cue.seconds);
        this.lighting.liftDim(this.time + 2, cue.seconds);
        break;
      case 'chairNudge':
        this.chair.nudge(cue.dx, cue.dz, cue.dyaw);
        break;

      case 'leave':
        // They stood at the door and the room let them go.
        this.depart('door');
        break;
      case 'flinch': {
        // Sound first (a 70 ms fall, held a moment, back soon), then the room's light pulls back
        // toward the chair a quarter-second after it is heard: in over 0.9 s, held 1 s, out over 5 s.
        this.audio?.silence(0.62 * cue.amount * this.gentle(0.8), 1.2, 0.07, 1.5);
        // The second time the room stays as it is and the chair's own light goes: the hurt in the chair.
        const to = cue.chair ? 1 : 1 - 0.28 * cue.amount * this.gentle(0.55);
        this.lighting.dimToChair(to, 0.9 + 1 + 5, this.time, { delay: 0.25 + (this.audio?.latency ?? 0), fall: 0.9, rise: 5, glow: this.gentle(0.5), key: cue.chair ? 0.3 * this.gentle(0.6) : 0 });
        break;
      }
    }
  }

  /** The drawings on a wall (their rectangles in its group's metres). */
  private drawingsOn(group: THREE.Object3D): { x: number; y: number; w: number; h: number }[] {
    const out: { x: number; y: number; w: number; h: number }[] = [];
    for (const it of this.text.items.values()) {
      if (it.purpose !== 'drawing' || it.vis < 0.2) continue;
      const a = this.text.anchorOfKey(it.key);
      if (a?.group === group) out.push({ x: a.x, y: a.y, w: a.w, h: a.h });
    }
    return out;
  }

  /**
   * Where the view meets a surface. `level`: along the view's heading, not its pitch, and at a
   * height a line can be read at: a line offered for a memory to someone looking down at the
   * chair was written above the frame (interaction designer, 2026-11-06).
   */
  private viewPointOn(surface: Surface, level = false): { u: number; v: number } | undefined {
    const frame = this.room.frames[surface];
    const cam = this.rig.camera;
    const dir = cam.getWorldDirection(new THREE.Vector3()).setY(0);
    const hitFrom = () => this.raycaster.intersectObject(frame.mesh, false)[0];
    let hit: THREE.Intersection | undefined;
    if (level && surface !== 'floor' && surface !== 'ceiling' && dir.lengthSq() > 1e-6) {
      this.raycaster.set(new THREE.Vector3(cam.position.x, 1.35, cam.position.z), dir.normalize());
      hit = hitFrom();
    }
    if (!hit) {
      this.raycaster.setFromCamera(new THREE.Vector2(0, 0), cam);
      hit = hitFrom();
    }
    if (!hit) return undefined;
    const local = frame.group.worldToLocal(hit.point.clone());
    const s = this.room.scale, u = local.x / s + frame.size.w / 2;
    if (surface === 'floor') return { u, v: frame.size.h / 2 - local.y / s };
    if (surface === 'ceiling') return { u, v: local.y / s + frame.size.h / 2 };
    return { u, v: local.y + frame.size.h / 2 };
  }

  private place(p: VoicePosition): VoicePlacement {
    const c = this.chair.group.position;
    const cam = this.rig.camera.position;
    switch (p.kind) {
      case 'chair':
        return { from: [c.x, 0.45, c.z] };
      case 'behind': {
        const f = this.rig.camera.getWorldDirection(new THREE.Vector3()).setY(0).normalize();
        return { from: [cam.x - f.x * 1.1, cam.y, cam.z - f.z * 1.1] };
      }
      case 'nowhere':
        return { nowhere: true };
      case 'beyond': {
        const hw = this.room.halfW, hd = this.room.halfD;
        const words = p.behind ? this.text.whereIs(p.behind) : undefined;
        if (words) {
          const { x, y, z } = words.centre.addScaledVector(this.room.normal(words.surface), -2);
          return { from: [x, y, z], muffled: true };
        }
        const r = (hashString(String(this.time)) % 100) / 100 - 0.5;
        const pts = {
          north: [r * 4, 1.5, -hd - 2],
          south: [r * 4, 1.5, hd + 2],
          east: [hw + 2, 1.5, r * 4],
          west: [-hw - 2, 1.5, r * 4],
          floor: [0, -2, 0],
          ceiling: [0, ROOM.height + 2, 0],
        }[p.surface] as [number, number, number];
        return { from: pts, muffled: true };
      }
      case 'surface': {
        const w = this.text.centreOf(p.phraseId);
        return w ? { from: [w.x, w.y, w.z] } : { from: [c.x, 0.5, c.z] };
      }
      case 'approach': {
        const sx = cam.x > 0 ? -1 : 1, sz = cam.z > 0 ? -1 : 1;
        return { from: [sx * this.room.halfW * 0.9, 1.5, sz * this.room.halfD * 0.9], to: [c.x, 0.6, c.z] };
      }
    }
  }

  private async playVoice(cue: Extract<Cue, { type: 'voice' }>) {
    let dur = 3;
    const lead = cue.lead;
    if (lead && this.audio) {
      // Falls fast enough to be felt before the first word (and never lifts a deeper silence).
      this.audio.silence(0.4 * this.gentle(0.8), lead + 3.5, 0.4);
      await new Promise((r) => setTimeout(r, lead * 1000));
      if (this.mode === 'departed') return;
    }
    let played: Played = { duration: 0 };
    if (this.voices && this.audio) {
      const assetKey = cue.assetId ?? (cue.phraseId ? `phrase:${cue.phraseId}` : undefined);
      played = await this.voices.playLine(cue.kind, cue.text, this.place(cue.position), cue.gain, assetKey, {
        melody: cue.melody, synth: cue.synth, performances: cue.performances, tag: cue.tag,
      });
      dur = played.duration;
    }
    // What is said can become writing: written where the line belongs as it is heard, or an
    // unfinished line finished as its missing words are spoken.
    if (cue.phraseId && cue.write) this.writeWithVoice(cue.phraseId, played);
    if (cue.phraseId && cue.finish) this.finishWithVoice(cue.phraseId, played);
    if (dur > 0) this.captions.show(cue.caption, dur, cue.text === null ? SOUND : undefined);
  }

  // ─────────────────────────────── input ───────────────────────────────

  private interact() {
    if (this.mode !== 'room' || this.inside.locked) return;
    const d = this.rig.distanceToChair();
    if (this.rig.kneeling) {
      this.rig.setKneel(false);
      return;
    }
    // (Writing on a wall being looked at is touched, even close to the chair: a click on a line
    // offered there knelt instead. QA, 2026-11-06.)
    const wallLine = !!this.gazeId && !this.gazeChair && ['north', 'east', 'south', 'west'].includes(this.text.items.get(this.gazeId)?.placement.surface ?? '');
    if (this.gazeChair || (d < 1.2 && !wallLine)) {
      if (d < 1.5) this.rig.setKneel(true);
      else this.rig.attend(this.chairSeat(), 0.95);
      return;
    }
    this.attendGaze();
  }

  /** Where the chair is looked at and gone to: its seat. */
  private chairSeat() {
    return this.chair.group.position.clone().setY(0.35);
  }

  /** Looking: the room's, or (inside a living memory) the memory's. */
  private lookBy(dx: number, dy: number) {
    if (!this.inside.look(dx, dy)) this.rig.look(dx, dy);
  }

  private attendGaze() {
    if (this.gazeChair) {
      this.rig.attend(this.chairSeat(), 0.95);
      return;
    }
    if (!this.gazeId) return;
    const c = this.text.centreOf(this.gazeId);
    const it = this.text.items.get(this.gazeId);
    const pid = this.touchWriting(this.gazeId);
    if (!c || !it) return;
    const s = it.placement.surface;
    // (Touched again while the room lets them go: a touch never walks them on. The words drift
    // as the room's scale breathes, so the walk to them is never quite over, and walking on
    // toward the wall is what leaves. QA, PR #56.)
    if (s === 'ceiling' || (pid === Director.EXIT && this.director.lettingGo)) this.rig.faceToward(c);
    else this.rig.attend(c, s === 'floor' ? 0.8 : 1.25);
  }

  /** Writing touched (a click or a finger): the room is told, and the ink takes the touch. */
  private touchWriting(key: string) {
    const pid = this.text.phraseOf(key);
    this.lastTappedKey = key;
    if (pid) this.director.tapped({ phraseId: pid });
    this.text.press(key);
    return pid;
  }

  private cyclePhrase(dir: 1 | -1) {
    const cam = this.rig.camera.position;
    // (What is written there, wherever it came from: a phrase, a recalled line, the visitor's own words.)
    const vis: { centre: THREE.Vector3; words?: string | undefined; where: string }[] = [...this.text.items.values()]
      .filter((i) => i.vis > 0.5 && i.purpose !== 'drawing' && i.uniforms.uOpacity.value > 0.2 && i.placement.surface !== 'ceiling')
      .map((i) => ({
        centre: i.centre,
        words: (i.source ? PHRASE_BY_ID.get(i.source)?.text : undefined) ?? (i.text || undefined),
        where: i.placement.surface === 'floor' ? 'On the floor' : 'On the wall',
      }));
    const air = this.text.airCentre;
    const airKey = this.text.airState?.key.replace(/^air:/, '');
    if (air) vis.push({ centre: air, words: (airKey && PHRASE_BY_ID.get(airKey)?.text) || 'words written in the air', where: 'In the air' });
    if (!vis.length) return;
    vis.sort((a, b) => {
      const aa = Math.atan2(-(a.centre.x - cam.x), -(a.centre.z - cam.z));
      const bb = Math.atan2(-(b.centre.x - cam.x), -(b.centre.z - cam.z));
      return aa - bb;
    });
    this.tabIndex = (this.tabIndex + dir + vis.length) % vis.length;
    this.rig.faceToward(vis[this.tabIndex].centre);
    // Without sight, the writing turned to is read out (the way out among it: QA, 2026-11-06).
    const { words, where } = vis[this.tabIndex];
    if (words) this.say(`${where}: ${words}`);
  }

  /** A key pressed: true if it was the room's (its default is then prevented). */
  private onKey(e: KeyboardEvent): boolean {
    const code = e.code, o = this.opening;
    if (this.mode === 'threshold' || this.mode === 'departed') return false;
    // Held keys repeat: walking keys are tracked as held, everything else acts once.
    if (e.repeat && !code.startsWith('Arrow') && !WALK_KEYS.includes(code)) return false;
    // During the opening, Esc is the way out of it (settings come afterwards; Esc inside settings
    // or the writing field closes them as usual).
    if (o && code === 'Escape' && this.mode === 'room') {
      this.skipOpening();
      return true;
    }
    if (o?.score.name === 'first' && (code === 'Enter' || code === 'Space') && stageAt(o.score, wallClock() - o.start) === 'title') {
      this.advanceTitle();
      return true;
    }
    // Before the visitor can walk, the room's keys wait: they would act in the dark, or queue for later.
    if (o && !this.rig.walk && ['KeyT', 'KeyF', 'KeyC', 'Space', 'Tab', 'Enter'].includes(code)) return true;
    if (code === 'Escape') {
      if (this.mode === 'contribute') this.closeContribute();
      else if (this.mode === 'settings') this.closeSettings();
      else this.openSettings();
      return true;
    }
    const field = document.activeElement?.tagName;
    if (field === 'INPUT' || field === 'SELECT' || this.mode !== 'room') return false;
    if (code === 'KeyM') this.setPref('muted', !this.prefs.muted);
    // Inside a living memory: a new turn or step is the visitor's way out (Inside.ts); the room's
    // other keys wait.
    if (this.inside.locked) {
      if (!e.repeat) this.inside.freshKeys.add(code);
      this.rig.keys.add(code);
      return code.startsWith('Arrow') || code === 'Tab' || code === 'Space';
    }
    switch (code) {
      case 'Tab':
        this.cyclePhrase(e.shiftKey ? -1 : 1);
        return true;
      case 'KeyT':
        this.openContribute();
        return true;
      case 'KeyF':
        this.attendGaze();
        break;
      case 'KeyC':
        this.rig.faceToward(this.chairSeat());
        break;
      case 'KeyK':
        this.rig.setKneel(!this.rig.kneeling);
        break;
      case 'Space':
      case 'Enter':
        this.interact();
        this.rig.keys.add(code);
        return true;
      default:
        break;
    }
    this.rig.keys.add(code);
    return code.startsWith('Arrow');
  }

  private bindInput() {
    const canvas = this.renderer.domElement;
    addEventListener('keydown', (e) => {
      if (this.onKey(e)) e.preventDefault();
    });
    addEventListener('keyup', (e) => {
      this.rig.keys.delete(e.code);
      this.inside.freshKeys.delete(e.code);
    });
    addEventListener('blur', () => {
      this.rig.keys.clear();
      this.inside.freshKeys.clear();
    });

    // Mouse: pointer lock where possible, drag-to-look otherwise. Touch: left half walks (vertical)
    // and turns (horizontal); right half looks; a tap goes to things. A drag begun before a living
    // memory took the view (`inside`) isn't a turn away from it.
    let drag: { x: number; y: number; sx: number; sy: number; t: number; inside: boolean } | null = null;
    const touches = new Map<number, { side: 'L' | 'R'; x: number; y: number; sx: number; sy: number; t: number; inside: boolean }>();
    let lockWanted = false;
    let lockFresh = false;
    canvas.addEventListener('pointerdown', (e) => {
      const wasRoom = this.mode === 'room';
      // Touching the room while writing means: keep it to yourself after all.
      if (this.mode === 'contribute' && !$of('contribute-input', HTMLInputElement).value.trim()) this.closeContribute();
      const start = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, inside: this.inside.locked };
      if (e.pointerType === 'mouse') {
        if (wasRoom && document.pointerLockElement === canvas) this.interact();
        else if (wasRoom) {
          drag = { ...start, t: performance.now() };
          canvas.setPointerCapture(e.pointerId);
        }
      } else if (this.mode === 'room') {
        canvas.setPointerCapture(e.pointerId);
        touches.set(e.pointerId, { ...start, side: e.clientX < innerWidth / 2 ? 'L' : 'R', t: e.timeStamp });
        // A thumb put down to walk while inside a living memory is a way out (one already down isn't).
        if (e.clientX < innerWidth / 2 && this.inside.locked) this.inside.freshThumb = true;
      }
      // A tap during the title (not the tap that went in: a moment's grace against a double tap).
      const o = this.opening;
      if (o && wallClock() - o.start > 1.2 && stageAt(o.score, wallClock() - o.start) === 'title') this.advanceTitle();
    });
    canvas.addEventListener('pointermove', (e) => {
      if (this.mode !== 'room') return;
      if (document.pointerLockElement === canvas) {
        // (The first move once the mouse is taken can carry the pointer's jump to the lock as
        // movement: Chromium reported the cursor's whole offset from the corner, a turn of 80°
        // nobody made, and a memory begun by that click was looked away from and lost. However
        // small the jump, the first move is dropped: it is a few pixels of a real move at most.)
        if (!lockFresh) this.lookBy(e.movementX, e.movementY);
        lockFresh = false;
      } else if (drag && e.pointerType === 'mouse') {
        if (!this.inside.locked || drag.inside) this.lookBy((e.clientX - drag.x) * 1.2, (e.clientY - drag.y) * 1.2);
        drag.x = e.clientX;
        drag.y = e.clientY;
      }
      const t = touches.get(e.pointerId);
      if (!t) return;
      if (Math.hypot(e.clientX - t.sx, e.clientY - t.sy) > 14) this.dragged = true;
      if (t.side === 'R') {
        // A half-screen swipe turns about 65° on a narrow phone, as on a wide screen.
        if (!this.inside.locked || t.inside) this.lookBy((e.clientX - t.x) * 1.6 * clamp(640 / innerWidth, 1, 1.8), (e.clientY - t.y) * 1.6);
      } else {
        // Walking: a thumb pushing up drifts sideways a little; that shouldn't turn the body.
        // And a thumb meant to turn drifts up or down a little: that shouldn't walk.
        const dx = e.clientX - t.sx, dy = -(e.clientY - t.sy);
        this.rig.touchMove.set(clamp((Math.sign(dx) * Math.max(0, Math.abs(dx) - 20)) / 80, -1, 1), clamp((Math.sign(dy) * Math.max(0, Math.abs(dy) - 10)) / 90, -1, 1));
      }
      t.x = e.clientX;
      t.y = e.clientY;
    });
    const up = (e: PointerEvent) => {
      if (e.type === 'pointerup' && e.pointerType === 'mouse' && drag) {
        const click = Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 5 && performance.now() - drag.t < 350;
        drag = null;
        if (click && this.mode === 'room') this.click(canvas, e, () => (lockWanted = true));
      }
      const t = touches.get(e.pointerId);
      if (!t) return;
      touches.delete(e.pointerId);
      if (t.side === 'L') {
        this.rig.touchMove.set(0, 0);
        this.inside.freshThumb = false;
      }
      if (e.type === 'pointerup' && this.mode === 'room' && Math.hypot(e.clientX - t.sx, e.clientY - t.sy) < 14 && e.timeStamp - t.t < 450) this.tapAt(e.clientX, e.clientY);
    };
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    document.addEventListener('pointerlockchange', () => {
      lockFresh = document.pointerLockElement === canvas;
      if (document.pointerLockElement !== canvas && lockWanted && this.mode === 'room') {
        lockWanted = false;
        this.openSettings();
      }
    });

    // The corner buttons stay out of sight until the pointer goes looking for them.
    const corners = [$('menu-btn'), $('write-btn')];
    let cornerTimer = 0;
    const away = () => { for (const b of corners) b.classList.add('away'); };
    away();
    addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse' || document.pointerLockElement) return;
      if (e.clientY > innerHeight - 120 && (e.clientX < 140 || e.clientX > innerWidth - 140)) {
        for (const b of corners) b.classList.remove('away');
        clearTimeout(cornerTimer);
        cornerTimer = window.setTimeout(away, 2500);
      }
    });

    canvas.addEventListener('touchend', () => {
      if (this.audio && this.mode === 'room' && this.audio.ctx.state !== 'running') void this.audio.resume();
    }, { passive: true });

    $('skip').addEventListener('click', () => this.skipOpening());
    // A tab closed without leaving: how the visit left the chair is kept all the same.
    addEventListener('pagehide', () => {
      if (this.visiting) this.keepTrace();
    });
    document.addEventListener('visibilitychange', () => {
      // (A phone may discard a hidden tab without pagehide: this is the last sure moment.)
      if (document.hidden && this.visiting) this.keepTrace();
      // Away during the opening: on return, the room is simply there.
      if (document.hidden && this.opening) this.skipOpening();
      // (The hand goes on by the clock and the sound stops with the page: it isn't to be taken up again later.)
      if (document.hidden) this.voices?.stop('pencil', 0);
      // (A vignette back in time says the sentence the pause cut again from its start.)
      const vg = this.vignette, l = this.living;
      if (vg) this.hiddenFor(vg, this.vignetteClock, () => vg.player.pause(), () => this.dropVignette(vg));
      if (l) this.hiddenFor(l, this.memoryClock, () => l.memory.controller.pause(), () => this.endLivingMemory('hidden'));
      if (document.hidden) {
        void this.audio?.suspend();
        this.wakeLock = null; // released by the browser when hidden
      } else if (this.mode !== 'threshold' && this.mode !== 'departed') {
        void this.audio?.resume();
        void this.keepAwake();
      }
    });
    addEventListener('popstate', () => {
      if (this.mode === 'threshold') return;
      if (this.mode === 'contribute') this.closeContribute();
      if (this.mode === 'room') this.openSettings();
      history.pushState({ room: 1 }, '');
    });
  }

  /**
   * A mouse click: try to take the mouse; if refused, a click still interacts. A click on what is in
   * the middle of the view (the words being looked at, the chair) is also that touch: the first
   * click on writing used to do nothing but take the mouse (docs/reviews/2026-11-core-loop.md).
   */
  private click(canvas: HTMLCanvasElement, e: PointerEvent, wantLock: () => void) {
    if (this.touch || !canvas.requestPointerLock) return this.interact();
    const r = canvas.getBoundingClientRect();
    const centre = Math.abs(e.clientX - (r.left + r.width / 2)) < r.width * 0.12 && Math.abs(e.clientY - (r.top + r.height / 2)) < r.height * 0.14;
    if (centre) this.interact();
    wantLock();
    // (Refused, the click still acts — once: not again if it already has.)
    try {
      // (Older browsers return nothing.)
      const lock: Promise<void> | undefined = canvas.requestPointerLock();
      lock?.catch?.(() => !centre && this.interact());
    } catch {
      if (!centre) this.interact();
    }
  }

  /**
   * A tap is aimed with a finger, not a cursor: writing counts if the tap lands within a
   * little of its on-screen extent, the chair if it lands near it. Touching writing is
   * attention (the room is told), and turns and walks the visitor closer to read it.
   */
  private tapAt(x: number, y: number) {
    // Inside a living memory a touch does nothing (leaving is turning away, or a step).
    if (this.inside.locked) return;
    const cam = this.rig.camera;
    const ndc = new THREE.Vector2((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1);
    this.raycaster.setFromCamera(ndc, cam);
    const toScreen = (v: THREE.Vector3) => {
      const p = v.clone().project(cam);
      return { x: ((p.x + 1) / 2) * innerWidth, y: ((1 - p.y) / 2) * innerHeight, front: p.z < 1 };
    };
    // During a living memory, a touch on the painting or its line means "I'm staying"; a touch
    // anywhere else lets it go, then does what it would have done.
    const l = this.living;
    if (l && !l.held && (l.memory.state === 'emerging' || l.memory.state === 'active')) {
      const onWindow = this.raycaster.intersectObject(this.memoryWindow.mesh, false).length > 0;
      // (While someone in it is speaking, a stray touch is staying too: a phone visitor steadying
      // themselves never cuts a sentence: interaction review, 2026-10-27.)
      // (From its first line to its last, the pause between them included: QA, 2026-10-27.)
      const pv = l.memory.prepared.voices, pos = l.memory.controller.frame?.position ?? 0;
      const speaking = !!pv && ((l.memory.prepared.audio?.voicesUntil ?? 0) > (this.audio?.ctx.currentTime ?? Infinity) ||
        (pos >= voicesStart(l.id, l.memory.prepared.variant, pv.version) && pos < voicesEnd(l.id, l.memory.prepared.variant, pv.version)));
      if (onWindow || speaking) {
        l.awayFor = 0;
        return;
      }
      // Once the room is its place there is nothing in it to go to: they turn to what they touched.
      const f = l.memory.controller.frame;
      if (f && this.turnedBy(l, f) > 0.5) {
        const at = this.raycaster.intersectObjects(Object.values(this.room.frames).map((w) => w.mesh), false)[0];
        if (at) this.rig.faceToward(at.point.clone());
        return;
      }
      this.endLivingMemory('interrupt');
    }
    const chairAt = toScreen(this.chair.group.position.clone().setY(0.4));
    const chairHit = this.raycaster.intersectObject(this.chair.hit, false).length > 0 || (chairAt.front && Math.hypot(chairAt.x - x, chairAt.y - y) < 56);
    if (chairHit) {
      this.touched = true;
      this.director.tapped({ chair: true });
      if (this.rig.distanceToChair() < 1.5) this.rig.setKneel(!this.rig.kneeling);
      else this.rig.attend(this.chairSeat(), 0.95);
      return;
    }
    const pad = 24;
    let best: { it: TextItem; d: number } | null = null;
    const box = new THREE.Box3();
    const corner = new THREE.Vector3();
    const inView = new THREE.Vector3();
    for (const it of this.text.items.values()) {
      // Only writing that can actually be seen: present, legible from here, in front of the eye.
      if (it.vis < 0.4 || !it.mesh.visible || it.uniforms.uOpacity.value < 0.15) continue;
      // Drawings are found by looking, not things to touch: a tap goes to the writing.
      if (it.purpose === 'drawing') continue;
      const c = toScreen(it.centre);
      if (!c.front || c.x < -pad || c.x > innerWidth + pad || c.y < -pad || c.y > innerHeight + pad) continue;
      box.setFromObject(it.mesh);
      if (box.isEmpty()) continue;
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, behind = false;
      for (let i = 0; i < 8; i++) {
        corner.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z);
        // A corner behind the eye projects to nonsense: such an item is too close to judge by its box.
        if (inView.copy(corner).applyMatrix4(cam.matrixWorldInverse).z > -cam.near) behind = true;
        const p = toScreen(corner);
        x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y);
      }
      if (behind) {
        x0 = c.x - 60; x1 = c.x + 60; y0 = c.y - 30; y1 = c.y + 30;
      }
      if (x < x0 - pad || x > x1 + pad || y < y0 - pad || y > y1 + pad) continue;
      // Facing away (seen from behind the wall) never counts.
      if (it.normal.dot(it.centre.clone().sub(cam.position)) > 0) continue;
      const d = Math.hypot(c.x - x, c.y - y);
      if (!best || d < best.d) best = { it, d };
    }
    if (!best) {
      // Nothing there to read: go toward where the finger pointed (floor), or up to that wall.
      const frames = Object.entries(this.room.frames).filter(([s]) => s !== 'ceiling').map(([s, f]) => ({ s, mesh: f.mesh }));
      const hit = this.raycaster.intersectObjects(frames.map((f) => f.mesh), false)[0];
      if (hit) {
        const s = present(frames.find((f) => f.mesh === hit.object), 'frame hit').s;
        this.rig.attend(hit.point.clone(), s === 'floor' ? 0.3 : 1.25);
      }
      return;
    }
    const it = best.it;
    this.touched = true;
    const pid = this.touchWriting(it.key);
    const c = it.centre;
    // A line that opens into a memory: stop where its painting is seen whole (on a portrait
    // phone 1.25 m shows only about a metre of wall).
    const opens = !!pid && SCENE_BY_PHRASE.has(pid);
    const hfov = 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2) * cam.aspect);
    const stop = opens ? Math.max(1.25, (1.15 * clamp(it.placement.w * 0.95, 0.8, 1.3)) / (2 * Math.tan(hfov / 2))) : 1.25;
    // (For a memory's line, aim a little below the words, at the painting that forms under them.)
    const aim = opens ? c.clone().setY(c.y - 0.2) : c;
    // (Touched again while the room lets them go: never a walk on, which would be leaving; see attendGaze.)
    if (it.placement.surface === 'ceiling' || (pid === Director.EXIT && this.director.lettingGo)) this.rig.faceToward(c);
    else this.rig.attend(aim, it.placement.surface === 'floor' ? 0.8 : stop);
  }

  // ─────────────────────────────── UI ───────────────────────────────

  /** Each hint once, `since` seconds after the room was handed over, and only if not found out. */
  private hints(since: number) {
    const show = (which: 'controls' | 'walk' | 'touch', text: string, ms: number) => {
      this.hinted.add(which);
      flashHint($('hint'), text, ms);
    };
    if (!this.hinted.has('controls') && since > 4 && !(this.touch && this.dragged)) show('controls', this.touch ? 'drag left to walk · drag right to look' : 'Esc to pause', 5500);
    // Someone exploring only by eye, still sitting where the opening left them, may not know
    // they can get up: told once, never moved for them.
    if (!this.touch && !this.hinted.has('walk') && since > 25 && this.rig.seated && this.mode === 'room') show('walk', '↑ or W to walk · Esc to pause', 5500);
    // A touch visitor who hasn't touched anything yet: that the words and the chair can be touched.
    if (this.touch && this.mode === 'room' && !this.hinted.has('touch') && since > 12 && !this.touched) {
      this.hinted.add('touch');
      if (firstTouchHint()) show('touch', 'touch the words, or the chair', 4500);
    }
  }

  private bindUI() {
    $('enter').addEventListener('click', () => this.enter());
    $('menu-btn').addEventListener('click', () => {
      if (this.mode === 'contribute') this.closeContribute();
      if (this.mode === 'settings') this.closeSettings();
      else this.openSettings();
    });
    $('write-btn').addEventListener('click', () => (this.mode === 'contribute' ? this.closeContribute() : this.openContribute()));
    // On a phone the keyboard closing is the way out: an empty field just closes.
    $('contribute-input').addEventListener('blur', () =>
      setTimeout(() => {
        if (this.mode === 'contribute' && !$of('contribute-input', HTMLInputElement).value.trim()) this.closeContribute();
      }, 150),
    );
    $('resume').addEventListener('click', () => this.closeSettings());
    $('leave').addEventListener('click', () => this.depart());
    $('return').addEventListener('click', () => this.returnToRoom());
    $('forget').addEventListener('click', () => {
      this.text.removeContributions();
      this.director.forgetContributions();
      this.director.forgetVisits();
      forgetVisits();
      this.visits = 0;
      // Nothing of this visit is kept from here on (its counts, how it left).
      this.forgotten = true;
      const b = $of('forget', HTMLButtonElement);
      b.textContent = 'forgotten';
      b.disabled = true;
      setTimeout(() => {
        b.textContent = 'forget what I wrote, and that I was here';
        b.disabled = false;
      }, 3000);
    });

    const vol = $of('opt-volume', HTMLInputElement);
    vol.addEventListener('input', () => this.setPref('volume', Number(vol.value)));
    for (const [id, k] of CHECKS) {
      const box = $of(id, HTMLInputElement);
      box.addEventListener('change', () => {
        // (Chosen by the visitor: no longer a default that follows the system.)
        if (k === 'captions') this.prefs.captionsChosen = true;
        if (k === 'reducedMotion') this.prefs.reducedMotionChosen = true;
        this.setPref(k, box.checked);
      });
    }
    const intensity = $of('opt-intensity', HTMLSelectElement), quality = $of('opt-quality', HTMLSelectElement);
    intensity.addEventListener('change', () => this.setPref('intensity', intensity.value as Prefs['intensity']));
    quality.addEventListener('change', () => this.setPref('quality', quality.value as Prefs['quality']));

    const form = $of('contribute-form', HTMLFormElement);
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      this.submitContribution();
    });
    // Keep the room's keys from firing while typing.
    $('contribute-input').addEventListener('keydown', (e) => {
      if (e.code === 'Escape') {
        this.closeContribute();
        e.preventDefault();
      }
      e.stopPropagation();
    });
    // Focus trap for the settings dialog.
    $('settings').addEventListener('keydown', (e) => {
      if (e.key !== 'Tab') return;
      const f = [...$('settings').querySelectorAll<HTMLElement>('button, input, select')].filter((x) => !x.hasAttribute('disabled'));
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        last.focus();
        e.preventDefault();
      } else if (!e.shiftKey && document.activeElement === last) {
        first.focus();
        e.preventDefault();
      }
    });
    this.syncSettingsUI();
  }

  private setPref<K extends keyof Prefs>(k: K, v: Prefs[K]) {
    this.prefs[k] = v;
    savePrefs(this.prefs);
    this.applyPrefs();
    this.syncSettingsUI();
  }

  private applyPrefs() {
    const p = this.prefs;
    this.text.reducedMotion = p.reducedMotion;
    if (this.audio) {
      this.audio.setVolume(p.volume);
      this.audio.setMuted(p.muted);
      this.audio.intensity = this.gentle(0.5);
    }
    if (this.voices) this.voices.speechFallback = p.speech;
    this.captions.enabled = p.captions;
    if (this.rig) {
      // Turned on to stop movement: no rise of the view to come either (the panel hides the cut).
      if (p.reducedMotion && !this.rig.reducedMotion) {
        this.rig.stand();
        this.inside?.still();
      }
      this.rig.reducedMotion = p.reducedMotion;
    }
    document.documentElement.classList.toggle('reduce-motion', p.reducedMotion);
    // (Changed while The Drive Home plays: its streetlights stop crossing, its light stays put.)
    this.street.reducedMotion = p.reducedMotion;
    this.street.strength = this.gentle(STREET_GENTLE);
    if (p.reducedMotion) this.lighting?.cancelLean();
    this.living?.memory.setGentle(p.intensity === 'gentle');
    if (p.muted || !p.speech) this.voices?.stopSpeech();
    if (this.post) {
      this.post.reducedMotion = p.reducedMotion;
      this.post.intensityScale = this.gentle(0.4);
    }
    if (this.renderer && this.post) {
      this.onResize();
      this.lighting.setQuality(p.quality);
      this.post.setSamples(SAMPLES[p.quality]);
    }
  }

  private syncSettingsUI() {
    const p = this.prefs;
    $of('opt-volume', HTMLInputElement).value = String(p.volume);
    for (const [id, k] of CHECKS) $of(id, HTMLInputElement).checked = p[k];
    $of('opt-intensity', HTMLSelectElement).value = p.intensity;
    $of('opt-quality', HTMLSelectElement).value = p.quality;
  }

  /** In the room, with or without a panel over it (not at the door, not gone). */
  private get visiting() {
    return this.mode === 'room' || this.mode === 'settings' || this.mode === 'contribute';
  }

  /** A panel opens over the room: the mouse, held keys and any walk toward something are let go. */
  private letGoOfInput() {
    if (document.pointerLockElement) document.exitPointerLock();
    this.rig.keys.clear();
    this.rig.cancelAttend();
  }

  openSettings() {
    if (this.mode !== 'room') return;
    this.mode = 'settings';
    // (Paused as the room let them go: they stayed.)
    this.director.stayed();
    this.letGoOfInput();
    $('settings').hidden = false;
    $('resume').focus();
    if (this.audio) this.audio.ramp(this.audio.pause.gain, 0.3, 0.8);
    this.voices?.stopSpeech();
  }

  closeSettings() {
    if (this.mode !== 'settings') return;
    this.mode = 'room';
    $('settings').hidden = true;
    this.renderer.domElement.focus();
    if (this.audio) this.audio.ramp(this.audio.pause.gain, 1, 1.5);
  }

  openContribute() {
    // Writing is another thing to do: the memory lets go.
    this.endLivingMemory('interrupt');
    if (this.mode !== 'room') return;
    this.mode = 'contribute';
    this.letGoOfInput();
    $('contribute').hidden = false;
    const inp = $of('contribute-input', HTMLInputElement);
    inp.value = '';
    setTimeout(() => inp.focus(), 30);
  }

  closeContribute() {
    if (this.mode !== 'contribute') return;
    this.mode = 'room';
    $('contribute').hidden = true;
    $of('contribute-input', HTMLInputElement).value = '';
    this.renderer.domElement.focus();
  }

  private submitContribution() {
    const inp = $of('contribute-input', HTMLInputElement);
    const text = inp.value.replace(/\s+/g, ' ').trim().slice(0, 140);
    inp.value = '';
    this.closeContribute();
    if (!text) return;
    this.director.contribute(text, interpret(text));
  }

  // ─────────────────────────────── leaving ───────────────────────────────

  depart(how: 'door' | 'menu' = 'menu') {
    if (this.mode !== 'settings' && this.mode !== 'room') return;
    this.endLivingMemory('depart');
    $('settings').hidden = true;
    this.mode = 'departed';
    void this.wakeLock?.release().catch(() => undefined);
    this.wakeLock = null;
    const line = this.director.departureLine(how);
    this.keepTrace();
    this.director.depart();
    this.departedAt = wallClock();
    this.voices?.stopSpeech();
    // The hum goes on a little after the visitor has gone.
    if (this.audio) this.audio.silence(0.97, 9999, 3);
    this.captions.clear();
    $('menu-btn').hidden = true;
    $('write-btn').hidden = true;
    const dep = $('departure');
    clearTimeout(this.departTimer);
    this.departTimer = window.setTimeout(() => {
      dep.hidden = false;
      requestAnimationFrame(() => dep.classList.add('on'));
      // The visit's sentence, when there is one: the room's first line, and under it, a moment later,
      // what the visit's heart left beside it on the wall (docs/reviews/2026-11-emotional-arc.md).
      const [first, answer] = line.split('\n');
      const el = $('departure-line');
      el.textContent = first;
      if (answer) {
        // (A pause for a screen reader between the two: "I wanted you to" runs on into the answer.)
        const pause = document.createElement('span');
        pause.className = 'sr-only';
        pause.textContent = ' … ';
        const span = document.createElement('span');
        span.className = 'departure-answer';
        span.textContent = answer;
        el.append(pause, span);
      }
      setTimeout(() => $('departure-line').classList.add('on'), 1500);
      // (Not before the answer, when there is one, has fully come.)
      setTimeout(() => {
        $('return').hidden = false;
        $('return').focus();
        void this.audio?.suspend();
      }, answer && !this.prefs.reducedMotion ? 9000 : 6000);
    }, this.prefs.reducedMotion ? 1500 : 4600);
  }

  /**
   * The opening in reverse, before the departure overlay: the room's light and the sky go
   * first, leaving the chair lit alone, held; then the view goes to black with the chair's light
   * still on ("The light stays on."): it is the visitor who leaves. Quicker under reduced
   * motion, where the overlay comes sooner.
   */
  private playLeaving() {
    const k = this.prefs.reducedMotion ? 0.35 : 1;
    // Wall clock, like the opening, so the overlay (on a timer) never arrives before the dark.
    const t = (wallClock() - this.departedAt) / k;
    const ease = (a: number, b: number) => {
      const x = Math.min(1, Math.max(0, (t - a) / (b - a)));
      return x * x * (3 - 2 * x);
    };
    const room = 1 - ease(0, 1.8);
    const sc = this.lighting.score;
    sc.area = sc.hemi = room;
    sc.cone = ROOM_LEVELS.cone - 0.3 * ease(0, 1.8);
    this.room.setLit(0.12 + 0.88 * room);
    this.post.depart = t > 3.6 ? 1 : 0;
  }

  returnToRoom() {
    if (this.mode !== 'departed') return;
    void this.audio?.resume();
    this.audio?.lift();
    // The screen was let go when they left; keep it awake again.
    void this.keepAwake();
    this.mode = 'room';
    this.director.returnAfterDeparture();
    // Back in from the dark, slowly: the overlay fades while the room lightens beneath it.
    this.lighting.cancelDim();
    this.post.depart = 0;
    this.applyLevels(ROOM_LEVELS);
    this.rig.pos.set(0.15, 0, 2.55);
    this.rig.yaw = 0.06;
    this.rig.pitch = -0.06;
    this.rig.stand();
    this.rig.setKneel(false);
    this.rig.cancelAttend();
    const dep = $('departure');
    dep.classList.remove('on');
    $('departure-line').classList.remove('on');
    $('return').hidden = true;
    const hide = () => {
      if (!dep.classList.contains('on')) dep.hidden = true;
    };
    dep.addEventListener('transitionend', hide, { once: true });
    setTimeout(hide, 3600);
    $('menu-btn').hidden = false;
    $('write-btn').hidden = false;
    this.renderer.domElement.focus();
  }

  /**
   * QA/inspection hook (not exposed in the UI): advance the room's time by `seconds`
   * with the visitor held where they are, applying every cue as if lived through.
   */
  advance(seconds: number, step = 0.1) {
    const cam = this.rig.camera;
    for (let t = 0; t < seconds; t += step) {
      this.time += step;
      for (const c of this.tickDirector(step, this.text.phraseOf(this.text.attention(cam)), false, undefined)) this.apply(c.cue);
      this.text.update(step, this.time, cam, this.director.env, this.text.attention(cam), this.director.visitor.gazeFor);
    }
  }
}
