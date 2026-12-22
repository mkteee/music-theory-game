import { useState } from 'react';
import { lockedInFocus } from '../game/keyFocus';
import { keysById, MAJOR_KEYS, MINOR_KEYS } from '../theory/keys';
import { ChipGroup } from './ChipGroup';

interface Props {
  level: number;
  /** The keys chosen last time. */
  initial: readonly string[];
  onStart: (keys: readonly string[]) => void;
  onExit: () => void;
}

export function KeyPicker({ level, initial, onStart, onExit }: Props) {
  const [keys, setKeys] = useState(initial);
  const later = lockedInFocus(level);
  const toggle = (id: string) => {
    const next = keys.includes(id) ? keys.filter((k) => k !== id) : [...keys, id];
    setKeys(keysById(next).map((k) => k.id));
  };
  return (
    <section className="card customize">
      <button type="button" className="back" onClick={onExit}>
        ← Topics
      </button>
      <h2 className="prompt">Key focus</h2>
      <p className="muted">
        Pick one or more keys. The app remembers them, and a round mixes their scales, chords and progressions.
      </p>
      <ChipGroup label="Minor" options={MINOR_KEYS} chosen={keys} onToggle={toggle} />
      <ChipGroup label="Major" options={MAJOR_KEYS} chosen={keys} onToggle={toggle} />
      <p className="muted" role="status">
        {later.length > 0 && `Joining later: ${later.map((t) => `${t.title} (level ${t.unlockLevel})`).join(', ')}.`}
      </p>
      <div className="row">
        <button type="button" className="primary" disabled={keys.length === 0} onClick={() => { onStart(keys); }}>
          Start round
        </button>
      </div>
    </section>
  );
}
