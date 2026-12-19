// usage: node media/brand/render_brand.cjs   (PNG exports of the SVGs, plus sheet.png)
const { chromium } = require("playwright");
const { resolve } = require("node:path");
const { pathToFileURL } = require("node:url");
const fs = require("node:fs");
(async () => {
  const browser = await chromium.launch();
  const png = async (svgName, outName, width, { bg = null } = {}) => {
    const src = fs.readFileSync(resolve(__dirname, svgName), "utf8");
    const [vw, vh] = src.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/).slice(1).map(Number);
    const h = Math.round(width * vh / vw);
    const tmp = resolve(__dirname, `_export_${outName}.html`);      // a real file, so the browser may load the SVG
    fs.writeFileSync(tmp, `<style>html,body{margin:0;background:${bg || "transparent"}}img{display:block;width:${width}px;height:${h}px}</style><img src="${svgName}">`);
    const page = await browser.newPage({ viewport: { width, height: h }, deviceScaleFactor: 1 });
    await page.goto(pathToFileURL(tmp).href);
    await page.evaluate(() => Promise.all([...document.images].map(i => i.decode())));   // fail loudly if the SVG did not load
    await page.screenshot({ path: resolve(__dirname, outName), omitBackground: !bg });
    fs.unlinkSync(tmp);
    await page.close();
  };
  await png("meiteilon-mark.svg", "meiteilon-mark-512.png", 512);
  await png("meiteilon-mark.svg", "favicon-32.png", 32);
  await png("meiteilon-logo.svg", "meiteilon-logo.png", 2400);
  await png("meiteilon-logo-dark.svg", "meiteilon-logo-dark.png", 2400);
  await png("meiteilon-logo-on-red.svg", "meiteilon-logo-on-red.png", 2400);
  await png("meiteilon-logo-stacked.svg", "meiteilon-logo-stacked.png", 1600);
  await png("meiteilon-logo-stacked-dark.svg", "meiteilon-logo-stacked-dark.png", 1600);
  await png("meiteilon-avatar.svg", "meiteilon-avatar-1024.png", 1024, { bg: "#B4232A" });
  await png("meiteilon-avatar.svg", "apple-touch-icon.png", 180, { bg: "#B4232A" });
  const page = await browser.newPage({ viewport: { width: 1800, height: 1000 }, deviceScaleFactor: 1 });
  await page.goto(pathToFileURL(resolve(__dirname, "sheet.html")).href);
  await page.waitForTimeout(300);
  await page.locator("#sheet").screenshot({ path: resolve(__dirname, "sheet.png") });
  const ban = await browser.newPage({ viewport: { width: 2560, height: 1440 }, deviceScaleFactor: 1 });
  await ban.goto(pathToFileURL(resolve(__dirname, "youtube-banner.html")).href);
  await ban.evaluate(() => document.fonts.ready.then(() => Promise.all([...document.images].map(i => i.decode()))));
  await ban.screenshot({ path: resolve(__dirname, "youtube-banner.png") });
  await browser.close();
})();
