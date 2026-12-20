
import {
  createFileRoute,
  Link,
  useRouter,
  type ErrorComponentProps,
} from "@tanstack/react-router";

import {
  MonthlyVisits,
  Satisfaction,
} from "@/components/dashboard/charts";

import {
  DashboardHeader,
  StatCards,
} from "@/components/dashboard/header";

import { SidebarContent } from "@/components/dashboard/sidebar";
import { getDashboard } from "@/lib/tourism.functions";

const description =
  "TourEx : explorez les destinations touristiques, découvrez les attractions et consultez les tendances du tourisme grâce aux analyses OLAP et aux recommandations intelligentes.";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Accueil — TourEx" },
      { name: "description", content: description },
      { property: "og:title", content: "Accueil — TourEx" },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
    ],
  }),

  loader: () => getDashboard(),

  errorComponent: DashboardError,

  component: Index,
});

// Gestion des erreurs
function DashboardError({ error, reset }: ErrorComponentProps) {
  const router = useRouter();

  const message =
    error instanceof Error ? error.message : String(error);

  const database =
    /mongo|querySrv|ECONN|ENOTFOUND|timed out|Server selection/i.test(
      message
    );

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold text-foreground">
          {database
            ? "Impossible de charger les données"
            : "Une erreur est survenue"}
        </h1>

        {database && (
          <p className="mt-2 text-sm text-muted-foreground">
            Vérifiez MONGO_URI dans votre fichier .env
            ainsi que la connexion à MongoDB Atlas.
          </p>
        )}

        <p className="mt-3 break-words text-xs text-muted-foreground">
          {message}
        </p>

        <button
          type="button"
          onClick={() => {
            reset();
            router.invalidate();
          }}
          className="mt-6 rounded-lg bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground hover:bg-primary/90"
        >
          Réessayer
        </button>
      </div>
    </div>
  );
}

// Opérations OLAP
const OLAP_VIEWS = [
  {
    tag: "SLICE",
    title: "Analyse par dimension",
    description:
      "Explorez les données touristiques selon une dimension : année, pays, ville ou catégorie.",
    to: "/olap/slice",
  },
  {
    tag: "DICE",
    title: "Analyse multicritère",
    description:
      "Combinez plusieurs critères pour analyser un sous-ensemble précis des données touristiques.",
    to: "/olap/dice",
  },
  {
    tag: "ROLL-UP",
    title: "Analyse agrégée",
    description:
      "Passez du détail aux tendances globales : pays, villes, catégories et attractions.",
    to: "/olap/rollup",
  },
] as const;

// Page d'accueil
function Index() {
  const data = Route.useLoaderData();

  return (
    <div className="min-h-screen bg-background lg:flex">

      {/* Navigation latérale */}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 overflow-y-auto border-r bg-card lg:block">
        <SidebarContent />
      </aside>

      {/* Contenu principal */}
      <main className="mx-auto flex w-full max-w-7xl min-w-0 flex-1 flex-col gap-8 p-4 sm:p-6 lg:p-8">

        {/* En-tête */}
        <DashboardHeader
          today={data.today}
          alerts={data.alerts}
          messageCount={data.messages.length}
        />

        {/* Introduction */}
        <section className="space-y-2">
          <p className="text-sm font-medium text-primary">
            BIENVENUE SUR TOUREX
          </p>

          <h1 className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
            Découvrez le tourisme autrement.
          </h1>

          <p className="max-w-2xl text-sm leading-6 text-muted-foreground">
            Explorez les destinations, découvrez les attractions
            et comprenez les tendances touristiques grâce aux
            données et aux analyses intelligentes.
          </p>

          <div className="flex flex-wrap gap-3 pt-3">
            <Link
              to="/destinations"
              className="rounded-lg bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground transition hover:bg-primary/90"
            >
              Explorer les destinations
            </Link>

            <Link
              to="/recommandations"
              className="rounded-lg border px-5 py-2.5 text-sm font-medium transition hover:bg-muted"
            >
              Découvrir mes recommandations
            </Link>
          </div>
        </section>

        {/* KPI */}
        <section aria-label="Indicateurs touristiques" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-foreground">
                Indicateurs touristiques
              </h2>

              <p className="text-sm text-muted-foreground">
                Vue d'ensemble des données touristiques.
              </p>
            </div>

            <Link
              to="/kpi"
              className="text-sm font-medium text-primary hover:underline"
            >
              Voir tous les indicateurs →
            </Link>
          </div>

          <StatCards stats={data.stats} />
        </section>

        {/* OLAP */}
        <section aria-label="Analyses OLAP" className="space-y-4">
          <div>
            <h2 className="text-lg font-semibold text-foreground">
              Explorez les analyses OLAP
            </h2>

            <p className="text-sm text-muted-foreground">
              Analysez les données touristiques sous différents angles.
            </p>
          </div>

          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {OLAP_VIEWS.map((view) => (
              <Link
                key={view.tag}
                to={view.to}
                className="group rounded-xl border bg-card p-5 transition-all hover:-translate-y-1 hover:border-primary hover:shadow-md"
              >
                <span className="inline-flex rounded-md bg-primary/10 px-3 py-1 text-xs font-bold tracking-wide text-primary">
                  {view.tag}
                </span>

                <h3 className="mt-4 text-base font-semibold text-foreground transition group-hover:text-primary">
                  {view.title}
                </h3>

                <p className="mt-2 text-sm leading-6 text-muted-foreground">
                  {view.description}
                </p>

                <p className="mt-4 text-sm font-medium text-primary">
                  Explorer l'analyse →
                </p>
              </Link>
            ))}
          </div>
        </section>

        {/* Graphiques */}
        <section className="space-y-4">
          <div>
            <h2 className="text-lg font-semibold text-foreground">
              Tendances touristiques
            </h2>

            <p className="text-sm text-muted-foreground">
              Découvrez les évolutions des visites et la satisfaction.
            </p>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Satisfaction data={data.satisfaction} />
            <MonthlyVisits data={data.monthly} />
          </div>
        </section>

        {/* Recommandations et Machine Learning */}
        <section className="rounded-2xl border bg-card p-6">
          <div className="flex flex-col justify-between gap-5 md:flex-row md:items-center">
            <div className="max-w-xl">
              <span className="text-xs font-semibold uppercase tracking-wider text-primary">
                Intelligence artificielle
              </span>

              <h2 className="mt-2 text-xl font-bold text-foreground">
                Trouvez votre prochaine expérience.
              </h2>

              <p className="mt-2 text-sm leading-6 text-muted-foreground">
                Découvrez des attractions adaptées à vos préférences
                grâce aux recommandations personnalisées et aux
                fonctionnalités de Machine Learning.
              </p>
            </div>

            <Link
              to="/recommandations"
              className="shrink-0 rounded-lg bg-primary px-5 py-3 text-center text-sm font-semibold text-primary-foreground transition hover:bg-primary/90"
            >
              Voir mes recommandations →
            </Link>
          </div>

          <div className="mt-6 grid gap-3 border-t pt-5 sm:grid-cols-2">
            <Link
              to="/rapports"
              className="rounded-lg border p-4 transition hover:border-primary hover:bg-muted/50"
            >
              <h3 className="text-sm font-semibold text-foreground">
                Rapports touristiques
              </h3>

              <p className="mt-1 text-xs text-muted-foreground">
                Consultez les rapports et les résultats des analyses.
              </p>
            </Link>

            <Link
              to="/kpi"
              className="rounded-lg border p-4 transition hover:border-primary hover:bg-muted/50"
            >
              <h3 className="text-sm font-semibold text-foreground">
                Indicateurs et performances
              </h3>

              <p className="mt-1 text-xs text-muted-foreground">
                Consultez les indicateurs et les tendances du tourisme.
              </p>
            </Link>
          </div>
        </section>

        {/* Accès rapides */}
        <section className="space-y-4">
          <h2 className="text-lg font-semibold text-foreground">
            Continuez votre exploration
          </h2>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Link
              to="/destinations"
              className="rounded-xl border bg-card p-4 transition hover:border-primary"
            >
              <h3 className="font-semibold text-foreground">
                Destinations
              </h3>
              <p className="mt-1 text-xs text-muted-foreground">
                Explorez les lieux touristiques.
              </p>
            </Link>

            <Link
              to="/attractions"
              className="rounded-xl border bg-card p-4 transition hover:border-primary"
            >
              <h3 className="font-semibold text-foreground">
                Attractions
              </h3>
              <p className="mt-1 text-xs text-muted-foreground">
                Découvrez les activités disponibles.
              </p>
            </Link>

            <Link
              to="/carte"
              className="rounded-xl border bg-card p-4 transition hover:border-primary"
            >
              <h3 className="font-semibold text-foreground">
                Carte touristique
              </h3>
              <p className="mt-1 text-xs text-muted-foreground">
                Visualisez les lieux sur la carte.
              </p>
            </Link>

            <Link
              to="/messagerie"
              className="rounded-xl border bg-card p-4 transition hover:border-primary"
            >
              <h3 className="font-semibold text-foreground">
                Messagerie
              </h3>
              <p className="mt-1 text-xs text-muted-foreground">
                Consultez vos messages.
              </p>
            </Link>
          </div>
        </section>

        {/* Pied de page */}
        <footer className="border-t pt-5 text-center text-xs text-muted-foreground">
          © {new Date().getFullYear()} TourEx — Explorez, découvrez et analysez le tourisme.
        </footer>

      </main>
    </div>
  );
}
