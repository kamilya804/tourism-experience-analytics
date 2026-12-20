import { useState } from "react";
import { createFileRoute, Link, useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { MessageSquareText } from "lucide-react";
import { BaliHero, TripExplorer } from "@/components/dashboard/explore";
import { DashboardHeader } from "@/components/dashboard/header";
import { RightPanel } from "@/components/dashboard/right-panel";
import { SidebarContent } from "@/components/dashboard/sidebar";
import { getDashboard } from "@/lib/tourism.functions";

const description =
  "TourEx : tableau de bord touristique (visiteurs, visites, satisfaction, attractions, événements et messagerie entre visiteurs) alimenté par MongoDB Atlas.";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Tableau de bord — TourEx" },
      { name: "description", content: description },
      { property: "og:title", content: "Tableau de bord — TourEx" },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  loader: () => getDashboard(),
  errorComponent: DashboardError,
  component: Index,
});

function DashboardError({ error, reset }: ErrorComponentProps) {
  const router = useRouter();
  const message = error instanceof Error ? error.message : String(error);
  const database = /mongo|querySrv|ECONN|ENOTFOUND|timed out|Server selection/i.test(message);
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold text-foreground">
          {database ? "Impossible de charger les données" : "Le tableau de bord a rencontré une erreur"}
        </h1>
        {database && (
          <p className="mt-2 text-sm text-muted-foreground">
            La base MongoDB Atlas n'a pas répondu. Vérifiez la variable MONGO_URI dans le fichier .env et l'accès
            réseau du cluster.
          </p>
        )}
        <p className="mt-2 break-words text-xs text-muted-foreground/80">{message}</p>
        <button
          type="button"
          onClick={() => {
            reset();
            router.invalidate();
          }}
          className="mt-6 inline-flex rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
        >
          Réessayer
        </button>
      </div>
    </div>
  );
}

// Tableau de bord principal : photos de Bali, explorateur de voyages
// (événements, lieux à découvrir) et agenda (calendrier + programme du jour). Les statistiques
// détaillées restent dans les pages Visiteurs, Attractions, Carte et Rapports.
function Index() {
  const data = Route.useLoaderData();
  // Jour choisi depuis une carte d'événement : l'agenda s'y positionne
  const [focusDay, setFocusDay] = useState<{ day: string; nonce: number }>();
  const openDay = (day: string) => {
    setFocusDay({ day, nonce: Date.now() });
    document.getElementById("agenda")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  return (
    <div className="flex min-h-screen bg-background">
      <aside className="sticky top-0 hidden h-screen w-56 shrink-0 overflow-y-auto border-r bg-card lg:block">
        <SidebarContent />
      </aside>
      <div className="grid min-w-0 flex-1 gap-4 p-4 xl:grid-cols-[minmax(0,1fr)_19rem] xl:items-start">
        <main className="grid min-w-0 gap-4">
          <DashboardHeader today={data.today} alerts={data.alerts} messageCount={data.messages.length} />
          <BaliHero visits={data.stats.visits} rating={data.stats.avgRating} />
          <TripExplorer events={data.events} attractions={data.attractions} today={data.today} onSelectDay={openDay} />
        </main>
        <RightPanel data={data} focusDay={focusDay} />
      </div>
      <Link
        to="/guide"
        aria-label="Ouvrir le guide de voyage"
        className="fixed bottom-5 right-5 z-40 flex items-center gap-2 rounded-full bg-primary px-4 py-3 text-sm font-medium text-primary-foreground shadow-lg hover:bg-primary/90"
      >
        <MessageSquareText className="size-4" />
        Guide de voyage
      </Link>
    </div>
  );
}
