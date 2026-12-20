
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import {
  Bar, BarChart, CartesianGrid, ResponsiveContainer,
  Tooltip, XAxis, YAxis,
} from "recharts";

import { SidebarContent } from "@/components/dashboard/sidebar";
import { getMongoOlapKpis } from "@/lib/tourism.functions";

export const Route = createFileRoute("/olap/dice")({
  component: DicePage,
});

const CITIES = ["ALL", "Bali", "Malang", "Yogyakarta"];
const TYPES = [
  "ALL",
  "Beaches",
  "Religious Sites",
  "National Parks",
  "Waterfalls",
  "Volcanos",
];

interface OlapRow {
  label: string;
  interactions: number;
  avgRating: number;
}

function DicePage() {
  const [city, setCity] = useState("ALL");
  const [attractionType, setAttractionType] = useState("Beaches");
  const [minInteractions, setMinInteractions] = useState(0);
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
            city,
            attractionType,
            minInteractions,
            rollUp: "AttractionCity",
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
  }, [city, attractionType, minInteractions]);

  const stats = useMemo(() => {
    const total = rows.reduce((sum, r) => sum + r.interactions, 0);
    const average = rows.length
      ? rows.reduce((sum, r) => sum + r.avgRating, 0) / rows.length
      : 0;

    return {
      total,
      count: rows.length,
      average,
    };
  }, [rows]);

  const chartRows = useMemo(
    () => [...rows].sort((a, b) => b.interactions - a.interactions).slice(0, 10),
    [rows]
  );

  const resetFilters = () => {
    setCity("ALL");
    setAttractionType("Beaches");
    setMinInteractions(0);
  };

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 border-r border-slate-200 bg-white lg:block">
        <SidebarContent />
      </aside>

      <main className="mx-auto w-full max-w-[1500px] min-w-0 flex-1 p-5 md:p-8">

        {/* HEADER */}
        <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-teal-600">
              <span className="h-2 w-2 rounded-full bg-teal-600" />
              TourEx / OLAP Analytics
            </div>

            <h1 className="text-3xl font-bold tracking-tight">
              Analyse Dice
            </h1>

            <p className="mt-2 text-sm text-slate-500">
              Analysez un sous-ensemble de données selon plusieurs dimensions.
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
            className="rounded-lg bg-teal-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm"
          >
            Dice
          </Link>

          <Link
            to="/olap/rollup"
            className="rounded-lg border border-slate-200 bg-white px-5 py-2.5 text-sm font-medium text-slate-600 hover:border-blue-300 hover:text-blue-600"
          >
            Roll-up
          </Link>
        </nav>

        {/* EXPLANATION */}
        <section className="mb-7 rounded-2xl border border-teal-100 bg-teal-50/70 p-5">
          <div className="flex gap-4">
            <div className="hidden h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-teal-600 text-xl text-white sm:flex">
              ◈
            </div>

            <div>
              <h2 className="font-bold text-slate-900">
                Analyse multi-dimensionnelle
              </h2>

              <p className="mt-1 max-w-3xl text-sm leading-6 text-slate-600">
                Dice consiste à combiner plusieurs critères pour sélectionner
                un sous-cube de données. Ici, vous pouvez filtrer simultanément
                par ville, catégorie d'attraction et nombre minimal
                d'interactions.
              </p>
            </div>
          </div>
        </section>

        {/* FILTERS */}
        <section className="mb-7 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-bold text-slate-800">
                Paramètres multicritères
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Combinez plusieurs dimensions dans une seule analyse.
              </p>
            </div>

            <button
              type="button"
              onClick={resetFilters}
              className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-50"
            >
              Réinitialiser
            </button>
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            <label className="block">
              <span className="mb-2 block text-sm font-semibold text-slate-700">
                Dimension 1 · Ville
              </span>

              <select
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
              >
                {CITIES.map((c) => (
                  <option key={c} value={c}>
                    {c === "ALL" ? "Toutes les villes" : c}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="mb-2 block text-sm font-semibold text-slate-700">
                Dimension 2 · Catégorie
              </span>

              <select
                value={attractionType}
                onChange={(e) => setAttractionType(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
              >
                {TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t === "ALL" ? "Toutes les catégories" : t}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="mb-2 block text-sm font-semibold text-slate-700">
                Dimension 3 · Interactions minimales
              </span>

              <input
                type="number"
                min={0}
                step={100}
                value={minInteractions}
                onChange={(e) =>
                  setMinInteractions(Math.max(0, Number(e.target.value) || 0))
                }
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
              />
            </label>
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
            <span className="text-xs font-semibold text-slate-500">
              Filtres actifs :
            </span>

            {city !== "ALL" && (
              <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-medium text-blue-700">
                Ville : {city}
              </span>
            )}

            {attractionType !== "ALL" && (
              <span className="rounded-full bg-teal-50 px-3 py-1 text-xs font-medium text-teal-700">
                Catégorie : {attractionType}
              </span>
            )}

            {minInteractions > 0 && (
              <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-medium text-amber-700">
                Minimum : {minInteractions}
              </span>
            )}

            {city === "ALL" && attractionType === "ALL" && minInteractions === 0 && (
              <span className="text-xs text-slate-400">
                Aucun filtre restrictif.
              </span>
            )}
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
              Selon les filtres sélectionnés
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-sm font-medium text-slate-500">
              Groupes analysés
            </p>
            <p className="mt-4 text-3xl font-bold tabular-nums">
              {stats.count}
            </p>
            <p className="mt-1 text-xs text-slate-400">
              Résultats après filtrage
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
              Résultats par groupe
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Comparaison des interactions après application des filtres.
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
              Aucun résultat pour ces critères.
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
                    cursor={{ fill: "#F0FDFA" }}
                    contentStyle={{
                      borderRadius: 12,
                      border: "1px solid #E2E8F0",
                    }}
                  />
                  <Bar
                    dataKey="interactions"
                    name="Interactions"
                    fill="#0D9488"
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
              Résultats détaillés du Dice
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Données correspondant à l'intersection des critères sélectionnés.
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-4">Dimension</th>
                  <th className="px-5 py-4">Interactions</th>
                  <th className="px-5 py-4">Note moyenne</th>
                </tr>
              </thead>

              <tbody>
                {rows.map((r, i) => (
                  <tr
                    key={r.label}
                    className="border-t border-slate-100 transition hover:bg-teal-50/40"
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
