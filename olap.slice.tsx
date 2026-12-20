
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import {
  Bar, BarChart, CartesianGrid, ResponsiveContainer,
  Tooltip, XAxis, YAxis,
} from "recharts";

import { SidebarContent } from "@/components/dashboard/sidebar";
import { getMongoOlapKpis } from "@/lib/tourism.functions";

export const Route = createFileRoute("/olap/slice")({
  component: SlicePage,
});

const CITIES = ["ALL", "Bali", "Malang", "Yogyakarta"];

interface OlapRow {
  label: string;
  interactions: number;
  avgRating: number;
}

function SlicePage() {
  const [city, setCity] = useState("Bali");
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
            attractionType: "ALL",
            minInteractions: 0,
            rollUp: "Attraction",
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
    return () => { active = false; };
  }, [city]);

  const stats = useMemo(() => {
    const total = rows.reduce((sum, r) => sum + r.interactions, 0);
    const average = total > 0
      ? rows.reduce((sum, r) => sum + r.avgRating * r.interactions, 0) / total
      : 0;

    return {
      total,
      attractions: rows.length,
      average,
    };
  }, [rows]);

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 border-r border-slate-200 bg-white lg:block">
        <SidebarContent />
      </aside>

      <main className="mx-auto w-full max-w-[1500px] min-w-0 flex-1 p-5 md:p-8">

        {/* HEADER */}
        <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-blue-600">
              <span className="h-2 w-2 rounded-full bg-blue-600" />
              TourEx / OLAP Analytics
            </div>

            <h1 className="text-3xl font-bold tracking-tight text-slate-900">
              Analyse Slice
            </h1>

            <p className="mt-2 text-sm text-slate-500">
              Explorez les visites touristiques en sélectionnant une ville.
            </p>
          </div>

          <Link
            to="/"
            className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-100"
          >
            ← Tableau de bord
          </Link>
        </header>

        {/* NAVIGATION OLAP */}
        <nav className="mb-7 flex flex-wrap gap-2">
          <Link
            to="/olap/slice"
            className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm"
          >
            Slice
          </Link>
          <Link
            to="/olap/dice"
            className="rounded-lg border border-slate-200 bg-white px-5 py-2.5 text-sm font-medium text-slate-600 transition hover:border-blue-300 hover:text-blue-600"
          >
            Dice
          </Link>
          <Link
            to="/olap/rollup"
            className="rounded-lg border border-slate-200 bg-white px-5 py-2.5 text-sm font-medium text-slate-600 transition hover:border-blue-300 hover:text-blue-600"
          >
            Roll-up
          </Link>
        </nav>

        {/* EXPLICATION SLICE */}
        <section className="mb-7 rounded-2xl border border-blue-100 bg-blue-50/70 p-5">
          <div className="flex gap-4">
            <div className="hidden h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-xl text-white sm:flex">
              ◫
            </div>
            <div>
              <h2 className="font-bold text-slate-900">
                Une seule dimension : la ville
              </h2>
              <p className="mt-1 max-w-3xl text-sm leading-6 text-slate-600">
                Slice consiste à fixer une valeur d'une dimension pour
                isoler une partie du cube OLAP. Ici, sélectionnez une ville
                pour analyser ses attractions et leurs interactions.
              </p>
            </div>
          </div>
        </section>

        {/* FILTER */}
        <section className="mb-7 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="font-bold text-slate-800">
                Paramètres de l'analyse
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Sélectionnez la dimension à analyser.
              </p>
            </div>
            <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
              1 filtre
            </span>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="mb-2 block text-sm font-semibold text-slate-700">
                Ville
              </span>
              <select
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
              >
                {CITIES.map((c) => (
                  <option key={c} value={c}>
                    {c === "ALL" ? "Toutes les villes" : c}
                  </option>
                ))}
              </select>
            </label>

            <div className="flex items-end">
              <div className="w-full rounded-xl bg-slate-50 px-4 py-3">
                <p className="text-xs text-slate-500">Filtre actuellement appliqué</p>
                <p className="mt-1 font-semibold text-blue-700">
                  {city === "ALL" ? "Aucune restriction" : city}
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* KPI */}
        <section className="mb-7 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium text-slate-500">
                Total des interactions
              </p>
              <span className="rounded-xl bg-blue-50 p-2 text-blue-600">↗</span>
            </div>
            <p className="mt-4 text-3xl font-bold tabular-nums">
              {stats.total.toLocaleString("fr-FR")}
            </p>
            <p className="mt-1 text-xs text-slate-400">Pour la sélection actuelle</p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium text-slate-500">
                Attractions analysées
              </p>
              <span className="rounded-xl bg-teal-50 p-2 text-teal-600">⌖</span>
            </div>
            <p className="mt-4 text-3xl font-bold tabular-nums">
              {stats.attractions}
            </p>
            <p className="mt-1 text-xs text-slate-400">Attractions distinctes</p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium text-slate-500">
                Note moyenne pondérée
              </p>
              <span className="rounded-xl bg-amber-50 p-2 text-amber-600">★</span>
            </div>
            <p className="mt-4 text-3xl font-bold tabular-nums">
              {stats.average.toFixed(2)}
              <span className="ml-1 text-base font-medium text-slate-400">/ 5</span>
            </p>
            <p className="mt-1 text-xs text-slate-400">Selon les interactions</p>
          </div>
        </section>

        {/* CHART */}
        <section className="mb-7 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-bold text-slate-800">
                Interactions par attraction
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Comparaison des attractions dans la sélection actuelle.
              </p>
            </div>
            <span className="rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-600">
              Top 10
            </span>
          </div>

          {loading ? (
            <div className="flex h-80 items-center justify-center text-sm text-slate-400">
              Chargement des données...
            </div>
          ) : error ? (
            <div className="flex h-80 items-center justify-center text-sm text-red-600">
              {error}
            </div>
          ) : rows.length === 0 ? (
            <div className="flex h-80 items-center justify-center text-sm text-slate-400">
              Aucune donnée disponible.
            </div>
          ) : (
            <div className="h-80 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={[...rows].sort((a, b) => b.interactions - a.interactions).slice(0, 10)}
                  margin={{ top: 10, right: 15, left: 0, bottom: 35 }}
                >
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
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
                    cursor={{ fill: "#EFF6FF" }}
                    contentStyle={{
                      borderRadius: 12,
                      border: "1px solid #E2E8F0",
                    }}
                  />
                  <Bar
                    dataKey="interactions"
                    name="Interactions"
                    fill="#2563EB"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={48}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        {/* DATA TABLE */}
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-100 p-5">
            <h2 className="font-bold text-slate-800">
              Détail des attractions
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Résultats détaillés de l'opération Slice.
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-4">Attraction</th>
                  <th className="px-5 py-4">Interactions</th>
                  <th className="px-5 py-4">Note moyenne</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={r.label} className="border-t border-slate-100 transition hover:bg-blue-50/40">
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
                      Aucun résultat.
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
