// Writes the sound cues a page computes (window.CUES) to a JSON file for score.py.
//   node media/video/cues.cjs page.html out.json [extra.json]
const { chromium } = require("playwright");
const path = require("path");
const fs = require("fs");
(async () => {
  const [page_, out, extra] = process.argv.slice(2);
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  await page.goto("file://" + path.resolve(page_));
  await page.evaluate(() => document.fonts.ready);
  const cues = await page.evaluate(() => window.CUES);
  const merged = Object.assign({}, extra ? JSON.parse(fs.readFileSync(extra, "utf8")) : {}, cues);
  fs.writeFileSync(out, JSON.stringify(merged, null, 1));
  console.log("wrote", out, Object.keys(merged).join(", "));
  await browser.close();
})();
