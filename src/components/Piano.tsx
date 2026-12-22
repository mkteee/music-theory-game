import { useLayoutEffect, useRef } from 'react';
import { centredScroll } from './centredScroll';
import { KEYBOARD_SIZE, PIANO_KEYS } from '../theory/notes';

export interface PianoKeyInfo {
  /** Physical key (0 … KEYBOARD_SIZE − 1). */
  index: number;
  chroma: number;
}

interface Props {
  label: string;
  /** Extra class names per key. */
  keyClass: (key: PianoKeyInfo) => string;
  onPress: (key: number) => void;
  /** For selectable keys: which ones are selected. */
  selected?: ReadonlySet<number>;
  disabled?: boolean;
  /** Centre these keys (small screens show only part of the keyboard). */
  focusKeys?: readonly number[];
}

/** Index of the white key (within one octave) each black key sits to the right of. */
const BLACK_KEY_SLOT: Record<number, number> = { 1: 1, 3: 2, 6: 4, 8: 5, 10: 6 };

const KEYS = Array.from({ length: KEYBOARD_SIZE }, (_, index) => {
  const info = PIANO_KEYS[index % 12];
  if (!info) throw new Error('unreachable');
  return { index, octave: Math.floor(index / 12), ...info };
});

/** Semitones a phone screen shows at the normal key size (nine white keys). */
const PHONE_SPAN = 14;

export function Piano({ label, keyClass, onPress, selected, disabled = false, focusKeys }: Props) {
  // Wider than that, e.g. a minor 11: smaller keys show more than a cut-off chord would.
  const fit = focusKeys !== undefined && Math.max(...focusKeys) - Math.min(...focusKeys) > PHONE_SPAN;
  const scroller = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const view = scroller.current;
    if (!focusKeys || !view) return;
    const viewLeft = view.getBoundingClientRect().left - view.scrollLeft;
    const spans = focusKeys.flatMap((index) => {
      const key = view.querySelector(`[data-key="${index}"]`)?.getBoundingClientRect();
      return key ? [{ left: key.left - viewLeft, right: key.right - viewLeft }] : [];
    });
    view.scrollLeft = centredScroll(spans, view.clientWidth);
  }, [focusKeys]);

  const renderKey = (k: (typeof KEYS)[number]) => (
    <button
      type="button"
      key={k.index}
      data-key={k.index}
      className={`key ${k.black ? 'black' : 'white'} ${keyClass(k)}`}
      style={k.black ? { ['--slot' as string]: k.octave * 7 + (BLACK_KEY_SLOT[k.chroma] ?? 0) } : undefined}
      aria-label={`${k.label}, octave ${k.octave + 1}`}
      aria-pressed={selected?.has(k.index)}
      disabled={disabled}
      onClick={() => { onPress(k.index); }}
    >
      {k.label.split(' ').map((name) => (
        <span key={name}>{name}</span>
      ))}
    </button>
  );

  return (
    // The keyboard is wider than a phone screen; it scrolls horizontally there.
    <div className="piano-scroll" ref={scroller}>
      <div className={fit ? 'piano fit' : 'piano'} role="group" aria-label={label}>
        {KEYS.filter((k) => !k.black).map(renderKey)}
        {KEYS.filter((k) => k.black).map(renderKey)}
      </div>
    </div>
  );
}
