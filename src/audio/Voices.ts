import { cancelSpeech, type AudioEngine } from './AudioEngine';
import type { VoiceStyle } from '../content/types';
import { Rng, hashString } from '../core/rng';
import { follow, gate, STEADY, type HandStroke } from './pencil';
import { chooseSource, preloadStages, type Source } from './selection';
import dialogue from '../content/dialogue.json';

/**
 * Voices, in order of preference:
 *  1. Recorded assets listed in /voices/manifest.json (keyed by fragment id or "phrase:<id>").
 *  2. Synthesised textures for what has no recording: formant-filtered whispers shaped by the
 *     syllables of the text, voices murmuring through a wall, a hummed tune. Not meant to be
 *     intelligible (captions carry the words); they carry the body.
 *  3. Optional browser speech (off by default): intelligible but generic and non-spatial.
 * A recording that fails to load plays nothing.
 */

export type VoiceKind = VoiceStyle | 'laugh' | 'murmur' | 'breath' | 'hum';
export type SfxKind = 'door' | 'chair-creak' | 'cup' | 'switch' | 'graphite' | 'eraser';
export type Vec3 = [number, number, number];

/** A fixed position (or a path `from`→`to` over the duration, or `along` with a hand), or nowhere: inside the head, drifting. */
export type VoicePlacement = { from: Vec3; to?: Vec3; along?: { strokes: readonly HandStroke[]; clock: number }; muffled?: boolean } | { nowhere: true };

export interface PlayOptions {
  /** Recorded performance files for this phrase, best first for this moment. */
  performances?: string[] | undefined;
  /** Semitones above the base for a hummed tune; -100 is a rest. */
  melody?: number[] | undefined;
  /** Never substitute a recording. */
  synth?: boolean | undefined;
  /** Ignore the limit of four voices at once. */
  priority?: boolean;
  /** Handle for cutting the sound off later (`stop`). */
  tag?: string | undefined;
}

/** What was played: how long, when it starts on the audio clock, and which recording. */
export interface Played {
  duration: number;
  startAt?: number;
  file?: string | undefined;
}

/** Seconds per note of a given hummed melody (kept in step with the composer). */
const HUM_NOTE = 0.62;

type Formants = [number, number, number];
const VOWELS: Record<string, Formants> = {
  a: [780, 1250, 2550],
  e: [520, 1850, 2500],
  i: [320, 2250, 2950],
  o: [520, 900, 2450],
  u: [340, 850, 2300],
  '@': [560, 1450, 2500],
};

interface Syllable {
  vowel: string;
  onset: 'fric' | 'plos' | 'none';
  stress: boolean;
  pauseAfter: number;
}

const LEVEL = (db: number) => Math.pow(10, db / 20);

/**
 * Gain to bring a recording toward -24 dBFS RMS without pushing its peak past -3 dBFS.
 * Performances are only half-corrected: a take whispered "very quietly" should stay quieter
 * than one where the voice rises, and their authored `levelDb` is applied on top.
 */
function normaliseGain(buf: AudioBuffer, partial: boolean): number {
  let sum = 0, peak = 0, n = 0;
  for (let ch = 0; ch < buf.numberOfChannels; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < d.length; i += 4) {
      sum += d[i] * d[i];
      peak = Math.max(peak, Math.abs(d[i]));
      n++;
    }
  }
  const full = LEVEL(-24) / (Math.sqrt(sum / Math.max(1, n)) || 1e-6);
  return Math.min(partial ? Math.sqrt(full) : full, LEVEL(-3) / (peak || 1e-6), 16);
}

/**
 * Gain to bring spoken words to -24 dBFS RMS measured over the frames where someone is speaking
 * (20 ms frames within 30 dB of the loudest), peaks no higher than -3 dBFS. For a vignette's
 * lines: a one-word "No." and a sentence with breaths around it come out at the same level, so
 * the authored `gainDb` of a score means the same thing on every take.
 */
export function voicedGain(buf: AudioBuffer): number {
  const d = buf.getChannelData(0);
  const n = Math.max(1, Math.round(buf.sampleRate * 0.02));
  const frames: number[] = [];
  let peak = 0;
  for (let i = 0; i + n <= d.length; i += n) {
    let s = 0;
    for (let j = i; j < i + n; j++) {
      s += d[j] * d[j];
      peak = Math.max(peak, Math.abs(d[j]));
    }
    frames.push(s / n);
  }
  const loud = Math.max(0, ...frames);
  if (!loud || !peak) return 1;
  const voiced = frames.filter((f) => f >= loud * 1e-3);
  const rms = Math.sqrt(voiced.reduce((a, f) => a + f, 0) / voiced.length);
  return Math.min(LEVEL(-24) / rms, LEVEL(-3) / peak, 16);
}

/** Authored relative level of each performance file, in dB. */
const LEVEL_DB = new Map<string, number>((dialogue.performances as { file: string; levelDb?: number }[]).map((p) => [p.file, p.levelDb ?? 0]));

/** The pause after a word, by how it ends: a full stop or question, a comma, or none. */
function pauseAfter(raw: string): number {
  if (/[.?!]$/.test(raw)) return 0.42;
  return raw.endsWith(',') ? 0.22 : 0.05;
}

function onsetOf(c: string): Syllable['onset'] {
  if (/^(s|sh|f|th|h|z|ch|v)/.test(c)) return 'fric';
  return /^[pbtdkgc]/.test(c) ? 'plos' : 'none';
}

function vowelOf(g: string): Syllable['vowel'] {
  if (g.includes('ee') || g === 'y' || g.startsWith('i')) return 'i';
  if (g.startsWith('a')) return 'a';
  if (g.startsWith('e')) return 'e';
  if (g.startsWith('o')) return g.includes('u') ? 'u' : 'o';
  return g.startsWith('u') ? 'u' : '@';
}

/** Browser speech's pitch for a kind of voice (others: 0.95). */
const SPEECH_PITCH: Partial<Record<VoiceKind, number>> = { child: 1.3, flat: 0.8 };

function syllabify(text: string): Syllable[] {
  const out: Syllable[] = [];
  const words = text.toLowerCase().replace(/[^a-z.,?!' ]/g, ' ').split(/\s+/).filter(Boolean);
  for (const raw of words) {
    const punct = pauseAfter(raw);
    const w = raw.replace(/[^a-z']/g, '');
    const groups = w.match(/[aeiouy]+/g) ?? ['@'];
    // silent final e
    if (groups.length > 1 && w.endsWith('e') && !w.endsWith('ee')) groups.pop();
    const onsets = w.split(/[aeiouy]+/);
    groups.forEach((g, i) => {
      const c = onsets[i] ?? '';
      out.push({ vowel: vowelOf(g), onset: onsetOf(c), stress: i === 0, pauseAfter: i === groups.length - 1 ? punct : 0 });
    });
  }
  return out.length ? out : [{ vowel: '@', onset: 'none', stress: true, pauseAfter: 0.2 }];
}

interface StyleDef {
  syll: number;
  formantShift: number;
  reverb: number;
  lowpass: number;
  gain: number;
  stressAmt: number;
  attack: number;
}

/** Whispered manners (a distant voice always has its recorded texture). */
const STYLES: Partial<Record<VoiceKind, StyleDef>> = {
  whisper: { syll: 0.2, formantShift: 1, reverb: 0.35, lowpass: 5200, gain: 1, stressAmt: 0.35, attack: 0.03 },
  tender: { syll: 0.25, formantShift: 0.92, reverb: 0.22, lowpass: 3200, gain: 1.05, stressAmt: 0.45, attack: 0.05 },
  flat: { syll: 0.17, formantShift: 0.96, reverb: 0.04, lowpass: 7000, gain: 0.95, stressAmt: 0, attack: 0.008 },
  child: { syll: 0.17, formantShift: 1.2, reverb: 0.3, lowpass: 6000, gain: 0.9, stressAmt: 0.4, attack: 0.025 },
};

/** Run when the browser has a moment (or soon, where there is no idle callback). */
const idle = (f: () => void) => ('requestIdleCallback' in window ? window.requestIdleCallback(() => f(), { timeout: 4000 }) : setTimeout(f, 500));

const fetchJson = async (url: string): Promise<Record<string, string[]>> => {
  try {
    const r = await fetch(url, { cache: 'no-cache' });
    // (The manifest is our own file; a malformed one fails where it is read.)
    return r.ok ? ((await r.json()) as Record<string, string[]>) : {};
  } catch {
    return {};
  }
};

/** Where a sound goes, how loud, and the handle that can cut it off. */
interface Out {
  place: VoicePlacement;
  gain: number;
  tag?: string | undefined;
}

export class Voices {
  private manifest: Record<string, string[]> = {};
  /**
   * Takes generated but not kept yet, for the artist's previews only (`?vignette=`): read by `raw`
   * and `filesOf` where the manifest has nothing, never by `hasAsset`, so what visitors meet is
   * unchanged.
   */
  private preview: Record<string, string[]> = {};
  private readonly buffers = new Map<string, Promise<AudioBuffer | null>>();
  /** Per-file gain that brings recordings to a common loudness (they arrive at arbitrary levels). */
  private readonly norm = new Map<string, number>();
  private readonly voiced = new WeakMap<AudioBuffer, number>();
  private readonly tagged = new Map<string, GainNode[]>();
  private readonly rng = new Rng(31);
  private active = 0;
  speechFallback = false;
  /** When (performance.now() seconds) the room's last voice finishes sounding, wordless ones too. */
  busyUntil = 0;
  /** Where the most recent voice came from (for inspection in the browser playtest). */
  lastSource: Source | null = null;

  private readonly a: AudioEngine;
  private readonly base: string;
  constructor(a: AudioEngine, base = './voices/') {
    this.a = a;
    this.base = base;
  }

  async loadManifest() {
    this.manifest = await fetchJson(this.base + 'manifest.json');
  }

  async loadPreview() {
    this.preview = await fetchJson(this.base + 'vignette-preview.json');
  }

  get assetCount() {
    return Object.values(this.manifest).reduce((n, v) => n + v.length, 0);
  }

  hasAsset(key: string) {
    return !!this.manifest[key]?.length;
  }

  /** The recordings kept for a key, in manifest order (what `raw`'s take indexes). */
  filesOf(key: string): readonly string[] {
    return (this.manifest[key]?.length ? this.manifest[key] : this.preview[key]) ?? [];
  }

  /** `voicedGain` of a decoded recording, measured once. */
  voicedLevel(buf: AudioBuffer): number {
    let g = this.voiced.get(buf);
    if (g === undefined) this.voiced.set(buf, (g = voicedGain(buf)));
    return g;
  }

  private loadBuffer(file: string): Promise<AudioBuffer | null> {
    let p = this.buffers.get(file);
    if (!p) {
      p = fetch(this.base + file)
        .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
        .then((b) => this.a.ctx.decodeAudioData(b))
        .then((buf) => {
          this.norm.set(file, normaliseGain(buf, file.startsWith('dialogue/')) * LEVEL(LEVEL_DB.get(file) ?? 0));
          return buf;
        })
        .catch(() => null);
      this.buffers.set(file, p);
    }
    return p;
  }

  /**
   * A recording as it was made, for a memory's cue sheet (which carries its own authored levels):
   * the take asked for, or the first. Kept decoded until `forget` lets it go.
   */
  async raw(key: string, take = 0): Promise<AudioBuffer | null> {
    const files = this.filesOf(key);
    return files.length ? this.loadBuffer(files[Math.min(files.length - 1, Math.max(0, take))]) : null;
  }

  /** Let a memory's recordings go once it has finished (phones keep little decoded audio). */
  forget(keys: string[]): void {
    for (const k of keys) for (const f of this.filesOf(k)) this.buffers.delete(f);
  }

  /** Preload in stages, so a phone isn't asked to download every take on arrival. */
  preload(priority: string[] = []) {
    for (const k of priority) for (const f of this.manifest[k] ?? (k.endsWith('.mp3') ? [k] : [])) void this.loadBuffer(f);
    const { first, rest } = preloadStages(this.manifest);
    const later = () => {
      const next = rest.splice(0, 3);
      if (next.length) void Promise.all(next.map((f) => this.loadBuffer(f))).then(() => idle(later));
    };
    void Promise.all(first.map((f) => this.loadBuffer(f))).then(() => idle(later));
  }

  /** Never a crowd: at most four voices at once (unless `priority`); the slot is held until the sound ends. */
  private async slot<T extends { duration: number }>(priority: boolean, play: () => Promise<T>, none: T): Promise<T> {
    if (this.active >= 4 && !priority) return none;
    this.active++; // reserve the slot before anything asynchronous
    let out = none;
    try {
      out = await play();
    } finally {
      setTimeout(() => this.active--, out.duration * 1000 + 500);
    }
    return out;
  }

  /**
   * Play a voice, and say what was played and when it starts (in the AudioContext's time), so
   * writing can follow the words. The file may differ from the one asked for (a fallback take).
   */
  async playLine(kind: VoiceKind, text: string | null, place: VoicePlacement, gain: number, assetKey?: string, opts: PlayOptions = {}): Promise<Played> {
    const out = await this.slot(!!opts.priority, () => this.voice(kind, text, { place, gain: gain * this.a.intensityGain(0.45), tag: opts.tag }, assetKey, opts), { duration: 0 });
    this.busyUntil = Math.max(this.busyUntil, performance.now() / 1000 + out.duration);
    return out;
  }

  /** One of a household sound's recordings (any, or the take asked for), and the gain that brings it to `gain`. */
  private async pickSound(kind: SfxKind, gain: number, take?: number): Promise<{ buf: AudioBuffer | null; gain: number }> {
    const files = this.manifest[`sfx:${kind}`] ?? [];
    const file = files.length ? files[take ?? this.rng.int(0, files.length - 1)] : '';
    const buf = file ? await this.loadBuffer(file) : null;
    return { buf, gain: gain * this.a.intensityGain(0.45) * (this.norm.get(file) ?? 1) };
  }

  /** A small household sound somewhere (`sfx:<kind>`): a door in another room, a cup set down, the chair. */
  async sound(kind: SfxKind, place: VoicePlacement, gain: number): Promise<number> {
    const played = await this.slot(false, async () => {
      const s = await this.pickSound(kind, gain);
      return { duration: s.buf ? this.playBuffer(s.buf, { place, gain: s.gain }, 0.45) : 0 };
    }, { duration: 0 });
    return played.duration;
  }

  /**
   * The pencil, while a hand writes these words (their times on the page's clock, as they will be
   * seen): heard as each is written, from where the hand is, and silent while it is off the wall.
   */
  async pencil(strokes: readonly HandStroke[], gain: number): Promise<void> {
    const c = this.a.ctx;
    const last = strokes.at(-1);
    if (!last) return;
    // (Set before the recording is asked for: if that is slow the sound begins late, never out of step.)
    const clock = c.currentTime - performance.now() / 1000 - this.a.latency;
    await this.slot(false, async () => {
      const s = await this.pickSound('graphite', gain, STEADY.take);
      const t = c.currentTime + 0.005, end = last.end + clock + 0.1;
      if (!s.buf || end <= t) return { duration: 0 };
      const src = c.createBufferSource();
      src.buffer = s.buf;
      const pen = c.createGain();
      gate(pen.gain, strokes, clock, t);
      src.connect(pen).connect(this.chain({ place: { from: strokes[0].from, along: { strokes, clock } }, gain: s.gain * 0.9, tag: 'pencil' }, 0.45, end - t, true));
      // (Late, it is taken up where it would have got to.)
      const from = strokes[0].start + clock;
      src.start(Math.max(t, from), STEADY.from + Math.max(0, t - from));
      src.stop(end);
      return { duration: end - t };
    }, { duration: 0 });
  }

  /** Cut off every sound carrying this tag, with a short fade (no click). */
  stop(tag: string, fade: number) {
    const t = this.a.ctx.currentTime;
    for (const g of this.tagged.get(tag) ?? []) {
      g.gain.cancelScheduledValues(t);
      g.gain.setValueAtTime(g.gain.value, t);
      g.gain.linearRampToValueAtTime(0, t + Math.max(0.02, fade));
    }
    this.tagged.delete(tag);
  }

  stopSpeech() {
    cancelSpeech();
  }

  private async voice(kind: VoiceKind, text: string | null, out: Out, assetKey: string | undefined, opts: PlayOptions): Promise<Played> {
    const src = chooseSource({
      manifest: this.manifest, assetKey, performances: opts.performances, text, kind,
      speechFallback: this.speechFallback, speechAvailable: 'speechSynthesis' in window, synthOnly: opts.synth,
      pick: (n) => this.rng.int(0, n - 1),
    });
    this.lastSource = src;
    switch (src.kind) {
      case 'recording':
      case 'texture': {
        const buf = await this.loadBuffer(src.file);
        if (!buf) return { duration: 0 };
        const recording = src.kind === 'recording';
        // Intelligible recordings sit a little above the room tone so words aren't masked.
        // Recorded speech is dry; the room supplies the space. Flat delivery stays closest.
        const startAt = this.a.ctx.currentTime + 0.01;
        const wet = recording ? 0.22 : 0.3;
        const duration = this.playBuffer(buf, { ...out, gain: out.gain * (this.norm.get(src.file) ?? 1) * (recording ? 1.35 : 1) }, kind === 'flat' ? 0.05 : wet);
        return { duration, startAt, file: recording ? src.file : undefined };
      }
      case 'speech':
        return { duration: this.speak(text ?? '', kind, out.gain) };
      case 'synth': {
        if (kind === 'murmur') return { duration: this.murmur(out) };
        if (kind === 'hum') return { duration: opts.melody?.length ? this.humTune(out, opts.melody) : 0 };
        const style = STYLES[kind];
        return { duration: style ? this.utter(text ?? '...', style, out, hashString(text ?? kind)) : 0 };
      }
    }
  }

  /**
   * The spatial tail: [input] → (muffle) → panner or drifting stereo → voices bus (+ reverb send).
   * Returns the input. A recorded performance is muffled more gently and drifts less.
   */
  private chain({ place, gain, tag }: Out, reverb: number, dur: number, recording: boolean, muffled = 'from' in place && !!place.muffled): GainNode {
    const c = this.a.ctx;
    const t = c.currentTime;
    const input = c.createGain();
    input.gain.value = gain;
    if (tag) this.tagged.set(tag, [...(this.tagged.get(tag) ?? []), input]);
    let node: AudioNode = input;
    if (muffled) {
      // Through a wall. Recorded performances keep their breath and catches (they live at
      // 1–3 kHz), so they are muffled more gently and made quieter instead.
      const lp = c.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = recording ? 2200 : 750;
      lp.Q.value = 0.4;
      node = node.connect(lp);
      if (recording) {
        const wall = c.createGain();
        wall.gain.value = 0.42;
        node = node.connect(wall);
      }
    }
    let outNode: AudioNode;
    if ('nowhere' in place) {
      // Drifting, from no particular place — starting anywhere, not always toward the right.
      const sp = c.createStereoPanner();
      const depth = recording ? 0.2 : 0.55;
      const phase = Math.random() * Math.PI * 2;
      const len = Math.max(0.5, dur + 4);
      const curve = new Float32Array(64);
      for (let i = 0; i < curve.length; i++) curve[i] = depth * Math.sin(phase + 2 * Math.PI * 0.07 * (len * i) / (curve.length - 1));
      sp.pan.setValueCurveAtTime(curve, t, len);
      outNode = node.connect(sp);
    } else {
      const [x, y, z] = place.from;
      // Speech stays intelligible across the room (and on a phone speaker): its place is
      // carried by direction more than by distance loss.
      const p = recording ? this.a.panner(x, y, z, 2.0, 0.6) : this.a.panner(x, y, z, 0.8, 1.15);
      if (place.along) follow(p, place.along.strokes, place.along.clock, t);
      if (place.to) {
        const [x2, y2, z2] = place.to;
        p.positionX.setValueAtTime(x, t);
        p.positionY.setValueAtTime(y, t);
        p.positionZ.setValueAtTime(z, t);
        p.positionX.linearRampToValueAtTime(x2, t + dur);
        p.positionY.linearRampToValueAtTime(y2, t + dur);
        p.positionZ.linearRampToValueAtTime(z2, t + dur);
      }
      outNode = node.connect(p);
    }
    outNode.connect(this.a.buses.voices);
    const send = c.createGain();
    send.gain.value = reverb;
    outNode.connect(send).connect(this.a.reverbIn);
    // Let go once the sound is done.
    setTimeout(() => {
      if (tag) this.tagged.set(tag, (this.tagged.get(tag) ?? []).filter((n) => n !== input));
      input.disconnect();
      outNode.disconnect();
      send.disconnect();
    }, (dur + 6) * 1000);
    return input;
  }

  private playBuffer(buf: AudioBuffer, out: Out, reverb: number): number {
    const c = this.a.ctx;
    const src = c.createBufferSource();
    src.buffer = buf;
    const input = this.chain({ ...out, gain: out.gain * 0.9 }, reverb, buf.duration, true);
    // A few milliseconds of fade at each end: no clicks, whatever the file's edges are like.
    const env = c.createGain();
    const t = c.currentTime + 0.01;
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(1, t + 0.005);
    env.gain.setValueAtTime(1, Math.max(t + 0.006, t + buf.duration - 0.03));
    env.gain.linearRampToValueAtTime(0, t + buf.duration);
    src.connect(env).connect(input);
    src.start(t);
    return buf.duration;
  }

  private speak(text: string, kind: VoiceKind, gain: number): number {
    const u = new SpeechSynthesisUtterance(text);
    u.rate = kind === 'flat' ? 0.95 : 0.8;
    u.pitch = SPEECH_PITCH[kind] ?? 0.95;
    u.volume = Math.min(1, gain * this.a.speechVolume * 0.8);
    cancelSpeech();
    window.speechSynthesis.speak(u);
    return Math.max(1.5, text.split(/\s+/).length * 0.42);
  }

  /** A whisper: noise through a formant bank that moves from vowel to vowel, with consonant hiss. */
  private utter(text: string, st: StyleDef, out: Out, seed: number): number {
    const c = this.a.ctx;
    const r = new Rng(seed);
    const syl = syllabify(text);
    let dur = 0.2;
    for (const s of syl) dur += st.syll * (s.stress ? 1.15 : 0.9) + s.pauseAfter;
    const t0 = c.currentTime + 0.05;
    const env = c.createGain();
    env.gain.value = 0;
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = st.lowpass;
    const hp = c.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 350;
    const sum = c.createGain();
    sum.gain.value = 2.2;
    sum.connect(env).connect(hp).connect(lp).connect(this.chain({ ...out, gain: out.gain * st.gain * 0.5 }, st.reverb, dur + 1, false));

    const noise = this.a.noiseSource();
    const bank = VOWELS['@'].map((f, i) => {
      const bp = c.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = f * st.formantShift;
      bp.Q.value = 9 * (i === 0 ? 0.8 : 1);
      const g = c.createGain();
      g.gain.value = [1, 0.7, 0.35][i] * (1 + i * 0.6);
      noise.connect(bp).connect(g).connect(sum);
      return bp;
    });

    // Consonant layer.
    const fric = c.createBiquadFilter();
    fric.type = 'highpass';
    fric.frequency.value = 3800;
    const fricG = c.createGain();
    fricG.gain.value = 0;
    noise.connect(fric).connect(fricG).connect(env);

    let t = t0;
    for (const s of syl) {
      const d = st.syll * (s.stress ? 1.15 : 0.9) * r.range(0.9, 1.1);
      const fm = VOWELS[s.vowel] ?? VOWELS['@'];
      for (const [i, bp] of bank.entries()) bp.frequency.setTargetAtTime(fm[i] * st.formantShift * r.range(0.95, 1.05), t, 0.025);
      const lvl = 1 - st.stressAmt + (s.stress ? st.stressAmt : 0) * r.range(0.8, 1);
      if (s.onset === 'fric') {
        fricG.gain.setValueAtTime(0, t);
        fricG.gain.linearRampToValueAtTime(0.25 * lvl, t + 0.02);
        fricG.gain.linearRampToValueAtTime(0, t + 0.07);
      } else if (s.onset === 'plos') {
        fricG.gain.setValueAtTime(0.35 * lvl, t);
        fricG.gain.exponentialRampToValueAtTime(0.0001, t + 0.018);
      }
      const on = t + (s.onset === 'none' ? 0 : 0.03);
      env.gain.setValueAtTime(env.gain.value > 0 ? 0.05 : 0, on);
      env.gain.linearRampToValueAtTime(lvl, on + st.attack);
      env.gain.setTargetAtTime(lvl * 0.75, on + st.attack, d * 0.4);
      env.gain.setTargetAtTime(0, on + d * 0.8, 0.025);
      t += d + s.pauseAfter;
    }
    noise.start(t0);
    noise.stop(t + 0.5);
    return dur;
  }

  /** One voiced syllable: a sawtooth through a vowel's formants, with a breathy onset. */
  private voicedPulse(f0: number, out: AudioNode, vowel: Formants, t: number, d: number, lvl: number) {
    const c = this.a.ctx;
    const o = c.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(f0 * 1.06, t);
    o.frequency.exponentialRampToValueAtTime(f0 * 0.92, t + d);
    const g = c.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(lvl, t + 0.012);
    g.gain.setTargetAtTime(0, t + d * 0.6, d * 0.2);
    const sum = c.createGain();
    sum.gain.value = 0.6;
    for (const [i, f] of vowel.entries()) {
      const bp = c.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = f;
      bp.Q.value = 5;
      const fg = c.createGain();
      fg.gain.value = [1, 0.6, 0.3][i];
      o.connect(bp).connect(fg).connect(sum);
    }
    const n = this.a.noiseSource();
    const hg = c.createGain();
    hg.gain.setValueAtTime(0.08 * lvl, t);
    hg.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
    n.connect(hg).connect(g);
    sum.connect(g).connect(out);
    o.start(t);
    o.stop(t + d + 0.2);
    n.start(t);
    n.stop(t + 0.08);
  }

  /** Two people talking through a wall: turns of voiced syllables, a low voice and a higher one. */
  private murmur(out: Out): number {
    const c = this.a.ctx;
    const r = this.rng;
    const turns = r.int(3, 5);
    const sum = c.createGain();
    let t = c.currentTime + 0.1;
    const t0 = t;
    for (let i = 0; i < turns; i++) {
      const f0 = i % 2 ? r.range(185, 215) : r.range(110, 135);
      const n = r.int(5, 11);
      for (let k = 0; k < n; k++) {
        const d = r.range(0.11, 0.2);
        const v = r.pick(Object.values(VOWELS));
        this.voicedPulse(f0 * (1 + 0.1 * Math.sin(k * 0.9)) * (1 - k / (n * 8)), sum, v, t, d, k === 0 ? 0.45 : 0.32);
        t += d + r.range(0.01, 0.06);
      }
      t += r.range(0.3, 0.8);
    }
    const dur = t - t0;
    sum.connect(this.chain({ ...out, gain: out.gain * 0.55 }, 0.4, dur, false, true));
    return dur;
  }

  /** Hum a given tune through a wall, one note per HUM_NOTE seconds, legato, with breaths at the rests. */
  private humTune(out: Out, melody: number[]): number {
    const c = this.a.ctx;
    const base = 205;
    const o = c.createOscillator();
    o.type = 'triangle';
    const g = c.createGain();
    g.gain.value = 0;
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 900;
    const nasal = c.createBiquadFilter();
    nasal.type = 'peaking';
    nasal.frequency.value = 270;
    nasal.gain.value = 8;
    const t0 = c.currentTime + 0.1;
    let t = t0;
    for (const n of melody) {
      if (n <= -50) {
        g.gain.setTargetAtTime(0.0, t, 0.05);
      } else {
        o.frequency.setTargetAtTime(base * Math.pow(2, n / 12), t, 0.05);
        g.gain.setTargetAtTime(0.32 + this.rng.range(-0.05, 0.05), t, 0.06);
      }
      t += HUM_NOTE;
    }
    g.gain.setTargetAtTime(0, t, 0.25);
    const dur = t - t0 + 0.6;
    o.connect(nasal).connect(lp).connect(g).connect(this.chain({ ...out, gain: out.gain * 0.5 }, 0.4, dur, false, true));
    o.start(t0);
    o.stop(t + 1);
    return dur;
  }
}
