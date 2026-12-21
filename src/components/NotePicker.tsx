import { PIANO_KEYS } from '../theory/notes';

interface Props {
  selected: ReadonlySet<number>;
  onToggle: (chroma: number) => void;
  /** Pitch classes of the correct answer, shown once the answer is submitted. */
  solution?: ReadonlySet<number> | undefined;
}

/** Index of the white key each black key sits to the right of. */
const BLACK_KEY_SLOT: Record<number, number> = { 1: 1, 3: 2, 6: 4, 8: 5, 10: 6 };

function keyState(chroma: number, selected: ReadonlySet<number>, solution?: ReadonlySet<number>): string {
  const isSelected = selected.has(chroma);
  if (!solution) return isSelected ? 'selected' : '';
  if (isSelected) return solution.has(chroma) ? 'hit' : 'wrong';
  return solution.has(chroma) ? 'missed' : '';
}

export function NotePicker({ selected, onToggle, solution }: Props) {
  const whites = PIANO_KEYS.filter((k) => !k.black);
  const blacks = PIANO_KEYS.filter((k) => k.black);
  return (
    <div className="piano" role="group" aria-label="Piano keys: select notes">
      {whites.map((k) => (
        <button
          type="button"
          key={k.chroma}
          className={`key white ${keyState(k.chroma, selected, solution)}`}
          aria-pressed={selected.has(k.chroma)}
          disabled={solution !== undefined}
          onClick={() => { onToggle(k.chroma); }}
        >
          {k.label}
        </button>
      ))}
      {blacks.map((k) => (
        <button
          type="button"
          key={k.chroma}
          className={`key black ${keyState(k.chroma, selected, solution)}`}
          style={{ ['--slot' as string]: BLACK_KEY_SLOT[k.chroma] }}
          aria-pressed={selected.has(k.chroma)}
          disabled={solution !== undefined}
          onClick={() => { onToggle(k.chroma); }}
        >
          {k.label}
        </button>
      ))}
    </div>
  );
}
