import { Rng } from '../core/rng';
import { clamp } from '../core/math';
import { present } from '../core/must';

/** Fixed mix level into the limiter: the old volume curve at 0.8, plus the ~6.5 dB the old compressor added as makeup. */
const MIX = 0.64 * 1.1 * 2.1;

/** Silence the browser's own speech (the opt-in fallback voice). */
export const cancelSpeech = () => {
  if ('speechSynthesis' in window) window.speechSynthesis.cancel();
};

/**
 * How far behind the picture a sound played now is heard (s): its own way to the ear (the context's
 * buffering and the output's latency, where the browser reports them: 0.09 s in a headless
 * Chromium, 0.15–0.3 s through earbuds), less the picture's own way to the screen (about a frame
 * and a half).
 */
export function soundLag(ctx: BaseAudioContext & { baseLatency?: number; outputLatency?: number }): number {
  const finite = (x: number | undefined) => (x !== undefined && Number.isFinite(x) ? x : 0);
  return Math.max(0, finite(ctx.baseLatency) + finite(ctx.outputLatency) - 0.025);
}

/** Safari before 14.1 had the context only under its prefixed name. */
interface LegacyWindow extends Window {
  webkitAudioContext?: typeof AudioContext;
}

/**
 * AudioEngine — the shared signal chain.
 *
 *   sources → [ambience | music | voices] buses → master → limiter → output
 *                         └──── sends ────→ reverb (small/large crossfade) ─┘
 *   (the music's send stopped under a memory with it: musicReverb)
 *
 * Everything level-related is ramped (no clicks). A compressor set as a brick-wall-ish
 * limiter sits before the output; a final trim keeps headroom for headphones.
 */
export class AudioEngine {
  readonly ctx: AudioContext;
  private readonly master: GainNode;
  private readonly out: GainNode;
  readonly buses: { ambience: GainNode; music: GainNode; voices: GainNode; memory: GainNode };
  /** Ducking stage for "silence" moments (ambience + music). */
  readonly duck: GainNode;
  readonly reverbIn: GainNode;
  /**
   * The room's music into the reverb: stopped under a memory with its dry sound (`memoryMusic`),
   * which otherwise left a phrase already playing as a reverb-only piano over the clearing's
   * quietest seconds (the sound designer's review, 2026-10-18). (Gated, not cut: a tail already
   * ringing in the reverb decays.)
   */
  readonly musicReverb: GainNode;
  private readonly revSmall: ConvolverNode;
  private readonly revLarge: ConvolverNode;
  private readonly revSmallGain: GainNode;
  private readonly revLargeGain: GainNode;
  private readonly analyser: AnalyserNode;
  /** Whole-mix stage for pausing (settings open); independent of silences. */
  readonly pause: GainNode;
  private readonly memoryDuck: GainNode;
  private readonly memoryMusic: GainNode;
  private noiseBuf: AudioBuffer | null = null;
  private volume = 0.8;
  private muted = false;
  /** 1, or 0.5 when the visitor asked for a gentler room. */
  intensity = 1;

  constructor() {
    const Ctx = window.AudioContext || (window as LegacyWindow).webkitAudioContext;
    this.ctx = new Ctx({ latencyHint: 'playback' });
    const c = this.ctx;
    // The listener's volume and mute come after the limiter, so they never change the dynamics.
    this.out = c.createGain();
    this.out.gain.value = 0;
    // A safety limiter, not a compressor: it should almost never act. (The old settings
    // squashed everything above -14 dBFS and added ~6.7 dB of makeup; MIX restores that level
    // as plain gain so the room sounds as loud as before, with its dynamics intact.)
    const limiter = c.createDynamicsCompressor();
    limiter.threshold.value = -2;
    limiter.knee.value = 0;
    limiter.ratio.value = 20;
    limiter.attack.value = 0.002;
    limiter.release.value = 0.1;
    this.master = c.createGain();
    this.master.gain.value = 0;
    this.analyser = c.createAnalyser();
    this.analyser.fftSize = 2048;
    this.pause = c.createGain();
    this.master.connect(this.pause).connect(limiter).connect(this.out).connect(c.destination);
    this.out.connect(this.analyser);

    this.duck = c.createGain();
    // While a living memory plays, the room recedes round it on its own stage (multiplying the
    // room's silences, never replacing them), and the room's own music stops.
    this.memoryDuck = c.createGain();
    this.memoryMusic = c.createGain();
    this.duck.connect(this.memoryDuck).connect(this.master);
    // A playing memory has its own bus: the room's silences fall around it, never on it.
    this.buses = { ambience: c.createGain(), music: c.createGain(), voices: c.createGain(), memory: c.createGain() };
    this.buses.memory.connect(this.master);
    this.buses.ambience.connect(this.duck);
    this.buses.music.connect(this.memoryMusic).connect(this.duck);
    this.buses.voices.connect(this.master);
    this.buses.music.gain.value = 0.8;
    this.buses.voices.gain.value = 0.9;

    this.reverbIn = c.createGain();
    this.revSmall = c.createConvolver();
    this.revLarge = c.createConvolver();
    this.revSmall.buffer = this.impulse(1.3, 2.6, 1);
    this.revLarge.buffer = this.impulse(3.8, 2.2, 2);
    this.revSmallGain = c.createGain();
    this.revLargeGain = c.createGain();
    this.revSmallGain.gain.value = 0.5;
    this.revLargeGain.gain.value = 0.15;
    this.reverbIn.connect(this.revSmall).connect(this.revSmallGain).connect(this.master);
    this.reverbIn.connect(this.revLarge).connect(this.revLargeGain).connect(this.master);
    this.musicReverb = c.createGain();
    this.musicReverb.connect(this.reverbIn);
  }

  async resume() {
    if (this.ctx.state !== 'running') await this.ctx.resume();
    this.applyMaster(3);
  }

  async suspend() {
    cancelSpeech();
    if (this.ctx.state === 'running') await this.ctx.suspend();
  }

  setVolume(v: number) {
    this.volume = clamp(v);
    this.applyMaster(0.3);
  }
  setMuted(m: boolean) {
    this.muted = m;
    if (m) cancelSpeech();
    this.applyMaster(0.3);
  }
  /** The browser's speech bypasses the mix: it takes the listener's volume directly. */
  get speechVolume() {
    return this.muted ? 0 : this.volume;
  }
  /** A level that `range` of falls away in a gentle room (0.55 + 0.45·intensity for range 0.45). */
  intensityGain(range: number) {
    return 1 - range + range * this.intensity;
  }

  /** How far behind what is seen now what is played now is heard (s), for the hand and the light to wait for it: `soundLag`, and never longer than 0.4 s. */
  get latency(): number {
    return Math.min(0.4, soundLag(this.ctx));
  }

  /** Perceptual volume curve (after the limiter), and the fixed mix level before it. */
  private applyMaster(tau: number) {
    this.ramp(this.master.gain, MIX, tau);
    this.ramp(this.out.gain, this.muted ? 0 : Math.pow(this.volume, 2) * 1.1 * 0.9 / (0.64 * 1.1), tau);
  }

  ramp(p: AudioParam, v: number, tau: number) {
    if (!Number.isFinite(v)) return;
    const at = this.ctx.currentTime;
    p.cancelScheduledValues(at);
    p.setTargetAtTime(v, at, Math.max(0.01, tau / 3));
  }

  /** 0 = small, dry room; 1 = large, distant. As slow as the walls it goes with: a room isn't heard to change size. */
  setReverb(amount: number) {
    const a = clamp(amount);
    this.ramp(this.revSmallGain.gain, 0.55 * (1 - a) + 0.1, 18);
    this.ramp(this.revLargeGain.gain, 0.5 * a + 0.05, 18);
  }

  /** The silences under way (the deepest holds; each is returned to as deeper ones end). */
  private silences: { depth: number; until: number; rise: number }[] = [];

  /**
   * A deliberate silence: ambience and music fall away, then return. A shallower silence
   * never lifts a deeper one already under way. `fall` is how quickly it falls (seconds).
   * A deeper, shorter silence inside a longer one (a recoil inside a quiet) returns to the
   * longer one's depth when it ends, and so on outward, before the room comes back.
   */
  silence(depth: number, seconds: number, fall = 1.4, rise = 3.5) {
    const t = this.ctx.currentTime;
    this.silences = this.silences.filter((s) => s.until > t);
    if (this.silences.length && depth < Math.max(...this.silences.map((s) => s.depth))) return;
    this.silences.push({ depth, until: t + seconds, rise });
    const p = this.duck.gain;
    p.cancelScheduledValues(t);
    p.setValueAtTime(p.value, t);
    p.setTargetAtTime(Math.max(0.03, 1 - depth), t, fall);
    const ends = [...new Set(this.silences.map((s) => s.until))].sort((a, b) => a - b);
    for (const e of ends) {
      const after = this.silences.filter((s) => s.until > e);
      if (after.length) p.setTargetAtTime(Math.max(0.03, 1 - Math.max(...after.map((s) => s.depth))), e, Math.min(rise, 1.5));
      else p.setTargetAtTime(1, e, present(this.silences.find((s) => s.until === e), 'silence').rise);
    }
  }

  /**
   * End any silence at once, however deep (coming back into the room after leaving): the
   * one way past the rule that a shallower silence never lifts a deeper one.
   */
  lift(seconds = 0.1) {
    const t = this.ctx.currentTime;
    this.silences = [];
    const p = this.duck.gain;
    p.cancelScheduledValues(t);
    if (seconds >= 0.5) {
      // A slow return, even in loudness all the way (no jump in its first second).
      p.setValueAtTime(Math.max(p.value, 0.03), t);
      p.exponentialRampToValueAtTime(1, t + seconds);
      return;
    }
    p.setValueAtTime(p.value, t);
    p.setTargetAtTime(1, t, Math.max(0.01, seconds));
  }

  /** Stereo decaying noise with a few early reflections. */
  impulse(seconds: number, decay: number, seed: number): AudioBuffer {
    const c = this.ctx;
    const len = Math.floor(c.sampleRate * seconds);
    const buf = c.createBuffer(2, len, c.sampleRate);
    const r = new Rng(seed);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const t = i / len;
        const n = r.next() * 2 - 1;
        lp = lp + (n - lp) * (0.35 + 0.6 * (1 - t)); // darker as it decays
        d[i] = lp * Math.pow(1 - t, decay) * 0.6;
      }
      for (let k = 0; k < 7; k++) {
        const idx = Math.floor(c.sampleRate * r.range(0.007, 0.06));
        if (idx < len) d[idx] += r.range(-0.5, 0.5);
      }
    }
    return buf;
  }

  noise(): AudioBuffer {
    if (this.noiseBuf) return this.noiseBuf;
    const c = this.ctx;
    const len = c.sampleRate * 4;
    const buf = c.createBuffer(1, len, c.sampleRate);
    const d = buf.getChannelData(0);
    const r = new Rng(1234);
    for (let i = 0; i < len; i++) d[i] = r.next() * 2 - 1;
    this.noiseBuf = buf;
    return buf;
  }

  noiseSource(): AudioBufferSourceNode {
    const s = this.ctx.createBufferSource();
    s.buffer = this.noise();
    s.loop = true;
    s.loopStart = Math.random() * 3;
    return s;
  }

  updateListener(px: number, py: number, pz: number, fx: number, fy: number, fz: number) {
    const l = this.ctx.listener;
    const t = this.ctx.currentTime;
    if (l.positionX) {
      l.positionX.setTargetAtTime(px, t, 0.03);
      l.positionY.setTargetAtTime(py, t, 0.03);
      l.positionZ.setTargetAtTime(pz, t, 0.03);
      l.forwardX.setTargetAtTime(fx, t, 0.03);
      l.forwardY.setTargetAtTime(fy, t, 0.03);
      l.forwardZ.setTargetAtTime(fz, t, 0.03);
      l.upX.value = 0;
      l.upY.value = 1;
      l.upZ.value = 0;
    } else {
      // Browsers without the listener's AudioParams (older Firefox and Safari) have only these.
      // eslint-disable-next-line @typescript-eslint/no-deprecated -- the fallback for those browsers
      l.setPosition(px, py, pz);
      // eslint-disable-next-line @typescript-eslint/no-deprecated -- the fallback for those browsers
      l.setOrientation(fx, fy, fz, 0, 1, 0);
    }
  }

  panner(x: number, y: number, z: number, ref = 1, rolloff = 1.1): PannerNode {
    const p = this.ctx.createPanner();
    p.panningModel = 'HRTF';
    p.distanceModel = 'inverse';
    p.refDistance = ref;
    p.rolloffFactor = rolloff;
    p.maxDistance = 30;
    p.positionX.value = x;
    p.positionY.value = y;
    p.positionZ.value = z;
    return p;
  }

  private hushTo = 0;
  private hushUntil = 0;

  /**
   * A living memory hushes the room (depth 0…1) and stops its music; `memoryHush(0)` gives the
   * room back. Its own stage: a deeper room silence already under way is kept, not lifted. Going
   * down it falls quickly at first; the hum coming back rises evenly in loudness over `seconds`
   * (as `lift`: on a fall's curve it came back like a switch, two thirds of it in a second). The
   * same depth asked again while it is on its way there changes nothing (asked again, an even
   * rise started over: the room given back at the residue and again at the end took 26 s).
   */
  memoryHush(depth: number, seconds = 1.4) {
    const t = this.ctx.currentTime;
    if (depth === this.hushTo && t < this.hushUntil) return;
    this.hushTo = depth;
    this.hushUntil = t + seconds;
    const music = depth > 0 ? 0 : 1;
    for (const [p, v, even] of [[this.memoryDuck.gain, 1 - depth, true], [this.memoryMusic.gain, music, false], [this.musicReverb.gain, music, false]] as const) {
      p.cancelScheduledValues(t);
      if (even && v > p.value + 1e-4) {
        p.setValueAtTime(Math.max(p.value, 1e-3), t);
        p.exponentialRampToValueAtTime(v, t + Math.max(0.05, seconds));
        continue;
      }
      // (The music's gates on the plain curve: nothing plays through them as they open.)
      p.setValueAtTime(p.value, t);
      p.setTargetAtTime(v, t, Math.max(0.05, seconds / 3));
    }
  }

  /** Peak level (dBFS) at the output, for diagnostics. */
  peakDb(): number {
    const a = new Float32Array(this.analyser.fftSize);
    this.analyser.getFloatTimeDomainData(a);
    let m = 0;
    for (const v of a) m = Math.max(m, Math.abs(v));
    return m > 0 ? 20 * Math.log10(m) : -Infinity;
  }
}
