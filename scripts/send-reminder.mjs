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

const DUE_HOUR = 22;
const WAIT_FROM_HOUR = 19;
const TIME_ZONE = 'Europe/Berlin';

/** How long a scheduled run has to wait for the reminder, or null if it isn't for this run to send. */
export function msUntilDue(now) {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: TIME_ZONE, hour: 'numeric', minute: 'numeric', second: 'numeric' }).formatToParts(now);
  const [hour, minute, second] = ['hour', 'minute', 'second'].map((type) => Number(parts.find((p) => p.type === type)?.value));
  // After 22:00 an earlier run has sent it. A missing reminder is better than one at night.
  if (hour < WAIT_FROM_HOUR || hour >= DUE_HOUR) return null;
  return (((DUE_HOUR - hour) * 60 - minute) * 60 - second) * 1000;
}

/** Whether an earlier scheduled run is still going, so waiting for 22:00 already. */
export async function isAnotherWaiting({ repository, runId, token, fetch = globalThis.fetch }) {
  try {
    const url = `https://api.github.com/repos/${repository}/actions/workflows/reminder.yml/runs?event=schedule&status=in_progress`;
    const response = await fetch(url, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(20_000) });
    if (!response.ok) return false;
    const { workflow_runs: runs } = await response.json();
    return runs.some((run) => run.id < Number(runId));
  } catch {
    return false; // rather twice than not at all: the second notification replaces the first
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { PUSH_SUBSCRIPTION, VAPID_PRIVATE_KEY, GITHUB_EVENT_NAME, GITHUB_REPOSITORY, GITHUB_RUN_ID, GITHUB_TOKEN } = process.env;
  const manual = GITHUB_EVENT_NAME !== 'schedule';
  if (!PUSH_SUBSCRIPTION || !VAPID_PRIVATE_KEY) {
    // Quiet on the daily schedule (reminders are simply off), but a manual test run should say so.
    console.log(`::${manual ? 'error' : 'notice'}::Reminders are not set up: PUSH_SUBSCRIPTION or VAPID_PRIVATE_KEY is missing.`);
    process.exit(manual ? 1 : 0);
  }
  if (!manual) {
    const wait = msUntilDue(new Date());
    if (wait === null) {
      console.log(`Nothing to do: only runs that start between ${WAIT_FROM_HOUR}:00 and ${DUE_HOUR}:00 send the reminder.`);
      process.exit(0);
    }
    if (await isAnotherWaiting({ repository: GITHUB_REPOSITORY, runId: GITHUB_RUN_ID, token: GITHUB_TOKEN })) {
      console.log('Nothing to do: an earlier run is already waiting.');
      process.exit(0);
    }
    console.log(`Waiting ${Math.round(wait / 60_000)} minutes until ${DUE_HOUR}:00.`);
    await new Promise((resolve) => setTimeout(resolve, wait));
  }
  try {
    await sendReminder({ subscription: PUSH_SUBSCRIPTION, key: VAPID_PRIVATE_KEY });
    console.log('Reminder sent.');
  } catch (error) {
    console.log(`::error::${error.message}`);
    process.exit(1);
  }
}
