// usage: node media/brand/render_avatars.cjs   (writes meiteilon-avatar-pattern-1024.png and meiteilon-avatar-badge-1024.png)
const { chromium } = require("playwright");
const { resolve } = require("node:path");
const { pathToFileURL } = require("node:url");
(async () => {
  const browser = await chromium.launch();
  for (const n of ["pattern", "badge"]) {
    const page = await browser.newPage({ viewport: { width: 1024, height: 1024 }, deviceScaleFactor: 1 });
    await page.goto(pathToFileURL(resolve(__dirname, `_avatar_${n}.html`)).href);
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(300);
    await page.screenshot({ path: resolve(__dirname, `meiteilon-avatar-${n}-1024.png`) });
    await page.close();
  }
  await browser.close();
})();
