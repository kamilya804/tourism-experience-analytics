// Map of visitor countries: rating classes shared by the server function and the page.

export type Band = "green" | "yellow" | "red" | "gray";
export type Scale = "absolute" | "relative";

export type CountryStat = {
  country: string;
  lat: number;
  lng: number;
  continent: string | null;
  visits: number;
  visitors: number;
  avg: number; // raw average rating
  adjusted: number; // average pulled toward the global mean when visits are few
  satisfaction: number; // share of visits rated 4 or 5, in %
  stars: [number, number, number, number, number]; // visits rated 1..5
};

export type MapData = {
  countries: CountryStat[];
  missingCoordinates: string[];
  globalAvg: number;
  filters: { year?: number | undefined; mode?: string | undefined };
  years: number[];
};

/**
 * Prior weight of the adjusted average: a country with n visits is averaged with PRIOR
 * virtual visits at the global mean. 1 visit at 5/5 no longer outranks 2 000 visits at 4.4.
 */
export const PRIOR = 10;
/** Below this, a country is shown in grey: too few visits to classify. */
export const MIN_VISITS = 5;

export const bandColors: Record<Band, string> = { green: "#16a34a", yellow: "#eab308", red: "#dc2626", gray: "#9ca3af" };

export type Thresholds = { green: number; yellow: number };

/** Absolute scale asked for (4-5 green, 2-4 yellow, 0-2 red) or terciles of the data. */
export function thresholds(scale: Scale, countries: CountryStat[]): Thresholds {
  if (scale === "absolute") return { green: 4, yellow: 2 };
  const values = countries.filter((c) => c.visits >= MIN_VISITS).map((c) => c.adjusted).sort((a, b) => a - b);
  if (values.length < 3) return { green: 4, yellow: 2 };
  const q = (p: number) => values[Math.min(values.length - 1, Math.floor(p * values.length))]!;
  return { green: q(2 / 3), yellow: q(1 / 3) };
}

export function bandOf(c: Pick<CountryStat, "visits" | "adjusted">, t: Thresholds): Band {
  if (c.visits < MIN_VISITS) return "gray";
  if (c.adjusted >= t.green) return "green";
  if (c.adjusted >= t.yellow) return "yellow";
  return "red";
}

export const bandLabel = (b: Band, t: Thresholds) =>
  ({
    green: `≥ ${t.green.toFixed(2).replace(".", ",")}`,
    yellow: `${t.yellow.toFixed(2).replace(".", ",")} – ${t.green.toFixed(2).replace(".", ",")}`,
    red: `< ${t.yellow.toFixed(2).replace(".", ",")}`,
    gray: `moins de ${MIN_VISITS} visites`,
  })[b];
