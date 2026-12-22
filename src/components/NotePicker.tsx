import { displayKeyFor } from '../theory/notes';
import { Piano } from './Piano';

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

function keyState(index: number, chroma: number, selected: ReadonlySet<number>, solution?: Solution): string {
  const isSelected = selected.has(index);
  if (!solution) return isSelected ? 'selected' : '';
  if (isSelected) return solution.chromas.has(chroma) ? 'hit' : 'wrong';
  const chromaPlayedSomewhere = [...selected].some((k) => k % 12 === chroma);
  const missed = solution.chromas.has(chroma) && !chromaPlayedSomewhere;
  return missed && displayKeyFor(chroma, solution.root) === index ? 'missed' : '';
}

export function NotePicker({ selected, onToggle, solution }: Props) {
  return (
    <Piano
      label="Piano keys, two octaves: select notes"
      keyClass={({ index, chroma }) => keyState(index, chroma, selected, solution)}
      selected={selected}
      disabled={solution !== undefined}
      onPress={onToggle}
    />
  );
}
