// 逐帧渲染：headless Chrome + puppeteer-core → JPEG 序列（q0.96，体积约为 PNG 的 1/8）
// 用法：node render.js <startFrame> <endFrame> <outDir> [jpegQuality]
const puppeteer = require('puppeteer-core');
const path = require('path');
const fs = require('fs');
const TL = require('./timeline.js');

const CANDIDATES = [
  process.env.CHROME_PATH,
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium'
].filter(Boolean);
const CHROME = CANDIDATES.find(p => fs.existsSync(p));
if (!CHROME) { console.error('找不到 Chrome，请设置 CHROME_PATH 环境变量'); process.exit(1); }

const start = parseInt(process.argv[2] || '0', 10);
const end = parseInt(process.argv[3] || String(Math.round(TL.fps * TL.duration)), 10);
const outDir = process.argv[4] || path.join(__dirname, 'frames');
const batch = 24;

(async () => {
  fs.mkdirSync(outDir, { recursive: true });
  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: 'new',
    args: ['--disable-gpu', '--force-device-scale-factor=1', '--hide-scrollbars', '--mute-audio', '--no-first-run', '--disable-extensions']
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 1920, height: 1080, deviceScaleFactor: 1 });
  page.on('console', m => { if (m.type() === 'error') console.log('[page]', m.text()); });
  page.on('pageerror', e => console.log('[pageerror]', e.message));
  const url = 'file:///' + path.join(__dirname, 'index.html').replace(/\\/g, '/');
  await page.goto(url, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  await new Promise(r => setTimeout(r, 400));

  const t0 = Date.now();
  for (let s = start; s < end; s += batch) {
    const e = Math.min(s + batch, end);
    const list = await page.evaluate((a, b) => {
      const out = [];
      for (let i = a; i < b; i++) out.push(window.renderFrameJpeg(i));
      return out;
    }, s, e);
    for (let i = 0; i < list.length; i++) {
      const buf = Buffer.from(list[i].split(',')[1], 'base64');
      fs.writeFileSync(path.join(outDir, `f_${String(s + i).padStart(5, '0')}.jpg`), buf);
    }
    const done = e - start, total = end - start;
    const el = (Date.now() - t0) / 1000;
    process.stdout.write(`\r${done}/${total} 帧  ${(done / el).toFixed(1)} fps  ETA ${((total - done) / (done / el) / 60).toFixed(1)} min   `);
  }
  console.log('\n完成：' + outDir);
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
