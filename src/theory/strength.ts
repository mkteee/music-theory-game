export const MAX_STRENGTH = 5;

/** Item name → strength (0 = just missed … MAX_STRENGTH = solid). Items never asked are absent. */
export type Strengths = Readonly<Record<string, number>>;
