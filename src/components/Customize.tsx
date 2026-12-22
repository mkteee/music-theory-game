import { useMemo, useState } from 'react';
import type { FilterId, QuestionFilter } from '../theory/filter';
import { cleanFilter, countQuestions, FILTER_GROUPS, filterProblem, isFiltered } from '../theory/filterGroups';
import { getTopic, type TopicId } from '../theory/questions';
import { ChipGroup } from './ChipGroup';

interface Props {
  topicId: TopicId;
  /** The choice made last time. */
  initial: QuestionFilter;
  onStart: (filter: QuestionFilter) => void;
  onExit: () => void;
}

export function Customize({ topicId, initial, onStart, onExit }: Props) {
  const [filter, setFilter] = useState(initial);
  const problem = filterProblem(topicId, filter);
  const count = useMemo(() => countQuestions(topicId, filter), [topicId, filter]);

  const toggle = (group: FilterId, option: string) => {
    const chosen = filter[group] ?? [];
    const next = chosen.includes(option) ? chosen.filter((o) => o !== option) : [...chosen, option];
    setFilter(cleanFilter(topicId, { ...filter, [group]: next }));
  };

  return (
    <section className="card customize">
      <button type="button" className="back" onClick={onExit}>
        ← Topics
      </button>
      <h2 className="prompt">Customize: {getTopic(topicId).title}</h2>
      <p className="muted">Pick what you want to train. A group without a pick stays mixed.</p>
      {(FILTER_GROUPS[topicId] ?? []).map(({ id, label, options }) => (
        <ChipGroup key={id} label={label} options={options} chosen={filter[id] ?? []} onToggle={(option) => { toggle(id, option); }} />
      ))}
      <p className="muted" role="status">
        {problem ??
          (count < 5
            ? `Only ${count} different question${count === 1 ? ' fits' : 's fit'}, so ${count === 1 ? 'it' : 'they'} will repeat. A wider choice teaches you more.`
            : '')}
      </p>
      <div className="row">
        <button type="button" className="primary" disabled={problem !== null} onClick={() => { onStart(filter); }}>
          Start round
        </button>
        <button type="button" disabled={!isFiltered(filter)} onClick={() => { setFilter({}); }}>
          Reset
        </button>
      </div>
    </section>
  );
}
