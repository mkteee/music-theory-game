/** Notes, chords (F♯m, G♯dim) and numerals (VI, ii°), but not words like "minor". */
const MUSICAL = /^([A-G][♭♯]?(m|dim|°)?|[iv]+°?|[IV]+)$/;

/** "G♯ A B" → parts with the separators in between, so joining them gives the text back. */
const partsOf = (option: string) => option.split(/( – | )/);

/**
 * The parts of an option, marking where it differs from another one: in "G♯ A B" and "G♯ A♯ B" only
 * the 2nd note. Null if the options aren't lists of notes or chords, or have nothing in common.
 */
export function compareNotes(option: string, other: string): { text: string; differs: boolean }[] | null {
  const parts = partsOf(option);
  const others = partsOf(other);
  const isList = (list: readonly string[]) => list.length >= 5 && list.every((p, i) => i % 2 === 1 || MUSICAL.test(p));
  if (parts.length !== others.length || !isList(parts) || !isList(others)) return null;
  const result = parts.map((text, i) => ({ text, differs: text !== others[i] }));
  return result.some((p, i) => i % 2 === 0 && !p.differs) ? result : null;
}
