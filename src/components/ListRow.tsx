import { useId, type ReactNode } from 'react';
import { SpeakerRing } from './Ring';

interface Props {
  title: string;
  status: ReactNode;
  /** How well it is known, 0 to 1. */
  mastery: number;
  /** Set while it can't be started yet. */
  unlockLevel?: number | undefined;
  open: boolean;
  onToggle: () => void;
  onStart: () => void;
  /** Shown when open. */
  children: ReactNode;
}

const Chevron = () => (
  <svg className="chevron" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
    <path d="M3 5.5 8 10.5 13 5.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

/** One line of the home screen: a tap starts it, the arrow opens the rest. Locked ones only open. */
export function ListRow({ title, status, mastery, unlockLevel, open, onToggle, onStart, children }: Props) {
  const detailsId = useId();
  const toggle = { 'aria-expanded': open, 'aria-controls': open ? detailsId : undefined, onClick: onToggle };
  return (
    <div className={unlockLevel === undefined ? 'topic' : 'topic locked'}>
      {unlockLevel === undefined ? (
        <div className="topic-row">
          <button type="button" className="topic-start" onClick={onStart}>
            <SpeakerRing value={mastery} />
            <span className="topic-text">
              <strong>{title}</strong>
              <span className="topic-meta">{status}</span>
            </span>
          </button>
          <button type="button" className="topic-more" aria-label={`More: ${title}`} {...toggle}>
            <Chevron />
          </button>
        </div>
      ) : (
        <button type="button" className="topic-start" {...toggle}>
          <SpeakerRing value={0} small />
          <span className="topic-text">{title}</span>
          <span className="topic-meta">Level {unlockLevel}</span>
          <Chevron />
        </button>
      )}
      {open && (
        <div className="topic-details" id={detailsId}>
          {children}
        </div>
      )}
    </div>
  );
}
