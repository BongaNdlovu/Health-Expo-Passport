/* Store screenshots (AppGallery and similar): the practice build served on localhost, where the secure store can start
   (a file:// page has no IndexedDB key store), opened in Chrome at an exact phone size, one PNG per screen.
   Run:  node tools/store-shots.js [outDir] [width] [height]
   It builds a practice copy itself (NS_DEV_BUILD=1 into a temp folder); dist/ and index.html are not touched. */
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const { execFileSync } = require('child_process');
const puppeteer = require('puppeteer-core');

const root = path.join(__dirname, '..');
const outDir = path.resolve(process.argv[2] || path.join(root, 'docs', 'appgallery', 'screenshots'));
const width = Number(process.argv[3]) || 450;
const height = Number(process.argv[4]) || 800;
const CHROME = ['C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'].find(p => fs.existsSync(p));
const SHOTS = [['1-home', 'home'], ['2-check', 'screen'], ['3-results', 'results'], ['4-plan', 'plan'], ['5-queue', 'queue']];
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png',
  '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.css': 'text/css', '.woff2': 'font/woff2' };

(async () => {
  if (!CHROME) throw new Error('no Chrome or Edge found');
  const build = fs.mkdtempSync(path.join(os.tmpdir(), 'store-shots-'));
  execFileSync(process.execPath, [path.join(root, 'tools', 'build.js')], { stdio: 'pipe', env: { ...process.env, NS_DIST: build, NS_DEV_BUILD: '1' } });
  const server = http.createServer((req, res) => {
    const rel = decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/, '') || 'index.html';
    const file = path.join(build, rel);
    if (!file.startsWith(build) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const url = 'http://localhost:' + server.address().port + '/';
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--no-first-run', '--no-default-browser-check'] });
  try {
    fs.mkdirSync(outDir, { recursive: true });
    for (const [name, tab] of SHOTS) {
      const page = await browser.newPage();
      await page.setViewport({ width, height, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
      await page.goto(url, { waitUntil: 'networkidle0' });
      await page.waitForFunction(() => window.__NEWSTART && window.__NEWSTART.__internals && typeof window.__NEWSTART.__internals.gateDemo === 'function', { timeout: 20000 });
      await page.evaluate(t => {
        const A = window.__NEWSTART.__internals;
        try { localStorage.setItem('newstart.tour.v1', JSON.stringify({ done: true, offered: true })); } catch (e) { /* a store shot needs no tour */ }
        A.gateDemo();
        if (typeof A.setTheme === 'function') A.setTheme('light');
        A.switchTab(t);
        window.scrollTo(0, 0);
      }, tab);
      await new Promise(r => setTimeout(r, 1200));   /* the tab's entrance animation */
      /* the "Practice mode" toast is for the person holding the phone, not for a store picture */
      await page.evaluate(() => { const t = document.getElementById('toast'); if (t) t.style.display = 'none'; });
      const file = path.join(outDir, name + '.png');
      await page.screenshot({ path: file, type: 'png' });
      console.log(name + '.png', fs.statSync(file).size, 'bytes');
      await page.close();
    }
  } finally {
    await browser.close();
    server.close();
    fs.rmSync(build, { recursive: true, force: true });
  }
})().catch(e => { console.error(e && e.stack || e); process.exit(1); });
