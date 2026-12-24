import * as THREE from 'three';
import { MemoryPlaybackController } from './MemoryPlaybackController';
import { MemoryAudio, type MemoryAudioHost } from './MemoryAudio';
import { weightsFor } from './compose';
import { MEMORIES, type MemoryDef } from './defs';
import { memorySchema } from './sheets';
import { timeline } from './timeline';
import type { Lifecycle, MemoryFrame, ReleaseReason, TimelineSource } from './types';
import type { WindowLayer, LayerKind } from '../world/MemoryWindow';
import type { Edge } from '../world/living/Immersion';
import { ALMOST } from './living/almost';
import { THINGS } from './living/things';
import { SHADOWS } from './living/shadows';
import { DRIVE } from './living/drive';
import { WOODLAND_FILM_SPEC, type FilmSpec } from './living/woodlandFilm';
import { FilmScene, filmType, loadFilm, releaseFilm, targetSize } from './living/FilmScene';
import { fetchBlob } from './fetched';
import { TURNS } from '../world/living/turn';
import { turnImages } from '../world/living/turn/head';
import { withVoices } from '../content/memory-voices';

/**
 * The memories' runtime: a lazy chunk (the controller and the memory's audio),
 * loaded at idle after the opening, or when a memory is prepared. The App owns the one clock and
 * the renderer; this prepares a memory (its art and its sounds, before anything is due) and
 * plays it, a step at a time.
 */
export { MEMORIES };

export interface Pane {
  x: number;
  y: number;
  w: number;
  h: number;
  transom: number;
  mullion: number;
}

interface ArtManifest {
  size: [number, number];
  band?: number | null;
  pane?: Pane | null;
  register?: { x: number; y: number; h: number } | null;
  variants: Record<string, { name: string; kind: LayerKind; file: string; source: string }[]>;
  /** A living memory: the part of the painting the wall shows first (painting uv), and its plate's pixels. */
  crop?: [number, number, number, number];
  plate?: [number, number];
  living?: Record<string, FilmManifest | null>;
}

/**
 * A film as a living memory (FilmScene): `<film><@low>.webm` (VP9) and `.mp4` (H.264), silent (its
 * sound is a cue), the frames it holds, and the order its wall's fibres and colour come in.
 */
interface FilmManifest {
  kind: 'film';
  film: string;
  fps: number;
  frames: number;
  order?: string | null;
  immerse: boolean;
  /**
   * Its edge when carried out of the wall: torn (felt, "Almost": the default), soft (a sheet
   * rubbed) or shade (Memory VII: no raggedness at all, a wide fall, as a shadow's edge).
   */
  edge?: Edge;
  /** Its soft edge on the wall (m), if wider than the usual brush (Memory VII's shade: 0.5). */
  feather?: number | undefined;
}

/** Where each film sits when it covers the screen (src/memory/living/), by memory. */
const FILM_SPECS: Record<string, FilmSpec> = { almost: ALMOST, things: THINGS, shadows: SHADOWS, drive: DRIVE, woodland: WOODLAND_FILM_SPEC };

/** How long the film's bytes may take to come, or the room's images (ms; most are fetched ahead, when its line is armed). */
const FETCH_MS = 8000;
const inTime = <T>(what: Promise<T>): Promise<T> =>
  Promise.race([what, new Promise<never>((_, no) => setTimeout(() => no(new Error('not fetched in time')), FETCH_MS))]);

export interface RuntimeHost {
  renderer: THREE.WebGLRenderer;
  audio: MemoryAudioHost | null;
  /** 'low' loads the phone set (@low). */
  quality: 'low' | 'medium' | 'high';
  base?: string;
  /** A living memory's scene: the screen's shape (its render target is that shape), and the room's noise. */
  screen?: { width: number; height: number };
  noise?: THREE.Texture;
  reduced?: boolean;
  /**
   * The version of its overheard voices to lay in (src/content/memory-voices.ts), already chosen by
   * the Director and allowed by the recordings (null: wordless, as it always was), and a key's
   * recordings (to find a line's reading by name).
   */
  voices?: { version: string | null; filesOf?: (key: string) => readonly string[] };
}

/** A living memory's scene, prepared (src/memory/living/): a painting that lives, or a film. */
export interface PreparedLiving {
  scene: FilmScene;
  /** Where its picture sits when it covers the screen (and, for a film, how its close shots are framed). */
  spec: FilmSpec;
  /** It may be entered (or only seen on the wall). */
  immerse: boolean;
  /** Its edge, carried out of the wall. */
  edge: Edge;
  /** What the wall shows first (painting uv: x0, y0, w, h). */
  crop: [number, number, number, number];
  /** The painting's aspect (w / h). */
  aspect: number;
  /** When each pencil line is drawn on the wall and the colour comes, or null (the light finds it). */
  order: THREE.Texture | null;
  /** When the colour reaches a point of the painting (uv, y up; the order map's g), or null. */
  colourAt: ((u: number, v: number) => number) | null;
  /** Its soft edge on the wall (m), if wider than the usual brush. */
  feather?: number | undefined;
}

export interface Prepared {
  def: MemoryDef;
  variant: string;
  size: [number, number];
  /** The band at the painting's top kept for the words. */
  band: number;
  /** The painted sun's pane, if the memory's light can stay in the room. */
  pane: Pane | null;
  /** Where the painting's drawn shape is (to register it on a drawing on the wall). */
  register: { x: number; y: number; h: number } | null;
  layers: WindowLayer[];
  /** Its authored timeline, its voices' markers among its own. */
  timeline: TimelineSource;
  audio: MemoryAudio | null;
  /** The voices laid in (memory-voices.ts), or null. */
  voices: { version: string; filesOf?: ((key: string) => readonly string[]) | undefined } | null;
  /** Drawn by a living scene (its render target is the first layer), or null. */
  living: PreparedLiving | null;
  /** The images of the place the room turns into (src/world/living/turn/), by name, or null. */
  turn: Record<string, THREE.Texture> | null;
  dispose(): void;
}

/**
 * `living`: drawn about 1:1 into a living scene's target (no mipmaps); `data`: numbers, not
 * colour (decoded straight, never premultiplied: a map's alpha is a channel of its own).
 */
async function loadLayer(url: string, o: { living?: boolean; data?: boolean; tile?: boolean } = {}): Promise<{ texture: THREE.Texture; bitmap: ImageBitmap }> {
  const blob = await fetchBlob(url);
  // ImageBitmaps ignore the texture's flipY and premultiply flags: ask for both when decoding.
  // Premultiplied, so transparent edges never filter to a dark fringe.
  const bitmap = await createImageBitmap(blob, { imageOrientation: 'flipY', premultiplyAlpha: o.data ? 'none' : 'premultiply', colorSpaceConversion: 'none' });
  const texture = new THREE.Texture(bitmap);
  texture.flipY = false;
  texture.colorSpace = THREE.NoColorSpace; // composited in sRGB in the shader, as painted
  if (o.living) {
    texture.generateMipmaps = false;
    texture.minFilter = THREE.LinearFilter;
    // The tiling noise samples at its edges; the painting's own maps clamp.
    texture.wrapS = texture.wrapT = THREE.ClampToEdgeWrapping;
  } else {
    texture.anisotropy = 4; // walls are seen obliquely
    texture.generateMipmaps = true;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
  }
  if (o.tile) texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.needsUpdate = true;
  return { texture, bitmap };
}

/**
 * When the colour reaches each part of the painting (its order map's g, 0..1), read once and
 * coarsely: for the room's writing under it (src/App.ts). Painting uv, y up.
 */
function colourTimes(bitmap: ImageBitmap): ((u: number, v: number) => number) | null {
  const w = 96, h = 54;
  try {
    // (An offscreen canvas where there is one with a 2D context, else a page canvas.)
    const off = typeof OffscreenCanvas !== 'undefined' ? (new OffscreenCanvas(w, h).getContext('2d')) : null;
    const x = off ?? Object.assign(document.createElement('canvas'), { width: w, height: h }).getContext('2d');
    if (!x) {
      console.warn('living memory: no 2D canvas to read its order map; the writing under it stays');
      return null;
    }
    x.drawImage(bitmap, 0, 0, w, h);
    const d = x.getImageData(0, 0, w, h).data;
    const g = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) g[i] = d[i * 4 + 1] / 255;
    // (Decoded upside down, as the textures are: its first row is the painting's foot.)
    const at = (k: number, n: number) => Math.min(n - 1, Math.max(0, Math.floor(k * n)));
    return (u, v) => g[at(v, h) * w + at(u, w)];
  } catch (e) {
    console.warn('living memory: its order map could not be read; the writing under it stays', e);
    return null;
  }
}

async function manifestOf(base: string, art: string): Promise<ArtManifest> {
  return JSON.parse(await (await fetchBlob(`${base}${art}/manifest.json`)).text()) as ArtManifest;
}

/**
 * Fetch a memory's art and its recordings (`music/…`) ahead, when its line is armed, so beginning
 * it waits on nothing but decoding (the woodland's recordings alone took 13 s on a slow phone
 * connection when they were fetched only as it began: QA, 2026-10-19). Its spoken and recorded
 * sounds (`mem:…`) are the voices' own loader's.
 */
export async function prefetch(id: string, variant: string, host: Pick<RuntimeHost, 'quality' | 'base' | 'screen'>): Promise<void> {
  const def = MEMORIES[id];
  if (!def) return;
  const v = def.variants.includes(variant) ? variant : def.variants[0];
  const base = host.base ?? './memories/';
  const suffix = host.quality === 'low' ? '@low' : '';
  try {
    const manifest = await manifestOf(base, def.art);
    const lm = manifest.living?.[v];
    const wall = manifest.variants[v].filter((l) => !(lm && l.name === 'scene')).map((l) => ({ file: l.file, suffix }));
    const sounds = Object.values(def.cues(v).cues).map((c) => c.asset).filter((a) => a.startsWith('music/'));
    // (Where no video can be asked what it plays, the film waits to be fetched as it begins; its
    // wall and its sounds are fetched all the same.)
    const type = lm && typeof document !== 'undefined' ? filmType() : null;
    const room = Object.values(turnImages(TURNS[id], variant !== def.variants[0])).map((file) => ({ file, suffix }));
    const files = [...wall, ...room, ...(lm?.order ? [{ file: lm.order, suffix: '' }] : [])];
    await Promise.all([
      ...files.map((f) => fetchBlob(`${base}${def.art}/${f.file}${f.suffix}.webp`)),
      ...(lm && type ? [fetchBlob(`${base}${def.art}/${lm.film}${suffix}.${type}`)] : []),
      ...sounds.map((a) => fetchBlob(`./${a}`)),
    ]);
  } catch {
    /* it will be fetched again when it is needed */
  }
}

/** Fetch and decode a memory's art and sounds (in parallel), uploading one texture a frame. */
export async function prepare(id: string, variant: string, host: RuntimeHost): Promise<Prepared> {
  const def = MEMORIES[id];
  if (!def) throw new Error(`No memory "${id}"`);
  const v = def.variants.includes(variant) ? variant : def.variants[0];
  const base = host.base ?? './memories/';
  const manifest = await manifestOf(base, def.art);
  const suffix = host.quality === 'low' ? '@low' : '';
  let audio: MemoryAudio | null = null;
  const voices = host.voices?.version ? { version: host.voices.version, filesOf: host.voices.filesOf } : null;
  const sheet = timeline(def.seed(v), memorySchema(def.layers, def.living), { sections: def.sections, markers: def.markers });
  // Its voices, if any, are its own cues on its own markers: one clock, one dispatch.
  const sound = withVoices(def.cues(v), sheet.markers, def.id, v, voices?.version, voices?.filesOf);
  const tl: TimelineSource = { ...sheet, markers: sound.markers };
  if (host.audio) audio = new MemoryAudio(host.audio, sound.sheet, sound.markers, id.length * 7 + v.length);
  // A living variant draws its painting itself: the wall's flattened poster is only its fallback.
  const lm = def.living && host.noise ? manifest.living?.[v] ?? null : null;
  const wallLayers = manifest.variants[v].filter((l) => !(lm && l.name === 'scene'));
  const url = (file: string, sfx = suffix) => `${base}${def.art}/${file}${sfx}.webp`;
  // (Its room's images come beside its film, not after it: on a slow connection the two waited for each other.)
  const place = turnImages(TURNS[def.id], variant !== def.variants[0]);
  for (const file of Object.values(place)) void fetchBlob(url(file)).catch(() => undefined);
  const settled = await Promise.allSettled(wallLayers.map((l) => loadLayer(url(l.file))));
  // (The living scene's own entry has no bitmap.)
  const loaded: { texture: THREE.Texture; bitmap: ImageBitmap | null; name: string; kind: LayerKind }[] = [];
  for (const [i, r] of settled.entries()) {
    if (r.status === 'fulfilled') loaded.push({ ...r.value, name: wallLayers[i].name, kind: wallLayers[i].kind });
  }
  const extra: { texture: THREE.Texture; bitmap: ImageBitmap }[] = [];
  let scene: FilmScene | null = null;
  const letGo = () => {
    for (const l of [...loaded, ...extra]) {
      l.texture.dispose();
      // (The living scene's own entry has no bitmap: QA, 2026-10-20.)
      l.bitmap?.close();
    }
    scene?.dispose();
    audio?.dispose(0);
  };
  const failed = settled.find((r): r is PromiseRejectedResult => r.status === 'rejected');
  if (failed) {
    letGo();
    throw failed.reason;
  }
  let living: PreparedLiving | null = null;
  if (lm) {
    let video: HTMLVideoElement | null = null;
    try {
      // The film: the browser's best type, decoded from its blob (fetched ahead), its first frame
      // ready before the memory is; its wall's order map as the woodland's.
      const type = filmType();
      if (!type) throw new Error('no film type this browser plays');
      // (under a deadline too: a request never answered left the memory never beginning, no still,
      // no sound: QA, 2026-10-21)
      const blob = await inTime(fetchBlob(`${base}${def.art}/${lm.film}${suffix}.${type}`));
      video = await loadFilm(URL.createObjectURL(blob));
      const orderR = lm.order ? await loadLayer(url(lm.order, ''), { data: true }) : null;
      if (orderR) extra.push(orderR);
      const size = targetSize(host.quality, host.screen);
      const spec = FILM_SPECS[def.id] ?? ALMOST;
      scene = new FilmScene({ video, fps: lm.fps, frames: lm.frames }, { ...size, reduced: !!host.reduced, close: spec.close?.frames });
      living = { scene, spec, immerse: lm.immerse, edge: lm.edge ?? 'torn', crop: manifest.crop ?? [0, 0, 1, 1], aspect: manifest.size[0] / manifest.size[1], order: orderR?.texture ?? null, colourAt: orderR ? colourTimes(orderR.bitmap) : null, feather: lm.feather };
      loaded.unshift({ texture: scene.target.texture, bitmap: null, name: 'scene', kind: 'pigment' });
    } catch (e) {
      // The film couldn't be had: the wall's poster instead, still (as any memory).
      console.warn('film unavailable; the memory stays a still', e);
      // (and without the film's sound: its eraser over a still read as broken: QA, 2026-10-21)
      audio?.without('music:film');
      for (const l of extra) {
        l.texture.dispose();
        l.bitmap.close();
      }
      extra.length = 0;
      // (A film loaded before its order map failed is no scene's yet: let go here, or its blob and
      // decoder stayed for every attempt: review of PR 14.)
      if (scene) scene.dispose();
      else if (video) releaseFilm(video);
      scene = null;
      const poster = manifest.variants[v].find((l) => l.name === 'scene');
      if (poster) {
        try {
          loaded.unshift({ ...(await loadLayer(url(poster.file))), name: poster.name, kind: poster.kind });
        } catch (err) {
          letGo();
          throw err;
        }
      }
    }
  }
  // What the room turns into: all of its images, or the room stays the room (as it does round a
  // still, where its film couldn't be had: there is nothing for it to be the rest of).
  let turn: Record<string, THREE.Texture> | null = null;
  if (TURNS[def.id] && !(lm && !living)) {
    const came: Record<string, { texture: THREE.Texture; bitmap: ImageBitmap }> = {};
    let waiting = true;
    try {
      await inTime(Promise.all(Object.entries(place).map(async ([name, file]) => {
        const l = await loadLayer(url(file), { data: !!TURNS[def.id].data?.includes(name), tile: true });
        if (waiting) came[name] = l;
        else l.bitmap.close(); // (too late: nobody waits for it any more)
      })));
      extra.push(...Object.values(came));
      turn = Object.fromEntries(Object.entries(came).map(([name, l]) => [name, l.texture]));
    } catch (e) {
      console.warn('the room could not turn into this memory', e);
      for (const l of Object.values(came)) l.bitmap.close();
    }
    waiting = false;
  }
  try {
    await audio?.prepare();
    // Upload one a frame, so the first frame the memory is drawn doesn't stall.
    for (const l of [...loaded.filter((x) => x.bitmap), ...extra]) {
      host.renderer.initTexture(l.texture);
      await new Promise((r) => requestAnimationFrame(r));
    }
  } catch (e) {
    letGo();
    throw e;
  }
  let gone = false;
  return {
    def,
    variant: v,
    size: manifest.size,
    band: manifest.band ?? 0.17,
    pane: manifest.pane ?? null,
    register: manifest.register ?? null,
    layers: loaded.map((l) => ({ name: l.name, kind: l.kind, texture: l.texture })),
    timeline: tl,
    audio,
    voices,
    living,
    turn,
    dispose() {
      if (gone) return;
      gone = true;
      for (const l of [...loaded, ...extra]) {
        if (!l.bitmap) continue;
        l.texture.dispose();
        l.bitmap.close();
      }
      scene?.dispose();
    },
  };
}

export interface PlayOptions {
  reduced: boolean;
  gentle: boolean;
  onState?: (s: Lifecycle, why?: ReleaseReason) => void;
}

/** A memory playing: the App steps it once a frame. */
export class LivingMemory {
  readonly controller: MemoryPlaybackController;

  readonly prepared: Prepared;
  constructor(prepared: Prepared, o: PlayOptions) {
    this.prepared = prepared;
    const { def, timeline: tl } = prepared;
    this.controller = new MemoryPlaybackController({
      timeline: tl,
      audio: prepared.audio ?? undefined,
      weights: weightsFor(o.reduced, o.gentle),
      reduced: o.reduced,
      // The procedural entrance is only the soft start of what the timeline authors.
      entrance: Math.min(2, tl.sections.active * 0.4),
      sways: def.sways,
      exit: def.exit,
      maxHold: Math.max(def.maxHold, tl.sections.exit),
      tail: def.tail,
      living: !!prepared.living,
      onState: o.onState,
    });
  }

  /** The intensity setting, changed while it plays. */
  setGentle(gentle: boolean): void {
    this.controller.weights.presence = weightsFor(false, gentle).presence;
  }

  /** `now`: the audio time its position 0 stands for (MemoryPlaybackController). */
  start(now?: number): void {
    this.controller.start(now);
  }
  step(dt: number, now?: number): MemoryFrame | null {
    return this.controller.step(dt, now);
  }
  release(why: ReleaseReason): void {
    this.controller.release(why);
  }
  get state(): Lifecycle {
    return this.controller.state;
  }
  /** End now; the art is let go too. */
  dispose(fade = 0.3): void {
    this.controller.dispose(fade);
    this.prepared.dispose();
  }
}
