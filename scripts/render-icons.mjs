#!/usr/bin/env node
// Renders assets/icon.svg to the PNG sizes the app needs. Run after changing the SVG:
//   PLAYWRIGHT_BROWSERS_PATH=.playwright-browsers pnpm exec node scripts/render-icons.mjs
import { readFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const svg = readFileSync('assets/icon.svg', 'utf8');
const browser = await chromium.launch();
for (const [name, size] of [['icon-512', 512], ['icon-192', 192], ['apple-touch-icon', 180]]) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(`<style>body{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`);
  await page.screenshot({ path: `public/${name}.png` });
  await page.close();
}
await browser.close();
