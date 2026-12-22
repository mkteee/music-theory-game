#!/usr/bin/env node
// Sends one empty web push to the subscribed phone; public/sw.js picks the text there.
// No dependencies: without a payload, a web push is one POST with a signed token (VAPID).
//
// Needs two env vars, set as GitHub Actions secrets: VAPID_PRIVATE_KEY and PUSH_SUBSCRIPTION.
// The repo and its logs are public, so nothing derived from the subscription is ever printed.
import { createPrivateKey, createPublicKey, sign } from 'node:crypto';
import { pathToFileURL } from 'node:url';

const SUBJECT = 'https://mkteee.github.io/music-theory-game/';
const TTL_SECONDS = 2 * 3600; // phone offline for longer: drop it rather than remind the next morning

const base64url = (value) => Buffer.from(value).toString('base64url');

export function publicKeyOf(privateKey) {
  const { x, y } = createPublicKey(privateKey).export({ format: 'jwk' });
  return Buffer.concat([Buffer.from([4]), Buffer.from(x, 'base64url'), Buffer.from(y, 'base64url')]).toString('base64url');
}

export function vapidHeader(endpoint, privateKey, nowSeconds) {
  const claims = { aud: new URL(endpoint).origin, exp: nowSeconds + 12 * 3600, sub: SUBJECT };
  const unsigned = `${base64url(JSON.stringify({ typ: 'JWT', alg: 'ES256' }))}.${base64url(JSON.stringify(claims))}`;
  const signature = sign('sha256', Buffer.from(unsigned), { key: privateKey, dsaEncoding: 'ieee-p1363' });
  return `vapid t=${unsigned}.${signature.toString('base64url')}, k=${publicKeyOf(privateKey)}`;
}

function parseEndpoint(raw) {
  let endpoint;
  try {
    endpoint = new URL(JSON.parse(raw).endpoint);
  } catch {
    // Handled below, without echoing the value.
  }
  if (endpoint?.protocol !== 'https:') {
    throw new Error('PUSH_SUBSCRIPTION is not a valid subscription. Copy it again from the app settings.');
  }
  return endpoint.href;
}

function parseKey(raw) {
  try {
    return createPrivateKey({ key: Buffer.from(raw.trim(), 'base64'), format: 'der', type: 'pkcs8' });
  } catch {
    throw new Error('VAPID_PRIVATE_KEY is not valid. Copy the whole content of .secrets/vapid-private-key.txt.');
  }
}

export async function sendReminder({ subscription, key, fetch = globalThis.fetch, retryDelayMs = 10_000 }) {
  const endpoint = parseEndpoint(subscription);
  const privateKey = parseKey(key);
  for (let attempt = 1; ; attempt++) {
    let status = 0;
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          Authorization: vapidHeader(endpoint, privateKey, Math.floor(Date.now() / 1000)),
          TTL: String(TTL_SECONDS),
          Urgency: 'high',
        },
        signal: AbortSignal.timeout(20_000),
      });
      status = response.status;
      if (response.ok) return;
    } catch {
      // Network error: retried below. The message could name the endpoint, so it isn't logged.
    }
    if (status === 404 || status === 410) {
      throw new Error('The subscription has expired. Turn reminders on again in the app and update PUSH_SUBSCRIPTION.');
    }
    const retryable = status === 0 || status === 429 || status >= 500;
    if (!retryable || attempt === 3) {
      throw new Error(status === 0 ? 'Push service not reachable.' : `Push service answered HTTP ${status}.`);
    }
    await new Promise((resolve) => setTimeout(resolve, retryDelayMs));
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { PUSH_SUBSCRIPTION, VAPID_PRIVATE_KEY, GITHUB_EVENT_NAME } = process.env;
  if (!PUSH_SUBSCRIPTION || !VAPID_PRIVATE_KEY) {
    // Quiet on the daily schedule (reminders are simply off), but a manual test run should say so.
    const manual = GITHUB_EVENT_NAME !== 'schedule';
    console.log(`::${manual ? 'error' : 'notice'}::Reminders are not set up: PUSH_SUBSCRIPTION or VAPID_PRIVATE_KEY is missing.`);
    process.exit(manual ? 1 : 0);
  }
  try {
    await sendReminder({ subscription: PUSH_SUBSCRIPTION, key: VAPID_PRIVATE_KEY });
    console.log('Reminder sent.');
  } catch (error) {
    console.log(`::error::${error.message}`);
    process.exit(1);
  }
}
