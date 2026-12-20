import { useMemo, useState, type FormEvent } from "react";
import { useRouter } from "@tanstack/react-router";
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
import { CalendarCheck, ChevronLeft, ChevronRight, MapPinned, Plus, Users } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  fmtDateUtc,
  modeLabels,
  monthsShort,
  parseDay,
  visitModes,
  visitorName,
  type Attraction,
  type Dashboard,
  type TourEvent,
} from "@/lib/dashboard-data";
import { createEvent } from "@/lib/tourism.functions";
import { cn } from "@/lib/utils";
import { Panel, PanelTitle } from "./card";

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
              <input name="organizerId" required inputMode="numeric" pattern="\d+" className={fieldClass} />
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

export function RightPanel({ data }: { data: Dashboard }) {
  const [selected, setSelected] = useState(() => parseDay(data.today));
  const [month, setMonth] = useState(() => startOfMonth(parseDay(data.today)));
  const [dialogOpen, setDialogOpen] = useState(false);

  const eventsByDay = useMemo(() => {
    const map = new Map<string, TourEvent[]>();
    for (const e of data.events) map.set(e.date, [...(map.get(e.date) ?? []), e]);
    return map;
  }, [data.events]);
  const dayEvents = eventsByDay.get(dayKey(selected)) ?? [];

  const recent = [
    ...[...data.events]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 2)
      .map((e) => ({
        key: e.id,
        icon: CalendarCheck,
        tone: "primary",
        parts: [`${visitorName(e.organizer)} `, `a créé l'événement « ${e.title} »`, ` à ${e.attraction.name}.`],
        time: `Créé le ${fmtDateUtc(e.createdAt, { day: "numeric", month: "long" })}`,
      })),
    ...data.latestVisits.slice(0, 3).map((v) => ({
      key: `v${v.id}`,
      icon: MapPinned,
      tone: "success",
      parts: [
        `${visitorName(v.user)} (${v.user.country}) `,
        `a visité ${v.attraction}`,
        ` (${modeLabels[v.mode]?.toLowerCase()}) et l'a noté ${v.rating}/5.`,
      ],
      time: `${monthsShort[v.month - 1]} ${v.year} · dernière visite enregistrée`,
    })),
  ];

  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-1">
      <Panel>
        <div className="flex items-center justify-between">
          <h2 className="text-[15px] font-semibold text-foreground first-letter:uppercase">
            {format(month, "MMMM yyyy", { locale: fr })}
          </h2>
          <div className="flex items-center gap-1">
            <button
              type="button"
              aria-label="Mois précédent"
              onClick={() => setMonth((m) => addMonths(m, -1))}
              className="rounded-md p-1.5 text-foreground hover:bg-accent"
            >
              <ChevronLeft className="size-4" />
            </button>
            <button
              type="button"
              aria-label="Mois suivant"
              onClick={() => setMonth((m) => addMonths(m, 1))}
              className="rounded-md p-1.5 text-foreground hover:bg-accent"
            >
              <ChevronRight className="size-4" />
            </button>
          </div>
        </div>
        <div className="mt-4 grid grid-cols-7 gap-y-1 text-center text-[11px]">
          {weekDays.map((day) => (
            <span key={day} className="pb-1 text-muted-foreground">
              {day}
            </span>
          ))}
          {monthDays(month).map((day) => {
            const isSelected = isSameDay(day, selected);
            const count = eventsByDay.get(dayKey(day))?.length ?? 0;
            return (
              <button
                key={day.toISOString()}
                type="button"
                aria-label={`${format(day, "d MMMM yyyy", { locale: fr })}${count ? `, ${count} événement(s)` : ""}`}
                aria-pressed={isSelected}
                onClick={() => {
                  setSelected(day);
                  if (!isSameMonth(day, month)) setMonth(startOfMonth(day));
                }}
                className={cn(
                  "relative mx-auto flex size-7 items-center justify-center rounded-sm transition-colors",
                  isSelected
                    ? "bg-primary font-medium text-primary-foreground"
                    : isSameMonth(day, month)
                      ? "text-foreground hover:bg-accent"
                      : "text-muted-foreground/60 hover:bg-accent",
                )}
              >
                {format(day, "d")}
                {count > 0 && (
                  <span
                    className={cn(
                      "absolute bottom-0.5 size-1 rounded-full",
                      isSelected ? "bg-primary-foreground" : "bg-success",
                    )}
                  />
                )}
              </button>
            );
          })}
        </div>

        <div className="mt-5 border-t pt-5">
          <div className="flex items-center justify-between">
            <PanelTitle>Programme</PanelTitle>
            <button
              type="button"
              aria-label="Ajouter un événement"
              onClick={() => setDialogOpen(true)}
              className="text-muted-foreground hover:text-foreground"
            >
              <Plus className="size-5" strokeWidth={1.6} />
            </button>
          </div>
          <p className="mt-0.5 text-[11px] text-muted-foreground first-letter:uppercase">
            {format(selected, "EEEE d MMMM yyyy", { locale: fr })}
          </p>
          {dayEvents.length === 0 && (
            <p className="mt-4 text-[11px] text-muted-foreground">Aucun événement ce jour.</p>
          )}
          <ul className="mt-4 space-y-5">
            {dayEvents.map((item, i) => (
              <li key={item.id} className="grid grid-cols-[3.5rem_minmax(0,1fr)] gap-3">
                <p className="text-[10px] leading-snug text-muted-foreground">
                  {item.start} à
                  <br />
                  {item.end}
                </p>
                <div className="min-w-0 border-l pl-3">
                  <p className="text-[13px] font-semibold text-foreground">{item.title}</p>
                  <span
                    className={cn(
                      "mt-1.5 inline-block max-w-full truncate rounded-sm px-1.5 py-0.5 text-[10px] text-foreground",
                      i % 2 === 0 ? "bg-success-soft" : "bg-primary-soft",
                    )}
                  >
                    {item.attraction.name} · {item.attraction.city}
                  </span>
                  <p className="mt-1.5 flex items-center gap-1.5 text-[11px] text-primary">
                    <Users className="size-3 shrink-0" />
                    <span className="truncate">
                      {modeLabels[item.audience]} · {item.participants.length + 1} participant
                      {item.participants.length ? "s" : ""}
                    </span>
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </Panel>

      <Panel className="self-start">
        <div className="flex items-center justify-between gap-3">
          <PanelTitle>Activités récentes</PanelTitle>
        </div>
        <ul className="mt-4 space-y-4">
          {recent.map((item) => {
            const Icon = item.icon;
            return (
              <li key={item.key} className="grid grid-cols-[auto_minmax(0,1fr)] gap-3">
                <span
                  className={cn(
                    "flex size-7 items-center justify-center rounded-full text-primary-foreground",
                    item.tone === "success" ? "bg-success" : "bg-primary",
                  )}
                >
                  <Icon className="size-3.5" />
                </span>
                <div className="min-w-0">
                  <p className="text-[11px] leading-snug text-muted-foreground">
                    {item.parts[0]}
                    <span className="font-semibold text-foreground">{item.parts[1]}</span>
                    {item.parts[2]}
                  </p>
                  <p className="mt-1 text-[10px] text-muted-foreground/80">{item.time}</p>
                </div>
              </li>
            );
          })}
        </ul>
      </Panel>

      <NewEventDialog open={dialogOpen} onOpenChange={setDialogOpen} date={selected} attractions={data.attractions} />
    </div>
  );
}

