// Grab still frames from an animation page, for checking layout.
// usage: node media/video/frames.cjs page.html outdir t1 t2 ... [--size 1080x1920] [--scale 0.5]
//   writes outdir/f_<t>.png (default 1920x1080 page at half size)
const { chromium } = require("playwright");
const { resolve, join } = require("node:path");
const { pathToFileURL } = require("node:url");
const { mkdirSync } = require("node:fs");

const raw = process.argv.slice(2), pos = [], o = {};
for (let i = 0; i < raw.length; i++) { if (raw[i].startsWith("--")) { o[raw[i]] = raw[i + 1]; i++; } else pos.push(raw[i]); }
const [page_, dir, ...times] = pos;
const [VW, VH] = (o["--size"] || "1920x1080").split("x").map(Number), SC = Number(o["--scale"] || 0.5);
(async () => {
  mkdirSync(dir, { recursive: true });
  const browser = await chromium.launch({ args: ["--force-color-profile=srgb"] });
  const page = await browser.newPage({ viewport: { width: VW, height: VH }, deviceScaleFactor: SC });
  page.on("pageerror", e => console.log("PAGE ERROR:", e.message));
  page.on("console", m => { if (m.type() === "error") console.log("CONSOLE:", m.text()); });
  await page.goto(pathToFileURL(resolve(page_)).href);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);
  for (const t of times) {
    await page.evaluate(t => window.renderAt(t), Number(t));
    await page.screenshot({ path: join(dir, `f_${t}.png`) });
  }
  await browser.close();
})();
