// A living memory, captured: the cereal memory on desktop and an emulated phone, from the
// untouched wall to what stays after it (docs/memories.md). Each stage is held exactly (the
// controller's scrub), so frames are the same on any machine.
//
//   npm run build && npx vite preview --port 4173 &
//   node tests/playtest/memories.mjs          (OUT=test-output/review/memories/run)
//
// Also checks: no shader compiles after entry; textures back to baseline when it has gone.
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { execSync } from 'node:child_process';

const require = createRequire(import.meta.url);
let chromium, devices;
try {
  ({ chromium, devices } = require('playwright'));
} catch {
  ({ chromium, devices } = require(`${execSync('npm root -g').toString().trim()}/playwright`));
}
const BASE = process.env.BASE ?? 'http://localhost:4173/';
const OUT = process.env.OUT ?? `test-output/review/memories/${process.env.MEMORY ?? 'cereal'}`;
const PROFILES = (process.env.PROFILES ?? 'desktop,phone').split(',');
const MEMORY = process.env.MEMORY ?? 'cereal';
const VARIANT = process.env.VARIANT ?? { cereal: 'first', bedroom: 'morning', door: 'approach', woodland: 'afternoon', almost: 'film', things: 'film', shadows: 'film', drive: 'film' }[MEMORY];
const PHRASE = { cereal: 'cereal', bedroom: 'happiest-unneeded', door: 'door-open', woodland: 'more-minutes', almost: 'your-hand', things: 'didnt-know-say', shadows: 'understood-minute', drive: 'angry-with-me' }[MEMORY];
// Stages: [name, sequence position or null for the untouched wall], per memory.
const STAGES = {
  cereal: [['0-untouched', null], ['1-first-drawing', 1.8], ['2-developing', 3.8], ['3-active', 9], ['4-active-late', 20], ['5-dissolving', 24.5], ['6-drawing-alone', 26.2], ['7-residue', 29]],
  bedroom: [['0-untouched', null], ['1-first-drawing', 2.6], ['2-developing', 5.5], ['3-active', 9], ['4-curtain', 11.4], ['5-active-late', 22], ['6-dissolving', 29.5], ['7-drawing-alone', 31.5]],
  door: [['0-untouched', null], ['1-first-drawing', 1.6], ['2-developing', 3.4], ['3-active', 7], ['4-shadow', 12.5], ['5-weight', 15.8], ['6-dissolving', 21], ['7-drawing-alone', 25.2]],
  // The woodland (docs/reviews/2026-10-woodland.md): the artist's eight shots.
  woodland: VARIANT === 'empty'
    ? [['0-untouched', null], ['1-first-drawing', 2.6], ['2-developing', 5], ['3-active', 10], ['4-dissolving', 18], ['5-drawing-alone', 20.6]]
    // (The afternoon is a film since 2026-10-24: src/memory/defs.ts WOODLAND_FILM.)
    : [['00-untouched', null], ['01-pencil', 2.5], ['02-pencil-more', 4.5], ['03-colour', 8.5], ['04-in-the-wood', 12.0], ['05-crossing', 15.5], ['06-wide', 18.3], ['07-two', 22.5], ['08-her-look', 27.9], ['09-wide-again', 33.0],
       // The cut (36.5 s): the last frame before it and the first after it, then the empty clearing.
       ['10-last-frame-before-cut', 36.5 - 1 / 48], ['11-first-frame-after-cut', 36.5 + 1 / 48], ['12-empty-dusk', 41.5], ['13-returning', 47.0], ['14-wall', 54.0], ['15-white-room', 61.0]],
  // Almost (docs/almost.md): the wool through the plaster, the colour, the way in, the film's
  // beats (its first frame held until 15.3 s: src/memory/defs.ts FILM_BEATS), and the way back out
  // (the colour into the wool at once, then the wool into the plaster).
  almost: [['00-untouched', null], ['01-fibres', 2.5], ['02-fibres-more', 4.5], ['03-colour', 9.3], ['04-in-the-kitchen', 12.0], ['05-inside', 15.0],
    ['06-notice', 18.2], ['07-reach', 20.3], ['08-touch', 21.85], ['09-startle', 22.2], ['10-hand-in-air', 23.0], ['11-silence', 27.0],
    ['12-her-look', 28.2], ['13-offer', 31.7], ['14-almost', 37.5], ['15-returning', 45.5], ['16-lamp-going', 50.7], ['17-set-going', 55.0],
    ['18-white-room', 60.0]],
  // Things I Should Have Said (docs/things.md): the wall draws the goodbye (the pencil, then the
  // tone), the way in, the film's beats (its first frame held until 12.5 s: src/memory/defs.ts
  // THINGS_BEATS), the way back out (a trace, then the plaster).
  things: [['00-untouched', null], ['01-construction', 2.2], ['02-her', 4.0], ['03-him', 6.0], ['04-tone', 7.5], ['05-carried', 11.0], ['06-inside', 13.0],
    ['07-wave', 13.4], ['08-walk', 16.0], ['09-door', 19.3], ['10-silence', 22.0], ['11-found', 26.0], ['12-turning', 28.0], ['13-his-hand', 31.0],
    ['14-taken-back', 34.0], ['15-hers', 40.0], ['16-erased', 47.0], ['17-empty', 51.0], ['18-returning', 57.0], ['19-trace', 66.0], ['20-white-room', 72.0]],
  // Memory VII (docs/shadows.md): the chair's shadow onto the wall, the shade round it, the film's
  // light in it, the way in, the film's beats (it begins on the wall at 5.5 s: src/memory/defs.ts
  // SHADOWS_BEATS), the way out: the chair's shadow alone, the words first, the shade back, home.
  shadows: [['00-untouched', null], ['01-chair-shadow', 2.0], ['02-on-the-wall', 4.2], ['03-gathering', 5.5], ['04-light-on-wall', 7.8], ['05-carried', 11.0], ['06-inside', 13.0],
    ['07-bows', 14.3], ['08-meet', 18.4], ['09-hold', 21.0], ['10-thread', 24.3], ['11-dark', 30.2], ['12-returning', 33.0], ['13-chair-alone', 36.3],
    ['14-words-first', 37.3], ['15-withdrawing', 39.0], ['16-sliding-home', 43.0], ['17-white-room', 45.0]],
  // The Drive Home (docs/drive-home.md): dusk, three streetlights finding the faces (the third on
  // into the film's own lamp), the way in, the film's beats, the way out, the tail lamps into the
  // plaster, the relay as the night lifts, the light come to the visitor, going back to the chair.
  drive: [['00-untouched', null], ['01-dusk', 2.0], ['02-first-light', 3.1], ['03-found', 4.2], ['04-second-light', 5.3], ['05-film', 6.6],
    ['06-third-light', 8.0], ['07-carried', 12.0], ['08-window', 14.5], ['09-hands', 18.5], ['10-vent', 28.8], ['11-vent-back', 36.8],
    ['12-indicator', 39.6], ['13-town', 42.0], ['14-carried-out', 46.0], ['15-tail-lamps', 51.0], ['16-relay', 55.0],
    ['17-light-to-you', 57.7]],
}[MEMORY];
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'],
});
const report = { at: new Date().toISOString(), memory: MEMORY, variant: VARIANT, profiles: {} };
for (const profile of PROFILES) {
  const opts = profile === 'phone' ? { ...devices['iPhone 13'], deviceScaleFactor: 1 } : { viewport: { width: 1280, height: 800 } };
  const ctx = await browser.newContext({ ...opts, reducedMotion: process.env.REDUCED ? 'reduce' : 'no-preference' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(`${BASE}?seed=7`);
  await page.waitForFunction(() => !document.getElementById('enter').disabled, null, { timeout: 120000 });
  const programs0 = await page.evaluate(() => window.__hedgehog.renderer.info.programs.length);
  await page.click('#enter');
  await page.waitForFunction(() => (window.__hedgehog.score?.t ?? 0) > 2, null, { timeout: 60000 });
  // (On a loaded machine the opening may already be over: skip only if it is still there.)
  await page.evaluate(() => {
    const b = document.getElementById('skip');
    if (b && !b.hidden) b.click();
  });
  await page.waitForFunction(() => window.__hedgehog.score.stage === 'done', null, { timeout: 120000 });
  // At its full size, however slow this machine is (src/App.ts, `easing`).
  await page.evaluate(() => { const e = window.__hedgehog.easing; if (e) e.on = false; });
  await page.waitForTimeout(1500);
  // Write the line, and stand 2.4 m in front of it, looking at it.
  const where = await page.evaluate(async (phrase) => {
    const a = window.__hedgehog;
    // The door's line is written beneath the room's drawn door, as the Director offers it.
    if (phrase === 'door-open') a.apply({ type: 'write', key: 'memory:door-open', text: 'the door, slightly open', hand: 'pencil', size: 's', surface: 'south', under: 'ghost-door', purpose: 'recall', ttl: 0, source: 'door-open' });
    else if (!a.text.anchorOf(phrase)) a.text.setShown(phrase);
    for (let i = 0; i < 100 && !a.text.anchorOf(phrase); i++) await new Promise((r) => setTimeout(r, 50));
    const an = a.text.anchorOf(phrase);
    const it = a.text.items.get(an.key);
    const c = it.centre, n = it.normal;
    a.rig.cancelAttend();
    a.rig.stand?.();
    const f = [c.x + n.x * 2.4, 0, c.z + n.z * 2.4];
    a.rig.pos.set(f[0], 0, f[2]);
    const eye = a.rig.eyeHeight ?? 1.58;
    const dx = c.x - f[0], dy = c.y - 0.1 - eye, dz = c.z - f[2];
    a.rig.yaw = Math.atan2(-dx, -dz);
    a.rig.pitch = Math.atan2(dy, Math.hypot(dx, dz));
    return { key: an.key, surface: it.placement.surface, centre: [c.x, c.y, c.z] };
  }, PHRASE);
  await page.waitForTimeout(2500);
  const textures0 = await page.evaluate(() => window.__hedgehog.renderer.info.memory.textures);
  const shots = [];
  for (const [name, pos] of STAGES) {
    if (pos === null) {
      await page.screenshot({ path: `${OUT}/${profile}-${name}.png`, timeout: 180000 });
      shots.push(name);
      // Now it begins.
      const ok = await page.evaluate(([m, v, p]) => window.__hedgehog.playMemory(m, p, v), [MEMORY, VARIANT, PHRASE]);
      if (!ok) throw new Error('memory did not start');
      continue;
    }
    const st = await page.evaluate((p) => window.__hedgehog.heldAt(p), pos);
    // (The Drive Home's light comes to the visitor on its own clock, over 6 s, once it is begun.)
    await page.waitForTimeout(name.includes('light-to-you') ? 9000 : name.includes('residue') || name.includes('alone') ? 3000 : 1200);
    // (Generous: under load, software GL can take most of a minute for a frame.)
    await page.screenshot({ path: `${OUT}/${profile}-${name}.png`, timeout: 180000 });
    // A living scene drawn black (nothing reached its target) is a failure, whatever the frame.
    const blank = await page.evaluate(() => {
      const a = window.__hedgehog;
      const sc = a.living?.memory.prepared.living?.scene;
      if (!sc) return false;
      const T = sc.target, b = new Uint8Array(4);
      let most = 0;
      for (let i = 1; i < 6; i++) for (let j = 1; j < 6; j++) {
        a.renderer.readRenderTargetPixels(T, Math.floor((T.width * i) / 6), Math.floor((T.height * j) / 6), 1, 1, b);
        most = Math.max(most, b[0], b[1], b[2]);
      }
      return most < 8;
    });
    // (The Drive Home ends on its tail lamps, a few red points in the dark, then the picture has gone.)
    const dark = MEMORY === 'drive' && /tail-lamps|relay|light-to-you/.test(name);
    if (blank && !dark) errors.push(`the living scene is blank at ${name}`);
    // The woodland's close-up is framed as close on every screen (the film's own shot), the wides not.
    if (MEMORY === 'woodland' && VARIANT !== 'empty' && /^(06|07|08|09)-/.test(name)) {
      const close = await page.evaluate(() => window.__hedgehog.post.close);
      const want = ['07-two', '08-her-look'].includes(name) ? 1 : 0;
      if (close !== want) errors.push(`${name} framed ${close ? 'close' : 'wide'}, not ${want ? 'close' : 'wide'}`);
    }
    shots.push(`${name} (${st.state} @ ${st.position})`);
  }
  const programs1 = await page.evaluate(() => window.__hedgehog.renderer.info.programs.length);
  // Let it go, and see that it leaves nothing behind.
  await page.evaluate(() => {
    window.__hedgehog.heldAt(null);
    window.__hedgehog.endLivingMemory('depart');
  });
  await page.waitForTimeout(3000);
  const after = await page.evaluate(() => ({ textures: window.__hedgehog.renderer.info.memory.textures, living: !!window.__hedgehog.living }));
  // Again, start to finish: what a memory leaves behind must not grow (the window's own noise and
  // blank textures are uploaded once, the first time it is drawn).
  await page.evaluate(([m, v, p]) => window.__hedgehog.playMemory(m, p, v), [MEMORY, VARIANT, PHRASE]);
  // (The woodland's through the two-shot and her turn, so what they make is let go too: its
  // one-texel ground map leaked, a texture a play, unseen while this pass stopped at 12 s: QA,
  // 2026-10-18; it stopped before her turn's drawings until QA, 2026-10-19.)
  for (const p of MEMORY === 'woodland' && VARIANT !== 'empty' ? [2.5, 8.5, 12, 15.5, 18.3, 22.5, 27.9, 33.0, 37.0] : [12]) {
    await page.evaluate((x) => window.__hedgehog.heldAt(x), p);
    await page.waitForTimeout(1200);
  }
  await page.evaluate(() => {
    window.__hedgehog.heldAt(null);
    window.__hedgehog.endLivingMemory('depart');
  });
  await page.waitForTimeout(3000);
  after.texturesAfterSecond = await page.evaluate(() => window.__hedgehog.renderer.info.memory.textures);
  report.profiles[profile] = { where, shots, programsAtBoot: programs0, programsAfter: programs1, texturesBefore: textures0, texturesAfter: after.textures, texturesAfterSecond: after.texturesAfterSecond, stillLiving: after.living, errors };
  console.log(profile, JSON.stringify(report.profiles[profile]));
  await ctx.close();
}
writeFileSync(`${OUT}/memories.json`, JSON.stringify(report, null, 2));
await browser.close();
// It fails (exits non-zero) on an error, a program compiled after entry, what a memory leaves
// behind growing, or a memory still living after it was let go.
const failed = Object.entries(report.profiles).filter(([, p]) => p.errors.length || p.programsAfter !== p.programsAtBoot || p.texturesAfterSecond !== p.texturesAfter || p.stillLiving);
if (failed.length) {
  console.error(`failed: ${failed.map(([k]) => k).join(', ')}`);
  process.exitCode = 1;
}
