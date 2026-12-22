#!/usr/bin/env node
// Smoke check for the built site. No dependencies: runs on any Node >= 18.
//
//   node scripts/smoke-check.mjs --dist dist          check the local build before deploying
//   node scripts/smoke-check.mjs https://…/repo/      check the live site after deploying
//
// Catches the "blank page" class of failures: the host serving the *source* index.html
// (which loads /src/main.tsx), or a build whose script/style URLs don't resolve.
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

const fail = (msg) => {
  console.error(`✗ ${msg}`);
  process.exit(1);
};

function inspectHtml(html) {
  if (html.includes('/src/main.tsx')) {
    fail('index.html is the Vite source entry (/src/main.tsx), not the build. Is GitHub Pages deploying from the branch instead of from the workflow?');
  }
  const scripts = [...html.matchAll(/<script[^>]+src="([^"]+)"/g)].map((m) => m[1]);
  const styles = [...html.matchAll(/<link[^>]+rel="stylesheet"[^>]+href="([^"]+)"/g)].map((m) => m[1]);
  if (scripts.length === 0) fail('index.html references no script');
  if (!html.includes('<div id="root">')) fail('index.html has no #root element');
  return [...scripts, ...styles];
}

async function checkDist(dir) {
  const html = await readFile(join(dir, 'index.html'), 'utf8');
  for (const url of inspectHtml(html)) {
    // Asset URLs carry the deploy base (/music-theory-game/assets/…); map them onto dist/.
    const file = join(dir, url.replace(/^.*?\/assets\//, 'assets/'));
    const body = await readFile(file, 'utf8').catch(() => fail(`${url} is referenced but ${file} does not exist`));
    if (body.length === 0) fail(`${file} is empty`);
    console.log(`✓ ${url}`);
  }
  for (const file of APP_FILES) {
    await readFile(join(dir, file)).catch(() => fail(`${file} is missing from ${dir}`));
    console.log(`✓ ${file}`);
  }
}

// Needed for the home screen app and its reminders; index.html doesn't reveal if they're missing.
const APP_FILES = ['manifest.webmanifest', 'sw.js', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png'];

async function fetchRetry(url, attempts = 6) {
  for (let i = 1; ; i++) {
    try {
      const res = await fetch(url, { headers: { 'cache-control': 'no-cache' } });
      if (res.ok) return res;
      if (i >= attempts) fail(`${url} → HTTP ${res.status}`);
    } catch (err) {
      if (i >= attempts) fail(`${url} → ${err.message}`);
    }
    await new Promise((r) => setTimeout(r, 10_000));
  }
}

async function checkLive(pageUrl) {
  // Cache-busting query so the CDN doesn't hand back the previous deployment.
  const bust = `?smoke=${Date.now()}`;
  const html = await (await fetchRetry(pageUrl + bust)).text();
  for (const url of inspectHtml(html)) {
    const res = await fetchRetry(new URL(url, pageUrl).href);
    const type = res.headers.get('content-type') ?? '';
    const expected = url.endsWith('.js') ? 'javascript' : 'css';
    if (!type.includes(expected)) fail(`${url} served as "${type}", expected ${expected}`);
    console.log(`✓ ${url} (${type})`);
  }
  for (const file of APP_FILES) {
    await fetchRetry(new URL(file + bust, pageUrl).href);
    console.log(`✓ ${file}`);
  }
}

const [arg, value] = process.argv.slice(2);
if (arg === '--dist') await checkDist(value ?? 'dist');
else if (arg?.startsWith('http')) await checkLive(arg.endsWith('/') ? arg : `${arg}/`);
else fail('usage: smoke-check.mjs --dist <dir> | <url>');
console.log('✓ smoke check passed');
