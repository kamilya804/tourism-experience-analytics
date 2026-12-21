// Server functions de la page Calendrier : lecture et écriture dans MongoDB Atlas.
// - Événements : collection "events" (création via createEvent, ici modification et suppression)
// - Notes : nouvelle collection "notes" (planning, comptes rendus, idées), créées et modifiées depuis la page
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { currentUser, visitModes, type Person, type TourEvent, type VisitMode } from "./dashboard-data";

const today = () => new Date().toISOString().slice(0, 10);

export type CalendarEvent = TourEvent & { updatedAt: string };

export type Note = {
  id: string;
  title: string;
  text: string;
  author: string;
  date: string | null; // jour du planning auquel la note est rattachée (yyyy-MM-dd)
  eventId: string | null;
  eventTitle: string | null;
  done: boolean;
  createdAt: string;
  updatedAt: string;
};

export type CalendarData = {
  today: string;
  events: CalendarEvent[];
  notes: Note[];
  attractions: { id: number; name: string; city: string }[];
};

type EventDoc = Omit<TourEvent, "id" | "createdAt"> & { created_at: Date; updated_at?: Date };
type NoteDoc = {
  title: string;
  text: string;
  author: string;
  date: string | null;
  event_id: string | null;
  event_title: string | null;
  done: boolean;
  created_at: Date;
  updated_at: Date;
};
type AttractionDoc = { _id: number; name: string; type: string; location: { city: string } };

const toPerson = (p: Person): Person => ({ id: p.id, city: p.city ?? null, country: p.country });

async function db() {
  const { getDb } = await import("./tourism-db.server");
  return getDb();
}

async function objectId(id: string) {
  const { ObjectId } = await import("mongodb");
  if (!ObjectId.isValid(id)) throw new Error("Identifiant invalide.");
  return new ObjectId(id);
}

export const getCalendar = createServerFn({ method: "GET" }).handler(async (): Promise<CalendarData> => {
  const d = await db();
  const [eventDocs, noteDocs, attractionDocs] = await Promise.all([
    d.collection<EventDoc>("events").find().sort({ date: 1, start: 1 }).toArray(),
    d.collection<NoteDoc>("notes").find().sort({ updated_at: -1 }).limit(100).toArray(),
    d
      .collection<AttractionDoc>("attractions")
      .find({}, { projection: { name: 1, "location.city": 1 } })
      .sort({ name: 1 })
      .toArray(),
  ]);
  return {
    today: today(),
    events: eventDocs.map((e) => ({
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
      updatedAt: new Date(e.updated_at ?? e.created_at).toISOString(),
    })),
    notes: noteDocs.map((n) => ({
      id: String(n._id),
      title: n.title,
      text: n.text,
      author: n.author,
      date: n.date ?? null,
      eventId: n.event_id ?? null,
      eventTitle: n.event_title ?? null,
      done: Boolean(n.done),
      createdAt: new Date(n.created_at).toISOString(),
      updatedAt: new Date(n.updated_at).toISOString(),
    })),
    attractions: attractionDocs.map((a) => ({ id: a._id, name: a.name, city: a.location?.city ?? "" })),
  };
});

// ------------------------------------------------------------------ Événements
const time = z.string().regex(/^\d{2}:\d{2}$/);
const eventPatch = z
  .object({
    id: z.string().min(1),
    title: z.string().trim().min(3).max(80),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    start: time,
    end: time,
    attractionId: z.number().int(),
    audience: z.enum(visitModes as [VisitMode, ...VisitMode[]]),
  })
  .refine((e) => e.end > e.start, { message: "L'heure de fin doit suivre l'heure de début.", path: ["end"] });

export const updateEvent = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => eventPatch.parse(input))
  .handler(async ({ data }) => {
    const d = await db();
    const attraction = await d.collection<AttractionDoc>("attractions").findOne({ _id: data.attractionId });
    if (!attraction) throw new Error("Attraction inconnue.");
    const res = await d.collection("events").updateOne({ _id: await objectId(data.id) } as object, {
      $set: {
        title: data.title,
        date: data.date,
        start: data.start,
        end: data.end,
        audience: data.audience,
        attraction: { id: data.attractionId, name: attraction.name, type: attraction.type, city: attraction.location.city },
        updated_at: new Date(),
      },
    });
    if (!res.matchedCount) throw new Error("Cet événement n'existe plus.");
    return { ok: true };
  });

export const deleteEvent = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => z.object({ id: z.string().min(1) }).parse(input))
  .handler(async ({ data }) => {
    const d = await db();
    await d.collection("events").deleteOne({ _id: await objectId(data.id) } as object);
    return { ok: true };
  });

// ------------------------------------------------------------------ Notes
const noteFields = z.object({
  title: z.string().trim().min(1).max(120),
  text: z.string().trim().max(2000).default(""),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .default(null),
  eventId: z.string().nullable().default(null),
  done: z.boolean().default(false),
  author: z.string().trim().min(1).max(40).optional(),
});

async function eventTitle(eventId: string | null): Promise<string | null> {
  if (!eventId) return null;
  const e = await (await db()).collection<EventDoc>("events").findOne({ _id: await objectId(eventId) } as object);
  return e?.title ?? null;
}

export const createNote = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => noteFields.parse(input))
  .handler(async ({ data }) => {
    const now = new Date();
    const { insertedId } = await (await db()).collection("notes").insertOne({
      title: data.title,
      text: data.text,
      author: data.author ?? currentUser.name,
      date: data.date,
      event_id: data.eventId,
      event_title: await eventTitle(data.eventId),
      done: data.done,
      created_at: now,
      updated_at: now,
    });
    return { id: String(insertedId) };
  });

export const updateNote = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => noteFields.extend({ id: z.string().min(1) }).parse(input))
  .handler(async ({ data }) => {
    const res = await (await db()).collection("notes").updateOne({ _id: await objectId(data.id) } as object, {
      $set: {
        title: data.title,
        text: data.text,
        date: data.date,
        event_id: data.eventId,
        event_title: await eventTitle(data.eventId),
        done: data.done,
        updated_at: new Date(),
      },
    });
    if (!res.matchedCount) throw new Error("Cette note n'existe plus.");
    return { ok: true };
  });

export const deleteNote = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => z.object({ id: z.string().min(1) }).parse(input))
  .handler(async ({ data }) => {
    await (await db()).collection("notes").deleteOne({ _id: await objectId(data.id) } as object);
    return { ok: true };
  });
