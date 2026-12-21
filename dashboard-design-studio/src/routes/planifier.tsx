import { createFileRoute } from "@tanstack/react-router";
import { Brain, MessageCircle } from "lucide-react";
import { AppShell } from "@/components/dashboard/app-shell";
import { TripPlanPage, type PlanHandoff } from "@/components/dashboard/trip-plan";
import { planTrip, type PlannerSearch } from "@/lib/planner.functions";
import { TRAVEL_STYLES } from "@/lib/planner-model";
import { cn } from "@/lib/utils";

// Planificateur du chatbot (TripTalk AI) : même page que le Guide, ouverte sur sa vue « Planifier ».
const CHAT_PLANNER = "/batotabot/index.html";

type Tab = "ml" | "ia";

type PlanifierSearch = PlannerSearch & {
  onglet?: Tab | undefined;
  dest?: string | undefined;
  jours?: number | undefined;
  voyage?: string | undefined;
  envies?: string | undefined;
};

const text = (value: unknown) => (typeof value === "string" && value ? value : undefined);

export const Route = createFileRoute("/planifier")({
  head: () => ({
    meta: [
      { title: "Planifier un voyage — TourEx" },
      {
        name: "description",
        content:
          "Recommandation ML des attractions (visiteurs similaires, style, risque de déception) puis itinéraire jour par jour avec l'IA.",
      },
    ],
  }),

  validateSearch: (search: Record<string, unknown>): PlanifierSearch => {
    const month = Number(search["month"]);
    const jours = Number(search["jours"]);
    const seen = (Array.isArray(search["seen"]) ? (search["seen"] as unknown[]) : [])
      .map(Number)
      .filter((id) => Number.isInteger(id));
    return {
      onglet: search["onglet"] === "ia" ? "ia" : undefined,
      style: TRAVEL_STYLES.find((s) => s === search["style"]),
      month: Number.isInteger(month) && month >= 1 && month <= 12 ? month : undefined,
      origin: text(search["origin"]),
      seen: seen.length ? seen : undefined,
      city: text(search["city"]),
      type: text(search["type"]),
      dest: text(search["dest"]),
      jours: Number.isInteger(jours) && jours >= 1 && jours <= 14 ? jours : undefined,
      voyage: text(search["voyage"]),
      envies: text(search["envies"]),
    };
  },

  // Le classement ne dépend que des filtres ML : changer d'onglet ne relance pas le modèle.
  loaderDeps: ({ search }) => ({
    style: search.style,
    month: search.month,
    origin: search.origin,
    seen: search.seen,
    city: search.city,
    type: search.type,
  }),
  loader: ({ deps }) => planTrip({ data: deps }),

  component: Planifier,
});

function chatPlannerUrl(search: PlanifierSearch) {
  const q = new URLSearchParams({ embed: "plan" });
  if (search.dest) q.set("dest", search.dest);
  if (search.jours) q.set("days", String(search.jours));
  if (search.voyage) q.set("style", search.voyage);
  if (search.envies) q.set("prefs", search.envies);
  return `${CHAT_PLANNER}?${q.toString()}`;
}

function Planifier() {
  const data = Route.useLoaderData();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const tab: Tab = search.onglet ?? "ml";

  const goTab = (onglet: Tab) =>
    void navigate({ search: (prev) => ({ ...prev, onglet: onglet === "ml" ? undefined : onglet }) });

  // Filtres ML modifiés : on garde l'onglet et ce qui a été envoyé au planificateur IA.
  const changeFilters = (next: PlannerSearch) =>
    void navigate({
      search: (prev) => ({
        onglet: prev.onglet,
        dest: prev.dest,
        jours: prev.jours,
        voyage: prev.voyage,
        envies: prev.envies,
        ...next,
      }),
      resetScroll: false,
    });

  const sendToChat = (h: PlanHandoff) =>
    void navigate({
      search: (prev) => ({ ...prev, onglet: "ia", dest: h.dest, jours: h.days, voyage: h.style, envies: h.prefs }),
    });

  const tabs = [
    { value: "ml", label: "Recommandation ML", icon: Brain },
    { value: "ia", label: "Planifier avec l'IA", icon: MessageCircle },
  ] as const;

  return (
    <AppShell fullHeight={tab === "ia"}>
      <main className={cn("guide-theme flex min-w-0 flex-1 flex-col", tab === "ia" && "min-h-0")}>
        {/* En-tête dans le style de la page du Guide */}
        <header className="sticky top-0 z-20 border-b border-border bg-[#fffdf9]/85 backdrop-blur">
          <div className="flex flex-wrap items-center gap-3 px-5 py-3">
            <div className="grid size-11 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-[#c2562e] to-[#e0a63a] shadow-md">
              <svg
                width="24"
                height="24"
                viewBox="0 0 24 24"
                fill="none"
                stroke="#fff"
                strokeWidth="1.7"
                strokeLinejoin="round"
                strokeLinecap="round"
                aria-hidden
              >
                <path d="M12 2v2M8 7h8l-1.5-3h-5zM6 11h12l-2-4H8zM4 16h16l-2-5H6zM3 21h18M6 21v-5M18 21v-5M10 21v-3h4v3" />
              </svg>
            </div>
            <div className="min-w-0">
              <h1 className="guide-serif text-[26px] font-bold leading-none">
                Planifier un <em className="font-semibold text-primary">voyage</em>
              </h1>
              <p className="mt-1 text-[13px] text-muted-foreground">
                Choisir les lieux avec le modèle, puis composer l'itinéraire avec l'IA
              </p>
            </div>
            <div
              role="tablist"
              aria-label="Mode de planification"
              className="ml-auto inline-flex rounded-xl border border-border bg-[#f7f1e8] p-[3px]"
            >
              {tabs.map(({ value, label, icon: Icon }) => (
                <button
                  key={value}
                  type="button"
                  role="tab"
                  aria-selected={tab === value}
                  onClick={() => goTab(value)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-[9px] px-3.5 py-[7px] text-[13.5px] transition-colors",
                    tab === value
                      ? "bg-[#fffdf9] font-semibold text-foreground shadow-[0_1px_4px_rgba(60,40,20,.15)]"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  <Icon className="size-[15px]" aria-hidden />
                  {label}
                </button>
              ))}
            </div>
          </div>
        </header>

        {tab === "ml" ? (
          <div className="mx-auto w-full max-w-6xl p-4">
            <TripPlanPage data={data} onChange={changeFilters} onPlan={sendToChat} />
          </div>
        ) : (
          <iframe
            key={chatPlannerUrl(search)}
            src={chatPlannerUrl(search)}
            title="Planificateur de voyage IA (TripTalk AI × TourEx)"
            allow="microphone; geolocation; autoplay; clipboard-write"
            className="min-h-0 w-full flex-1 border-0"
          />
        )}
      </main>
    </AppShell>
  );
}
