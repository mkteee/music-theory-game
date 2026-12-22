import type { ReactNode } from 'react';

interface Props {
  /** 0 to 1. */
  value: number;
  /** Diameter and line width in pixels. */
  size: number;
  line: number;
  className?: string;
  /** Drawn in the middle, in a 100 × 100 box. */
  children?: ReactNode;
}

/** A progress ring. Decorative: say the same in text next to it. */
export function Ring({ value, size, line, className = '', children }: Props) {
  const width = (line / size) * 100;
  const circle = { cx: 50, cy: 50, r: 50 - width / 2, fill: 'none', strokeWidth: width };
  return (
    <svg className={`ring ${className}`} width={size} height={size} viewBox="0 0 100 100" aria-hidden="true">
      <circle className="ring-track" {...circle} />
      {value > 0 && (
        <circle
          className="ring-value"
          {...circle}
          pathLength={100}
          strokeDasharray={`${Math.min(value, 1) * 100} 100`}
          strokeLinecap="round"
          transform="rotate(-90 50 50)"
        />
      )}
      {children}
    </svg>
  );
}

/** The subwoofer from the app icon, with the progress as its surround. */
export const SpeakerRing = ({ value, small = false }: { value: number; small?: boolean }) => (
  <Ring value={value} size={small ? 26 : 36} line={small ? 2 : 3}>
    <circle className="ring-cone" cx={50} cy={50} r={26} />
    <circle className="ring-cap" cx={50} cy={50} r={11} />
  </Ring>
);
