// Service worker for the daily training reminder. It deliberately has no fetch handler:
// it caches no app files, so opening the app always loads the current version.
//
// The push itself carries no data. This worker decides the text on the device, from the
// training state the app mirrors into Cache Storage (workers can't read localStorage).

// Keep in sync with src/reminder/trainingState.ts.
const STATE_CACHE = 'technotheory-state';
const STATE_PATH = '__training-state';

const pad = (n) => String(n).padStart(2, '0');
const localDay = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const daysBetween = (from, to) =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
const days = (n) => `${n} day${n === 1 ? '' : 's'}`;

function reminderText(state, now) {
  const last = state?.lastPlayedDay;
  if (typeof last !== 'string') {
    return { title: 'Time to train', body: 'One quick round is enough to start a streak.' };
  }
  // A push that slips past midnight is still about the evening before.
  const today = localDay(new Date(now.getTime() - 4 * 3_600_000));
  const gap = daysBetween(last, today);
  const streak = Number.isSafeInteger(state.dailyStreak) ? state.dailyStreak : 0;

  if (gap <= 0) {
    return { title: 'Already trained today, nice!', body: `Your streak is at ${days(streak)}. See you tomorrow.` };
  }
  if (gap === 1) {
    return { title: `Keep your ${streak}-day streak alive`, body: "You haven't trained today. One answer is enough." };
  }
  return { title: 'Time to get back in', body: `Your last session was ${days(gap)} ago. Start a new streak today.` };
}

async function readState() {
  try {
    const cache = await caches.open(STATE_CACHE);
    const response = await cache.match(new URL(STATE_PATH, self.registration.scope).href);
    return response ? await response.json() : null;
  } catch {
    return null; // never let a storage problem stop the notification
  }
}

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

// iOS revokes the push permission if a push doesn't show a notification, so this always shows one.
self.addEventListener('push', (event) => {
  event.waitUntil(
    readState().then((state) => {
      const { title, body } = reminderText(state, new Date());
      return self.registration.showNotification(title, { body, icon: 'icon-192.png', tag: 'training-reminder' });
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windows) => {
      const open = windows.find((w) => w.url.startsWith(self.registration.scope));
      return open ? open.focus() : self.clients.openWindow(self.registration.scope);
    }),
  );
});
