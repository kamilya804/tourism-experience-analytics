// Server functions: everything the dashboard reads from or writes to MongoDB Atlas.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { Alert, Attraction, Dashboard, Message, Person, TourEvent, VisitMode } from "./dashboard-data";
import { fmt, fmtRating, visitModes } from "./dashboard-data";

type Analytics = Omit<Dashboard, "today" | "events" | "messages" | "alerts" | "stats"> & {
  stats: Omit<Dashboard["stats"], "upcomingEvents">;
};

// The 52 930 historical visits do not change while the app runs: aggregate them once
// every 10 minutes instead of on every page load.
let analyticsCache: { at: number; data: Analytics } | undefined;
const CACHE_MS = 10 * 60 * 1000;

const today = () => new Date().toISOString().slice(0, 10);

type Counted<K> = { _id: K; visits: number; satisfied: number };
type Facets = {
  totals: { visits: number; avg: number }[];
  satisfaction: Counted<{ year: number; half: 1 | 2 }>[];
  monthly: Counted<{ year: number; month: number }>[];
  topByMode: { _id: VisitMode; attraction: string; visits: number }[];
  latest: {
    _id: number;
    user: Person;
    attraction: { name: string };
    visit: { year: number; month: number; mode: VisitMode };
    rating: number;
  }[];
};
type AttractionDoc = {
  _id: number;
  name: string;
  type: string;
  location: { city: string };
  stats: { visits: number; avg_rating: number };
};
type UserDoc = { _id: number; location?: { city?: string | null; country: string } };

async function loadAnalytics(): Promise<Analytics> {
  if (analyticsCache && Date.now() - analyticsCache.at < CACHE_MS) return analyticsCache.data;
  const { getDb } = await import("./tourism-db.server");
  const db = await getDb();

  const [facets] = await db
    .collection("visits")
    .aggregate<Facets>([
      {
        $facet: {
          totals: [{ $group: { _id: null, visits: { $sum: 1 }, avg: { $avg: "$rating" } } }],
          satisfaction: [
            {
              $group: {
                _id: { year: "$visit.year", half: { $cond: [{ $lte: ["$visit.month", 6] }, 1, 2] } },
                visits: { $sum: 1 },
                satisfied: { $sum: { $cond: [{ $gte: ["$rating", 4] }, 1, 0] } },
              },
            },
            { $sort: { "_id.year": 1, "_id.half": 1 } },
          ],
          monthly: [
            {
              $group: {
                _id: { year: "$visit.year", month: "$visit.month" },
                visits: { $sum: 1 },
                satisfied: { $sum: { $cond: [{ $gte: ["$rating", 4] }, 1, 0] } },
              },
            },
            { $sort: { "_id.year": 1, "_id.month": 1 } },
          ],
          topByMode: [
            { $group: { _id: { mode: "$visit.mode", attraction: "$attraction.name" }, visits: { $sum: 1 } } },
            { $sort: { visits: -1 } },
            { $group: { _id: "$_id.mode", attraction: { $first: "$_id.attraction" }, visits: { $first: "$visits" } } },
          ],
          latest: [{ $sort: { "visit.year": -1, "visit.month": -1, _id: -1 } }, { $limit: 4 }],
        },
      },
    ])
    .toArray();

  if (!facets?.totals[0]) throw new Error("La collection visits est vide.");
  const totals = facets.totals[0];
  const [continents, attractions, visitors] = await Promise.all([
    db
      .collection("users")
      .aggregate<{ _id: string | null; visitors: number }>([{ $group: { _id: "$location.continent", visitors: { $sum: 1 } } }, { $sort: { visitors: -1 } }])
      .toArray(),
    db.collection<AttractionDoc>("attractions").find().toArray(),
    db.collection("users").estimatedDocumentCount(),
  ]);

  const data: Analytics = {
    stats: {
      visitors,
      visits: totals.visits,
      avgRating: Math.round(totals.avg * 100) / 100,
    },
    satisfaction: facets.satisfaction.map((r) => ({ ...r._id, visits: r.visits, satisfied: r.satisfied })),
    monthly: facets.monthly.map((r) => ({ ...r._id, visits: r.visits, satisfied: r.satisfied })),
    continents: continents.map((c) => ({ name: c._id ?? "-", visitors: c.visitors })),
    attractions: attractions
      .map(
        (a): Attraction => ({
          id: a._id,
          name: a.name,
          type: a.type,
          city: a.location.city,
          visits: a.stats.visits,
          avgRating: Math.round(a.stats.avg_rating * 100) / 100,
        }),
      )
      .sort((a, b) => b.visits - a.visits),
    topByMode: facets.topByMode
      .map((r) => ({ mode: r._id, attraction: r.attraction, visits: r.visits }))
      .sort((a, b) => visitModes.indexOf(a.mode) - visitModes.indexOf(b.mode)),
    latestVisits: facets.latest.map((v) => ({
      id: v._id,
      user: { id: v.user.id, city: v.user.city, country: v.user.country },
      attraction: v.attraction.name,
      mode: v.visit.mode,
      rating: v.rating,
      year: v.visit.year,
      month: v.visit.month,
    })),
  };
  analyticsCache = { at: Date.now(), data };
  return data;
}

function buildAlerts(a: Analytics, events: TourEvent[]): Alert[] {
  const alerts: Alert[] = [];
  const day = today();
  const todayCount = events.filter((e) => e.date === day).length;
  if (todayCount) {
    alerts.push({
      id: "today",
      level: "info",
      title: `${todayCount} événement${todayCount > 1 ? "s" : ""} aujourd'hui`,
      text: events
        .filter((e) => e.date === day)
        .map((e) => `${e.start} ${e.title}`)
        .join(" · "),
    });
  }
  for (const attr of a.attractions.filter((x) => x.visits >= 500 && x.avgRating < 3.7)) {
    alerts.push({
      id: `rating-${attr.id}`,
      level: "warning",
      title: `Satisfaction faible : ${attr.name}`,
      text: `Note moyenne ${fmtRating(attr.avgRating)}/5 sur ${fmt(attr.visits)} visites.`,
    });
  }
  const byYear = new Map<number, number>();
  for (const s of a.satisfaction) byYear.set(s.year, (byYear.get(s.year) ?? 0) + s.visits);
  const dense = [...byYear].filter(([, n]) => n >= 1000);
  if (dense.length > 1) {
    const [peakYear, peak] = dense.reduce((m, x) => (x[1] > m[1] ? x : m));
    const [lastYear, last] = dense[dense.length - 1]!;
    if (lastYear !== peakYear && last < peak) {
      alerts.push({
        id: "trend",
        level: "warning",
        title: "Fréquentation en baisse",
        text: `${fmt(last)} visites en ${lastYear} contre ${fmt(peak)} en ${peakYear} (${Math.round((last / peak - 1) * 100)} %).`,
      });
    }
  }
  return alerts;
}

const toPerson = (p: Person): Person => ({ id: p.id, city: p.city ?? null, country: p.country });

type EventDoc = Omit<TourEvent, "id" | "createdAt"> & { created_at: Date };
type MessageDoc = Omit<Message, "id" | "sentAt"> & { sent_at: Date };

export const getDashboard = createServerFn({ method: "GET" }).handler(async (): Promise<Dashboard> => {
  const analytics = await loadAnalytics();
  const { getDb } = await import("./tourism-db.server");
  const db = await getDb();
  const [eventDocs, messageDocs] = await Promise.all([
    db.collection<EventDoc>("events").find().sort({ date: 1, start: 1 }).toArray(),
    db.collection<MessageDoc>("messages").find().sort({ sent_at: -1 }).limit(30).toArray(),
  ]);
  const events: TourEvent[] = eventDocs.map((e) => ({
    id: String(e._id),
    title: e.title,
    date: e.date,
    start: e.start,
    end: e.end,
    attraction: e.attraction,
    audience: e.audience,
    organizer: toPerson(e.organizer),
    participants: (e.participants ?? []).map(toPerson),
    createdAt: new Date(e.created_at).toISOString(),
  }));
  const messages: Message[] = messageDocs.map((m) => ({
    id: String(m._id),
    from: toPerson(m.from),
    text: m.text,
    event: m.event ?? null,
    sentAt: new Date(m.sent_at).toISOString(),
  }));
  const day = today();
  return {
    today: day,
    ...analytics,
    stats: { ...analytics.stats, upcomingEvents: events.filter((e) => e.date >= day).length },
    events,
    messages,
    alerts: buildAlerts(analytics, events),
  };
});

async function findVisitor(id: number): Promise<Person> {
  const { getDb } = await import("./tourism-db.server");
  const user = await (await getDb()).collection<UserDoc>("users").findOne({ _id: id });
  if (!user) throw new Error(`Le visiteur ${id} n'existe pas dans la base.`);
  return { id, city: user.location?.city ?? null, country: user.location?.country ?? "" };
}

const time = z.string().regex(/^\d{2}:\d{2}$/);

const newEvent = z
  .object({
    title: z.string().trim().min(3).max(80),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    start: time,
    end: time,
    attractionId: z.number().int(),
    audience: z.enum(visitModes as [VisitMode, ...VisitMode[]]),
    organizerId: z.number().int().positive(),
  })
  .refine((e) => e.end > e.start, { message: "L'heure de fin doit suivre l'heure de début.", path: ["end"] });

export const createEvent = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => newEvent.parse(input))
  .handler(async ({ data }) => {
    const { getDb } = await import("./tourism-db.server");
    const db = await getDb();
    const attraction = await db.collection<AttractionDoc>("attractions").findOne({ _id: data.attractionId });
    if (!attraction) throw new Error("Attraction inconnue.");
    const organizer = await findVisitor(data.organizerId);
    const { insertedId } = await db.collection("events").insertOne({
      title: data.title,
      date: data.date,
      start: data.start,
      end: data.end,
      attraction: { id: data.attractionId, name: attraction.name, type: attraction.type, city: attraction.location.city },
      audience: data.audience,
      organizer,
      participants: [],
      created_at: new Date(),
    });
    return { id: String(insertedId) };
  });

const newMessage = z.object({
  fromId: z.number().int().positive(),
  text: z.string().trim().min(1).max(500),
  eventId: z.string().optional(),
});

export const sendMessage = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => newMessage.parse(input))
  .handler(async ({ data }) => {
    const { getDb } = await import("./tourism-db.server");
    const { ObjectId } = await import("mongodb");
    const db = await getDb();
    const from = await findVisitor(data.fromId);
    let event = null;
    if (data.eventId) {
      if (!ObjectId.isValid(data.eventId)) throw new Error("Événement inconnu.");
      const e = await db.collection<EventDoc>("events").findOne({ _id: new ObjectId(data.eventId) } as object);
      if (e) event = { title: e.title, date: e.date };
    }
    const { insertedId } = await db.collection("messages").insertOne({ from, text: data.text, event, sent_at: new Date() });
    return { id: String(insertedId) };
  });
