// Server function for the "Rapports" page. One $facet over `visits` returns every breakdown
// for the active filters. Each dimension's breakdown ignores the filter on that dimension
// (cross-filtering, as in Power BI): with "Familles" selected, the mode chart still shows
// every mode with Familles highlighted, while all the other charts count family visits only.
import { createServerFn } from "@tanstack/react-start";
import type { Document } from "mongodb";
import { filtersOf, parseSearch, type Agg, type FilterKey, type Report, type ReportFilters, type Row } from "./report-model";

const field: Record<FilterKey, string> = {
  year: "visit.year",
  mode: "visit.mode",
  country: "user.country",
  type: "attraction.type",
};

/** $match for the filters, optionally leaving one dimension out. */
function match(filters: ReportFilters, except?: FilterKey): Document {
  const m: Document = {};
  for (const k of Object.keys(field) as FilterKey[]) {
    const v = filters[k];
    if (v !== undefined && k !== except) m[field[k]] = v;
  }
  return { $match: m };
}

// Raw sums; every measure (visitors, average rating, satisfaction…) is derived from them.
const sums = {
  visits: { $sum: 1 },
  users: { $addToSet: "$user.id" },
  ratingSum: { $sum: "$rating" },
  satisfied: { $sum: { $cond: [{ $gte: ["$rating", 4] }, 1, 0] } },
};
const toRow = {
  _id: 0,
  key: { $toString: "$_id" },
  visits: 1,
  visitors: { $size: "$users" },
  ratingSum: 1,
  satisfied: 1,
};

function breakdown(f: ReportFilters, by: string | null, opts: { except?: FilterKey; limit?: number; sort?: Document; extra?: Document } = {}) {
  return [
    match(f, opts.except),
    { $group: { _id: by && `$${by}`, ...sums, ...opts.extra } },
    { $sort: opts.sort ?? { visits: -1 } },
    ...(opts.limit ? [{ $limit: opts.limit }] : []),
    { $project: { ...toRow, ...Object.fromEntries(Object.keys(opts.extra ?? {}).map((k) => [k, 1])) } },
  ];
}

const EMPTY: Agg = { visits: 0, visitors: 0, ratingSum: 0, satisfied: 0 };
const asAgg = (r: Row | undefined): Agg =>
  r ? { visits: r.visits, visitors: r.visitors, ratingSum: r.ratingSum, satisfied: r.satisfied } : EMPTY;

// Historical data does not change while the app runs: cache per filter combination.
const CACHE_MS = 10 * 60 * 1000;
const cache = new Map<string, { at: number; data: Report }>();
let optionsCache: { at: number; data: Report["options"] } | undefined;

async function visitsCollection() {
  const { getDb } = await import("./tourism-db.server");
  return (await getDb()).collection("visits");
}

/** Values offered in the filter menus (independent of the active filters). */
async function loadOptions(): Promise<Report["options"]> {
  if (optionsCache && Date.now() - optionsCache.at < CACHE_MS) return optionsCache.data;
  type Count<K> = { _id: K; count: number };
  const [o] = await (await visitsCollection())
    .aggregate<{ years: Count<number>[]; countries: Count<string>[]; types: Count<string>[] }>([
      {
        $facet: {
          years: [{ $sortByCount: "$visit.year" }],
          countries: [{ $sortByCount: "$user.country" }, { $limit: 20 }],
          types: [{ $sortByCount: "$attraction.type" }],
        },
      },
    ])
    .toArray();
  const data = {
    // 2020-2022 hold only a few hundred visits each: too few to read a monthly curve.
    years: (o?.years ?? []).filter((y) => y.count >= 1000).map((y) => y._id).sort((a, b) => a - b),
    countries: (o?.countries ?? []).map((c) => c._id).sort((a, b) => a.localeCompare(b)),
    types: (o?.types ?? []).map((t) => t._id),
  };
  optionsCache = { at: Date.now(), data };
  return data;
}

type Facets = Record<"totals" | "byMode" | "byCountry" | "byType" | "timeline", Row[]> & {
  topAttractions: (Row & { type: string })[];
};

export const getReport = createServerFn({ method: "GET" })
  .inputValidator((input: unknown) => filtersOf(parseSearch((input ?? {}) as Record<string, unknown>)))
  .handler(async ({ data: f }): Promise<Report> => {
    const cacheKey = JSON.stringify(f);
    const hit = cache.get(cacheKey);
    if (hit && Date.now() - hit.at < CACHE_MS) return hit.data;

    const col = await visitsCollection();
    const [facets, previous, options] = await Promise.all([
      col
        .aggregate<Facets>(
          [
            {
              $facet: {
                totals: breakdown(f, null),
                byMode: breakdown(f, "visit.mode", { except: "mode" }),
                byCountry: breakdown(f, "user.country", { except: "country", limit: 8 }),
                byType: breakdown(f, "attraction.type", { except: "type", limit: 8 }),
                // Months of the selected year, otherwise one point per year.
                timeline: breakdown(f, f.year ? "visit.month" : "visit.year", { sort: { _id: 1 } }),
                topAttractions: breakdown(f, "attraction.name", { limit: 30, extra: { type: { $first: "$attraction.type" } } }),
              },
            },
          ],
          { allowDiskUse: true },
        )
        .toArray()
        .then((r) => r[0]!),
      f.year
        ? col
            .aggregate<Row>(breakdown({ ...f, year: f.year - 1 }, null))
            .toArray()
            .then((r) => asAgg(r[0]))
        : Promise.resolve(null),
      loadOptions(),
    ]);

    const data: Report = {
      filters: f,
      totals: asAgg(facets.totals[0]),
      previous: previous?.visits ? previous : null,
      byMode: facets.byMode,
      byCountry: facets.byCountry,
      byType: facets.byType,
      timeline: facets.timeline,
      topAttractions: facets.topAttractions,
      options,
    };
    if (cache.size >= 100) cache.delete(cache.keys().next().value!);
    cache.set(cacheKey, { at: Date.now(), data });
    return data;
  });
