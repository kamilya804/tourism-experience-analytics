import { createFileRoute, useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { MonthlyVisits, Satisfaction, VisitorsDonut } from "@/components/dashboard/charts";
import { DashboardHeader, StatCards } from "@/components/dashboard/header";
import { AttractionHighlights, AttractionsTable, Messages } from "@/components/dashboard/lists";
import { VisitorChat } from "@/components/dashboard/chat";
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

function Index() {
  const data = Route.useLoaderData();
  return (
    <div className="flex min-h-screen bg-background">
      <aside className="sticky top-0 hidden h-screen w-56 shrink-0 overflow-y-auto border-r bg-card lg:block">
        <SidebarContent />
      </aside>
      <div className="grid min-w-0 flex-1 gap-4 p-4 xl:grid-cols-[minmax(0,1fr)_19rem] xl:items-start">
        <main className="grid min-w-0 gap-4">
          <DashboardHeader today={data.today} alerts={data.alerts} messageCount={data.messages.length} />
          <StatCards stats={data.stats} />
          <div className="grid gap-4 md:grid-cols-2">
            <Satisfaction data={data.satisfaction} />
            <MonthlyVisits data={data.monthly} />
          </div>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.35fr)]">
            <Messages messages={data.messages} events={data.events} today={data.today} />
            <VisitorsDonut data={data.continents} total={data.stats.visitors} />
            <div className="md:col-span-2 lg:col-span-1">
              <AttractionHighlights attractions={data.attractions} topByMode={data.topByMode} />
            </div>
          </div>
          <AttractionsTable attractions={data.attractions} events={data.events} today={data.today} />
        </main>
        <RightPanel data={data} />
      </div>
      <VisitorChat
        defaultVisitorId={data.messages[0]?.from.id ?? 40288}
        destinations={["Bali", "Malang", "Yogyakarta", ...data.attractions.map((a) => a.name)]}
      />
    </div>
  );
}
