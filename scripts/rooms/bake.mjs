/**
 * Draw the rooms that are drawn with the pencils (docs/entrances.md), in a real browser canvas, as
 * scripts/bake-memories.mjs draws their pictures.
 *
 *   node scripts/rooms/bake.mjs cereal [--sheet=/tmp/sheet]
 *
 * Writes public/memories/<id>/room/<name>.webp, and <name>@low.webp at 0.62 of its size.
 */
import { build } from 'esbuild';
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ids = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const sheet = process.argv.find((a) => a.startsWith('--sheet='))?.slice(8);

const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
for (const id of ids) {
  const bundle = await build({ entryPoints: [join(HERE, `${id}.ts`)], bundle: true, write: false, format: 'iife', globalName: 'Room', target: 'es2020' });
  const page = await browser.newPage();
  await page.setContent('<!doctype html><html><body></body></html>');
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  const made = await page.evaluate(() => {
    const out = {}, { paint, SIZES } = window.Room;
    for (const [name, canvas] of Object.entries(paint())) {
      for (const [suffix, k] of [['', 1], ['@low', 0.625]]) {
        const w = Math.round(SIZES[name] * k), c = document.createElement('canvas');
        c.width = w;
        c.height = Math.round((canvas.height * w) / canvas.width);
        const g = c.getContext('2d');
        g.imageSmoothingQuality = 'high';
        g.drawImage(canvas, 0, 0, c.width, c.height);
        out[name + suffix] = c.toDataURL('image/webp', name.endsWith('-when') ? 0.9 : 0.8);
      }
    }
    return out;
  });
  const dir = join(HERE, '../../public/memories', id, 'room');
  mkdirSync(dir, { recursive: true });
  for (const [name, url] of Object.entries(made)) {
    const bytes = Buffer.from(url.split(',')[1], 'base64');
    writeFileSync(join(dir, `${name}.webp`), bytes);
    console.log(`${String(Math.round(bytes.length / 1024)).padStart(5)} KB  ${id}/room/${name}`);
    if (sheet && !name.endsWith('@low')) {
      mkdirSync(sheet, { recursive: true });
      writeFileSync(join(sheet, `${id}-${name}.webp`), bytes);
    }
  }
  await page.close();
}
await browser.close();
