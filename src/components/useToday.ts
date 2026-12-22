import { useSyncExternalStore } from 'react';
import { localDay } from '../game/progress';

function subscribe(onChange: () => void) {
  document.addEventListener('visibilitychange', onChange);
  return () => { document.removeEventListener('visibilitychange', onChange); };
}

/** Today's date. Updates when the app is reopened, as phones keep it in memory overnight. */
export const useToday = () => useSyncExternalStore(subscribe, () => localDay(new Date()));
