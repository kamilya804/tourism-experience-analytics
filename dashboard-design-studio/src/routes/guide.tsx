import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { AppShell } from "@/components/dashboard/app-shell";
import { cn } from "@/lib/utils";

// Interface du chatbot Guide Indonésie (guide RAG + planificateur TripTalk).
// La page vient de chatbot/batotabot-indonesie/6_interface/index.html, copiée dans
// public/batotabot/. Elle appelle elle-même les deux API locales :
// guide sur http://127.0.0.1:7860 et planificateur sur http://127.0.0.1:8000.
const GUIDE_PAGE = "/batotabot/index.html";

type Tab = "guide" | "plan";

export const Route = createFileRoute("/guide")({
  head: () => ({
    meta: [
      { title: "Guide Indonésie — TourEx" },
      {
        name: "description",
        content:
          "Guide de voyage IA pour Bali, Yogyakarta et Malang : recommandations fondées sur 52 930 avis, photos, audio et planificateur de voyage.",
      },
    ],
  }),
  validateSearch: (search: Record<string, unknown>): { onglet?: Tab } =>
    search["onglet"] === "plan" ? { onglet: "plan" } : {},
  // La planification est réunie sur /planifier (classement ML + itinéraire jour par jour).
  beforeLoad: ({ search }) => {
    if (search.onglet === "plan") throw redirect({ to: "/planifier", search: { onglet: "ia" } });
  },
  component: Guide,
});

function Guide() {
  const { onglet } = Route.useSearch();
  const navigate = useNavigate();
  const tab: Tab = onglet ?? "guide";
  const src = GUIDE_PAGE;

  return (
    <AppShell fullHeight>
      <main className="flex min-w-0 flex-1 flex-col gap-3 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold text-foreground">Guide Indonésie</h1>
            <p className="text-xs text-muted-foreground">
              Assistant de voyage IA fondé sur les avis réels des visiteurs : posez une question ou planifiez un séjour.
            </p>
          </div>
          <div role="tablist" aria-label="Mode du guide" className="flex rounded-md border bg-card p-1 text-xs">
            {(
              [
                ["guide", "Poser une question"],
                ["plan", "Planifier un voyage"],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                role="tab"
                aria-selected={tab === value}
                onClick={() => void (value === "plan" ? navigate({ to: "/planifier", search: { onglet: "ia" } }) : undefined)}
                className={cn(
                  "rounded px-3 py-1.5 transition-colors",
                  tab === value ? "bg-primary font-medium text-primary-foreground" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <iframe
          key={tab}
          src={src}
          title="Guide Indonésie — guide de voyage"
          allow="microphone; geolocation; autoplay; clipboard-write"
          className="min-h-0 w-full flex-1 rounded-md border bg-card shadow-card"
        />
      </main>
    </AppShell>
  );
}
