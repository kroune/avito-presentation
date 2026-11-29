import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { PDFDocument } from 'pdf-lib';

const root = process.cwd();
const port = Number(process.env.PDF_PORT || 4180);
const base = `http://127.0.0.1:${port}`;
const chromeCandidates = [
  process.env.CHROME_PATH,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/opt/google/chrome/google-chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
].filter(Boolean);
const executablePath = chromeCandidates.find((candidate) => existsSync(candidate));
if (!executablePath) throw new Error('Set CHROME_PATH to a Chromium/Chrome executable.');

const server = spawn(
  process.execPath,
  [path.join(root, 'node_modules/vite/bin/vite.js'), 'preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort', '--bypass-lock'],
  { cwd: root, stdio: 'ignore' },
);
let browser;

try {
  let ready = false;
  for (let attempt = 0; attempt < 100; attempt++) {
    try {
      if ((await fetch(`${base}/deck.html`)).ok) {
        ready = true;
        break;
      }
    } catch { /* Vite is still starting. */ }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  if (!ready) throw new Error('Production preview did not start.');

  browser = await chromium.launch({ executablePath, headless: true, args: ['--no-sandbox'] });
  const page = await browser.newPage({
    viewport: { width: 1920, height: 1080 },
    deviceScaleFactor: 1,
    reducedMotion: 'reduce',
  });
  await page.emulateMedia({ media: 'screen', reducedMotion: 'reduce' });
  await page.goto(`${base}/deck.html?export`);
  await page.evaluate(() => document.fonts.ready);

  const pdf = await PDFDocument.create();
  pdf.setTitle('Как найти 44/50 контртестов без LLM?');
  pdf.setAuthor('hackagent');
  pdf.setSubject('Архитектура поиска контртестов');
  for (let index = 0; index <= 7; index++) {
    await page.evaluate((nextIndex) => {
      window.location.hash = nextIndex ? String(nextIndex) : '';
    }, index);
    if (index === 0) await page.locator('.title-slide').waitFor({ state: 'visible' });
    else await page.waitForFunction((i) => document.querySelector('.slide-header__index')?.textContent === String(i).padStart(2, '0'), index);
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(150);
    // Vector print: the SVG scheme and text stay crisp at any zoom level.
    const slidePdf = await page.pdf({
      width: '1920px',
      height: '1080px',
      printBackground: true,
      preferCSSPageSize: false,
      pageRanges: '1',
      margin: { top: 0, right: 0, bottom: 0, left: 0 },
    });
    const [slide] = await pdf.copyPages(await PDFDocument.load(slidePdf), [0]);
    pdf.addPage(slide);
  }

  const bytes = await pdf.save();
  const publicPath = path.join(root, 'public', 'hackagent-defense.pdf');
  await writeFile(publicPath, bytes);
  await writeFile(path.join(root, 'dist', 'hackagent-defense.pdf'), bytes);
  console.log(`PDF: ${publicPath}`);
  console.log(`Pages: ${pdf.getPageCount()}; size: ${(bytes.length / 1024 / 1024).toFixed(2)} MiB`);
} finally {
  await browser?.close();
  server.kill('SIGTERM');
}
