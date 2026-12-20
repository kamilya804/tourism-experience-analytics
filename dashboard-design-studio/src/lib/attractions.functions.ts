import { createServerFn } from "@tanstack/react-start";
import type { Document } from "mongodb";
import { z } from "zod";

const filterSchema = z.object({
  year: z.number().int().optional(),
  type: z.string().optional(),
  city: z.string().optional(),
  mode: z.string().optional(),
});

export const getAttractions = createServerFn({ method: "GET" })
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

    if (filters.type)
      match["attraction.type"] = filters.type;

    if (filters.mode)
      match["visit.mode"] = filters.mode;

    // Join attraction metadata to obtain the city.
    const base: Document[] = [
      { $match: match },
      {
        $lookup: {
          from: "attractions",
          localField: "attraction.id",
          foreignField: "_id",
          as: "details",
        },
      },
      {
        $unwind: {
          path: "$details",
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $addFields: {
          attractionCity: {
            $ifNull: ["$details.location.city", "Non renseignée"],
          },
        },
      },
    ];

    if (filters.city) {
      base.push({
        $match: {
          attractionCity: filters.city,
        },
      });
    }

    const metrics = {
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
    };

    const projection = {
      _id: 0,
      name: { $toString: "$_id" },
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
    };

    const breakdown = (field: string) => [
      {
        $group: {
          _id: `$${field}`,
          ...metrics,
        },
      },
      { $project: projection },
      { $sort: { visits: -1 } },
    ];

    const [result] = await col.aggregate([
      ...base,
      {
        $facet: {
          totals: [
            {
              $group: {
                _id: null,
                ...metrics,
                attractions: {
                  $addToSet: "$attraction.id",
                },
              },
            },
            {
              $project: {
                ...projection,
                attractionCount: {
                  $size: "$attractions",
                },
              },
            },
          ],

          attractions: [
            {
              $group: {
                _id: "$attraction.id",
                name: { $first: "$attraction.name" },
                type: { $first: "$attraction.type" },
                city: { $first: "$attractionCity" },
                ...metrics,
              },
            },
            {
              $project: {
                ...projection,
                id: { $toString: "$_id" },
                name: 1,
                type: 1,
                city: 1,
              },
            },
            { $sort: { visits: -1 } },
          ],

          byType: breakdown("attraction.type"),

          byCity: breakdown("attractionCity"),

          timeline: [
            ...breakdown(
              filters.year
                ? "visit.month"
                : "visit.year"
            ),
          ],

          seasonality: [
            {
              $group: {
                _id: {
                  attraction: "$attraction.name",
                  month: "$visit.month",
                },
                visits: { $sum: 1 },
              },
            },
            {
              $project: {
                _id: 0,
                attraction: "$_id.attraction",
                month: "$_id.month",
                visits: 1,
              },
            },
          ],

          profiles: [
            { $group: { _id: { id: "$attraction.id", country: "$user.country", mode: "$visit.mode" }, visits: { $sum: 1 } } },
            { $project: { _id: 0, id: { $toString: "$_id.id" }, country: "$_id.country", mode: "$_id.mode", visits: 1 } },
          ],
          ratings: [
            {
              $group: {
                _id: "$rating",
                visits: { $sum: 1 },
              },
            },
            {
              $project: {
                _id: 0,
                rating: "$_id",
                visits: 1,
              },
            },
            { $sort: { rating: 1 } },
          ],
        },
      },
    ], { allowDiskUse: true }).toArray();

    const totals = result?.totals?.[0] ?? {
      attractionCount: 0,
      visits: 0,
      visitors: 0,
      avgRating: 0,
      satisfaction: 0,
    };

    const attractions = result?.attractions ?? [];

    const maxVisits = Math.max(
      1,
      ...attractions.map((a) => a.visits)
    );

    // Composite score:
    // 40% popularity + 60% satisfaction.
    const scoredAttractions = attractions.map((a) => ({
      ...a,
      popularity: Number(
        ((a.visits / maxVisits) * 100).toFixed(1)
      ),
      score: Number(
        (
          0.4 * (a.visits / maxVisits) * 100 +
          0.6 * a.satisfaction
        ).toFixed(1)
      ),
    }));

    const ranked = [...scoredAttractions].sort(
      (a, b) => b.score - a.score
    );

    const [years, types, cities, modes] =
      await Promise.all([
        col.distinct("visit.year"),
        col.distinct("attraction.type"),
        db.collection("attractions")
          .distinct("location.city"),
        col.distinct("visit.mode"),
      ]);

    const timeline = (result?.timeline ?? []).sort(
      (a, b) => Number(a.name) - Number(b.name)
    );

    return {
      totals,
      attractions: scoredAttractions,
      ranked,
      byType: result?.byType ?? [],
      byCity: result?.byCity ?? [],
      timeline,
      seasonality: result?.seasonality ?? [],
      ratings: result?.ratings ?? [],
      profiles: result?.profiles ?? [],
      options: {
        years: years.sort((a, b) => a - b),
        types: types.filter(Boolean).sort(),
        cities: cities.filter(Boolean).sort(),
        modes: modes.filter(Boolean).sort(),
      },
    };
  });
