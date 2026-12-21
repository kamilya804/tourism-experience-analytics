import { createFileRoute } from "@tanstack/react-router";
import { SidebarContent } from "@/components/dashboard/sidebar";
import { cn } from "@/lib/utils";

// Interface du chatbot Batotabot Indonésie (guide RAG + planificateur TripTalk).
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
  component: Guide,
});

function Guide() {
  const { onglet } = Route.useSearch();
  const navigate = Route.useNavigate();
  const tab: Tab = onglet ?? "guide";
  const src = tab === "plan" ? `${GUIDE_PAGE}#plan` : GUIDE_PAGE;

  return (
    <div className="flex h-screen bg-background">
      <aside className="sticky top-0 hidden h-screen w-56 shrink-0 overflow-y-auto border-r bg-card lg:block">
        <SidebarContent />
      </aside>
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
                onClick={() => void navigate({ search: value === "plan" ? { onglet: "plan" } : {}, replace: true })}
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
          title="Batotabot Indonésie — guide de voyage"
          allow="microphone; geolocation; autoplay; clipboard-write"
          className="min-h-0 w-full flex-1 rounded-md border bg-card shadow-card"
        />
      </main>
    </div>
  );
}
