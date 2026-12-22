import { setMuted } from '../audio/player';
import { useMuted } from '../audio/useMuted';

export function SoundButton() {
  const muted = useMuted();
  return (
    <button type="button" className="quiet" aria-label="Sound" aria-pressed={!muted} onClick={() => { setMuted(!muted); }}>
      Sound {muted ? 'off' : 'on'}
    </button>
  );
}
