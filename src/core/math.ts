export const clamp = (v: number, a = 0, b = 1) => {
  if (v < a) return a;
  return v > b ? b : v;
};
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smoothstep = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
/** Frame-rate independent exponential approach. `tau` is the time constant in seconds. */
export const approach = (current: number, target: number, dt: number, tau: number) =>
  tau <= 0 ? target : current + (target - current) * (1 - Math.exp(-dt / tau));
export const angleDiff = (a: number, b: number) => {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
};
/** MIDI note number to frequency (Hz). */
export const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
