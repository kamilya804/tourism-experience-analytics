import { createServerFn } from "@tanstack/react-start";
import type { Document } from "mongodb";
import { z } from "zod";

const filterSchema = z.object({
  year: z.number().int().optional(),
  continent: z.string().optional(),
  country: z.string().optional(),
  mode: z.string().optional(),
});

export const getVisitors = createServerFn({ method: "GET" })
  .inputValidator((input: unknown) =>
    filterSchema.parse(input ?? {})
  )
  .handler(async ({ data: filters }) => {
    const { getDb } = await import("./tourism-db.server");
    const db = await getDb();
    const col = db.collection("visits");

    const match: Document = {};

    if (filters.year)
      match["visit.year"] = filters.year;

    if (filters.continent)
      match["user.continent"] = filters.continent;

    if (filters.country)
      match["user.country"] = filters.country;

    if (filters.mode)
      match["visit.mode"] = filters.mode;

    const breakdown = (field: string, limit = 1000) => [
      {
        $group: {
          _id: `$${field}`,
          visits: { $sum: 1 },
          users: { $addToSet: "$user.id" },
          avgRating: { $avg: "$rating" },
        },
      },
      {
        $project: {
          _id: 0,
          name: { $toString: "$_id" },
          visits: 1,
          visitors: { $size: "$users" },
          avgRating: { $round: ["$avgRating", 2] },
        },
      },
      { $sort: { visitors: -1 } },
      { $limit: limit },
    ];

    const [result] = await col.aggregate([
      { $match: match },
      {
        $facet: {
          totals: [
            {
              $group: {
                _id: null,
                visits: { $sum: 1 },
                users: { $addToSet: "$user.id" },
                avgRating: { $avg: "$rating" },
                satisfied: {
                  $sum: {
                    $cond: [
                      { $gte: ["$rating", 4] },
                      1,
                      0,
                    ],
                  },
                },
              },
            },
            {
              $project: {
                _id: 0,
                visits: 1,
                visitors: { $size: "$users" },
                avgRating: { $round: ["$avgRating", 2] },
                satisfaction: {
                  $round: [
                    {
                      $multiply: [
                        { $divide: ["$satisfied", "$visits"] },
                        100,
                      ],
                    },
                    1,
                  ],
                },
              },
            },
          ],

          byCountry: breakdown("user.country"),
          byContinent: breakdown("user.continent"),
          byMode: breakdown("visit.mode"),

          timeline: [
            ...breakdown("visit.year"),
            { $sort: { name: 1 } },
          ],

          frequency: [
            {
              $group: {
                _id: "$user.id",
                visits: { $sum: 1 },
              },
            },
            {
              $bucket: {
                groupBy: "$visits",
                boundaries: [1, 2, 3, 6, 11],
                default: "11+",
                output: {
                  visitors: { $sum: 1 },
                },
              },
            },
          ],

          countryMode: [
            {
              $group: {
                _id: {
                  country: "$user.country",
                  mode: "$visit.mode",
                },
                visits: { $sum: 1 },
              },
            },
            {
              $project: {
                _id: 0,
                country: "$_id.country",
                mode: "$_id.mode",
                visits: 1,
              },
            },
          ],
        },
      },
    ]).toArray();

    const [years, continents, countries, modes] =
      await Promise.all([
        col.distinct("visit.year"),
        col.distinct("user.continent"),
        col.distinct("user.country"),
        col.distinct("visit.mode"),
      ]);

    const totals = result?.totals?.[0] ?? {
      visits: 0,
      visitors: 0,
      avgRating: 0,
      satisfaction: 0,
    };

    return {
      totals: {
        ...totals,
        visitsPerVisitor: totals.visitors
          ? Number(
              (totals.visits / totals.visitors).toFixed(2)
            )
          : 0,
      },
      byCountry: (result?.byCountry ?? []).slice(0, 10),
      allCountries: result?.byCountry ?? [],
      byContinent: result?.byContinent ?? [],
      byMode: result?.byMode ?? [],
      timeline: result?.timeline ?? [],
      frequency: result?.frequency ?? [],
      countryMode: result?.countryMode ?? [],
      options: {
        years: years.sort((a, b) => a - b),
        continents: continents.filter(Boolean).sort(),
        countries: countries.filter(Boolean).sort(),
        modes: modes.filter(Boolean).sort(),
      },
    };
  });
