// Report model shared by the server function and the page: filters, measures, formatting,
// axis scales and the automatic insights. Components only lay things out.
import { fmt, fmtRating, modeLabels, monthsShort } from "./dashboard-data";

// ---- Filters (kept in the URL: /rapports?year=2019&mode=Family&m=rating) -------------------

export const filterKeys = ["year", "mode", "country", "type"] as const;
export type FilterKey = (typeof filterKeys)[number];
export type ReportFilters = { year?: number; mode?: string; country?: string; type?: string };
export type MeasureKey = "visitors" | "visits" | "rating" | "satisfaction";
export type ReportSearch = ReportFilters & { m?: MeasureKey };

const measureKeys: MeasureKey[] = ["visitors", "visits", "rating", "satisfaction"];
const text = (v: unknown) => (typeof v === "string" && v.trim() && v.length <= 80 ? v.trim() : undefined);

/** Parses untrusted search params; anything malformed is dropped rather than rejected. */
export function parseSearch(raw: Record<string, unknown>): ReportSearch {
  const out: ReportSearch = {};
  const year = Number(raw["year"]);
  if (Number.isInteger(year) && year >= 1990 && year <= 2100) out.year = year;
  for (const k of ["mode", "country", "type"] as const) {
    const v = text(raw[k]);
    if (v) out[k] = v;
  }
  const m = raw["m"];
  if (typeof m === "string" && (measureKeys as string[]).includes(m)) out.m = m as MeasureKey;
  return out;
}

export const filtersOf = ({ m: _m, ...filters }: ReportSearch): ReportFilters => filters;

/** Returns a copy of `search` with `key` set, or removed when `value` is undefined. */
export function withParam<K extends keyof ReportSearch>(search: ReportSearch, key: K, value: ReportSearch[K] | undefined): ReportSearch {
  const next: ReportSearch = { ...search };
  if (value === undefined) delete next[key];
  else next[key] = value;
  return next;
}

export const filterLabel = (key: FilterKey, value: string | number) =>
  key === "mode" ? (modeLabels[String(value)] ?? String(value)) : String(value);

// ---- Aggregates -----------------------------------------------------------------------------

/** Raw sums from MongoDB; every measure is derived from these. */
export type Agg = { visits: number; visitors: number; ratingSum: number; satisfied: number };
export type Row = Agg & { key: string };

export type Report = {
  filters: ReportFilters;
  totals: Agg;
  previous: Agg | null; // same filters, previous year (only when a year is selected)
  byMode: Row[];
  byCountry: Row[];
  byType: Row[];
  /** Months of the selected year, or years when no year is selected. */
  timeline: Row[];
  topAttractions: (Row & { type: string })[];
  options: { years: number[]; countries: string[]; types: string[] };
};

// ---- Measures -------------------------------------------------------------------------------

/** Below this many visits a rating or satisfaction rate is too noisy to rank. */
export const MIN_SAMPLE = 50;

export type Measure = {
  key: MeasureKey;
  label: string;
  /** Rates (average, %) are not additive: they cannot be shares of a whole. */
  rate: boolean;
  value: (a: Agg) => number;
  /** Full form ("4,16 / 5") and short form for axes and bars ("4,16"). */
  format: (n: number) => string;
  short: (n: number) => string;
  /** Fixed axis maximum for rates, otherwise computed from the data. */
  max?: number;
  /** How to read a change between two periods. */
  delta: (now: number, before: number) => string;
};

const pct = (now: number, before: number) => {
  if (!before) return "—";
  const d = ((now - before) / before) * 100;
  return `${d >= 0 ? "+" : ""}${d.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} %`;
};

export const measures: Measure[] = [
  { key: "visitors", label: "Visiteurs", rate: false, value: (a) => a.visitors, format: fmt, short: fmt, delta: pct },
  { key: "visits", label: "Visites", rate: false, value: (a) => a.visits, format: fmt, short: fmt, delta: pct },
  {
    key: "rating",
    label: "Note moyenne",
    rate: true,
    value: (a) => (a.visits ? a.ratingSum / a.visits : 0),
    format: (n) => `${fmtRating(n)} / 5`,
    short: fmtRating,
    max: 5,
    delta: (now, before) => {
      const d = now - before;
      return `${d >= 0 ? "+" : "−"}${fmtRating(Math.abs(d))} pt`;
    },
  },
  {
    key: "satisfaction",
    label: "Satisfaction",
    rate: true,
    value: (a) => (a.visits ? (a.satisfied / a.visits) * 100 : 0),
    format: (n) => `${Math.round(n)} %`,
    short: (n) => `${Math.round(n)} %`,
    max: 100,
    delta: (now, before) => {
      const d = Math.round(now - before);
      return `${d >= 0 ? "+" : "−"}${Math.abs(d)} pts`;
    },
  },
];

export const measureOf = (key: MeasureKey | undefined) => measures.find((m) => m.key === key) ?? measures[1]!;

/** Rows a measure can be shown for: rates need enough visits to mean something. */
export const reliable = <R extends Agg>(m: Measure, rows: R[]): R[] => (m.rate ? rows.filter((r) => r.visits >= MIN_SAMPLE) : rows);

/** Rounds a maximum up to a readable axis end (1, 2, 2.5, 5 × 10^n). */
export function axisMax(m: Measure, values: number[]) {
  if (m.max) return m.max;
  const v = Math.max(0, ...values);
  if (v === 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  return ([1, 2, 2.5, 5, 10].find((s) => s * p >= v) ?? 10) * p;
}

export const periodLabel = (key: string, year: number | undefined) =>
  year ? `${monthsShort[Number(key) - 1]} ${year}` : key;

// ---- Insights -------------------------------------------------------------------------------

export type Insight = { title: string; text: string };

const best = (rows: Row[], f: (r: Row) => number) => [...rows].sort((a, b) => f(b) - f(a))[0];
const worst = (rows: Row[], f: (r: Row) => number) => [...rows].sort((a, b) => f(a) - f(b))[0];

/** Short findings computed from the current (filtered) report. */
export function insights(r: Report, m: Measure): Insight[] {
  const out: Insight[] = [];
  const rating = measureOf("rating");
  const sat = measureOf("satisfaction");
  const visits = measureOf("visits");

  if (r.previous) {
    const now = m.value(r.totals);
    const before = m.value(r.previous);
    out.push({
      title: `${m.label} vs ${r.filters.year! - 1}`,
      text: `${m.format(now)} contre ${m.format(before)} (${m.delta(now, before)}).`,
    });
  }

  // byMode ignores the mode filter (cross-filtering), so shares are taken over all modes.
  const topMode = best(r.byMode, visits.value);
  const modeVisits = r.byMode.reduce((s, x) => s + x.visits, 0);
  if (topMode && modeVisits)
    out.push({
      title: "Profil dominant",
      text: `${filterLabel("mode", topMode.key)} : ${Math.round((topMode.visits / modeVisits) * 100)} % des visites, note ${rating.short(rating.value(topMode))}.`,
    });

  const countries = reliable(rating, r.byCountry);
  const hi = best(countries, rating.value);
  const lo = worst(countries, rating.value);
  if (hi && lo && hi.key !== lo.key)
    out.push({
      title: "Écart entre pays",
      text: `${hi.key} note ${rating.short(rating.value(hi))}, ${lo.key} ${rating.short(rating.value(lo))} (au moins ${MIN_SAMPLE} visites).`,
    });

  const types = reliable(sat, r.byType);
  const tHi = best(types, sat.value);
  const tLo = worst(types, sat.value);
  if (tHi && tLo && tHi.key !== tLo.key)
    out.push({
      title: "Type le plus apprécié",
      text: `${tHi.key} : ${sat.short(sat.value(tHi))} de satisfaits, contre ${sat.short(sat.value(tLo))} pour ${tLo.key}.`,
    });

  const timeline = reliable(m, r.timeline);
  const peak = best(timeline, m.value);
  if (peak)
    out.push({
      title: m.rate ? "Meilleure période" : "Période de pointe",
      text: `${periodLabel(peak.key, r.filters.year)} : ${m.format(m.value(peak))}.`,
    });

  return out;
}
