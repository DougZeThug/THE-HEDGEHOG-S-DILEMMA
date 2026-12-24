// How well each memory's picture meets the room it is in (docs/entrances.md), measured.
//
//   npm run build && npx vite preview --port 4180 --strictPort &
//   BASE=http://localhost:4180/ node tests/playtest/seams.mjs
//
// The memory is held at moments of its way in and out, and the picture's edge is walked all round
// on the screen. At each place it compares the pixels just inside with those just outside (`edge`),
// and, for what the picture itself changes over as far, those just outside with those further out
// (`beside`). Levels of 255, the mean of the three channels; `worst` is the 95th percentile of the
// edge. A seam is an edge well above what is beside it. `step` is the edge less what the picture was
// changing by there anyway (both sides carried on to it as they were going, where that brings them
// nearer: a soft shadow that crosses it is no seam). `line` is how far a line one or two pixels
// wide along the edge is lighter or darker than both its sides (film grain alone is about 1).
//
// Env: ONLY=woodland,almost (some memories), PROFILE=phone (upright), OUT=dir (the frames too), JOBS (3).
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

const BASE = process.env.BASE ?? 'http://localhost:4173/';
const PHONE = process.env.PROFILE === 'phone';
const OUT = process.env.OUT;
const JOBS = Number(process.env.JOBS ?? 3);
if (OUT) mkdirSync(OUT, { recursive: true });

/** [memory, the line it opens from, its variant, moments (s): the room turned, opening, and on the way back]. */
const HELD = [
  ['woodland', 'more-minutes', 'afternoon', [12.5, 14.4, 15.4, 47.2, 48.6]],
  ['almost', 'your-hand', 'film', [7.4, 11.5, 14, 15, 45.4, 47]],
  ['things', 'didnt-know-say', 'film', [8.5, 10.8, 11.7, 57, 58.5]],
  ['shadows', 'understood-minute', 'film', [6, 7.5, 10.4, 11.2, 32.6, 34, 35]],
  ['drive', 'angry-with-me', 'film', [9.8, 11.7, 12.5, 13.1, 45.6, 46.7, 48.2]],
].filter(([id]) => !process.env.ONLY || process.env.ONLY.split(',').includes(id));

/** In the page: walk the picture's edge as it is on the screen now. */
function walk() {
  const a = window.__hedgehog, cam = a.rig.camera, el = a.renderer.domElement, [w, h] = [el.width, el.height];
  const c = document.createElement('canvas');
  [c.width, c.height] = [w, h];
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(el, 0, 0);
  const px = g.getImageData(0, 0, w, h).data;
  const { cx, cy, w: pw, h: ph } = a.memoryWindow.rect, v = cam.position.clone();
  const on = (x, y) => {
    v.set(cx + (x * pw) / 2, cy + (y * ph) / 2, 0).applyMatrix4(a.living.anchor.group.matrixWorld).applyMatrix4(cam.matrixWorldInverse);
    if (v.z > -0.05) return null;
    v.applyMatrix4(cam.projectionMatrix);
    return [((v.x + 1) / 2) * w, ((1 - v.y) / 2) * h];
  };
  // The mean of 5 x 5 pixels: what is one side of an edge, not one grain of the film.
  const at = (x, y) => {
    const s = [0, 0, 0];
    for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) for (let k = 0; k < 3; k++) s[k] += px[(Math.round(y + j) * w + Math.round(x + i)) * 4 + k] / 25;
    return s;
  };
  const apart = (p, q) => (Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) + Math.abs(p[2] - q[2])) / 3;
  // Seven pixels along the edge, `d` across it: what a line one pixel wide is seen in.
  const along = (p, n, d) => {
    const s = [0, 0, 0];
    for (let i = -3; i <= 3; i++) for (let k = 0; k < 3; k++) s[k] += px[(Math.round(p[1] + n[1] * d + n[0] * i) * w + Math.round(p[0] + n[0] * d - n[1] * i)) * 4 + k] / 7;
    return s;
  };
  const edge = [], beside = [], step = [], line = [], N = 240, middle = on(0, 0);
  for (let i = 0; i < N * 4; i++) {
    const t = ((i % N) + 0.5) / N * 2 - 1, side = Math.floor(i / N);
    const p = on(...[[t, -1], [1, t], [t, 1], [-1, t]][side]), q = on(...[[t + 0.01, -1], [1, t + 0.01], [t + 0.01, 1], [-1, t + 0.01]][side]);
    if (!p || !q || !middle) continue;
    let [nx, ny] = [q[1] - p[1], p[0] - q[0]];
    const l = Math.hypot(nx, ny) || 1, out = nx * (p[0] - middle[0]) + ny * (p[1] - middle[1]) > 0 ? 1 : -1;
    [nx, ny] = [(nx / l) * out, (ny / l) * out];
    if ([-14, 14].some((d) => p[0] + nx * d < 4 || p[0] + nx * d > w - 5 || p[1] + ny * d < 4 || p[1] + ny * d > h - 5)) continue;
    const [deeper, inside, outside, further] = [-12, -4, 4, 12].map((d) => at(p[0] + nx * d, p[1] + ny * d));
    edge.push(apart(inside, outside));
    beside.push(apart(outside, further));
    step.push(Math.min(apart(inside, outside), apart(inside.map((x, k) => 1.5 * x - 0.5 * deeper[k]), outside.map((x, k) => 1.5 * x - 0.5 * further[k]))));
    // (Lighter, or darker, than both of its sides.)
    const across = [-4, -3, -2, -1, 0, 1, 2, 3, 4].map((d) => along(p, [nx, ny], d).reduce((s, x) => s + x, 0) / 3);
    line.push(Math.max(0, ...[2, 3, 4, 5, 6].map((i) => Math.max(across[i] - Math.max(across[i - 2], across[i + 2]), Math.min(across[i - 2], across[i + 2]) - across[i]))));
  }
  const mean = (xs) => xs.reduce((s, x) => s + x, 0) / Math.max(1, xs.length);
  edge.sort((p, q) => p - q);
  return { seen: edge.length / (N * 4), edge: mean(edge), beside: mean(beside), step: mean(step), line: mean(line), worst: edge[Math.floor(edge.length * 0.95)] ?? 0 };
}

async function measure(browser, [id, phrase, variant, times]) {
  const page = await browser.newPage({ viewport: PHONE ? { width: 390, height: 780 } : { width: 1440, height: 900 } });
  page.on('console', (m) => /Shader Error/.test(m.text()) && console.log(id, m.text().slice(0, 600)));
  await page.goto(`${BASE}?seed=7`);
  await page.waitForFunction(() => !document.getElementById('enter').disabled, null, { timeout: 120000 });
  await page.click('#enter');
  await page.waitForFunction(() => (window.__hedgehog.score?.t ?? 0) > 2, null, { timeout: 60000 });
  await page.evaluate(() => { const s = document.getElementById('skip'); if (s && !s.hidden) s.click(); });
  await page.waitForFunction(() => window.__hedgehog.score.stage === 'done', null, { timeout: 120000 });
  // At its full size, however slow this machine is (src/App.ts, `easing`).
  await page.evaluate(() => { const e = window.__hedgehog.easing; if (e) e.on = false; });
  // Stop the draw loop: from here it is stepped by hand, square in front of the line.
  await page.evaluate(async (line) => {
    const a = window.__hedgehog, draw = a.post.render.bind(a.post);
    a.renderer.setAnimationLoop(null);
    a.clock.getDelta = () => 0.05;
    window.step = (n) => { a.post.render = () => {}; for (let i = 0; i < n; i++) a.frame(); a.post.render = draw; };
    if (!a.text.anchorOf(line)) a.text.setShown(line);
    for (let i = 0; i < 200 && !a.text.anchorOf(line); i++) { window.step(1); await new Promise((r) => setTimeout(r, 50)); }
    const { centre: c, normal: n } = a.text.items.get(a.text.anchorOf(line).key);
    a.rig.cancelAttend();
    a.rig.stand?.();
    a.rig.pos.set(c.x + n.x * 3, 0, c.z + n.z * 3);
    a.rig.yaw = Math.atan2(n.x, n.z);
    a.rig.pitch = 0;
    window.step(30);
  }, phrase);
  if (!(await page.evaluate(([m, v, p]) => window.__hedgehog.playMemory(m, p, v), [id, variant, phrase]))) throw new Error(`${id} did not start`);
  const rows = [];
  for (const t of times) {
    await page.evaluate((s) => { window.__hedgehog.heldAt(s); window.step(1); }, t);
    await page.waitForFunction(() => { const v = window.__hedgehog.living?.memory.prepared.living?.scene?.art.video; return !v || (!v.seeking && v.readyState >= 2); });
    const { got, url } = await page.evaluate(([fn, keep]) => {
      window.step(30);
      window.__hedgehog.frame();
      const el = window.__hedgehog.renderer.domElement, url = keep ? el.toDataURL('image/jpeg', 0.92) : '';
      return { got: (0, eval)(`(${fn})`)(), url };
    }, [walk.toString(), !!OUT]);
    if (OUT) writeFileSync(`${OUT}/${id}-${t.toFixed(1).padStart(4, '0')}.jpg`, Buffer.from(url.split(',')[1], 'base64'));
    rows.push(`${id.padEnd(9)} ${t.toFixed(1).padStart(5)} s  edge ${got.edge.toFixed(1).padStart(5)}  beside ${got.beside.toFixed(1).padStart(5)}  step ${got.step.toFixed(1).padStart(5)}  worst ${got.worst.toFixed(1).padStart(5)}  line ${got.line.toFixed(1).padStart(4)}  (${Math.round(got.seen * 100)} % of it on the screen)`);
  }
  await page.close();
  return rows;
}

const browser = await chromium.launch({
  ...(process.env.CHROMIUM_PATH && { executablePath: process.env.CHROMIUM_PATH }),
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'],
});
const queue = [...HELD];
await Promise.all(Array.from({ length: JOBS }, async () => {
  for (let next = queue.shift(); next; next = queue.shift()) console.log((await measure(browser, next)).join('\n'));
}));
await browser.close();
