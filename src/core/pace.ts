/** Slower than this for a second, frames come too slowly (s: 27 a second; a phone saving its battery draws 30, and is left alone). */
const SLOW = 1 / 27;

/** Whether frames keep coming too slowly: one long one (something loading, a tab come back to) doesn't count. */
export class Pace {
  private mean = 0;
  private slowFor = 0;

  /** One more frame, `dt` seconds after the last. */
  tooSlow(dt: number): boolean {
    if (dt > 0) this.mean += (dt - this.mean) * (1 - Math.exp(-dt / 0.5));
    this.slowFor = this.mean > SLOW ? this.slowFor + dt : 0;
    return this.slowFor >= 1;
  }

  reset(): void {
    this.mean = this.slowFor = 0;
  }
}
