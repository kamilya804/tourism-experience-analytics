import { useState, type FormEvent } from "react";
import { useRouter } from "@tanstack/react-router";
import {
  AlertTriangle,
  Award,
  CalendarDays,
  Crown,
  Heart,
  Landmark,
  MapPin,
  Mountain,
  Send,
  Star,
  Trees,
  Trophy,
  Users,
  Waves,
  type LucideIcon,
} from "lucide-react";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import {
  fmt,
  fmtDateUtc,
  fmtRating,
  fmtTimeUtc,
  utcDay,
  visitorName,
  visitorPlace,
  type Attraction,
  type Dashboard,
  type Message,
  type TourEvent,
} from "@/lib/dashboard-data";
import { sendMessage } from "@/lib/tourism.functions";
import { cn } from "@/lib/utils";
import { FilterMenu, Panel, PanelTitle, ViewAll } from "./card";

const avatarTones = ["bg-primary-soft text-primary", "bg-success-soft text-success", "bg-muted text-foreground"];

function Initials({ id }: { id: number }) {
  return (
    <span
      className={cn(
        "flex size-7 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold",
        avatarTones[id % avatarTones.length],
      )}
    >
      {String(id).slice(-2)}
    </span>
  );
}

function messageTime(iso: string, today: string) {
  const yesterday = new Date(Date.parse(`${today}T00:00:00Z`) - 86400000).toISOString().slice(0, 10);
  if (utcDay(iso) === today) return fmtTimeUtc(iso);
  if (utcDay(iso) === yesterday) return "Hier";
  return fmtDateUtc(iso, { day: "numeric", month: "short" });
}

function MessageItem({ message, today }: { message: Message; today: string }) {
  return (
    <li className="grid grid-cols-[auto_minmax(0,1fr)] gap-2.5">
      <Initials id={message.from.id} />
      <div className="min-w-0">
        <div className="flex items-baseline justify-between gap-2">
          <p className="truncate text-[13px] font-semibold text-foreground" title={visitorPlace(message.from)}>
            {visitorName(message.from)}
          </p>
          <span className="shrink-0 text-[10px] text-muted-foreground">{messageTime(message.sentAt, today)}</span>
        </div>
        <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-muted-foreground">{message.text}</p>
      </div>
    </li>
  );
}

export function Messages({ messages, events, today }: { messages: Message[]; events: TourEvent[]; today: string }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const router = useRouter();
  const upcoming = events.filter((e) => e.date >= today);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setSending(true);
    setError(null);
    try {
      await sendMessage({
        data: {
          fromId: Number(form.get("fromId")),
          text: String(form.get("text") ?? ""),
          eventId: String(form.get("eventId") || "") || undefined,
        },
      });
      e.currentTarget.reset();
      await router.invalidate();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Envoi impossible.");
    } finally {
      setSending(false);
    }
  }

  return (
    <Panel>
      <div id="messages" className="flex scroll-mt-4 items-center justify-between gap-3">
        <PanelTitle>Messages</PanelTitle>
        <ViewAll onClick={() => setOpen(true)} />
      </div>
      <ul className="mt-4 space-y-4">
        {messages.slice(0, 5).map((message) => (
          <MessageItem key={message.id} message={message} today={today} />
        ))}
      </ul>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-md">
          <SheetHeader className="border-b p-4">
            <SheetTitle>Messagerie des visiteurs</SheetTitle>
            <SheetDescription>Échanges entre visiteurs autour des événements.</SheetDescription>
          </SheetHeader>
          <ul className="flex-1 space-y-4 overflow-y-auto p-4">
            {messages.map((message) => (
              <li key={message.id}>
                <ul>
                  <MessageItem message={message} today={today} />
                </ul>
                {message.event && (
                  <p className="ml-9 mt-1 flex items-center gap-1 text-[10px] text-primary">
                    <CalendarDays className="size-3" /> {message.event.title}
                  </p>
                )}
              </li>
            ))}
          </ul>
          <form onSubmit={onSubmit} className="grid gap-2 border-t p-4">
            <div className="grid grid-cols-[7rem_minmax(0,1fr)] gap-2">
              <input
                name="fromId"
                required
                inputMode="numeric"
                pattern="\d+"
                placeholder="ID visiteur"
                aria-label="Identifiant du visiteur qui écrit"
                className="h-8 rounded-md border bg-card px-2 text-xs"
              />
              <select name="eventId" aria-label="Événement concerné" className="h-8 rounded-md border bg-card px-2 text-xs">
                <option value="">Sans événement</option>
                {upcoming.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    {ev.title}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex gap-2">
              <textarea
                name="text"
                required
                maxLength={500}
                rows={2}
                placeholder="Écrire un message…"
                aria-label="Message"
                className="min-w-0 flex-1 resize-none rounded-md border bg-card px-2 py-1.5 text-xs"
              />
              <button
                type="submit"
                disabled={sending}
                aria-label="Envoyer"
                className="flex w-10 items-center justify-center rounded-md bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-60"
              >
                <Send className="size-4" />
              </button>
            </div>
            {error && <p className="text-[11px] text-destructive">{error}</p>}
          </form>
        </SheetContent>
      </Sheet>
    </Panel>
  );
}

export function AttractionHighlights({
  attractions,
  topByMode,
}: {
  attractions: Attraction[];
  topByMode: Dashboard["topByMode"];
}) {
  const solid = attractions.filter((a) => a.visits >= 500);
  const mostVisited = attractions[0];
  if (!mostVisited || !solid[0]) return null;
  const best = solid.reduce((m, a) => (a.avgRating > m.avgRating ? a : m));
  const worst = solid.reduce((m, a) => (a.avgRating < m.avgRating ? a : m));
  const family = topByMode.find((t) => t.mode === "Family");
  const items: { icon: LucideIcon; title: string; chip: string; tag: string; text: string; warn?: boolean }[] = [
    {
      icon: Crown,
      title: mostVisited.name,
      chip: `${fmt(mostVisited.visits)} visites`,
      tag: "Attraction la plus visitée",
      text: `${mostVisited.type} à ${mostVisited.city}, note moyenne ${fmtRating(mostVisited.avgRating)}/5.`,
    },
    {
      icon: Trophy,
      title: best.name,
      chip: `${fmtRating(best.avgRating)} / 5`,
      tag: "Mieux notée par les visiteurs",
      text: `${fmt(best.visits)} visites, la meilleure note parmi les attractions de plus de 500 visites.`,
    },
    ...(family
      ? [
          {
            icon: Heart,
            title: family.attraction,
            chip: `${fmt(family.visits)} visites`,
            tag: "Coup de cœur des familles",
            text: `Destination la plus choisie par les visiteurs venus en famille.`,
          },
        ]
      : []),
    {
      icon: AlertTriangle,
      title: worst.name,
      chip: `${fmtRating(worst.avgRating)} / 5`,
      tag: "Satisfaction à surveiller",
      text: `La note moyenne la plus basse, sur ${fmt(worst.visits)} visites.`,
      warn: true,
    },
  ];

  return (
    <Panel>
      <div className="flex items-center justify-between gap-3">
        <PanelTitle>Attractions à la une</PanelTitle>
        <a href="#attractions" className="shrink-0 text-xs text-muted-foreground hover:text-primary">
          Voir tout
        </a>
      </div>
      <ul className="mt-4 space-y-4">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <li key={item.tag} className="grid grid-cols-[auto_minmax(0,1fr)] gap-3">
              <span
                className={cn(
                  "flex size-8 items-center justify-center rounded-sm",
                  item.warn ? "bg-destructive/10 text-destructive" : "bg-primary-soft text-primary",
                )}
              >
                <Icon className="size-4" strokeWidth={1.8} />
              </span>
              <div className="min-w-0">
                <div className="flex items-baseline justify-between gap-2">
                  <p className="truncate text-[13px] font-semibold text-foreground">{item.title}</p>
                  <span className="shrink-0 rounded-sm bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
                    {item.chip}
                  </span>
                </div>
                <p className={cn("mt-0.5 flex items-center gap-1 text-[11px]", item.warn ? "text-destructive" : "text-primary")}>
                  <Award className="size-3 shrink-0" />
                  <span className="truncate">{item.tag}</span>
                </p>
                <p className="mt-1 line-clamp-2 text-[11px] leading-snug text-muted-foreground">{item.text}</p>
              </div>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

function typeIcon(type: string): LucideIcon {
  if (/beach|water/i.test(type)) return Waves;
  if (/volcano|cave|cavern/i.test(type)) return Mountain;
  if (/nature|park|waterfall/i.test(type)) return Trees;
  if (/religious|historic|museum|ruins|landmark/i.test(type)) return Landmark;
  return MapPin;
}

const sorts = {
  "Plus visitées": (a: Attraction, b: Attraction) => b.visits - a.visits,
  "Mieux notées": (a: Attraction, b: Attraction) => b.avgRating - a.avgRating,
  "Moins bien notées": (a: Attraction, b: Attraction) => a.avgRating - b.avgRating,
};
type SortKey = keyof typeof sorts;

export function AttractionsTable({
  attractions,
  events,
  today,
}: {
  attractions: Attraction[];
  events: TourEvent[];
  today: string;
}) {
  const [sort, setSort] = useState<SortKey>("Plus visitées");
  const [all, setAll] = useState(false);
  const rows = [...attractions].sort(sorts[sort]).slice(0, all ? undefined : 5);

  return (
    <Panel>
      <div id="attractions" className="flex scroll-mt-4 items-center justify-between gap-3">
        <PanelTitle>Attractions</PanelTitle>
        <div className="flex shrink-0 items-center gap-2">
          <span className="hidden text-[11px] text-muted-foreground sm:inline">Trier par :</span>
          <FilterMenu
            label="Trier les attractions"
            value={sort}
            onChange={(v) => setSort(v as SortKey)}
            options={Object.keys(sorts)}
          />
          <ViewAll onClick={() => setAll((v) => !v)} label={all ? "Réduire" : `Tout (${attractions.length})`} />
        </div>
      </div>
      <ul className="mt-3 divide-y">
        {rows.map((a) => {
          const Icon = typeIcon(a.type);
          const next = events.filter((e) => e.attraction.id === a.id && e.date >= today).length;
          return (
            <li
              key={a.id}
              className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 py-3 md:grid-cols-[auto_minmax(0,1.6fr)_minmax(0,0.6fr)_minmax(0,0.8fr)_minmax(0,0.6fr)_auto]"
            >
              <span className="flex size-9 items-center justify-center rounded-sm bg-primary-soft text-primary">
                <Icon className="size-4" strokeWidth={1.8} />
              </span>
              <div className="min-w-0">
                <p className="truncate text-[13px] font-semibold text-foreground">{a.name}</p>
                <p className="truncate text-[11px] text-muted-foreground">{a.type}</p>
              </div>
              <span className="hidden truncate text-xs text-muted-foreground md:block">{a.city}</span>
              <span className="hidden items-center gap-2 text-xs text-muted-foreground md:flex">
                <span className="flex h-5 w-7 items-center justify-center rounded-full bg-primary-soft text-primary">
                  <Users className="size-3.5" />
                </span>
                {fmt(a.visits)} visites
              </span>
              <span className="hidden truncate text-xs text-muted-foreground md:block">
                {next ? `${next} événement${next > 1 ? "s" : ""}` : "—"}
              </span>
              <span className="flex items-center gap-1 text-xs font-medium text-foreground">
                <Star className="size-3.5 fill-success text-success" />
                {fmtRating(a.avgRating)}
              </span>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

