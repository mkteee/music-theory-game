interface Props {
  label: string;
  options: readonly { id: string; label: string }[];
  chosen: readonly string[];
  onToggle: (id: string) => void;
}

/** A set of on/off buttons, any number of which can be on. */
export function ChipGroup({ label, options, chosen, onToggle }: Props) {
  return (
    <div role="group" aria-label={label}>
      <h3>{label}</h3>
      <div className="chips">
        {options.map((option) => (
          <button
            type="button"
            key={option.id}
            className="chip"
            aria-pressed={chosen.includes(option.id)}
            onClick={() => { onToggle(option.id); }}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}
