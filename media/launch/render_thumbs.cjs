// usage: node media/launch/render_thumbs.cjs   (writes thumbnail_llm.png and thumbnail_voice.png, 1280x720)
const { chromium } = require("playwright");
const { resolve } = require("node:path");
const { pathToFileURL } = require("node:url");
(async () => {
  const browser = await chromium.launch();
  for (const n of ["llm", "voice"]) {
    const page = await browser.newPage({ deviceScaleFactor: 2, viewport: { width: 1280, height: 720 } });
    await page.goto(pathToFileURL(resolve(__dirname, `thumb_${n}.html`)).href);
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(300);
    await page.screenshot({ path: resolve(__dirname, `thumbnail_${n}@2x.png`) });
    await page.close();
  }
  await browser.close();
})();
