// Renders the token radar dashboard's three submission screenshots.
//
// Setup once: npm i -D playwright && npx playwright install chromium
// Run from the repository root, after main.ts has written out/:
//   node scripts/screenshot.mjs [out-dir] [screenshots-dir]
//
// The page is taller than one viewport, so a plain viewport shot only
// shows the masthead and the methodology panel. Each shot below scrolls
// the board's table card into view first, so the ranking itself is what
// the judge sees. The three shots must come out different from each
// other: the board, the open detail drawer, and the early-finds tab.

import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { stat, writeFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { chromium } from 'playwright';

const root = process.argv[2] ?? 'out';
const dest = process.argv[3] ?? 'screenshots';
const MAX_BYTES = 524_288;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
};

/** Serve one directory over plain HTTP, so the page loads exactly like a static host serves it. */
function serve(dir) {
  return new Promise((resolve) => {
    const server = createServer(async (req, res) => {
      const path = decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/^\/+/, '');
      const file = join(dir, path === '' ? 'index.html' : path);
      try {
        const info = await stat(file);
        if (!info.isFile()) throw new Error('not a file');
        res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream' });
        createReadStream(file).pipe(res);
      } catch {
        res.writeHead(404, { 'content-type': 'text/plain' });
        res.end('not found');
      }
    });
    server.listen(0, '127.0.0.1', () => resolve(server));
  });
}

function sha256(buffer) {
  return createHash('sha256').update(buffer).digest('hex');
}

/** Bring the board's table card to the top of the viewport, so the rows are in the shot. */
async function showTable(page) {
  await page.waitForSelector('tbody tr', { timeout: 15000 });
  await page.evaluate(() => {
    const card = document.querySelector('.card');
    if (card) card.scrollIntoView({ block: 'start' });
  });
  await page.waitForTimeout(400);
}

const server = await serve(root);
const port = server.address().port;
const browser = await chromium.launch();
const results = [];
try {
  const base = `http://127.0.0.1:${port}/dashboard/index.html`;

  // Each shot gets a fresh page: the dashboard only reads the hash on
  // load, so navigating to a new hash on the same page would change the
  // address bar without re-reading it.
  async function shoot(url, prepare) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    try {
      await page.goto(url, { waitUntil: 'networkidle' });
      await prepare(page);
      return await page.screenshot();
    } finally {
      await page.close();
    }
  }

  // 1. The board: default watchlist tab, table scrolled into view.
  results.push(['1-board.png', await shoot(base, showTable)]);

  // 2. The detail drawer: first-ranked protocol open on the right.
  results.push(['2-detail.png', await shoot(`${base}#p=steakhouse-financial`, async (page) => {
    await page.waitForSelector('#detail:not([hidden])', { timeout: 15000 });
    await page.waitForTimeout(400);
  })]);

  // 3. The filtered view: early-finds tab, table scrolled into view.
  results.push(['3-filtered.png', await shoot(`${base}#tab=early`, showTable)]);
} finally {
  await browser.close();
  server.close();
}

const seen = new Map();
for (const [name, png] of results) {
  if (png.length > MAX_BYTES) {
    throw new Error(`${name} is ${png.length} bytes, over the ${MAX_BYTES} byte cap`);
  }
  const hash = sha256(png);
  if (seen.has(hash)) {
    throw new Error(`${name} is byte-identical to ${seen.get(hash)}: the shots must each show different content`);
  }
  seen.set(hash, name);
  await writeFile(join(dest, name), png);
  const { width, height } = { width: 1440, height: 900 };
  console.log(`${name}: ${png.length} bytes, ${width}x${height}, sha256 ${hash.slice(0, 12)}`);
}
console.log(`screenshots: 3 written to ${dest}/, all different, all under ${MAX_BYTES} bytes`);
