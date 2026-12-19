// Grab still frames from an animation page, for checking layout.
// usage: node media/video/frames.cjs page.html outdir t1 t2 ...   (writes outdir/f_<t>.png at 960x540)
const { chromium } = require("playwright");
const { resolve, join } = require("node:path");
const { pathToFileURL } = require("node:url");
const { mkdirSync } = require("node:fs");

const [page_, dir, ...times] = process.argv.slice(2);
(async () => {
  mkdirSync(dir, { recursive: true });
  const browser = await chromium.launch({ args: ["--force-color-profile=srgb"] });
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 0.5 });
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
