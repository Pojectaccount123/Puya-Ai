// Render an HTML animation to MP4, frame by frame (deterministic: the page draws time t on request).
// The page defines window.DURATION (seconds) and window.renderAt(t).
// usage: node media/video/render.cjs page.html out.mp4 [--fps 30] [--audio track.wav] [--from 0 --to 10] [--scale 1] [--size 1920x1080]
const { chromium } = require("playwright");
const { spawn } = require("node:child_process");
const { resolve } = require("node:path");
const { pathToFileURL } = require("node:url");

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const [page_, out] = args;
const fps = Number(opt("--fps", 30)), audio = opt("--audio", null), scale = Number(opt("--scale", 1));
const [W, H] = opt("--size", "1920x1080").split("x").map(Number);

(async () => {
  const browser = await chromium.launch({ args: ["--force-color-profile=srgb", "--font-render-hinting=none"] });
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: scale });
  await page.goto(pathToFileURL(resolve(page_)).href);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(500);
  const duration = await page.evaluate(() => window.DURATION);
  const t0 = Number(opt("--from", 0)), t1 = Number(opt("--to", duration));
  const n = Math.round((t1 - t0) * fps);
  const ff = ["-y", "-loglevel", "error", "-f", "image2pipe", "-framerate", String(fps), "-c:v", "mjpeg", "-i", "-"];
  if (audio) ff.push("-ss", String(t0), "-t", String(t1 - t0), "-i", audio);
  ff.push("-vf", `scale=${W}:${H}:flags=lanczos,format=yuv420p`, "-c:v", "libx264", "-preset", "slow", "-crf", "16",
          "-profile:v", "high", "-r", String(fps));
  if (audio) ff.push("-c:a", "aac", "-b:a", "256k", "-shortest");
  ff.push("-movflags", "+faststart", out);
  const enc = spawn("ffmpeg", ff, { stdio: ["pipe", "inherit", "inherit"] });
  const started = Date.now();
  for (let i = 0; i < n; i++) {
    const t = t0 + i / fps;
    await page.evaluate(t => window.renderAt(t), t);
    const buf = await page.screenshot({ type: "jpeg", quality: 94 });
    if (!enc.stdin.write(buf)) await new Promise(r => enc.stdin.once("drain", r));
    if (i % (fps * 5) === 0) console.log(`  ${t.toFixed(1)}s / ${t1}s  (${((Date.now() - started) / 1000).toFixed(0)}s)`);
  }
  enc.stdin.end();
  await new Promise(r => enc.on("close", r));
  await browser.close();
  console.log("wrote", out);
})();
