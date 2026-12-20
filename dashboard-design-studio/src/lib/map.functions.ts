// Server function for the map page: live rating statistics per visitor country from `visits`,
// joined with the coordinates stored in `countries` (../scripts/seed_country_geo.py).
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { PRIOR, type CountryStat, type MapData } from "./map-model";

type Row = {
  _id: string;
  visits: number;
  users: number[];
  sum: number;
  satisfied: number;
  stars: number[];
  geo: { location: { coordinates: [number, number] }; continent: string | null }[];
};

const CACHE_MS = 10 * 60 * 1000;
const cache = new Map<string, { at: number; data: MapData }>();

export const getMapData = createServerFn({ method: "GET" })
  .inputValidator((input: unknown) =>
    z.object({ year: z.number().int().optional(), mode: z.string().max(20).optional() }).parse(input ?? {}),
  )
  .handler(async ({ data: f }): Promise<MapData> => {
    const key = JSON.stringify(f);
    const hit = cache.get(key);
    if (hit && Date.now() - hit.at < CACHE_MS) return hit.data;

    const { getDb } = await import("./tourism-db.server");
    const db = await getDb();
    const match: Record<string, unknown> = {};
    if (f.year !== undefined) match["visit.year"] = f.year;
    if (f.mode) match["visit.mode"] = f.mode;

    const [rows, years] = await Promise.all([
      db
        .collection("visits")
        .aggregate<Row>([
          { $match: match },
          {
            $group: {
              _id: "$user.country",
              visits: { $sum: 1 },
              users: { $addToSet: "$user.id" },
              sum: { $sum: "$rating" },
              satisfied: { $sum: { $cond: [{ $gte: ["$rating", 4] }, 1, 0] } },
              ratings: { $push: "$rating" },
            },
          },
          {
            $project: {
              visits: 1,
              users: 1,
              sum: 1,
              satisfied: 1,
              stars: { $map: { input: [1, 2, 3, 4, 5], as: "s", in: { $size: { $filter: { input: "$ratings", cond: { $eq: ["$$this", "$$s"] } } } } } },
            },
          },
          { $lookup: { from: "countries", localField: "_id", foreignField: "_id", as: "geo" } },
        ])
        .toArray(),
      db.collection("visits").distinct("visit.year") as Promise<number[]>,
    ]);

    const totalVisits = rows.reduce((s, r) => s + r.visits, 0);
    const globalAvg = totalVisits ? rows.reduce((s, r) => s + r.sum, 0) / totalVisits : 0;
    const countries: CountryStat[] = [];
    const missingCoordinates: string[] = [];
    for (const r of rows) {
      const g = r.geo[0];
      if (!r._id) continue;
      if (!g) {
        missingCoordinates.push(r._id);
        continue;
      }
      const [lng, lat] = g.location.coordinates;
      countries.push({
        country: r._id,
        lat,
        lng,
        continent: g.continent,
        visits: r.visits,
        visitors: r.users.length,
        avg: r.sum / r.visits,
        adjusted: (r.sum + PRIOR * globalAvg) / (r.visits + PRIOR),
        satisfaction: (r.satisfied / r.visits) * 100,
        stars: r.stars as CountryStat["stars"],
      });
    }
    countries.sort((a, b) => b.visits - a.visits);
    const data: MapData = { countries, missingCoordinates, globalAvg, filters: f, years: years.sort((a, b) => a - b) };
    if (cache.size >= 50) cache.delete(cache.keys().next().value!);
    cache.set(key, { at: Date.now(), data });
    return data;
  });

// ---- Search and city lookup -----------------------------------------------------------------

export type PlaceHit = { kind: "country" | "city"; name: string; country: string; visits: number };
export type CityStat = {
  city: string;
  country: string;
  lat: number;
  lng: number;
  visits: number;
  visitors: number;
  avg: number;
  satisfaction: number;
};

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Countries and visitor cities whose name starts with `q` (or contains it), busiest first. */
export const searchPlaces = createServerFn({ method: "GET" })
  .inputValidator((input: unknown) => z.object({ q: z.string().trim().min(2).max(60) }).parse(input))
  .handler(async ({ data }): Promise<PlaceHit[]> => {
    const { getDb } = await import("./tourism-db.server");
    const db = await getDb();
    const re = new RegExp(escapeRegex(data.q), "i");
    const [countries, cities] = await Promise.all([
      db
        .collection("visits")
        .aggregate<{ _id: string; visits: number }>([
          { $match: { "user.country": re } },
          { $group: { _id: "$user.country", visits: { $sum: 1 } } },
          { $sort: { visits: -1 } },
          { $limit: 4 },
        ])
        .toArray(),
      db
        .collection("visits")
        .aggregate<{ _id: { city: string; country: string }; visits: number }>([
          { $match: { "user.city": re } },
          { $group: { _id: { city: "$user.city", country: "$user.country" }, visits: { $sum: 1 } } },
          { $sort: { visits: -1 } },
          { $limit: 8 },
        ])
        .toArray(),
    ]);
    return [
      ...countries.map((c) => ({ kind: "country" as const, name: c._id, country: c._id, visits: c.visits })),
      ...cities.map((c) => ({ kind: "city" as const, name: c._id.city, country: c._id.country, visits: c.visits })),
    ];
  });

type CityGeo = { _id: string; city: string; country: string; location: { type: "Point"; coordinates: [number, number] } | null };

/**
 * Coordinates and live statistics of one visitor city. Coordinates come from the `cities`
 * collection; a city looked up for the first time is geocoded once with OpenStreetMap
 * Nominatim and stored there, so the map never asks twice for the same city.
 */
export const locateCity = createServerFn({ method: "GET" })
  .inputValidator((input: unknown) =>
    z.object({ city: z.string().trim().min(1).max(80), country: z.string().trim().min(1).max(80) }).parse(input),
  )
  .handler(async ({ data }): Promise<CityStat> => {
    const { getDb } = await import("./tourism-db.server");
    const db = await getDb();
    const [stats] = await db
      .collection("visits")
      .aggregate<{ visits: number; users: number[]; avg: number; satisfied: number }>([
        { $match: { "user.city": data.city, "user.country": data.country } },
        {
          $group: {
            _id: null,
            visits: { $sum: 1 },
            users: { $addToSet: "$user.id" },
            avg: { $avg: "$rating" },
            satisfied: { $sum: { $cond: [{ $gte: ["$rating", 4] }, 1, 0] } },
          },
        },
      ])
      .toArray();
    if (!stats) throw new Error(`Aucun visiteur de ${data.city} (${data.country}) dans la base.`);

    const cities = db.collection<CityGeo>("cities");
    const id = `${data.city}|${data.country}`;
    let geo = await cities.findOne({ _id: id });
    if (!geo) {
      const url = new URL("https://nominatim.openstreetmap.org/search");
      url.search = new URLSearchParams({ city: data.city, country: data.country, format: "jsonv2", limit: "1", "accept-language": "en" }).toString();
      const res = await fetch(url, { headers: { "User-Agent": "tourism-dashboard-city-geocoder/1.0" }, signal: AbortSignal.timeout(15_000) });
      if (!res.ok) throw new Error("Le service de géolocalisation OpenStreetMap ne répond pas, réessayez.");
      const [hit] = (await res.json()) as { lat: string; lon: string }[];
      geo = {
        _id: id,
        city: data.city,
        country: data.country,
        location: hit ? { type: "Point", coordinates: [Number(hit.lon), Number(hit.lat)] } : null,
      };
      await cities.updateOne({ _id: id }, { $set: { ...geo, source: "OpenStreetMap Nominatim", geocoded_at: new Date() } }, { upsert: true });
    }
    if (!geo.location) throw new Error(`OpenStreetMap ne connaît pas la ville ${data.city} (${data.country}).`);
    const [lng, lat] = geo.location.coordinates;
    return {
      city: data.city,
      country: data.country,
      lat,
      lng,
      visits: stats.visits,
      visitors: stats.users.length,
      avg: stats.avg,
      satisfaction: (stats.satisfied / stats.visits) * 100,
    };
  });

/** The busiest visitor cities of a country (for the country detail panel). */
export const topCities = createServerFn({ method: "GET" })
  .inputValidator((input: unknown) => z.object({ country: z.string().trim().min(1).max(80) }).parse(input))
  .handler(async ({ data }) => {
    const { getDb } = await import("./tourism-db.server");
    const db = await getDb();
    return db
      .collection("visits")
      .aggregate<{ city: string; visits: number; avg: number }>([
        { $match: { "user.country": data.country, "user.city": { $nin: [null, "", "-"] } } },
        { $group: { _id: "$user.city", visits: { $sum: 1 }, avg: { $avg: "$rating" } } },
        { $sort: { visits: -1 } },
        { $limit: 6 },
        { $project: { _id: 0, city: "$_id", visits: 1, avg: 1 } },
      ])
      .toArray();
  });
