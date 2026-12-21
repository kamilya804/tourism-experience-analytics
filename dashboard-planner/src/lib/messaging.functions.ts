// Server functions for visitor-to-visitor messaging ("Messagerie" page).
// Collections (seeded by ../scripts/seed_conversations.py, then written by these functions):
// - conversations: _id "smallId-bigId", members, last_message, unread per member, label, starred_by
// - direct_messages: conversation_id, from_id, text, sent_at, optional attraction card
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { Person } from "./dashboard-data";

export const labels = ["Excursion", "Transport", "Hébergement", "Restaurants", "Bons plans"] as const;
export type Label = (typeof labels)[number];
export type Folder = "inbox" | "unread" | "starred";

export type SharedAttraction = { id: number; name: string; type: string; city: string };
export type ConversationSummary = {
  id: string;
  other: Person;
  label: Label | null;
  starred: boolean;
  unread: number;
  last: { text: string; mine: boolean; sentAt: string } | null;
};
export type DirectMessage = { id: string; mine: boolean; text: string; sentAt: string; attraction: SharedAttraction | null };
export type VisitorProfile = Person & {
  continent: string | null;
  visits: number;
  avgRating: number | null;
  favoriteMode: string | null;
  recent: { attraction: string; year: number; month: number; rating: number }[];
  common: string[]; // attractions both visitors went to
};
export type Inbox = {
  now: string;
  me: Person;
  conversations: ConversationSummary[];
  counts: { inbox: number; unread: number; starred: number; labels: Record<string, number> };
  attractions: { id: number; name: string }[];
};
export type Thread = { id: string; other: VisitorProfile; label: Label | null; starred: boolean; messages: DirectMessage[] };

type ConversationDoc = {
  _id: string;
  member_ids: number[];
  members: Person[];
  label: Label | null;
  starred_by: number[];
  last_message: { text: string; from_id: number; sent_at: Date } | null;
  unread: Record<string, number>;
  created_at: Date;
  updated_at: Date;
};
type MessageDoc = { conversation_id: string; from_id: number; text: string; sent_at: Date; attraction?: SharedAttraction };
type UserDoc = { _id: number; location?: { city?: string | null; country: string; continent?: string } };

const visitorId = z.number().int().positive();
export const conversationId = (a: number, b: number) => (a < b ? `${a}-${b}` : `${b}-${a}`);

async function db() {
  const { getDb } = await import("./tourism-db.server");
  return getDb();
}

async function findUser(id: number) {
  const user = await (await db()).collection<UserDoc>("users").findOne({ _id: id });
  if (!user) throw new Error(`Le visiteur ${id} n'existe pas dans la base.`);
  return user;
}
const toPerson = (u: UserDoc): Person => ({ id: u._id, city: u.location?.city ?? null, country: u.location?.country ?? "" });

/** Loads a conversation and checks that `me` belongs to it. */
async function memberOf(me: number, id: string) {
  const c = await (await db()).collection<ConversationDoc>("conversations").findOne({ _id: id });
  if (!c || !c.member_ids.includes(me)) throw new Error("Conversation introuvable.");
  return c;
}

function summary(c: ConversationDoc, me: number): ConversationSummary {
  return {
    id: c._id,
    other: c.members.find((p) => p.id !== me) ?? c.members[0]!,
    label: c.label,
    starred: c.starred_by.includes(me),
    unread: c.unread[String(me)] ?? 0,
    last: c.last_message
      ? { text: c.last_message.text, mine: c.last_message.from_id === me, sentAt: c.last_message.sent_at.toISOString() }
      : null,
  };
}

// ---- Reads ----------------------------------------------------------------------------------

export const getInbox = createServerFn({ method: "GET" })
  .inputValidator((input: unknown) => z.object({ me: visitorId }).parse(input))
  .handler(async ({ data }): Promise<Inbox> => {
    const d = await db();
    const [user, docs, attractions] = await Promise.all([
      findUser(data.me),
      d.collection<ConversationDoc>("conversations").find({ member_ids: data.me }).sort({ updated_at: -1 }).limit(200).toArray(),
      d.collection<{ _id: number; name: string }>("attractions").find({}, { projection: { name: 1 } }).sort({ name: 1 }).toArray(),
    ]);
    const conversations = docs.map((c) => summary(c, data.me));
    const labelCounts: Record<string, number> = {};
    for (const c of conversations) if (c.label) labelCounts[c.label] = (labelCounts[c.label] ?? 0) + 1;
    return {
      now: new Date().toISOString(),
      me: toPerson(user),
      conversations,
      counts: {
        inbox: conversations.length,
        unread: conversations.filter((c) => c.unread > 0).length,
        starred: conversations.filter((c) => c.starred).length,
        labels: labelCounts,
      },
      attractions: attractions.map((a) => ({ id: a._id, name: a.name })),
    };
  });

async function profile(me: number, otherId: number): Promise<VisitorProfile> {
  const d = await db();
  const [user, stats, common] = await Promise.all([
    findUser(otherId),
    d
      .collection("visits")
      .aggregate<{
        totals: { visits: number; avg: number }[];
        modes: { _id: string }[];
        recent: { attraction: { name: string }; visit: { year: number; month: number }; rating: number }[];
      }>([
        { $match: { "user.id": otherId } },
        {
          $facet: {
            totals: [{ $group: { _id: null, visits: { $sum: 1 }, avg: { $avg: "$rating" } } }],
            modes: [{ $sortByCount: "$visit.mode" }, { $limit: 1 }],
            recent: [{ $sort: { "visit.year": -1, "visit.month": -1 } }, { $limit: 3 }],
          },
        },
      ])
      .toArray()
      .then((r) => r[0]),
    d
      .collection("visits")
      .aggregate<{ _id: string }>([
        { $match: { "user.id": { $in: [me, otherId] } } },
        { $group: { _id: "$attraction.name", who: { $addToSet: "$user.id" } } },
        { $match: { "who.1": { $exists: true } } },
        { $sort: { _id: 1 } },
      ])
      .toArray(),
  ]);
  const t = stats?.totals[0];
  return {
    ...toPerson(user),
    continent: user.location?.continent ?? null,
    visits: t?.visits ?? 0,
    avgRating: t ? t.avg : null,
    favoriteMode: stats?.modes[0]?._id ?? null,
    recent: (stats?.recent ?? []).map((v) => ({ attraction: v.attraction.name, year: v.visit.year, month: v.visit.month, rating: v.rating })),
    common: common.map((c) => c._id),
  };
}

/**
 * Opens a conversation: returns its messages and the other visitor's profile, and marks it
 * read for `me`. `with` opens a not-yet-existing conversation (empty until the first message).
 */
export const openThread = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) =>
    z.object({ me: visitorId, id: z.string().regex(/^\d+-\d+$/).optional(), with: visitorId.optional() }).parse(input),
  )
  .handler(async ({ data }): Promise<Thread> => {
    const d = await db();
    let otherId = data.with;
    let id = otherId ? conversationId(data.me, otherId) : data.id;
    if (!id) throw new Error("Conversation introuvable.");
    const existing = await d.collection<ConversationDoc>("conversations").findOne({ _id: id });
    if (existing) {
      if (!existing.member_ids.includes(data.me)) throw new Error("Conversation introuvable.");
      otherId = existing.member_ids.find((m) => m !== data.me) ?? data.me;
      if (existing.unread[String(data.me)]) {
        await d.collection<ConversationDoc>("conversations").updateOne({ _id: id }, { $set: { [`unread.${data.me}`]: 0 } });
      }
    } else if (!otherId) {
      throw new Error("Conversation introuvable.");
    } else if (otherId === data.me) {
      throw new Error("Vous ne pouvez pas vous écrire à vous-même.");
    }
    const [other, messages] = await Promise.all([
      profile(data.me, otherId!),
      d.collection<MessageDoc & { _id: object }>("direct_messages").find({ conversation_id: id }).sort({ sent_at: 1 }).limit(500).toArray(),
    ]);
    id = conversationId(data.me, otherId!);
    return {
      id,
      other,
      label: existing?.label ?? null,
      starred: existing?.starred_by.includes(data.me) ?? false,
      messages: messages.map((m) => ({
        id: String(m._id),
        mine: m.from_id === data.me,
        text: m.text,
        sentAt: m.sent_at.toISOString(),
        attraction: m.attraction ?? null,
      })),
    };
  });

// ---- Writes ---------------------------------------------------------------------------------

export const sendDirect = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) =>
    z
      .object({
        me: visitorId,
        to: visitorId,
        text: z.string().trim().max(1000),
        attractionId: z.number().int().optional(),
      })
      .refine((m) => m.text.length > 0 || m.attractionId !== undefined, { message: "Message vide." })
      .refine((m) => m.me !== m.to, { message: "Vous ne pouvez pas vous écrire à vous-même." })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const d = await db();
    const [me, to] = await Promise.all([findUser(data.me), findUser(data.to)]);
    let attraction: SharedAttraction | undefined;
    if (data.attractionId !== undefined) {
      const a = await d
        .collection<{ _id: number; name: string; type: string; location: { city: string } }>("attractions")
        .findOne({ _id: data.attractionId });
      if (!a) throw new Error("Attraction inconnue.");
      attraction = { id: a._id, name: a.name, type: a.type, city: a.location.city };
    }
    const id = conversationId(data.me, data.to);
    const now = new Date();
    const text = data.text || `A partagé : ${attraction!.name}`;
    await d.collection<MessageDoc>("direct_messages").insertOne({
      conversation_id: id,
      from_id: data.me,
      text: data.text,
      sent_at: now,
      ...(attraction ? { attraction } : {}),
    });
    await d.collection<ConversationDoc>("conversations").updateOne(
      { _id: id },
      {
        $set: { last_message: { text, from_id: data.me, sent_at: now }, updated_at: now, [`unread.${data.me}`]: 0 },
        $inc: { [`unread.${data.to}`]: 1 },
        $setOnInsert: {
          member_ids: [data.me, data.to],
          members: [toPerson(me), toPerson(to)],
          label: null,
          starred_by: [],
          created_at: now,
        },
      },
      { upsert: true },
    );
    return { id };
  });

export const updateConversation = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) =>
    z
      .object({
        me: visitorId,
        id: z.string().regex(/^\d+-\d+$/),
        starred: z.boolean().optional(),
        label: z.enum(labels).nullable().optional(),
        unread: z.boolean().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    await memberOf(data.me, data.id);
    const update: Record<string, object> = {};
    if (data.starred !== undefined) update[data.starred ? "$addToSet" : "$pull"] = { starred_by: data.me };
    const set: Record<string, unknown> = {};
    if (data.label !== undefined) set["label"] = data.label;
    if (data.unread !== undefined) set[`unread.${data.me}`] = data.unread ? 1 : 0;
    if (Object.keys(set).length) update["$set"] = set;
    if (Object.keys(update).length) await (await db()).collection<ConversationDoc>("conversations").updateOne({ _id: data.id }, update);
    return { ok: true };
  });
