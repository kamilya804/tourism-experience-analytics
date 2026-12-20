
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import {
  Bar, BarChart, CartesianGrid, ResponsiveContainer,
  Tooltip, XAxis, YAxis,
} from "recharts";

import { SidebarContent } from "@/components/dashboard/sidebar";
import { getMongoOlapKpis } from "@/lib/tourism.functions";

export const Route = createFileRoute("/olap/rollup")({
  component: RollupPage,
});

type Level =
  | "AttractionCountry"
  | "AttractionCity"
  | "AttractionType"
  | "Attraction";

interface OlapRow {
  label: string;
  interactions: number;
  avgRating: number;
  count?: number;
}

const LEVELS: {
  value: Level;
  label: string;
  description: string;
  number: string;
}[] = [
  {
    value: "AttractionCountry",
    label: "Pays",
    description: "Vue globale des attractions par pays",
    number: "01",
  },
  {
    value: "AttractionCity",
    label: "Ville",
    description: "Regroupement des attractions par ville",
    number: "02",
  },
  {
    value: "AttractionType",
    label: "Catégorie",
    description: "Comparaison des types d'attractions",
    number: "03",
  },
  {
    value: "Attraction",
    label: "Attraction",
    description: "Analyse au niveau le plus détaillé",
    number: "04",
  },
];

function RollupPage() {
  const [rollUp, setRollUp] = useState<Level>("AttractionCity");
  const [rows, setRows] = useState<OlapRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function loadData() {
      setLoading(true);
      setError(null);

      try {
        const res = await getMongoOlapKpis({
          data: {
            city: "ALL",
            attractionType: "ALL",
            minInteractions: 0,
            rollUp,
          },
        });

        if (active) setRows(res.rows ?? []);
      } catch (err) {
        if (active) {
          setRows([]);
          setError(
            err instanceof Error ? err.message : "Erreur de chargement"
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    loadData();

    return () => {
      active = false;
    };
  }, [rollUp]);

  const stats = useMemo(() => {
    const total = rows.reduce((sum, r) => sum + r.interactions, 0);

    const average = rows.length
      ? rows.reduce((sum, r) => sum + r.avgRating, 0) / rows.length
      : 0;

    return {
      total,
      groups: rows.length,
      average,
    };
  }, [rows]);

  const chartRows = useMemo(
    () => [...rows].sort((a, b) => b.interactions - a.interactions).slice(0, 10),
    [rows]
  );

  const selectedLevel = LEVELS.find((level) => level.value === rollUp)!;

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 border-r border-slate-200 bg-white lg:block">
        <SidebarContent />
      </aside>

      <main className="mx-auto w-full max-w-[1500px] min-w-0 flex-1 p-5 md:p-8">

        {/* HEADER */}
        <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-violet-600">
              <span className="h-2 w-2 rounded-full bg-violet-600" />
              TourEx / OLAP Analytics
            </div>

            <h1 className="text-3xl font-bold tracking-tight">
              Analyse Roll-up
            </h1>

            <p className="mt-2 text-sm text-slate-500">
              Explorez les données en remontant vers des niveaux d'agrégation plus globaux.
            </p>
          </div>

          <Link
            to="/"
            className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-100"
          >
            ← Tableau de bord
          </Link>
        </header>

        {/* NAVIGATION */}
        <nav className="mb-7 flex flex-wrap gap-2">
          <Link
            to="/olap/slice"
            className="rounded-lg border border-slate-200 bg-white px-5 py-2.5 text-sm font-medium text-slate-600 hover:border-blue-300 hover:text-blue-600"
          >
            Slice
          </Link>

          <Link
            to="/olap/dice"
            className="rounded-lg border border-slate-200 bg-white px-5 py-2.5 text-sm font-medium text-slate-600 hover:border-teal-300 hover:text-teal-600"
          >
            Dice
          </Link>

          <Link
            to="/olap/rollup"
            className="rounded-lg bg-violet-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm"
          >
            Roll-up
          </Link>
        </nav>

        {/* EXPLANATION */}
        <section className="mb-7 rounded-2xl border border-violet-100 bg-violet-50/70 p-5">
          <div className="flex gap-4">
            <div className="hidden h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-violet-600 text-xl text-white sm:flex">
              ⇧
            </div>

            <div>
              <h2 className="font-bold text-slate-900">
                Agrégation hiérarchique
              </h2>
              <p className="mt-1 max-w-3xl text-sm leading-6 text-slate-600">
                Roll-up consiste à regrouper les données pour obtenir une
                vision plus synthétique. On peut passer des attractions
                individuelles aux catégories, aux villes et enfin aux pays.
              </p>
            </div>
          </div>
        </section>

        {/* HIERARCHY */}
        <section className="mb-7 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="mb-5 font-bold text-slate-800">
            Hiérarchie des dimensions
          </h2>

          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {LEVELS.map((level, index) => {
              const active = rollUp === level.value;

              return (
                <button
                  key={level.value}
                  type="button"
                  onClick={() => setRollUp(level.value)}
                  className={`rounded-xl border p-4 text-left transition ${
                    active
                      ? "border-violet-500 bg-violet-50 ring-2 ring-violet-100"
                      : "border-slate-200 bg-white hover:border-violet-300 hover:bg-slate-50"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className={`text-xs font-bold ${
                      active ? "text-violet-700" : "text-slate-400"
                    }`}>
                      NIVEAU {level.number}
                    </span>

                    {active && (
                      <span className="rounded-full bg-violet-600 px-2 py-1 text-[10px] font-semibold text-white">
                        Actif
                      </span>
                    )}
                  </div>

                  <p className={`mt-4 text-lg font-bold ${
                    active ? "text-violet-800" : "text-slate-800"
                  }`}>
                    {level.label}
                  </p>

                  <p className="mt-2 text-xs leading-5 text-slate-500">
                    {level.description}
                  </p>

                  {index < 3 && (
                    <p className="mt-4 text-xs font-medium text-slate-400">
                      {index === 0 ? "Vue la plus globale" : "Niveau suivant ↓"}
                    </p>
                  )}
                </button>
              );
            })}
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
            <div>
              <p className="text-xs text-slate-500">Niveau d'agrégation sélectionné</p>
              <p className="mt-1 font-bold text-violet-700">
                {selectedLevel.label}
              </p>
            </div>

            <span className="rounded-lg bg-violet-50 px-3 py-2 text-xs font-semibold text-violet-700">
              {selectedLevel.number} / 04
            </span>
          </div>
        </section>

        {/* KPI */}
        <section className="mb-7 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-sm font-medium text-slate-500">
              Total des interactions
            </p>
            <p className="mt-4 text-3xl font-bold tabular-nums">
              {stats.total.toLocaleString("fr-FR")}
            </p>
            <p className="mt-1 text-xs text-slate-400">
              Volume agrégé
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-sm font-medium text-slate-500">
              Groupes obtenus
            </p>
            <p className="mt-4 text-3xl font-bold tabular-nums">
              {stats.groups}
            </p>
            <p className="mt-1 text-xs text-slate-400">
              Au niveau {selectedLevel.label.toLowerCase()}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-sm font-medium text-slate-500">
              Note moyenne
            </p>
            <p className="mt-4 text-3xl font-bold tabular-nums">
              {stats.average.toFixed(2)}
              <span className="ml-1 text-base font-medium text-slate-400">/ 5</span>
            </p>
            <p className="mt-1 text-xs text-slate-400">
              Moyenne des groupes retournés
            </p>
          </div>
        </section>

        {/* CHART */}
        <section className="mb-7 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-6">
            <h2 className="font-bold text-slate-800">
              Répartition des interactions
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Top 10 des groupes au niveau {selectedLevel.label.toLowerCase()}.
            </p>
          </div>

          {loading ? (
            <div className="flex h-80 items-center justify-center text-sm text-slate-400">
              Chargement des données...
            </div>
          ) : error ? (
            <div className="flex h-80 items-center justify-center text-sm text-red-600">
              {error}
            </div>
          ) : chartRows.length === 0 ? (
            <div className="flex h-80 items-center justify-center text-sm text-slate-400">
              Aucune donnée disponible.
            </div>
          ) : (
            <div className="h-80 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={chartRows}
                  margin={{ top: 10, right: 15, left: 0, bottom: 35 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke="#E2E8F0"
                  />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: "#64748B", fontSize: 11 }}
                    angle={-20}
                    textAnchor="end"
                    interval={0}
                    height={65}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fill: "#64748B", fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: "#F5F3FF" }}
                    contentStyle={{
                      borderRadius: 12,
                      border: "1px solid #E2E8F0",
                    }}
                  />
                  <Bar
                    dataKey="interactions"
                    name="Interactions"
                    fill="#7C3AED"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={48}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        {/* TABLE */}
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-100 p-5">
            <h2 className="font-bold text-slate-800">
              Résultats de l'agrégation
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Détail des groupes obtenus après Roll-up.
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-4">Groupe</th>
                  <th className="px-5 py-4">Interactions</th>
                  <th className="px-5 py-4">Note moyenne</th>
                </tr>
              </thead>

              <tbody>
                {rows.map((r, i) => (
                  <tr
                    key={r.label}
                    className="border-t border-slate-100 transition hover:bg-violet-50/40"
                  >
                    <td className="px-5 py-4 font-medium text-slate-800">
                      <span className="mr-3 text-xs text-slate-400">
                        {String(i + 1).padStart(2, "0")}
                      </span>
                      {r.label}
                    </td>

                    <td className="px-5 py-4 tabular-nums text-slate-600">
                      {r.interactions.toLocaleString("fr-FR")}
                    </td>

                    <td className="px-5 py-4 font-semibold text-amber-600">
                      ★ {r.avgRating.toFixed(2)} / 5
                    </td>
                  </tr>
                ))}

                {!loading && rows.length === 0 && (
                  <tr>
                    <td colSpan={3} className="px-5 py-10 text-center text-slate-400">
                      Aucun résultat disponible.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        <footer className="mt-8 border-t border-slate-200 pt-5 text-center text-xs text-slate-400">
          TourEx · Tourism Experience Analytics · OLAP Module
        </footer>
      </main>
    </div>
  );
}
