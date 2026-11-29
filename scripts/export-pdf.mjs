import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { PDFDocument } from 'pdf-lib';

const root = process.cwd();
const port = Number(process.env.PDF_PORT || 4180);
const base = `http://127.0.0.1:${port}`;
const chromeCandidates = [
  process.env.CHROME_PATH,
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
      if ((await fetch(base)).ok) {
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
  await page.goto(base);
  await page.evaluate(() => document.fonts.ready);

  const screenshotsDir = path.join(root, '.screenshots', 'pdf');
  await mkdir(screenshotsDir, { recursive: true });
  const screenshots = [];
  for (let index = 0; index <= 7; index++) {
    await page.evaluate((nextIndex) => {
      window.location.hash = nextIndex ? String(nextIndex) : '';
    }, index);
    if (index === 0) await page.locator('.title-slide').waitFor({ state: 'visible' });
    else await page.waitForFunction((i) => document.querySelector('.slide-header__index')?.textContent === String(i).padStart(2, '0'), index);
    await page.waitForTimeout(150);
    const screenshotPath = path.join(screenshotsDir, `${String(index).padStart(2, '0')}.png`);
    await page.screenshot({ path: screenshotPath });
    screenshots.push(screenshotPath);
  }

  const pdf = await PDFDocument.create();
  pdf.setTitle('Как найти 44/50 контртестов без LLM?');
  pdf.setAuthor('hackagent');
  pdf.setSubject('Архитектура поиска контртестов');
  for (const screenshotPath of screenshots) {
    const image = await pdf.embedPng(await readFile(screenshotPath));
    const slide = pdf.addPage([960, 540]);
    slide.drawImage(image, { x: 0, y: 0, width: 960, height: 540 });
  }

  const bytes = await pdf.save();
  const publicPath = path.join(root, 'public', 'hackagent-defense.pdf');
  await writeFile(publicPath, bytes);
  await writeFile(path.join(root, 'dist', 'hackagent-defense.pdf'), bytes);
  console.log(`PDF: ${publicPath}`);
  console.log(`Pages: ${screenshots.length}; size: ${(bytes.length / 1024 / 1024).toFixed(2)} MiB`);
} finally {
  await browser?.close();
  server.kill('SIGTERM');
}
