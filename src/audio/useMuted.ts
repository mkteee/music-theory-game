import { useSyncExternalStore } from 'react';
import { isMuted, subscribeMuted } from './player';

export const useMuted = () => useSyncExternalStore(subscribeMuted, isMuted);
