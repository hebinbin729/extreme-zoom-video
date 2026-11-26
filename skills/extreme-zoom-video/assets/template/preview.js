// 抽帧验收：node preview.js 240,540,1050  → preview/p<N>.png（PNG 便于看细节）
const puppeteer = require('puppeteer-core');
const path = require('path'), fs = require('fs');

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

const frames = (process.argv[2] || '0').split(',').map(Number);
const outDir = path.join(__dirname, 'preview');
fs.mkdirSync(outDir, { recursive: true });
(async () => {
  const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--disable-gpu', '--hide-scrollbars', '--mute-audio'] });
  const p = await b.newPage();
  await p.setViewport({ width: 1920, height: 1080, deviceScaleFactor: 1 });
  p.on('pageerror', e => console.log('[pageerror]', e.stack || e.message));
  p.on('console', m => { if (m.type() === 'error') console.log('[console]', m.text()); });
  const url = 'file:///' + path.join(__dirname, 'index.html').replace(/\\/g, '/');
  await p.goto(url, { waitUntil: 'load' });
  await p.evaluate(() => document.fonts.ready);
  const ok = await p.evaluate(() => typeof window.renderFrame === 'function');
  console.log('renderFrame available:', ok);
  for (const f of frames) {
    const d = await p.evaluate(i => window.renderFrame(i), f);
    fs.writeFileSync(path.join(outDir, `p${f}.png`), Buffer.from(d.split(',')[1], 'base64'));
  }
  await b.close();
  console.log('preview done ->', outDir);
})().catch(e => { console.error(e); process.exit(1); });
