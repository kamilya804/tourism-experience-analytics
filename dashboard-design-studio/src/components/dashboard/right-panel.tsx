import type React from "react";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, useRouter } from "@tanstack/react-router";
import {
  addDays,
  addMonths,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  startOfMonth,
  startOfWeek,
} from "date-fns";
import { fr } from "date-fns/locale";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Info,
  MapPinned,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Star,
  Users,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  currentUser,
  modeLabels,
  monthsShort,
  parseDay,
  visitModes,
  visitorName,
  type Attraction,
  type Dashboard,
  type TourEvent,
} from "@/lib/dashboard-data";
import { photoFor } from "@/lib/place-photos";
import { createNote } from "@/lib/calendar.functions";
import { usePreferences } from "@/lib/preferences";
import { createEvent } from "@/lib/tourism.functions";
import { cn } from "@/lib/utils";

const weekDays = ["Dim", "Lun", "Mar", "Mer", "Jeu", "Ven", "Sam"];
const dayKey = (d: Date) => format(d, "yyyy-MM-dd");

function monthDays(month: Date) {
  const days: Date[] = [];
  const last = endOfWeek(endOfMonth(month));
  for (let day = startOfWeek(startOfMonth(month)); day <= last; day = addDays(day, 1)) days.push(day);
  return days;
}

const fieldClass = "h-9 w-full rounded-md border bg-card px-2 text-sm";

function NewEventDialog({
  open,
  onOpenChange,
  date,
  attractions,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  date: Date;
  attractions: Attraction[];
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setSaving(true);
    setError(null);
    try {
      await createEvent({
        data: {
          title: String(f.get("title")),
          date: String(f.get("date")),
          start: String(f.get("start")),
          end: String(f.get("end")),
          attractionId: Number(f.get("attractionId")),
          audience: String(f.get("audience")) as TourEvent["audience"],
          organizerId: Number(f.get("organizerId")),
        },
      });
      await router.invalidate();
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Création impossible.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Nouvel événement</DialogTitle>
          <DialogDescription>L'événement est enregistré dans MongoDB Atlas et visible par tous les visiteurs.</DialogDescription>
        </DialogHeader>
        <form id="new-event" onSubmit={onSubmit} className="grid gap-3 text-xs">
          <label className="grid gap-1">
            Titre
            <input name="title" required minLength={3} maxLength={80} className={fieldClass} />
          </label>
          <div className="grid grid-cols-3 gap-2">
            <label className="grid gap-1">
              Date
              <input name="date" type="date" required defaultValue={dayKey(date)} className={fieldClass} />
            </label>
            <label className="grid gap-1">
              Début
              <input name="start" type="time" required defaultValue="09:00" className={fieldClass} />
            </label>
            <label className="grid gap-1">
              Fin
              <input name="end" type="time" required defaultValue="12:00" className={fieldClass} />
            </label>
          </div>
          <label className="grid gap-1">
            Attraction
            <select name="attractionId" required className={fieldClass}>
              {[...attractions]
                .sort((a, b) => a.name.localeCompare(b.name))
                .map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({a.city})
                  </option>
                ))}
            </select>
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="grid gap-1">
              Public
              <select name="audience" className={fieldClass}>
                {visitModes.map((m) => (
                  <option key={m} value={m}>
                    {modeLabels[m]}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid gap-1">
              Organisateur (ID visiteur)
              <input name="organizerId" required inputMode="numeric" pattern="\d+" defaultValue={currentUser.visitorId} className={fieldClass} />
            </label>
          </div>
          {error && <p className="text-destructive">{error}</p>}
        </form>
        <DialogFooter>
          <button
            type="submit"
            form="new-event"
            disabled={saving}
            className="h-9 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-60"
          >
            {saving ? "Enregistrement…" : "Créer l'événement"}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const AVATAR_COLORS = ["bg-violet-500", "bg-primary", "bg-emerald-500", "bg-rose-500", "bg-amber-500"];

function Section({ title, action, children }: { title: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="border-t px-5 py-5">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-[15px] font-semibold text-foreground">{title}</h3>
        {action}
      </div>
      {children}
    </section>
  );
}

// Panneau de droite du tableau de bord, façon « fiche détail » :
// en-tête (prochain événement), agenda, ajout, programme du jour dépliable,
// derniers avis en bulles et champ pour laisser une note (enregistrée dans MongoDB).
export function RightPanel({ data, focusDay }: { data: Dashboard; focusDay?: { day: string; nonce: number } | undefined }) {
  const router = useRouter();
  const [selected, setSelected] = useState(() => parseDay(data.today));
  const [month, setMonth] = useState(() => startOfMonth(parseDay(data.today)));
  const [dialogOpen, setDialogOpen] = useState(false);
  const [programmeOpen, setProgrammeOpen] = useState(true);
  const [note, setNote] = useState("");
  const [noteState, setNoteState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const prefs = usePreferences();

  useEffect(() => {
    if (!focusDay) return;
    const d = parseDay(focusDay.day);
    setSelected(d);
    setMonth(startOfMonth(d));
    setProgrammeOpen(true);
  }, [focusDay]);

  const eventsByDay = useMemo(() => {
    const map = new Map<string, TourEvent[]>();
    for (const e of data.events) map.set(e.date, [...(map.get(e.date) ?? []), e]);
    for (const list of map.values()) list.sort((a, b) => a.start.localeCompare(b.start));
    return map;
  }, [data.events]);
  const dayEvents = eventsByDay.get(dayKey(selected)) ?? [];
  const upcoming = useMemo(
    () =>
      data.events
        .filter((e) => e.date >= data.today)
        .sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start)),
    [data.events, data.today],
  );
  const next = upcoming[0];
  const nextPhoto = next ? (photoFor(next.attraction.name) ?? photoFor(next.attraction.city)) : undefined;

  const select = (day: Date) => {
    setSelected(day);
    if (!isSameMonth(day, month)) setMonth(startOfMonth(day));
  };

  async function saveNote(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const text = note.trim();
    if (!text) return;
    setNoteState("saving");
    try {
      await createNote({ data: { title: text.slice(0, 120), text, date: dayKey(selected), eventId: null, done: false, author: prefs.displayName } });
      setNote("");
      setNoteState("saved");
      void router.invalidate();
    } catch {
      setNoteState("error");
    }
  }

  return (
    <aside className="overflow-hidden rounded-md border bg-card shadow-card xl:sticky xl:top-4 xl:max-h-[calc(100vh-2rem)] xl:overflow-y-auto" aria-label="Agenda et avis">
      {/* En-tête : prochain événement */}
      <header className="bg-surface px-5 pb-5 pt-5">
        <p className="text-[34px] font-bold leading-none tracking-tight text-foreground">
          {upcoming.length}
          <span className="ml-2 text-base font-semibold text-muted-foreground">
            événement{upcoming.length > 1 ? "s" : ""} à venir
          </span>
        </p>
        {next ? (
          <>
            <p className="mt-4 text-[15px] font-medium uppercase leading-snug tracking-wide text-foreground">{next.title}</p>
            <p className="mt-1 text-[13px] text-muted-foreground first-letter:uppercase">
              {format(parseDay(next.date), "EEE d MMM yyyy", { locale: fr })} · {next.start} – {next.end}
            </p>
            <div className="mt-4 flex items-center gap-3">
              <span className="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-muted">
                {nextPhoto ? (
                  <img src={nextPhoto.thumb || nextPhoto.url} alt="" referrerPolicy="no-referrer" className="size-full object-cover" />
                ) : (
                  <MapPinned className="size-4 text-foreground" />
                )}
              </span>
              <span className="min-w-0">
                <span className="block truncate text-[14px] font-semibold text-foreground">{next.attraction.name}</span>
                <span className="block text-[11px] text-muted-foreground">{next.attraction.city}, Indonésie</span>
              </span>
            </div>
            <div className="mt-4 flex items-center justify-between border-t pt-4 text-[13px]">
              <span className="text-muted-foreground">Public / Participants</span>
              <span className="flex items-center gap-2">
                <span className="font-medium text-foreground">
                  {modeLabels[next.audience]} · {next.participants.length + 1}
                </span>
                <Link to="/calendrier" aria-label="Modifier dans le calendrier" className="rounded p-1 text-primary hover:bg-accent">
                  <Pencil className="size-4" />
                </Link>
              </span>
            </div>
          </>
        ) : (
          <p className="mt-3 text-[13px] text-muted-foreground">Aucun événement prévu pour le moment.</p>
        )}
      </header>

      {/* Agenda */}
      <Section
        title="Agenda"
        action={
          <Link to="/calendrier" aria-label="Ouvrir le calendrier complet" className="rounded p-1 text-primary hover:bg-accent">
            <MoreHorizontal className="size-5" />
          </Link>
        }
      >
        <div className="rounded-md bg-surface p-3">
          <div className="flex items-center justify-between">
            <button type="button" aria-label="Mois précédent" onClick={() => setMonth((m) => addMonths(m, -1))} className="rounded-md p-1 hover:bg-accent">
              <ChevronLeft className="size-4" />
            </button>
            <span className="text-[13px] font-semibold text-foreground first-letter:uppercase">
              {format(month, "MMMM yyyy", { locale: fr })}
            </span>
            <button type="button" aria-label="Mois suivant" onClick={() => setMonth((m) => addMonths(m, 1))} className="rounded-md p-1 hover:bg-accent">
              <ChevronRight className="size-4" />
            </button>
          </div>
          <div className="mt-2 grid grid-cols-7 gap-y-0.5 text-center text-[11px]">
            {weekDays.map((d) => (
              <span key={d} className="pb-1 text-[10px] text-muted-foreground">
                {d.slice(0, 2)}
              </span>
            ))}
            {monthDays(month).map((day) => {
              const key = dayKey(day);
              const isSel = isSameDay(day, selected);
              const count = eventsByDay.get(key)?.length ?? 0;
              return (
                <button
                  key={key}
                  type="button"
                  aria-label={`${format(day, "d MMMM yyyy", { locale: fr })}${count ? `, ${count} événement(s)` : ""}`}
                  aria-pressed={isSel}
                  onClick={() => {
                    select(day);
                    setProgrammeOpen(true);
                  }}
                  className={cn(
                    "mx-auto flex size-7 items-center justify-center rounded-full transition-colors",
                    isSel
                      ? "bg-primary font-semibold text-primary-foreground"
                      : count > 0
                        ? "bg-primary-soft font-medium text-primary hover:bg-primary/20"
                        : isSameMonth(day, month)
                          ? "text-foreground hover:bg-accent"
                          : "text-muted-foreground/50 hover:bg-accent",
                    key === data.today && !isSel && "ring-1 ring-primary",
                  )}
                >
                  {format(day, "d")}
                </button>
              );
            })}
          </div>
        </div>

        {/* Encadré d'information */}
        <div className="mt-4 flex gap-3 rounded-md bg-surface p-4">
          <Info className="mt-0.5 size-5 shrink-0 fill-foreground text-surface" />
          <div className="min-w-0">
            <p className="text-[14px] font-semibold text-foreground first-letter:uppercase">
              {format(selected, "EEEE d MMMM", { locale: fr })}
            </p>
            <p className="mt-1 text-[12px] leading-snug text-muted-foreground">
              {dayEvents.length
                ? `${dayEvents.length} activité${dayEvents.length > 1 ? "s" : ""} prévue${dayEvents.length > 1 ? "s" : ""} ce jour. Le détail est dans le programme ci-dessous.`
                : "Aucune activité ce jour. Vous pouvez toujours en ajouter une."}
            </p>
            <div className="mt-3 flex justify-end">
              <Link
                to="/calendrier"
                className="inline-flex items-center gap-1.5 rounded-md border border-foreground/70 bg-card px-2.5 py-1 text-[12px] text-foreground hover:bg-accent"
              >
                <ExternalLink className="size-3.5" /> Voir le planning
              </Link>
            </div>
          </div>
        </div>

        {/* Ajout */}
        <button
          type="button"
          onClick={() => setDialogOpen(true)}
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-md border-2 border-dashed border-muted-foreground/40 py-3.5 text-[14px] hover:border-primary/60 hover:bg-primary-soft/40"
        >
          <span className="font-semibold text-foreground">Nouvel événement</span>
          <span className="text-muted-foreground">ou</span>
          <span className="flex items-center gap-1 font-medium text-primary">
            <Plus className="size-4" /> Ajouter
          </span>
        </button>
        <p className="my-2 text-center text-[13px] text-muted-foreground">ou</p>
        <Link
          to="/calendrier"
          className="flex w-full items-center justify-center gap-2 rounded-md border border-primary py-1.5 text-[14px] font-medium text-primary hover:bg-primary-soft"
        >
          <Search className="size-4" /> Chercher un événement
        </Link>
      </Section>

      {/* Programme du jour (dépliable) */}
      <section className="border-t">
        <button
          type="button"
          aria-expanded={programmeOpen}
          onClick={() => setProgrammeOpen((o) => !o)}
          className="flex w-full items-center justify-between px-5 py-4 text-left"
        >
          <span className="text-[15px] font-semibold text-foreground">
            Programme du jour {dayEvents.length > 0 && <span className="text-muted-foreground">({dayEvents.length})</span>}
          </span>
          <ChevronDown className={cn("size-5 transition-transform", programmeOpen && "rotate-180")} />
        </button>
        {programmeOpen && (
          <ul className="grid grid-cols-1 gap-2 px-5 pb-5">
            {dayEvents.length === 0 && <li className="text-[12px] text-muted-foreground">Rien de prévu ce jour.</li>}
            {dayEvents.map((item) => (
              <li key={item.id} className="flex min-w-0 items-center gap-3 rounded-md border p-2.5">
                <span className="w-11 shrink-0 text-right leading-tight">
                  <span className="block text-[13px] font-bold tabular-nums text-primary">{item.start}</span>
                  <span className="block text-[10px] tabular-nums text-muted-foreground">{item.end}</span>
                </span>
                <span className="h-8 w-1 shrink-0 rounded-full bg-primary/70" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-medium text-foreground">{item.title}</span>
                  <span className="flex items-center gap-1 truncate text-[11px] text-muted-foreground">
                    {item.attraction.name} · <Users className="size-3 shrink-0" /> {item.participants.length + 1}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Derniers avis, en bulles (masqués en mode « agenda compact ») */}
      {!prefs.compactAgenda && <Section title={`Derniers avis (${Math.min(3, data.latestVisits.length)})`}>
        <ul className="grid grid-cols-1 gap-3">
          {data.latestVisits.slice(0, 3).map((v, i) => (
            <li key={v.id} className="flex min-w-0 items-start gap-2.5">
              <span
                className={cn(
                  "flex size-8 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold text-white",
                  AVATAR_COLORS[i % AVATAR_COLORS.length],
                )}
              >
                {v.user.country.slice(0, 2).toUpperCase()}
              </span>
              <div className="min-w-0 flex-1 rounded-lg rounded-tl-none bg-primary-soft px-3 py-2">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="truncate text-[12px] font-semibold text-foreground">{visitorName(v.user)}</span>
                  <span className="shrink-0 text-[11px] text-muted-foreground">
                    {monthsShort[v.month - 1]} {v.year}
                  </span>
                </div>
                <p className="mt-1 text-[12px] text-foreground">
                  {v.attraction} — <Star className="inline size-3 -translate-y-px fill-amber-400 text-amber-400" /> {v.rating}/5
                </p>
                <p className="text-[11px] text-muted-foreground">
                  {v.user.country} · {modeLabels[v.mode]?.toLowerCase()}
                </p>
              </div>
            </li>
          ))}
        </ul>
        <form onSubmit={saveNote} className="mt-4">
          <textarea
            value={note}
            onChange={(e) => {
              setNote(e.target.value);
              if (noteState !== "idle") setNoteState("idle");
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                e.currentTarget.form?.requestSubmit();
              }
            }}
            rows={2}
            maxLength={2000}
            placeholder="Laisser une note pour ce jour…"
            aria-label="Laisser une note"
            className="w-full resize-none rounded-md border bg-card px-3 py-2 text-[13px] text-foreground placeholder:text-muted-foreground"
          />
          <p
            className={cn(
              "mt-1 text-[11px]",
              noteState === "error" ? "text-destructive" : noteState === "saved" ? "text-success" : "text-muted-foreground",
            )}
          >
            {noteState === "saving"
              ? "Enregistrement…"
              : noteState === "saved"
                ? "Note enregistrée dans le calendrier."
                : noteState === "error"
                  ? "La note n'a pas pu être enregistrée."
                  : "Entrée pour enregistrer · Maj + Entrée pour aller à la ligne"}
          </p>
        </form>
      </Section>}
      {prefs.compactAgenda && (
        <p className="border-t px-5 py-3 text-[11px] text-muted-foreground">
          Agenda compact activé. <Link to="/parametres" className="text-primary hover:underline">Modifier</Link>
        </p>
      )}

      <NewEventDialog open={dialogOpen} onOpenChange={setDialogOpen} date={selected} attractions={data.attractions} />
    </aside>
  );
}
