/** Local calendar day as YYYY-MM-DD. */
export function localDay(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

const DAY = 86_400_000;
// Counted in UTC, where every day has 24 hours.
const utc = (day: string) => Date.parse(`${day}T00:00:00Z`);

export const daysBetween = (fromDay: string, toDay: string): number => Math.round((utc(toDay) - utc(fromDay)) / DAY);

export const addDays = (day: string, days: number): string => new Date(utc(day) + days * DAY).toISOString().slice(0, 10);

/** Whether this is a day that exists, not just digits in the right places. */
export function isRealDay(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(utc(value))) return false;
  return addDays(value, 0) === value;
}
