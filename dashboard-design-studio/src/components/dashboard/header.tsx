import { format } from "date-fns";
import { fr } from "date-fns/locale";
import { Link } from "@tanstack/react-router";
import { AlertTriangle, ArrowRight, Bell, Info, MessageCircleMore, Search } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { fmt, fmtRating, parseDay, type Alert, type Dashboard } from "@/lib/dashboard-data";
import { cn } from "@/lib/utils";
import { openGlobalSearch, usePreferences } from "@/lib/preferences";

export function DashboardHeader({
  today: day,
  alerts,
  messageCount,
}: {
  today: string;
  alerts: Alert[];
  messageCount: number;
}) {
  const prefs = usePreferences();
  const today = format(parseDay(day), "EEEE d MMMM yyyy", { locale: fr });
  const shown = prefs.showAlerts ? alerts : [];
  const firstName = prefs.displayName.split(/\s+/)[0] ?? prefs.displayName;
  return (
    <header className="flex items-center justify-between gap-4">
      <div className="min-w-0">
        <h1 className="truncate text-2xl font-semibold text-foreground">Bonjour {firstName} 👋</h1>
        <p className="text-xs text-muted-foreground first-letter:uppercase">{today} · prêt pour votre prochaine découverte ?</p>
      </div>
      <div className="flex shrink-0 items-center gap-1 text-muted-foreground">
        <button
          type="button"
          onClick={openGlobalSearch}
          aria-label="Rechercher"
          className="hidden items-center gap-2 rounded-md border bg-card px-3 py-1.5 text-xs hover:text-foreground md:flex"
        >
          <Search className="size-4" strokeWidth={1.6} /> Rechercher
          <kbd className="rounded bg-muted px-1.5 text-[10px]">Ctrl K</kbd>
        </button>
        <button type="button" onClick={openGlobalSearch} aria-label="Rechercher" className="rounded-md p-2 hover:bg-accent hover:text-foreground md:hidden">
          <Search className="size-5" strokeWidth={1.6} />
        </button>
        <Link
          to="/messagerie"
          aria-label={`Messagerie (${messageCount} messages récents)`}
          className="rounded-md p-2 hover:bg-accent hover:text-foreground"
        >
          <MessageCircleMore className="size-5" strokeWidth={1.6} />
        </Link>
        <Popover>
          <PopoverTrigger
            aria-label={`Alertes (${shown.length})`}
            className="relative rounded-md p-2 hover:bg-accent hover:text-foreground"
          >
            <Bell className="size-5" strokeWidth={1.6} />
            {shown.length > 0 && <span className="absolute right-1.5 top-1.5 size-2 rounded-full bg-destructive" />}
          </PopoverTrigger>
          <PopoverContent align="end" className="w-80 p-0">
            <p className="border-b px-4 py-3 text-sm font-semibold text-foreground">Alertes ({shown.length})</p>
            <ul className="max-h-80 divide-y overflow-y-auto">
              {shown.length === 0 && (
                <li className="px-4 py-3 text-xs text-muted-foreground">
                  {prefs.showAlerts ? "Aucune alerte." : "Alertes désactivées dans les paramètres."}
                </li>
              )}
              {shown.map((alert) => {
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
            <Link to="/parametres" className="block border-t px-4 py-2.5 text-center text-xs font-medium text-primary hover:bg-accent">
              Gérer les alertes
            </Link>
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
