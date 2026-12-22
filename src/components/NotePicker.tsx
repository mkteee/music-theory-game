import { displayKeyFor } from '../theory/notes';
import { Piano } from './Piano';

interface Solution {
  /** Pitch classes of the correct answer. */
  chromas: ReadonlySet<number>;
  /** Pitch class of the scale/chord root, to place missed notes on an ascending run. */
  root: number;
  /** Pitch class that has to be the lowest one, if that matters. */
  bass?: number | undefined;
}

interface Props {
  /** Selected physical keys (0 … KEYBOARD_SIZE − 1). */
  selected: ReadonlySet<number>;
  onToggle: (key: number) => void;
  /** Shown once the answer is submitted. */
  solution?: Solution | undefined;
  /** Keys lit up as part of the question. */
  shown?: readonly number[] | undefined;
}

function keyState(index: number, chroma: number, selected: ReadonlySet<number>, solution?: Solution): string {
  const isSelected = selected.has(index);
  if (!solution) return isSelected ? 'selected' : '';
  // Right note, but it must not be at the bottom.
  if (isSelected && solution.bass !== undefined && chroma !== solution.bass && index === Math.min(...selected)) return 'wrong';
  if (isSelected) return solution.chromas.has(chroma) ? 'hit' : 'wrong';
  const chromaPlayedSomewhere = [...selected].some((k) => k % 12 === chroma);
  const missed = solution.chromas.has(chroma) && !chromaPlayedSomewhere;
  return missed && displayKeyFor(chroma, solution.bass ?? solution.root, selected) === index ? 'missed' : '';
}

export function NotePicker({ selected, onToggle, solution, shown }: Props) {
  return (
    <Piano
      label="Piano keys, three octaves: select notes"
      keyClass={({ index, chroma }) => keyState(index, chroma, selected, solution) || (!solution && shown?.includes(index) ? 'lit' : '')}
      {...(shown && { focusKeys: shown })}
      selected={selected}
      disabled={solution !== undefined}
      onPress={onToggle}
    />
  );
}
