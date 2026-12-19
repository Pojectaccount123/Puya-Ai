// Render one element of a local HTML page to PNG.
// usage: node media/render_png.cjs page.html out.png [selector] [scale]
const { chromium } = require("playwright");
const { resolve } = require("node:path");
const { pathToFileURL } = require("node:url");

(async () => {
  const [page_, out, selector = "#fig", scale = "2"] = process.argv.slice(2);
  const browser = await chromium.launch();
  const page = await browser.newPage({ deviceScaleFactor: Number(scale), viewport: { width: 1700, height: 1000 } });
  await page.goto(pathToFileURL(resolve(page_)).href);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);
  await page.locator(selector).screenshot({ path: out });
  await browser.close();
  console.log("wrote", out);
})();
