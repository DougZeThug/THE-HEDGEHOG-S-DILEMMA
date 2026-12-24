/**
 * What a caption carries: words (from one of two speakers, `side`, so a vignette's two people can
 * be told apart without names), or a sound. `vignette`: it belongs to a vignette or a memory's
 * overheard voices.
 */
export type CaptionOf = { kind: 'words'; side?: 'left' | 'right' | undefined; vignette?: boolean } | { kind: 'sound'; vignette?: boolean };

export const SOUND: CaptionOf = { kind: 'sound' };

const fadeOut = (el: Element, after: number) =>
  setTimeout(() => {
    el.classList.remove('on');
    setTimeout(() => el.remove(), 1600);
  }, after);

/** Quiet captions for what is heard. One at a time. */
export class Captions {
  private _enabled = true;
  private wordsUntil = 0;
  private lastWords: { el: HTMLElement; timer: ReturnType<typeof setTimeout> } | null = null;

  private readonly el: HTMLElement;
  constructor(el: HTMLElement) {
    this.el = el;
  }

  get enabled() {
    return this._enabled;
  }
  set enabled(v: boolean) {
    this._enabled = v;
    if (!v) this.clear();
  }

  /**
   * Over a dark picture (a memory at dusk), a sound's caption is light text with a dark glow rather
   * than a pale pill: the pill was the brightest thing in the empty clearing, eleven times its
   * light (the cinematic director's evaluation, 2026-10-19).
   */
  set dim(v: boolean) {
    this.el.classList.toggle('dim', v);
  }

  /** The room is a memory's own place, dark or busy: words get the backing a vignette's have. */
  set turned(v: boolean) {
    this.el.classList.toggle('turned', v);
  }

  /** A caption of words (not a sound) is on screen: a sound's caption must not replace it. */
  get speaking() {
    return performance.now() < this.wordsUntil;
  }

  show(text: string, seconds: number, of: CaptionOf = { kind: 'words' }) {
    if (!this.enabled || !text) return;
    const sound = of.kind === 'sound';
    // A vignette's sound while its words are still on screen goes beneath them, not over them.
    if (!(of.vignette && sound && this.speaking))
      for (const old of [...this.el.children]) {
        old.classList.remove('on');
        setTimeout(() => old.remove(), 900);
      }
    const s = document.createElement('span');
    s.className = 'cap' + (sound ? ' sound' : '') + (of.kind === 'words' && of.side ? ` side-${of.side}` : '') + (of.vignette ? ' vig' : '');
    s.textContent = text;
    this.el.appendChild(s);
    requestAnimationFrame(() => s.classList.add('on'));
    const hold = Math.max(2.5, seconds + 1.2) * 1000;
    const timer = fadeOut(s, hold);
    if (sound) return;
    this.wordsUntil = performance.now() + hold;
    this.lastWords = { el: s, timer };
  }

  /**
   * Someone waits for an answer that doesn't come: what was last said stays, dimmed, for
   * `seconds` (for a visitor who can't hear the silence, the unanswered line is the waiting).
   */
  linger(seconds: number) {
    const w = this.lastWords;
    if (!this.enabled || !w || !w.el.isConnected || !w.el.classList.contains('on')) return;
    clearTimeout(w.timer);
    w.el.classList.add('waiting');
    // (Its words are on screen still: a sound's caption goes beneath them, not over.)
    this.wordsUntil = performance.now() + seconds * 1000;
    w.timer = fadeOut(w.el, seconds * 1000);
  }

  clear() {
    this.el.replaceChildren();
  }
}
