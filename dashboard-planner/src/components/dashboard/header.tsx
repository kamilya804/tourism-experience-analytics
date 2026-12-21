import { format } from "date-fns";
import { fr } from "date-fns/locale";
import { AlertTriangle, ArrowRight, Bell, Info, Menu, MessageCircleMore, Search } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { fmt, fmtRating, parseDay, type Alert, type Dashboard } from "@/lib/dashboard-data";
import { cn } from "@/lib/utils";
import { SidebarContent } from "./sidebar";

export function DashboardHeader({
  today: day,
  alerts,
  messageCount,
}: {
  today: string;
  alerts: Alert[];
  messageCount: number;
}) {
  const today = format(parseDay(day), "EEEE d MMMM yyyy", { locale: fr });
  return (
    <header className="flex items-center justify-between gap-4">
      <div className="flex min-w-0 items-center gap-3">
        <Sheet>
          <SheetTrigger
            aria-label="Ouvrir le menu"
            className="flex size-9 shrink-0 items-center justify-center rounded-md border bg-card lg:hidden"
          >
            <Menu className="size-4" />
          </SheetTrigger>
          <SheetContent side="left" className="w-64 bg-card p-0">
            <SheetTitle className="sr-only">Menu</SheetTitle>
            <SidebarContent />
          </SheetContent>
        </Sheet>
        <div className="min-w-0">
          <h1 className="truncate text-2xl font-semibold text-foreground">Tableau de bord</h1>
          <p className="text-xs text-muted-foreground first-letter:uppercase">{today}</p>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-1 text-muted-foreground">
        <button type="button" aria-label="Rechercher" className="rounded-md p-2 hover:bg-accent hover:text-foreground">
          <Search className="size-5" strokeWidth={1.6} />
        </button>
        <a
          href="#messages"
          aria-label={`Messages (${messageCount})`}
          className="rounded-md p-2 hover:bg-accent hover:text-foreground"
        >
          <MessageCircleMore className="size-5" strokeWidth={1.6} />
        </a>
        <Popover>
          <PopoverTrigger
            aria-label={`Alertes (${alerts.length})`}
            className="relative rounded-md p-2 hover:bg-accent hover:text-foreground"
          >
            <Bell className="size-5" strokeWidth={1.6} />
            {alerts.length > 0 && <span className="absolute right-1.5 top-1.5 size-2 rounded-full bg-destructive" />}
          </PopoverTrigger>
          <PopoverContent align="end" className="w-80 p-0">
            <p className="border-b px-4 py-3 text-sm font-semibold text-foreground">Alertes ({alerts.length})</p>
            <ul className="max-h-80 divide-y overflow-y-auto">
              {alerts.length === 0 && <li className="px-4 py-3 text-xs text-muted-foreground">Aucune alerte.</li>}
              {alerts.map((alert) => {
                const Icon = alert.level === "warning" ? AlertTriangle : Info;
                return (
                  <li key={alert.id} className="grid grid-cols-[auto_minmax(0,1fr)] gap-3 px-4 py-3">
                    <span
                      className={cn(
                        "flex size-7 items-center justify-center rounded-full",
                        alert.level === "warning" ? "bg-destructive/10 text-destructive" : "bg-primary-soft text-primary",
                      )}
                    >
                      <Icon className="size-3.5" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-foreground">{alert.title}</p>
                      <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">{alert.text}</p>
                    </div>
                  </li>
                );
              })}
            </ul>
          </PopoverContent>
        </Popover>
      </div>
    </header>
  );
}

export function StatCards({ stats }: { stats: Dashboard["stats"] }) {
  const cards = [
    { label: "Visiteurs", value: fmt(stats.visitors) },
    { label: "Visites", value: fmt(stats.visits) },
    { label: "Note moyenne", value: `${fmtRating(stats.avgRating)} / 5` },
    { label: "Événements à venir", value: fmt(stats.upcomingEvents) },
  ];
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
      {cards.map((stat) => (
        <div
          key={stat.label}
          className="flex items-center justify-between gap-2 rounded-md border bg-card p-3 shadow-card"
        >
          <div className="min-w-0">
            <p className="truncate text-xs text-muted-foreground">{stat.label}</p>
            <p className="mt-1 truncate text-[22px] font-semibold leading-tight text-foreground">{stat.value}</p>
          </div>
          <button
            type="button"
            aria-label={`Voir ${stat.label}`}
            className="flex size-9 shrink-0 items-center justify-center rounded-sm bg-primary-soft text-primary transition-colors hover:bg-primary hover:text-primary-foreground"
          >
            <ArrowRight className="size-4" />
          </button>
        </div>
      ))}
    </div>
  );
}
