// Compte du visiteur connecté et recherche globale, lus dans MongoDB Atlas.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { currentUser } from "./dashboard-data";

async function db() {
  const { getDb } = await import("./tourism-db.server");
  return getDb();
}

export type AccountVisit = { attraction: string; city: string; type: string; year: number; month: number; mode: string; rating: number };
export type AccountEvent = { id: string; title: string; date: string; start: string; attraction: string; city: string; role: "organisateur" | "participant" };
export type AccountNote = { id: string; title: string; date: string | null; done: boolean };
export type Account = {
  visitorId: number;
  location: { city: string | null; country: string; continent: string | null };
  visits: AccountVisit[];
  stats: { visits: number; avgRating: number | null; cities: number; favoriteMode: string | null };
  events: AccountEvent[];
  notes: AccountNote[];
  conversations: { total: number; unread: number };
};

type UserDoc = { _id: number; location?: { city?: string | null; country: string; continent?: string } };
type VisitDoc = { attraction: { name: string; city: string; type: string }; visit: { year: number; month: number; mode: string }; rating: number };
type EventDoc = {
  _id: unknown;
  title: string;
  date: string;
  start: string;
  attraction: { name: string; city: string };
  organizer: { id: number };
  participants: { id: number }[];
};
type NoteDoc = { _id: unknown; title: string; date: string | null; done: boolean; author?: string };
type ConversationDoc = { member_ids: number[]; unread: Record<string, number> };

export const getAccount = createServerFn({ method: "GET" }).handler(async (): Promise<Account> => {
  const d = await db();
  const id = currentUser.visitorId;
  const [user, visits, events, notes, conversations] = await Promise.all([
    d.collection<UserDoc>("users").findOne({ _id: id }),
    d.collection<VisitDoc>("visits").find({ "user.id": id }).sort({ "visit.year": -1, "visit.month": -1 }).limit(100).toArray(),
    d
      .collection<EventDoc>("events")
      .find({ $or: [{ "organizer.id": id }, { "participants.id": id }] })
      .sort({ date: 1, start: 1 })
      .limit(50)
      .toArray(),
    d.collection<NoteDoc>("notes").find({}).sort({ updated_at: -1 }).limit(8).toArray(),
    d.collection<ConversationDoc>("conversations").find({ member_ids: id }).toArray(),
  ]);
  if (!user) throw new Error(`Le visiteur ${id} n'existe pas dans la base.`);

  const modes = new Map<string, number>();
  for (const v of visits) modes.set(v.visit.mode, (modes.get(v.visit.mode) ?? 0) + 1);
  const favoriteMode = [...modes.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;

  return {
    visitorId: id,
    location: { city: user.location?.city ?? null, country: user.location?.country ?? "", continent: user.location?.continent ?? null },
    visits: visits.map((v) => ({
      attraction: v.attraction.name,
      city: v.attraction.city,
      type: v.attraction.type,
      year: v.visit.year,
      month: v.visit.month,
      mode: v.visit.mode,
      rating: v.rating,
    })),
    stats: {
      visits: visits.length,
      avgRating: visits.length ? Math.round((visits.reduce((s, v) => s + v.rating, 0) / visits.length) * 100) / 100 : null,
      cities: new Set(visits.map((v) => v.attraction.city)).size,
      favoriteMode,
    },
    events: events.map((e) => ({
      id: String(e._id),
      title: e.title,
      date: e.date,
      start: e.start,
      attraction: e.attraction.name,
      city: e.attraction.city,
      role: e.organizer.id === id ? "organisateur" : "participant",
    })),
    notes: notes.map((n) => ({ id: String(n._id), title: n.title, date: n.date, done: n.done })),
    conversations: {
      total: conversations.length,
      unread: conversations.reduce((s, c) => s + (c.unread[String(id)] ?? 0), 0),
    },
  };
});

export type SearchHit =
  | { kind: "attraction"; id: number; name: string; city: string; type: string }
  | { kind: "country"; name: string; visits: number }
  | { kind: "event"; id: string; title: string; date: string; place: string }
  | { kind: "visitor"; id: number; city: string | null; country: string };

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export const globalSearch = createServerFn({ method: "GET" })
  .inputValidator((input: unknown) => z.object({ q: z.string().trim().min(2).max(60) }).parse(input))
  .handler(async ({ data }): Promise<SearchHit[]> => {
    const d = await db();
    const re = new RegExp(escape(data.q), "i");
    const asId = /^\d{1,7}$/.test(data.q) ? Number(data.q) : null;
    const [attractions, countries, events, visitor] = await Promise.all([
      d
        .collection<{ _id: number; name: string; type: string; location?: { city?: string } }>("attractions")
        .find({ $or: [{ name: re }, { type: re }, { "location.city": re }] })
        .limit(6)
        .toArray(),
      d
        .collection("visits")
        .aggregate<{ _id: string; visits: number }>([
          { $match: { "user.country": re } },
          { $group: { _id: "$user.country", visits: { $sum: 1 } } },
          { $sort: { visits: -1 } },
          { $limit: 4 },
        ])
        .toArray(),
      d
        .collection<EventDoc>("events")
        .find({ $or: [{ title: re }, { "attraction.name": re }] })
        .sort({ date: 1 })
        .limit(5)
        .toArray(),
      asId ? d.collection<UserDoc>("users").findOne({ _id: asId }) : Promise.resolve(null),
    ]);
    return [
      ...(visitor ? [{ kind: "visitor" as const, id: visitor._id, city: visitor.location?.city ?? null, country: visitor.location?.country ?? "" }] : []),
      ...attractions.map((a) => ({ kind: "attraction" as const, id: a._id, name: a.name, city: a.location?.city ?? "", type: a.type })),
      ...countries.map((c) => ({ kind: "country" as const, name: c._id, visits: c.visits })),
      ...events.map((e) => ({ kind: "event" as const, id: String(e._id), title: e.title, date: e.date, place: e.attraction.name })),
    ];
  });
