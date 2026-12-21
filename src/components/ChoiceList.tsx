interface Props {
  options: readonly string[];
  picked: string | null;
  /** Set once answered, to reveal the right option. */
  correct?: string | undefined;
  onPick: (option: string) => void;
}

export function ChoiceList({ options, picked, correct, onPick }: Props) {
  return (
    <div className="choices">
      {options.map((option, i) => {
        let state = '';
        if (correct !== undefined) {
          if (option === correct) state = 'hit';
          else if (option === picked) state = 'wrong';
        }
        return (
          <button
            type="button"
            key={option}
            className={`choice ${state}`}
            disabled={correct !== undefined}
            onClick={() => { onPick(option); }}
          >
            <kbd>{i + 1}</kbd> {option}
          </button>
        );
      })}
    </div>
  );
}
