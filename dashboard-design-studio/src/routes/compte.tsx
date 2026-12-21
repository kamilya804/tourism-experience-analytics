import { createFileRoute, Link } from "@tanstack/react-router";
import { CalendarDays, Compass, Globe2, MapPin, MessageCircle, NotebookPen, Settings, Star, Users } from "lucide-react";
import { AppShell } from "@/components/dashboard/app-shell";
import { UserAvatar } from "@/components/dashboard/sidebar";
import { getAccount } from "@/lib/account.functions";
import { currentUser, fmtRating, modeLabels, monthsShort, parseDay } from "@/lib/dashboard-data";
import { photoFor } from "@/lib/place-photos";
import { usePreferences } from "@/lib/preferences";
import { format } from "date-fns";
import { fr } from "date-fns/locale";

export const Route = createFileRoute("/compte")({
  head: () => ({ meta: [{ title: "Mon compte — TourEx" }] }),
  loader: () => getAccount(),
  component: Compte,
  errorComponent: ({ error }) => (
    <AppShell>
      <p className="m-8 rounded-md bg-destructive/10 p-4 text-sm text-destructive">
        Impossible de charger le compte : {error instanceof Error ? error.message : String(error)}
      </p>
    </AppShell>
  ),
});

function Compte() {
  const a = Route.useLoaderData();
  const prefs = usePreferences();
  const today = format(new Date(), "yyyy-MM-dd");
  const upcoming = a.events.filter((e) => e.date >= today);

  const stats = [
    { label: "Visites notées", value: String(a.stats.visits), icon: MapPin },
    { label: "Note moyenne donnée", value: a.stats.avgRating ? `${fmtRating(a.stats.avgRating)} / 5` : "—", icon: Star },
    { label: "Événements", value: String(a.events.length), icon: CalendarDays },
    { label: "Conversations", value: `${a.conversations.total}${a.conversations.unread ? ` · ${a.conversations.unread} non lu(s)` : ""}`, icon: MessageCircle },
  ];

  return (
    <AppShell className="bg-[#eef1f5]">
      <main className="mx-auto w-full max-w-6xl p-4 lg:p-6">
        {/* Bandeau profil */}
        <section className="overflow-hidden rounded-xl border bg-card shadow-card">
          <div className="h-28 bg-[radial-gradient(120%_120%_at_10%_100%,#2f6fd6_0%,transparent_60%),linear-gradient(90deg,#0b2a5b,#1a4fa3)]" />
          <div className="flex flex-wrap items-end gap-4 px-6 pb-5">
            <UserAvatar className="-mt-12 size-24 text-2xl ring-4 ring-card" ring={false} />
            <div className="min-w-0 flex-1 pb-1">
              <h1 className="text-2xl font-semibold text-foreground">{prefs.displayName}</h1>
              <p className="text-sm text-muted-foreground">
                {currentUser.role} n° {a.visitorId} · {[a.location.city, a.location.country].filter(Boolean).join(", ")}
                {a.location.continent ? ` (${a.location.continent})` : ""}
              </p>
            </div>
            <div className="flex flex-wrap gap-2 pb-1">
              <Link to="/parametres" className="inline-flex items-center gap-1.5 rounded-md border bg-card px-3 py-1.5 text-sm hover:bg-accent">
                <Settings className="size-4" /> Modifier le profil
              </Link>
              <Link to="/guide" search={{ onglet: "plan" }} className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground hover:bg-primary/90">
                <Compass className="size-4" /> Planifier un voyage
              </Link>
            </div>
          </div>
        </section>

        <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
          {stats.map((s) => (
            <div key={s.label} className="flex items-center gap-3 rounded-lg border bg-card p-4 shadow-card">
              <span className="flex size-10 items-center justify-center rounded-full bg-primary-soft text-primary">
                <s.icon className="size-5" />
              </span>
              <div className="min-w-0">
                <p className="truncate text-xs text-muted-foreground">{s.label}</p>
                <p className="truncate text-lg font-semibold text-foreground">{s.value}</p>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
          {/* Carnet de voyage */}
          <section className="rounded-lg border bg-card p-5 shadow-card">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-[15px] font-semibold text-foreground">Mon carnet de voyage</h2>
              {a.stats.favoriteMode && (
                <span className="rounded-full bg-primary-soft px-2.5 py-0.5 text-[11px] font-medium text-primary">
                  Voyage surtout : {modeLabels[a.stats.favoriteMode]?.toLowerCase() ?? a.stats.favoriteMode}
                </span>
              )}
            </div>
            {a.visits.length === 0 ? (
              <p className="text-sm text-muted-foreground">Aucune visite enregistrée pour le moment.</p>
            ) : (
              <ul className="grid gap-3 sm:grid-cols-2">
                {a.visits.map((v, i) => {
                  const photo = photoFor(v.attraction) ?? photoFor(v.city);
                  return (
                    <li key={`${v.attraction}-${v.year}-${v.month}-${i}`} className="overflow-hidden rounded-lg border">
                      {photo && <img src={photo.thumb || photo.url} alt={v.attraction} referrerPolicy="no-referrer" className="h-28 w-full object-cover" />}
                      <div className="p-3">
                        <p className="truncate text-sm font-semibold text-foreground">{v.attraction}</p>
                        <p className="text-xs text-muted-foreground">
                          {v.city} · {monthsShort[v.month - 1]} {v.year} · {modeLabels[v.mode] ?? v.mode}
                        </p>
                        <div className="mt-2 flex items-center justify-between">
                          <span className="flex items-center gap-0.5" aria-label={`Note ${v.rating} sur 5`}>
                            {[1, 2, 3, 4, 5].map((n) => (
                              <Star key={n} className={n <= v.rating ? "size-3.5 fill-amber-400 text-amber-400" : "size-3.5 text-muted-foreground/40"} />
                            ))}
                          </span>
                          <Link to="/attractions" search={{ city: v.city }} className="text-[11px] font-medium text-primary hover:underline">
                            Voir les attractions de {v.city}
                          </Link>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <div className="grid content-start gap-4">
            <section className="rounded-lg border bg-card p-5 shadow-card">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-[15px] font-semibold text-foreground">Mes événements</h2>
                <Link to="/calendrier" className="text-xs font-medium text-primary hover:underline">Agenda</Link>
              </div>
              {a.events.length === 0 && <p className="text-xs text-muted-foreground">Vous n'organisez ni ne participez à aucun événement.</p>}
              <ul className="grid gap-2">
                {(upcoming.length ? upcoming : a.events).slice(0, 5).map((e) => (
                  <li key={e.id} className="flex items-center gap-3 rounded-md border p-2.5">
                    <span className="w-11 shrink-0 rounded-md bg-primary-soft py-1 text-center leading-tight text-primary">
                      <span className="block text-sm font-bold">{format(parseDay(e.date), "d")}</span>
                      <span className="block text-[10px] uppercase">{format(parseDay(e.date), "MMM", { locale: fr })}</span>
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-medium text-foreground">{e.title}</span>
                      <span className="block truncate text-[11px] text-muted-foreground">
                        {e.start} · {e.attraction} · {e.role}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            </section>

            <section className="rounded-lg border bg-card p-5 shadow-card">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-[15px] font-semibold text-foreground">Notes récentes</h2>
                <Link to="/calendrier" className="text-xs font-medium text-primary hover:underline">Toutes</Link>
              </div>
              {a.notes.length === 0 && <p className="text-xs text-muted-foreground">Aucune note. Ajoutez-en depuis le tableau de bord ou le calendrier.</p>}
              <ul className="grid gap-1.5">
                {a.notes.slice(0, 5).map((n) => (
                  <li key={n.id} className="flex items-center gap-2 text-[13px]">
                    <NotebookPen className="size-3.5 shrink-0 text-primary" />
                    <span className={n.done ? "flex-1 truncate text-muted-foreground line-through" : "flex-1 truncate text-foreground"}>{n.title}</span>
                    {n.date && <span className="text-[11px] text-muted-foreground">{n.date.slice(5).split("-").reverse().join("/")}</span>}
                  </li>
                ))}
              </ul>
            </section>

            <section className="rounded-lg border bg-card p-5 shadow-card">
              <h2 className="mb-3 text-[15px] font-semibold text-foreground">Raccourcis</h2>
              <div className="grid grid-cols-2 gap-2 text-[12px]">
                {(
                  [
                    { to: "/messagerie", label: "Mes messages", icon: MessageCircle },
                    { to: "/carte", label: "Carte des pays", icon: Globe2 },
                    { to: "/visiteurs", label: "Autres visiteurs", icon: Users },
                    { to: "/attractions", label: "Attractions", icon: MapPin },
                  ] as const
                ).map((l) => (
                  <Link key={l.to} to={l.to} className="flex items-center gap-2 rounded-md border px-2.5 py-2 hover:border-primary/50 hover:bg-primary-soft">
                    <l.icon className="size-4 text-primary" /> {l.label}
                  </Link>
                ))}
              </div>
            </section>
          </div>
        </div>
      </main>
    </AppShell>
  );
}
