import type { Progress } from '../game/progress';

// Keep in sync with public/sw.js.
const STATE_CACHE = 'technotheory-state';
const STATE_PATH = '__training-state';

/**
 * Mirror what the reminder needs to know into Cache Storage, because the service worker that
 * shows the notification can't read localStorage. localStorage stays the source of truth.
 */
export async function mirrorTrainingState({ lastPlayedDay, dailyStreak }: Progress): Promise<void> {
  if (!('caches' in window)) return;
  try {
    const cache = await caches.open(STATE_CACHE);
    const url = new URL(STATE_PATH, new URL(import.meta.env.BASE_URL, window.location.origin)).href;
    await cache.put(url, new Response(JSON.stringify({ lastPlayedDay, dailyStreak })));
  } catch {
    // Storage disabled or full: the reminder falls back to a generic text.
  }
}
