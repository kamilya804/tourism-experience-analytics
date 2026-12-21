import { useMemo, useState, type FormEvent, type ReactNode } from "react";
import { useRouter } from "@tanstack/react-router";
import {
  addDays,
  addMonths,
  addWeeks,
  differenceInMinutes,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  parseISO,
  startOfMonth,
  startOfWeek,
} from "date-fns";
import { fr } from "date-fns/locale";
import {
  CalendarPlus,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  NotebookPen,
  Pencil,
  Plus,
  Search,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  createNote,
  deleteEvent,
  deleteNote,
  updateEvent,
  updateNote,
  type CalendarData,
  type CalendarEvent,
  type Note,
} from "@/lib/calendar.functions";
import { readAuthor as loadAuthor } from "@/lib/preferences";
import { currentUser, modeLabels, parseDay, visitModes, type VisitMode } from "@/lib/dashboard-data";
import { createEvent } from "@/lib/tourism.functions";
import { cn } from "@/lib/utils";

// ---------------------------------------------------------------------------
// Constantes et utilitaires
// ---------------------------------------------------------------------------
const AUDIENCE_COLORS: Record<VisitMode, { bar: string; soft: string; text: string }> = {
  Couples: { bar: "bg-rose-500", soft: "bg-rose-50", text: "text-rose-600" },
  Family: { bar: "bg-orange-400", soft: "bg-orange-50", text: "text-orange-600" },
  Friends: { bar: "bg-emerald-500", soft: "bg-emerald-50", text: "text-emerald-600" },
  Solo: { bar: "bg-violet-500", soft: "bg-violet-50", text: "text-violet-600" },
  Business: { bar: "bg-sky-500", soft: "bg-sky-50", text: "text-sky-600" },
};
const NOTE_COLORS = ["bg-amber-400", "bg-primary", "bg-emerald-500", "bg-rose-500", "bg-violet-500", "bg-sky-500"];

const weekDays = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"];
const dayKey = (d: Date) => format(d, "yyyy-MM-dd");
const fieldClass = "h-9 w-full rounded-md border bg-card px-2 text-sm text-foreground";

type Range = "day" | "week" | "next";

function monthGrid(month: Date) {
  const days: Date[] = [];
  const last = endOfWeek(endOfMonth(month), { weekStartsOn: 1 });
  for (let d = startOfWeek(startOfMonth(month), { weekStartsOn: 1 }); d <= last; d = addDays(d, 1)) days.push(d);
  return days;
}

function rangeDays(range: Range, selected: Date): [Date, Date] {
  if (range === "day") return [selected, selected];
  const base = range === "week" ? selected : addWeeks(selected, 1);
  return [startOfWeek(base, { weekStartsOn: 1 }), endOfWeek(base, { weekStartsOn: 1 })];
}

function ago(iso: string) {
  const min = Math.max(0, differenceInMinutes(new Date(), parseISO(iso)));
  if (min < 1) return "à l'instant";
  if (min < 60) return `${min} min`;
  if (min < 60 * 24) return `${Math.floor(min / 60)} h`;
  return `${Math.floor(min / (60 * 24))} j`;
}

function hash(s: string) {
  let h = 0;
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h;
}

function Column({ className, children }: { className?: string | undefined; children: ReactNode }) {
  return <section className={cn("min-w-0 rounded-md border bg-card p-5 shadow-card", className)}>{children}</section>;
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------
export function CalendarPage({ data }: { data: CalendarData }) {
  const todayDate = parseDay(data.today);
  const [selected, setSelected] = useState(todayDate);
  const [month, setMonth] = useState(startOfMonth(todayDate));
  const [range, setRange] = useState<Range>("week");
  const [query, setQuery] = useState("");
  const [eventDialog, setEventDialog] = useState<{ event: CalendarEvent | null; date: Date } | null>(null);
  const [noteDialog, setNoteDialog] = useState<{ note: Note | null } | null>(null);

  const select = (d: Date) => {
    setSelected(d);
    if (!isSameMonth(d, month)) setMonth(startOfMonth(d));
  };

  const eventsByDay = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>();
    for (const e of data.events) map.set(e.date, [...(map.get(e.date) ?? []), e]);
    return map;
  }, [data.events]);

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-foreground">Calendrier</h1>
          <p className="text-xs text-muted-foreground">
            Planifiez les activités, prenez des notes et suivez ce qui a changé. Tout est enregistré dans MongoDB.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setNoteDialog({ note: null })}
            className="flex items-center gap-1.5 rounded-md border bg-card px-3 py-2 text-xs font-medium text-foreground hover:bg-accent"
          >
            <NotebookPen className="size-4" /> Nouvelle note
          </button>
          <button
            type="button"
            onClick={() => setEventDialog({ event: null, date: selected })}
            className="flex items-center gap-1.5 rounded-md bg-primary px-3 py-2 text-xs font-medium text-primary-foreground hover:bg-primary/90"
          >
            <CalendarPlus className="size-4" /> Nouvel événement
          </button>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2 2xl:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)_minmax(0,0.95fr)]">
        <CalendarColumn
          month={month}
          setMonth={setMonth}
          selected={selected}
          select={select}
          today={todayDate}
          range={range}
          setRange={(r) => {
            setRange(r);
            if (r === "day" || r === "week") select(todayDate);
          }}
          eventsByDay={eventsByDay}
        />
        <AgendaColumn
          events={data.events}
          range={range}
          selected={selected}
          query={query}
          setQuery={setQuery}
          onAdd={() => setEventDialog({ event: null, date: selected })}
          onEdit={(e) => setEventDialog({ event: e, date: parseDay(e.date) })}
        />
        <NotesColumn
          notes={data.notes}
          events={data.events}
          onAddNote={() => setNoteDialog({ note: null })}
          onEditNote={(n) => setNoteDialog({ note: n })}
          onEditEvent={(e) => setEventDialog({ event: e, date: parseDay(e.date) })}
          className="lg:col-span-2 2xl:col-span-1"
        />
      </div>

      <PlanningTables
        data={data}
        onEditEvent={(e) => setEventDialog({ event: e, date: parseDay(e.date) })}
        onEditNote={(n) => setNoteDialog({ note: n })}
      />

      {eventDialog && (
        <EventDialog
          key={eventDialog.event?.id ?? "new"}
          event={eventDialog.event}
          date={eventDialog.date}
          attractions={data.attractions}
          onClose={() => setEventDialog(null)}
        />
      )}
      {noteDialog && (
        <NoteDialog
          key={noteDialog.note?.id ?? "new"}
          note={noteDialog.note}
          events={data.events}
          defaultDate={dayKey(selected)}
          onClose={() => setNoteDialog(null)}
        />
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Colonne 1 : calendrier
// ---------------------------------------------------------------------------
function CalendarColumn({
  month,
  setMonth,
  selected,
  select,
  today,
  range,
  setRange,
  eventsByDay,
}: {
  month: Date;
  setMonth: (fn: (m: Date) => Date) => void;
  selected: Date;
  select: (d: Date) => void;
  today: Date;
  range: Range;
  setRange: (r: Range) => void;
  eventsByDay: Map<string, CalendarEvent[]>;
}) {
  const [from, to] = rangeDays(range, selected);
  return (
    <Column>
      <div className="flex items-center gap-3">
        <div className="flex size-11 shrink-0 flex-col items-center justify-center rounded-md bg-primary-soft leading-none text-primary">
          <span className="text-[9px] font-medium uppercase">{format(selected, "EEE", { locale: fr })}</span>
          <span className="text-lg font-bold">{format(selected, "d")}</span>
        </div>
        <h2 className="flex-1 text-xl font-semibold text-primary first-letter:uppercase">
          {format(month, "MMMM yyyy", { locale: fr })}
        </h2>
        <button type="button" aria-label="Mois précédent" onClick={() => setMonth((m) => addMonths(m, -1))} className="rounded-md p-1.5 text-primary hover:bg-accent">
          <ChevronLeft className="size-5" />
        </button>
        <button type="button" aria-label="Mois suivant" onClick={() => setMonth((m) => addMonths(m, 1))} className="rounded-md p-1.5 text-primary hover:bg-accent">
          <ChevronRight className="size-5" />
        </button>
      </div>

      <div role="tablist" aria-label="Période de l'agenda" className="mt-5 grid grid-cols-3 rounded-full bg-surface p-1 text-xs">
        {(
          [
            ["day", "Aujourd'hui"],
            ["week", "Cette semaine"],
            ["next", "Semaine pro."],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={range === value}
            onClick={() => setRange(value)}
            className={cn(
              "rounded-full py-1.5 transition-colors",
              range === value ? "bg-primary font-medium text-primary-foreground shadow" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="mt-5 grid grid-cols-7 text-center text-xs">
        {weekDays.map((d) => (
          <span key={d} className="pb-3 text-muted-foreground">
            {d}
          </span>
        ))}
        <div className="col-span-7 mb-2 border-t" />
        {monthGrid(month).map((day) => {
          const key = dayKey(day);
          const isSel = isSameDay(day, selected);
          const isToday = isSameDay(day, today);
          const inRange = day >= from && day <= to;
          const count = eventsByDay.get(key)?.length ?? 0;
          const weekend = day.getDay() === 0 || day.getDay() === 6;
          return (
            <div key={key} className={cn("py-0.5", inRange && !isSel && "bg-primary-soft/50")}>
              <button
                type="button"
                aria-label={`${format(day, "d MMMM yyyy", { locale: fr })}${count ? `, ${count} événement(s)` : ""}`}
                aria-pressed={isSel}
                onClick={() => select(day)}
                className={cn(
                  "relative mx-auto flex size-9 items-center justify-center rounded-full text-[13px] transition-colors",
                  isSel
                    ? "bg-primary font-semibold text-primary-foreground shadow"
                    : isToday
                      ? "bg-amber-400 font-semibold text-white"
                      : !isSameMonth(day, month)
                        ? "text-muted-foreground/40 hover:bg-accent"
                        : weekend
                          ? "text-muted-foreground hover:bg-accent"
                          : "text-foreground hover:bg-accent",
                )}
              >
                {format(day, "d")}
                {count > 0 && (
                  <span className={cn("absolute bottom-1 size-1 rounded-full", isSel || isToday ? "bg-white" : "bg-primary")} />
                )}
              </button>
            </div>
          );
        })}
      </div>

      <div className="mt-4 border-t pt-4">
        <p className="mb-2 text-[11px] font-medium text-muted-foreground">Public des activités</p>
        <div className="flex flex-wrap gap-x-3 gap-y-1.5">
          {visitModes.map((m) => (
            <span key={m} className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
              <span className={cn("size-2 rounded-full", AUDIENCE_COLORS[m].bar)} /> {modeLabels[m]}
            </span>
          ))}
        </div>
      </div>
    </Column>
  );
}

// ---------------------------------------------------------------------------
// Colonne 2 : agenda
// ---------------------------------------------------------------------------
function AgendaColumn({
  events,
  range,
  selected,
  query,
  setQuery,
  onAdd,
  onEdit,
}: {
  events: CalendarEvent[];
  range: Range;
  selected: Date;
  query: string;
  setQuery: (q: string) => void;
  onAdd: () => void;
  onEdit: (e: CalendarEvent) => void;
}) {
  const [searching, setSearching] = useState(false);
  const [from, to] = rangeDays(range, selected);
  const q = query.trim().toLowerCase();

  const groups = useMemo(() => {
    const list = events
      .filter((e) =>
        q
          ? `${e.title} ${e.attraction.name} ${e.attraction.city} ${modeLabels[e.audience]}`.toLowerCase().includes(q)
          : e.date >= dayKey(from) && e.date <= dayKey(to),
      )
      .sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
    const map = new Map<string, CalendarEvent[]>();
    for (const e of list) map.set(e.date, [...(map.get(e.date) ?? []), e]);
    return [...map.entries()];
  }, [events, q, from, to]);

  const label =
    range === "day"
      ? format(selected, "EEEE d MMMM", { locale: fr })
      : `${format(from, "d MMM", { locale: fr })} – ${format(to, "d MMM", { locale: fr })}`;

  return (
    <Column className="bg-surface/60">
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-semibold text-primary">Mon agenda</h2>
          <p className="truncate text-[11px] text-muted-foreground first-letter:uppercase">{q ? "Résultats de la recherche" : label}</p>
        </div>
        <button
          type="button"
          aria-label="Rechercher"
          onClick={() => {
            setSearching((s) => !s);
            if (searching) setQuery("");
          }}
          className="rounded-full p-2 text-muted-foreground hover:bg-accent hover:text-foreground"
        >
          {searching ? <X className="size-4" /> : <Search className="size-4" />}
        </button>
        <button
          type="button"
          aria-label="Ajouter un événement"
          onClick={onAdd}
          className="flex size-8 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg hover:bg-primary/90"
        >
          <Plus className="size-4" />
        </button>
      </div>
      {searching && (
        <input
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Titre, lieu, ville, public…"
          className={cn(fieldClass, "mt-3")}
        />
      )}

      <div className="mt-4 grid max-h-[30rem] gap-5 overflow-y-auto pr-1">
        {groups.length === 0 && (
          <div className="rounded-md border border-dashed p-6 text-center text-xs text-muted-foreground">
            {q ? "Aucun événement ne correspond." : "Rien de prévu sur cette période."}
            <button type="button" onClick={onAdd} className="mt-2 block w-full font-medium text-primary hover:underline">
              Ajouter un événement
            </button>
          </div>
        )}
        {groups.map(([day, list]) => (
          <div key={day}>
            <p className="mb-2 text-xs font-medium text-muted-foreground first-letter:uppercase">
              {format(parseISO(day), "EEEE d MMMM", { locale: fr })}
            </p>
            <ul className="grid grid-cols-1 gap-1">
              {list.map((e) => {
                const c = AUDIENCE_COLORS[e.audience] ?? AUDIENCE_COLORS.Solo;
                return (
                  <li key={e.id} className="group flex min-w-0 items-center gap-3 rounded-md px-2 py-2 hover:bg-card">
                    <div className="w-12 shrink-0 text-right leading-tight">
                      <p className="text-[15px] font-bold tabular-nums text-primary">{e.start}</p>
                      <p className="text-[10px] tabular-nums text-muted-foreground">{e.end}</p>
                    </div>
                    <span className={cn("h-9 w-1 shrink-0 rounded-full", c.bar)} />
                    <div className="min-w-0 flex-1">
                      <p className={cn("truncate text-[11px]", c.text)}>
                        {modeLabels[e.audience]} · {e.attraction.city}
                      </p>
                      <p className="truncate text-[13px] font-medium text-foreground" title={e.title}>
                        {e.title}
                      </p>
                      <p className="truncate text-[10px] text-muted-foreground">
                        {e.attraction.name} · <Users className="inline size-3" /> {e.participants.length + 1}
                      </p>
                    </div>
                    <button
                      type="button"
                      aria-label={`Modifier ${e.title}`}
                      onClick={() => onEdit(e)}
                      className="shrink-0 rounded-md p-1.5 text-muted-foreground opacity-0 transition-opacity hover:bg-accent hover:text-foreground focus:opacity-100 group-hover:opacity-100"
                    >
                      <Pencil className="size-3.5" />
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
    </Column>
  );
}

// ---------------------------------------------------------------------------
// Colonne 3 : notes récentes et activités récentes (modifiables)
// ---------------------------------------------------------------------------
function NotesColumn({
  notes,
  events,
  onAddNote,
  onEditNote,
  onEditEvent,
  className,
}: {
  notes: Note[];
  events: CalendarEvent[];
  onAddNote: () => void;
  onEditNote: (n: Note) => void;
  onEditEvent: (e: CalendarEvent) => void;
  className?: string;
}) {
  const [moreNotes, setMoreNotes] = useState(false);
  const [moreActivity, setMoreActivity] = useState(false);
  const activity = useMemo(
    () => [...events].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    [events],
  );
  const shownNotes = notes.slice(0, moreNotes ? 10 : 4);
  const shownActivity = activity.slice(0, moreActivity ? 10 : 4);

  return (
    <Column className={className}>
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-muted-foreground">Notes récemment modifiées</h2>
        <button type="button" aria-label="Ajouter une note" onClick={onAddNote} className="rounded-full p-1.5 text-primary hover:bg-accent">
          <Plus className="size-4" />
        </button>
      </div>
      {notes.length === 0 ? (
        <button
          type="button"
          onClick={onAddNote}
          className="mt-3 w-full rounded-md border border-dashed p-4 text-center text-xs text-muted-foreground hover:text-foreground"
        >
          Aucune note pour l'instant. Écrire la première note.
        </button>
      ) : (
        <ul className="mt-3 grid grid-cols-1 gap-1">
          {shownNotes.map((n) => (
            <li key={n.id}>
              <button
                type="button"
                onClick={() => onEditNote(n)}
                className="flex w-full min-w-0 items-center gap-3 rounded-md px-1.5 py-2 text-left hover:bg-accent"
              >
                <span
                  className={cn(
                    "flex size-9 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold text-white",
                    NOTE_COLORS[hash(n.id) % NOTE_COLORS.length],
                  )}
                >
                  {n.title.slice(0, 1).toUpperCase()}
                </span>
                <span className="min-w-0 flex-1">
                  <span className={cn("block truncate text-[13px] text-foreground", n.done && "text-muted-foreground line-through")}>
                    {n.title}
                  </span>
                  <span className="block truncate text-[11px] text-muted-foreground">
                    {n.eventTitle ? `${n.eventTitle} · ` : ""}
                    {n.author}
                  </span>
                </span>
                <span className="shrink-0 text-[10px] text-muted-foreground">{ago(n.updatedAt)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {notes.length > 4 && (
        <button type="button" onClick={() => setMoreNotes((v) => !v)} className="mt-2 text-xs font-medium text-primary hover:underline">
          {moreNotes ? "Voir moins" : "Voir plus"}
        </button>
      )}

      <h2 className="mt-6 text-sm font-semibold text-muted-foreground">Activités récentes</h2>
      <ul className="mt-3 grid grid-cols-1 gap-2">
        {shownActivity.map((e) => {
          const c = AUDIENCE_COLORS[e.audience] ?? AUDIENCE_COLORS.Solo;
          const edited = e.updatedAt !== e.createdAt;
          return (
            <li key={e.id} className={cn("flex min-w-0 items-center gap-3 rounded-md p-2.5", c.soft)}>
              <span className={cn("h-8 w-1 shrink-0 rounded-full", c.bar)} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[12px] font-medium text-foreground">{e.title}</p>
                <p className="truncate text-[10px] text-muted-foreground">
                  {edited ? "Modifié" : "Créé"} il y a {ago(e.updatedAt)} · {format(parseISO(e.date), "d MMM", { locale: fr })} à{" "}
                  {e.start}
                </p>
              </div>
              <button
                type="button"
                aria-label={`Modifier ${e.title}`}
                onClick={() => onEditEvent(e)}
                className={cn("flex size-7 shrink-0 items-center justify-center rounded-full bg-card shadow-sm hover:bg-accent", c.text)}
              >
                <Pencil className="size-3.5" />
              </button>
            </li>
          );
        })}
      </ul>
      {activity.length > 4 && (
        <button type="button" onClick={() => setMoreActivity((v) => !v)} className="mt-2 text-xs font-medium text-primary hover:underline">
          {moreActivity ? "Voir moins" : "Voir plus"}
        </button>
      )}
    </Column>
  );
}

// ---------------------------------------------------------------------------
// Tableaux : planning et notes
// ---------------------------------------------------------------------------
function PlanningTables({
  data,
  onEditEvent,
  onEditNote,
}: {
  data: CalendarData;
  onEditEvent: (e: CalendarEvent) => void;
  onEditNote: (n: Note) => void;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<"planning" | "notes">("planning");
  const [showPast, setShowPast] = useState(false);
  const planning = data.events
    .filter((e) => showPast || e.date >= data.today)
    .sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));

  async function toggleDone(n: Note) {
    await updateNote({ data: { id: n.id, title: n.title, text: n.text, date: n.date, eventId: n.eventId, done: !n.done } });
    await router.invalidate();
  }

  const th = "px-3 py-2 text-left text-[11px] font-medium text-muted-foreground";
  const td = "px-3 py-2.5 text-xs text-foreground";

  return (
    <Column className="p-0">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-3">
        <div role="tablist" aria-label="Tableaux" className="flex gap-4">
          {(
            [
              ["planning", `Mon planning (${planning.length})`],
              ["notes", `Tableau des notes (${data.notes.length})`],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={tab === value}
              onClick={() => setTab(value)}
              className={cn(
                "-mb-3 border-b-2 pb-3 text-sm transition-colors",
                tab === value ? "border-primary font-semibold text-primary" : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              {label}
            </button>
          ))}
        </div>
        {tab === "planning" && (
          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            <input type="checkbox" checked={showPast} onChange={(e) => setShowPast(e.target.checked)} />
            Afficher les événements passés
          </label>
        )}
      </div>

      <div className="overflow-x-auto">
        {tab === "planning" ? (
          <table className="w-full min-w-[720px]">
            <thead className="bg-surface">
              <tr>
                <th className={th}>Date</th>
                <th className={th}>Horaire</th>
                <th className={th}>Activité</th>
                <th className={th}>Lieu</th>
                <th className={th}>Public</th>
                <th className={th}>Participants</th>
                <th className={cn(th, "text-right")}>Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {planning.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-3 py-6 text-center text-xs text-muted-foreground">
                    Aucun événement à venir.
                  </td>
                </tr>
              )}
              {planning.map((e) => {
                const c = AUDIENCE_COLORS[e.audience] ?? AUDIENCE_COLORS.Solo;
                return (
                  <tr key={e.id} className={cn("hover:bg-surface/60", e.date < data.today && "opacity-60")}>
                    <td className={cn(td, "whitespace-nowrap first-letter:uppercase")}>{format(parseISO(e.date), "EEE d MMM yyyy", { locale: fr })}</td>
                    <td className={cn(td, "whitespace-nowrap tabular-nums")}>
                      {e.start} – {e.end}
                    </td>
                    <td className={cn(td, "font-medium")}>{e.title}</td>
                    <td className={td}>
                      {e.attraction.name}
                      <span className="block text-[10px] text-muted-foreground">{e.attraction.city}</span>
                    </td>
                    <td className={td}>
                      <span className={cn("rounded-full px-2 py-0.5 text-[11px]", c.soft, c.text)}>{modeLabels[e.audience]}</span>
                    </td>
                    <td className={cn(td, "tabular-nums")}>{e.participants.length + 1}</td>
                    <td className={cn(td, "text-right")}>
                      <button
                        type="button"
                        onClick={() => onEditEvent(e)}
                        className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-primary hover:bg-accent"
                      >
                        <Pencil className="size-3.5" /> Modifier
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : (
          <table className="w-full min-w-[720px]">
            <thead className="bg-surface">
              <tr>
                <th className={cn(th, "w-10")}>Fait</th>
                <th className={th}>Note</th>
                <th className={th}>Jour</th>
                <th className={th}>Événement lié</th>
                <th className={th}>Auteur</th>
                <th className={th}>Modifiée</th>
                <th className={cn(th, "text-right")}>Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {data.notes.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-3 py-6 text-center text-xs text-muted-foreground">
                    Aucune note. Utilisez « Nouvelle note » pour commencer votre planning.
                  </td>
                </tr>
              )}
              {data.notes.map((n) => (
                <tr key={n.id} className="hover:bg-surface/60">
                  <td className={td}>
                    <button
                      type="button"
                      aria-label={n.done ? "Marquer comme à faire" : "Marquer comme fait"}
                      onClick={() => void toggleDone(n)}
                      className={n.done ? "text-success" : "text-muted-foreground hover:text-foreground"}
                    >
                      {n.done ? <CheckCircle2 className="size-4" /> : <Circle className="size-4" />}
                    </button>
                  </td>
                  <td className={td}>
                    <span className={cn("font-medium", n.done && "text-muted-foreground line-through")}>{n.title}</span>
                    {n.text && <span className="block max-w-md truncate text-[11px] text-muted-foreground">{n.text}</span>}
                  </td>
                  <td className={cn(td, "whitespace-nowrap")}>{n.date ? format(parseISO(n.date), "d MMM yyyy", { locale: fr }) : "—"}</td>
                  <td className={td}>{n.eventTitle ?? "—"}</td>
                  <td className={td}>{n.author}</td>
                  <td className={cn(td, "whitespace-nowrap text-muted-foreground")}>il y a {ago(n.updatedAt)}</td>
                  <td className={cn(td, "text-right")}>
                    <button
                      type="button"
                      onClick={() => onEditNote(n)}
                      className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-primary hover:bg-accent"
                    >
                      <Pencil className="size-3.5" /> Modifier
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </Column>
  );
}

// ---------------------------------------------------------------------------
// Fenêtres : événement et note (création, modification, suppression)
// ---------------------------------------------------------------------------
function useSaver(onClose: () => void) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  async function run(action: () => Promise<unknown>) {
    setSaving(true);
    setError(null);
    try {
      await action();
      await router.invalidate();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "L'enregistrement a échoué.");
    } finally {
      setSaving(false);
    }
  }
  return { error, saving, run };
}

function EventDialog({
  event,
  date,
  attractions,
  onClose,
}: {
  event: CalendarEvent | null;
  date: Date;
  attractions: CalendarData["attractions"];
  onClose: () => void;
}) {
  const { error, saving, run } = useSaver(onClose);

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const fields = {
      title: String(f.get("title")),
      date: String(f.get("date")),
      start: String(f.get("start")),
      end: String(f.get("end")),
      attractionId: Number(f.get("attractionId")),
      audience: String(f.get("audience")) as VisitMode,
    };
    void run(() =>
      event
        ? updateEvent({ data: { id: event.id, ...fields } })
        : createEvent({ data: { ...fields, organizerId: Number(f.get("organizerId")) } }),
    );
  }

  function onDelete() {
    if (!event) return;
    if (!window.confirm(`Supprimer définitivement l'événement « ${event.title} » ? Cette action est irréversible.`)) return;
    void run(() => deleteEvent({ data: { id: event.id } }));
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{event ? "Modifier l'événement" : "Nouvel événement"}</DialogTitle>
          <DialogDescription>Les changements sont enregistrés dans MongoDB Atlas et visibles par tous.</DialogDescription>
        </DialogHeader>
        <form id="event-form" onSubmit={onSubmit} className="grid gap-3 text-xs">
          <label className="grid gap-1">
            Titre
            <input name="title" required minLength={3} maxLength={80} defaultValue={event?.title} className={fieldClass} />
          </label>
          <div className="grid grid-cols-3 gap-2">
            <label className="grid gap-1">
              Date
              <input name="date" type="date" required defaultValue={event?.date ?? dayKey(date)} className={fieldClass} />
            </label>
            <label className="grid gap-1">
              Début
              <input name="start" type="time" required defaultValue={event?.start ?? "09:00"} className={fieldClass} />
            </label>
            <label className="grid gap-1">
              Fin
              <input name="end" type="time" required defaultValue={event?.end ?? "12:00"} className={fieldClass} />
            </label>
          </div>
          <label className="grid gap-1">
            Attraction
            <select name="attractionId" required defaultValue={event?.attraction.id} className={fieldClass}>
              {attractions.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} ({a.city})
                </option>
              ))}
            </select>
          </label>
          <div className={cn("grid gap-2", event ? "grid-cols-1" : "grid-cols-2")}>
            <label className="grid gap-1">
              Public
              <select name="audience" defaultValue={event?.audience ?? "Couples"} className={fieldClass}>
                {visitModes.map((m) => (
                  <option key={m} value={m}>
                    {modeLabels[m]}
                  </option>
                ))}
              </select>
            </label>
            {!event && (
              <label className="grid gap-1">
                Organisateur (ID visiteur)
                <input name="organizerId" required inputMode="numeric" pattern="\d+" defaultValue={currentUser.visitorId} className={fieldClass} />
              </label>
            )}
          </div>
          {error && <p className="text-destructive">{error}</p>}
        </form>
        <DialogFooter className="gap-2 sm:justify-between">
          {event ? (
            <button
              type="button"
              onClick={onDelete}
              disabled={saving}
              className="inline-flex h-9 items-center gap-1.5 rounded-md px-3 text-sm text-destructive hover:bg-destructive/10 disabled:opacity-60"
            >
              <Trash2 className="size-4" /> Supprimer
            </button>
          ) : (
            <span />
          )}
          <button
            type="submit"
            form="event-form"
            disabled={saving}
            className="h-9 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-60"
          >
            {saving ? "Enregistrement…" : event ? "Enregistrer" : "Créer l'événement"}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function NoteDialog({
  note,
  events,
  defaultDate,
  onClose,
}: {
  note: Note | null;
  events: CalendarEvent[];
  defaultDate: string;
  onClose: () => void;
}) {
  const { error, saving, run } = useSaver(onClose);
  const sortedEvents = [...events].sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const fields = {
      title: String(f.get("title")),
      text: String(f.get("text") ?? ""),
      date: String(f.get("date") || "") || null,
      eventId: String(f.get("eventId") || "") || null,
      done: f.get("done") === "on",
    };
    void run(() => (note ? updateNote({ data: { id: note.id, ...fields } }) : createNote({ data: { ...fields, author: loadAuthor() } })));
  }

  function onDelete() {
    if (!note) return;
    if (!window.confirm(`Supprimer définitivement la note « ${note.title} » ? Cette action est irréversible.`)) return;
    void run(() => deleteNote({ data: { id: note.id } }));
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{note ? "Modifier la note" : "Nouvelle note"}</DialogTitle>
          <DialogDescription>Une note de planning, un compte rendu ou une idée, rattachée à un jour ou à un événement.</DialogDescription>
        </DialogHeader>
        <form id="note-form" onSubmit={onSubmit} className="grid gap-3 text-xs">
          <label className="grid gap-1">
            Titre
            <input name="title" required maxLength={120} defaultValue={note?.title} className={fieldClass} />
          </label>
          <label className="grid gap-1">
            Contenu
            <textarea
              name="text"
              rows={4}
              maxLength={2000}
              defaultValue={note?.text}
              className="w-full rounded-md border bg-card px-2 py-1.5 text-sm text-foreground"
            />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="grid gap-1">
              Jour du planning
              <input name="date" type="date" defaultValue={note ? (note.date ?? "") : defaultDate} className={fieldClass} />
            </label>
            <label className="grid gap-1">
              Événement lié
              <select name="eventId" defaultValue={note?.eventId ?? ""} className={fieldClass}>
                <option value="">Aucun</option>
                {sortedEvents.map((e) => (
                  <option key={e.id} value={e.id}>
                    {format(parseISO(e.date), "d MMM", { locale: fr })} · {e.title}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label className="flex items-center gap-2">
            <input name="done" type="checkbox" defaultChecked={note?.done} /> Terminé
          </label>
          {error && <p className="text-destructive">{error}</p>}
        </form>
        <DialogFooter className="gap-2 sm:justify-between">
          {note ? (
            <button
              type="button"
              onClick={onDelete}
              disabled={saving}
              className="inline-flex h-9 items-center gap-1.5 rounded-md px-3 text-sm text-destructive hover:bg-destructive/10 disabled:opacity-60"
            >
              <Trash2 className="size-4" /> Supprimer
            </button>
          ) : (
            <span />
          )}
          <button
            type="submit"
            form="note-form"
            disabled={saving}
            className="h-9 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-60"
          >
            {saving ? "Enregistrement…" : note ? "Enregistrer" : "Créer la note"}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
