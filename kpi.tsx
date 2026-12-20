
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";

import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { SidebarContent } from "@/components/dashboard/sidebar";
import { getMongoOlapKpis } from "@/lib/tourism.functions";

export const Route = createFileRoute("/kpi")({
  component: KpiOlapPage,
});

type RollUpLevel =
  | "AttractionCountry"
  | "AttractionCity"
  | "AttractionType"
  | "Attraction";

interface OlapRow {
  label: string;
  interactions: number;
  avgRating: number;
  count: number;
}

interface OlapResult {
  source: string;
  rows: OlapRow[];
  totalInteractions: number;
  avgRating: number;
}

const CITIES = [
  "ALL",
  "Bali",
  "Malang",
  "Yogyakarta",
] as const;

const ATTRACTION_TYPES = [
  "ALL",
  "Ancient Ruins",
  "Ballets",
  "Beaches",
  "Caverns & Caves",
  "Flea & Street Markets",
  "Historic Sites",
  "History Museums",
  "National Parks",
  "Nature & Wildlife Areas",
  "Neighborhoods",
  "Points of Interest & Landmarks",
  "Religious Sites",
  "Spas",
  "Speciality Museums",
  "Volcanos",
  "Water Parks",
  "Waterfalls",
] as const;

function KpiOlapPage() {
  const [city, setCity] = useState<string>("ALL");
  const [attractionType, setAttractionType] =
    useState<string>("ALL");

  const [minInteractions, setMinInteractions] =
    useState<number>(0);

  const [rollUp, setRollUp] =
    useState<RollUpLevel>("AttractionCity");

  const [source, setSource] =
    useState<string>("Chargement...");

  const [rows, setRows] = useState<OlapRow[]>([]);
  const [totalInteractions, setTotalInteractions] =
    useState<number>(0);

  const [avgRating, setAvgRating] =
    useState<number>(0);

  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function loadOlapData() {
      setLoading(true);
      setError(null);

      try {
        const res: OlapResult = await getMongoOlapKpis({
          data: {
            city,
            attractionType,
            minInteractions,
            rollUp,
          },
        });

        if (!active) return;

        setSource(res.source ?? "MongoDB");
        setRows(res.rows ?? []);
        setTotalInteractions(res.totalInteractions ?? 0);
        setAvgRating(res.avgRating ?? 0);
      } catch (err) {
        if (!active) return;

        setRows([]);
        setTotalInteractions(0);
        setAvgRating(0);

        setError(
          err instanceof Error
            ? err.message
            : "Impossible de charger les données OLAP."
        );

        setSource("Erreur");
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    loadOlapData();

    return () => {
      active = false;
    };
  }, [city, attractionType, minInteractions, rollUp]);

  return (
    <div className="flex min-h-screen bg-background text-foreground">

      {/* SIDEBAR */}
      <aside className="sticky top-0 hidden h-screen w-56 shrink-0 overflow-y-auto border-r bg-card lg:block">
        <SidebarContent />
      </aside>

      {/* MAIN CONTENT */}
      <main className="mx-auto w-full max-w-6xl flex-1 space-y-6 p-6">

        {/* HEADER */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="rounded-md bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary">
              ANALYSE OLAP
            </span>

            <h1 className="mt-2 text-2xl font-bold tracking-tight">
              KPI & Cube OLAP
            </h1>

            <p className="text-sm text-muted-foreground">
              Analyse multidimensionnelle des données touristiques.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <span className="rounded-full border px-3 py-1 text-xs">
              Source : {source}
            </span>

            <Link
              to="/"
              className="rounded-md border px-3 py-1.5 text-xs font-medium hover:bg-muted"
            >
              ← Accueil
            </Link>
          </div>
        </div>

        {/* OLAP NAVIGATION */}
        <div className="flex flex-wrap gap-2">
          <Link
            to="/olap/slice"
            className="rounded-md border px-3 py-2 text-sm hover:bg-muted"
          >
            Slice
          </Link>

          <Link
            to="/olap/dice"
            className="rounded-md border px-3 py-2 text-sm hover:bg-muted"
          >
            Dice
          </Link>

          <Link
            to="/olap/rollup"
            className="rounded-md border px-3 py-2 text-sm hover:bg-muted"
          >
            Roll-up
          </Link>
        </div>

        {/* FILTERS */}
        <section className="grid gap-4 rounded-xl border bg-card p-4 md:grid-cols-2 lg:grid-cols-4">

          {/* SLICE: CITY */}
          <label className="space-y-2 text-sm">
            <span className="font-medium">
              Slice — Ville
            </span>

            <select
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="w-full rounded-md border bg-background px-3 py-2"
            >
              {CITIES.map((c) => (
                <option key={c} value={c}>
                  {c === "ALL" ? "Toutes les villes" : c}
                </option>
              ))}
            </select>
          </label>

          {/* DICE: CATEGORY */}
          <label className="space-y-2 text-sm">
            <span className="font-medium">
              Dice — Catégorie
            </span>

            <select
              value={attractionType}
              onChange={(e) => setAttractionType(e.target.value)}
              className="w-full rounded-md border bg-background px-3 py-2"
            >
              {ATTRACTION_TYPES.map((type) => (
                <option key={type} value={type}>
                  {type === "ALL"
                    ? "Toutes les catégories"
                    : type}
                </option>
              ))}
            </select>
          </label>

          {/* DICE: MINIMUM INTERACTIONS */}
          <label className="space-y-2 text-sm">
            <span className="font-medium">
              Dice — Interactions minimum
            </span>

            <input
              type="number"
              min={0}
              step={100}
              value={minInteractions}
              onChange={(e) =>
                setMinInteractions(
                  Math.max(0, Number(e.target.value) || 0)
                )
              }
              className="w-full rounded-md border bg-background px-3 py-2"
            />
          </label>

          {/* ROLL-UP */}
          <label className="space-y-2 text-sm">
            <span className="font-medium">
              Roll-up — Niveau
            </span>

            <select
              value={rollUp}
              onChange={(e) =>
                setRollUp(e.target.value as RollUpLevel)
              }
              className="w-full rounded-md border bg-background px-3 py-2"
            >
              <option value="AttractionCountry">Pays</option>
              <option value="AttractionCity">Ville</option>
              <option value="AttractionType">Catégorie</option>
              <option value="Attraction">Attraction</option>
            </select>
          </label>
        </section>

        {/* KPI CARDS */}
        <section className="grid gap-4 sm:grid-cols-3">

          <div className="rounded-xl border bg-card p-4">
            <p className="text-xs text-muted-foreground">
              Total des interactions
            </p>

            <p className="mt-2 text-2xl font-bold">
              {totalInteractions.toLocaleString("fr-FR")}
            </p>
          </div>

          <div className="rounded-xl border bg-card p-4">
            <p className="text-xs text-muted-foreground">
              Note moyenne
            </p>

            <p className="mt-2 text-2xl font-bold">
              {avgRating.toFixed(2)} / 5
            </p>
          </div>

          <div className="rounded-xl border bg-card p-4">
            <p className="text-xs text-muted-foreground">
              Nombre de groupes
            </p>

            <p className="mt-2 text-2xl font-bold">
              {rows.length.toLocaleString("fr-FR")}
            </p>
          </div>
        </section>

        {/* CHART */}
        <section className="rounded-xl border bg-card p-4">

          <div className="mb-4">
            <h2 className="text-base font-semibold">
              Répartition des interactions
            </h2>

            <p className="text-xs text-muted-foreground">
              Agrégation par niveau : {rollUp}
            </p>
          </div>

          {loading && (
            <p className="py-12 text-center text-sm text-muted-foreground">
              Chargement des données...
            </p>
          )}

          {error && (
            <p className="py-12 text-center text-sm text-destructive">
              Erreur : {error}
            </p>
          )}

          {!loading && !error && rows.length === 0 && (
            <p className="py-12 text-center text-sm text-muted-foreground">
              Aucune donnée disponible pour ces filtres.
            </p>
          )}

          {!loading && !error && rows.length > 0 && (
            <div className="h-80 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={rows.slice(0, 10)}>
                  <CartesianGrid strokeDasharray="3 3" />

                  <XAxis
                    dataKey="label"
                    interval={0}
                    angle={-15}
                    textAnchor="end"
                    height={65}
                  />

                  <YAxis />

                  <Tooltip />

                  <Bar
                    dataKey="interactions"
                    name="Interactions"
                    fill="#2563eb"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        {/* DATA TABLE */}
        <section className="rounded-xl border bg-card p-4">
          <h2 className="mb-4 text-base font-semibold">
            Détails des résultats OLAP
          </h2>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b text-muted-foreground">
                  <th className="px-3 py-3">Dimension</th>
                  <th className="px-3 py-3">Interactions</th>
                  <th className="px-3 py-3">Note moyenne</th>
                  <th className="px-3 py-3">Nombre</th>
                </tr>
              </thead>

              <tbody>
                {!loading && rows.map((row, index) => (
                  <tr
                    key={`${row.label}-${index}`}
                    className="border-b last:border-0"
                  >
                    <td className="px-3 py-3 font-medium">
                      {row.label}
                    </td>

                    <td className="px-3 py-3">
                      {row.interactions.toLocaleString("fr-FR")}
                    </td>

                    <td className="px-3 py-3">
                      {row.avgRating.toFixed(2)} / 5
                    </td>

                    <td className="px-3 py-3">
                      {row.count.toLocaleString("fr-FR")}
                    </td>
                  </tr>
                ))}

                {!loading && rows.length === 0 && (
                  <tr>
                    <td
                      colSpan={4}
                      className="px-3 py-6 text-center text-muted-foreground"
                    >
                      Aucun résultat.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

      </main>
    </div>
  );
}
