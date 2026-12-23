// The room from twenty fixed viewpoints, for judging how real it looks and comparing two builds.
//
//   npm run build && npx vite preview --port 4180 --strictPort &
//   BASE=http://localhost:4180/ OUT=test-output/viewpoints/<label> node tests/playtest/viewpoints.mjs
//   python3 tests/playtest/viewpoints.py test-output/viewpoints/<a> [test-output/viewpoints/<b>]
//
// The room is held still: the opening is skipped, the draw loop stopped and no time passes, with a
// mid-visit wall (WRITTEN) shown whole. So the same build gives the same frames, and a difference
// between two runs is a difference in the room.
//
// Env: ONLY=01-reference,14-under-seat (some views), STATES=1 (also the room's range, and the
// images that must not change), PROFILE=phone (an emulated iPhone, low quality), DPR (device pixels
// to a CSS one: 1, a phone's 1.5), JOBS (pages at once, 3).
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium, devices } from 'playwright';

const BASE = process.env.BASE ?? 'http://localhost:4173/';
const OUT = process.env.OUT ?? 'test-output/viewpoints/run';
const PHONE = process.env.PROFILE === 'phone';
const JOBS = Number(process.env.JOBS ?? 3);
const DPR = Number(process.env.DPR ?? (PHONE ? 1.5 : 1));
mkdirSync(OUT, { recursive: true });

/** [name, eye (m), looked at (m)]: the whole room, the chair, then the surfaces close to. */
export const VIEWS = [
  // The room.
  ['01-reference', [0, 1.4, 2.85], [0, 1.31, -3.2]],
  ['02-standing', [0.15, 1.58, 2.55], [0, 1.2, -3.2]],
  ['03-from-ne', [2.8, 1.58, -2.8], [-3.2, 0.7, 3.2]],
  ['04-from-sw', [-2.8, 1.58, 2.8], [3.2, 0.9, -3.2]],
  ['05-east', [-1.6, 1.58, 0.3], [3.2, 1.3, 0.3]],
  ['06-west', [1.6, 1.58, -0.3], [-3.2, 1.2, -0.3]],
  ['07-south', [0.3, 1.58, -1.9], [0, 1.2, 3.2]],
  ['08-skylight', [0.2, 1.58, 1.3], [0, 3.6, -1.4]],
  // The chair.
  ['09-chair', [0.75, 1.3, 1.35], [0, 0.45, 0]],
  ['10-chair-kneeling', [-0.75, 0.6, 1.0], [0, 0.42, 0]],
  ['11-chair-behind', [-0.55, 1.3, -1.35], [0, 0.45, 0]],
  ['12-chair-from-above', [0.2, 1.75, 0.75], [0, 0.2, 0]],
  ['13-seat', [0.18, 0.85, 0.5], [0, 0.44, 0.02]],
  ['14-under-seat', [0.55, 0.22, 0.95], [0, 0.16, 0]],
  ['15-top-rail', [0.32, 1.02, 0.28], [0.02, 0.82, -0.26]],
  // The surfaces, as someone reading them sees them.
  ['16-reading', [-1.35, 1.58, -2.35], [-1.6, 1.75, -3.2]],
  ['17-along-the-wall', [-2.75, 1.58, -2.95], [-0.4, 1.7, -3.2]],
  ['18-east-close', [2.45, 1.45, -0.75], [3.2, 1.45, -1.1]],
  ['19-corner-foot', [-2.2, 0.75, -2.2], [-3.2, 0.12, -3.2]],
  ['20-floor-writing', [-0.35, 0.6, 1.3], [-0.2, 0, 0.42]],
];
/** What is written when the room is looked at: a visit about half way through. */
const WRITTEN = [
  'stay', 'together', 'alone', 'this-bit', 'far-enough', 'w-away', 'w-almost', 'need-no-one', 'more-minutes',
  'happy-then', 'good-day', 'crumbs', 'laugh', 'cereal', 'sandwich', 'biscuit', 'laugh-breathe', 'two-cups',
  'w-sorry', 'why-understand', 'angry-with-me', 'said-wrong', 'forgive-think', 'im-fine', 'meant-some', 'hurt',
  'arm-dead', 'party-early', 'w-hello', 'used-to-fit', 'warmer-here', 'w-here', 'still-here',
];
/** The light once the room is handed over (OpeningScore's ROOM_LEVELS). */
const LEVELS = { key: 0.85, area: 1, hemi: 1, glow: 1, cone: 1 };
/**
 * The room's range, from two of the views: what the Director does to its light, settled; then the
 * images that must not change when the lit room does (the opening's first light and the chair
 * alone, a recoil at its lowest, the first in the room and the second in the chair, and the chair's
 * shadow held by Memory VII).
 */
const STATES = {
  cooled: { env: { lightWarmth: -0.6, lightIntensity: 1.05 } },
  warmed: { env: { lightWarmth: 0.6, chairGlow: 0.85 } },
  dimmed: { dim: 0.15 },
  'first-light': { levels: { key: 0.09, area: 0, hemi: 0.078, glow: 0, cone: 0.7 }, panel: 0.08, dark: 0.31 },
  'chair-alone': { levels: { key: 0.45, area: 0, hemi: 0.1, glow: 0.5, cone: 0.7 }, panel: 0.12, dark: 0.2 },
  'recoil-room': { dim: 0.72, kept: { glow: 0.5, key: 1 } },
  'recoil-chair': { kept: { glow: 0.5, key: 0.7 } },
  'shadow-held': { dim: 0.5, held: 1 },
};

const only = (process.env.ONLY || undefined)?.split(',');
const views = VIEWS.filter(([n]) => !only || only.includes(n)).map(([name, eye, at]) => ({ name, eye, at }));
if (process.env.STATES)
  for (const [state, how] of Object.entries(STATES))
    for (const n of ['01-reference', '09-chair']) {
      const [, eye, at] = VIEWS.find(([v]) => v === n);
      views.push({ name: `${n}-${state}`, eye, at, ...how });
    }

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const errors = [];

async function openRoom() {
  const ctx = await browser.newContext(PHONE ? { ...devices['iPhone 13'], deviceScaleFactor: DPR } : { viewport: { width: 1280, height: 800 }, deviceScaleFactor: DPR });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(`${BASE}?seed=7`);
  await page.waitForFunction(() => !document.getElementById('enter').disabled, null, { timeout: 120000 });
  await page.evaluate((written) => {
    const a = window.__hedgehog;
    a.renderer.setAnimationLoop(null);
    Object.assign(a.post, { black: 0, white: 0, scoreDark: 0, depart: 0 });
    // The camera is where a view puts it, and the clock stands still: the App's own frame, no time passing.
    a.rig.update = () => a.rig.camera.updateMatrixWorld();
    const now = performance.now();
    performance.now = () => now;
    a.clock.getDelta();
    const ids = written.filter((id) => a.text.placementOf(id));
    window.__missing = written.filter((id) => !ids.includes(id));
    for (const id of ids) a.text.setShown(id);
    document.querySelectorAll('body > *:not(#stage)').forEach((e) => (e.style.display = 'none'));
  }, WRITTEN);
  return page;
}

/** One frame of the room, seen from `eye`, as a PNG; with where its named places and writing are on screen. */
const look = (page, { levels, ...view }) =>
  page.evaluate(({ eye, at, env, dim = 1, levels, panel, dark = 0, kept, held = 0 }) => {
    const a = window.__hedgehog, L = a.lighting;
    const e = { ...a.director.computeEnv(), shadowDrift: 0, roomScale: 1, lightWarmth: 0, lightIntensity: 0.95, chairGlow: 0.2, saturation: 0.95, darkness: 0, textContrast: 1, ...env };
    // Settled at once.
    Object.assign(L.cur, { intensity: e.lightIntensity, warmth: e.lightWarmth, drift: 0, glow: e.chairGlow, extraWarm: 0, extraCold: 0 });
    L.dimming = dim < 1 ? { from: dim, to: dim, start: -100, seconds: 1e6 } : null;
    Object.assign(L.score, levels);
    L.glowKept = kept?.glow ?? 1;
    L.keyKept = kept?.key ?? 1;
    // (Settled, and the App asks for none, so it is told once the time that would ease it is nothing.)
    L.heldShadow.amount = held;
    a.holdChairShadow = () => Object.assign(L.memoryShadow, { amount: held, lamp: 1 });
    a.post.scoreDark = dark;
    Object.assign(a.post.cur, { sat: e.saturation, dark });
    a.director.env = e;
    a.room.setLit(panel ?? 0.08 + 0.92 * dim ** 1.5);
    const cam = a.rig.camera, V = cam.position.constructor;
    cam.fov = a.rig.baseFov;
    cam.updateProjectionMatrix();
    cam.position.set(...eye);
    cam.lookAt(new V(...at));
    // (Twice: what follows the light a frame later has followed it.)
    a.frame();
    a.frame();
    const png = a.renderer.domElement.toDataURL('image/png');
    const W = a.renderer.domElement.width, H = a.renderer.domElement.height;
    const project = (p) => {
      const v = new V(...p).project(cam);
      return v.z < 1 && Math.abs(v.x) <= 1 && Math.abs(v.y) <= 1 ? [Math.round((v.x * 0.5 + 0.5) * W), Math.round((-v.y * 0.5 + 0.5) * H)] : null;
    };
    const ink = [];
    for (const it of a.text.items.values()) {
      if (!it.mesh.visible) continue;
      it.mesh.updateMatrixWorld();
      const cs = [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]].map(([x, y]) => new V(x, y, 0).applyMatrix4(it.mesh.matrixWorld).project(cam));
      if (cs.some((v) => v.z >= 1)) continue;
      const xs = cs.map((v) => (v.x * 0.5 + 0.5) * W), ys = cs.map((v) => (-v.y * 0.5 + 0.5) * H);
      const box = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)].map(Math.round);
      if (box[0] < 0 || box[1] < 0 || box[2] > W || box[3] > H || box[2] - box[0] < 24) continue;
      ink.push({ key: it.key, hand: it.hand, surface: it.placement.surface, box });
    }
    return { png, W, H, ink, places: Object.fromEntries(Object.entries({
      wall: [0, 1.6, -3.2], wallTop: [0, 3.2, -3.2], wallCorner: [-2.9, 2.9, -3.2], side: [-3.2, 1.5, 0.8], sideFar: [3.2, 1.5, 0.8], south: [0.9, 1.5, 3.2],
      ceilingNear: [0, 3.6, 0.3], ceilingFar: [-2.6, 3.6, 2.4], pool: [0.62, 0, 0.1], front: [0, 0, 2.1], shade: [0.02, 0, 0.12],
    }).map(([k, p]) => [k, project(p)])), programs: a.renderer.info.programs.length };
  }, { ...view, levels: { ...LEVELS, ...levels } });

const queue = [...views], frames = [];
await Promise.all(
  Array.from({ length: Math.min(JOBS, queue.length) }, async () => {
    const page = await openRoom();
    const missing = await page.evaluate(() => window.__missing);
    if (missing.length && !frames.length) console.log('not in the room:', missing.join(', '));
    for (let v = queue.shift(); v; v = queue.shift()) {
      const { png, ...m } = await look(page, v);
      writeFileSync(`${OUT}/${v.name}.png`, Buffer.from(png.split(',')[1], 'base64'));
      frames.push({ name: v.name, ...m });
    }
    await page.context().close();
  }),
);
await browser.close();
frames.sort((a, b) => (a.name < b.name ? -1 : 1));
writeFileSync(`${OUT}/viewpoints.json`, JSON.stringify({ base: BASE, at: new Date().toISOString(), errors, frames }, null, 1));
console.log(`${frames.length} views → ${OUT}${errors.length ? `; errors: ${errors.join(' | ')}` : ''}`);
