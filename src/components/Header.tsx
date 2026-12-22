import { setMuted } from '../audio/player';
import { useMuted } from '../audio/useMuted';

interface Props {
  onHome: () => void;
  /** Only offered on the topic list, so a round isn't lost to a stray tap. */
  onSettings?: (() => void) | undefined;
  showSound: boolean;
}

export function Header({ onHome, onSettings, showSound }: Props) {
  const muted = useMuted();
  return (
    <header className="header">
      <button type="button" className="logo" onClick={onHome}>
        Techno Theory
      </button>
      {onSettings && (
        <button type="button" className="quiet" onClick={onSettings}>
          Settings
        </button>
      )}
      {showSound && (
        <button type="button" className="quiet" aria-label="Sound" aria-pressed={!muted} onClick={() => { setMuted(!muted); }}>
          Sound {muted ? 'off' : 'on'}
        </button>
      )}
    </header>
  );
}
