import { displayKeyFor, KEYBOARD_SIZE, PIANO_KEYS } from '../theory/notes';

interface Solution {
  /** Pitch classes of the correct answer. */
  chromas: ReadonlySet<number>;
  /** Pitch class of the scale/chord root, to place missed notes on an ascending run. */
  root: number;
}

interface Props {
  /** Selected physical keys (0 … KEYBOARD_SIZE − 1). */
  selected: ReadonlySet<number>;
  onToggle: (key: number) => void;
  /** Shown once the answer is submitted. */
  solution?: Solution | undefined;
}

/** Index of the white key (within one octave) each black key sits to the right of. */
const BLACK_KEY_SLOT: Record<number, number> = { 1: 1, 3: 2, 6: 4, 8: 5, 10: 6 };

const KEYS = Array.from({ length: KEYBOARD_SIZE }, (_, index) => {
  const info = PIANO_KEYS[index % 12];
  if (!info) throw new Error('unreachable');
  return { index, octave: Math.floor(index / 12), ...info };
});

function keyState(index: number, chroma: number, selected: ReadonlySet<number>, solution?: Solution): string {
  const isSelected = selected.has(index);
  if (!solution) return isSelected ? 'selected' : '';
  if (isSelected) return solution.chromas.has(chroma) ? 'hit' : 'wrong';
  const chromaPlayedSomewhere = [...selected].some((k) => k % 12 === chroma);
  const missed = solution.chromas.has(chroma) && !chromaPlayedSomewhere;
  return missed && displayKeyFor(chroma, solution.root) === index ? 'missed' : '';
}

export function NotePicker({ selected, onToggle, solution }: Props) {
  const renderKey = (k: (typeof KEYS)[number]) => (
    <button
      type="button"
      key={k.index}
      className={`key ${k.black ? 'black' : 'white'} ${keyState(k.index, k.chroma, selected, solution)}`}
      style={k.black ? { ['--slot' as string]: k.octave * 7 + (BLACK_KEY_SLOT[k.chroma] ?? 0) } : undefined}
      aria-label={`${k.label}, octave ${k.octave + 1}`}
      aria-pressed={selected.has(k.index)}
      disabled={solution !== undefined}
      onClick={() => { onToggle(k.index); }}
    >
      {k.label}
    </button>
  );

  return (
    // The keyboard is wider than a phone screen; it scrolls horizontally there.
    <div className="piano-scroll">
      <div className="piano" role="group" aria-label="Piano keys, two octaves: select notes">
        {KEYS.filter((k) => !k.black).map(renderKey)}
        {KEYS.filter((k) => k.black).map(renderKey)}
      </div>
    </div>
  );
}
