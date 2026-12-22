import { compareNotes } from '../theory/compareNotes';

interface Props {
  options: readonly string[];
  picked: string | null;
  /** Set once answered, to reveal the right option. */
  correct?: string | undefined;
  onPick: (option: string) => void;
}

/** An option, with the notes underlined that tell it from another one. */
function OptionText({ option, other }: { option: string; other: string | null }) {
  const parts = other === null ? null : compareNotes(option, other);
  return parts ? parts.map(({ text, differs }, i) => (differs ? <mark key={i}>{text}</mark> : text)) : option;
}

export function ChoiceList({ options, picked, correct, onPick }: Props) {
  const wrong = correct !== undefined && picked !== correct ? picked : null;
  return (
    <div className="choices">
      {options.map((option, i) => {
        const state = option === correct ? 'hit' : option === wrong ? 'wrong' : '';
        const other = wrong === null ? null : option === correct ? wrong : option === wrong ? (correct ?? null) : null;
        return (
          <button
            type="button"
            key={option}
            className={`choice ${state}`}
            disabled={correct !== undefined}
            onClick={() => { onPick(option); }}
          >
            <kbd>{i + 1}</kbd> <OptionText option={option} other={other} />
          </button>
        );
      })}
    </div>
  );
}
