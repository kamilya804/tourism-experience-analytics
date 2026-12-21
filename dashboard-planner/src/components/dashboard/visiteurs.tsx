import { useState } from "react";
import {
  Users, Star, ThumbsUp, Activity, RotateCcw, Download
} from "lucide-react";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, PieChart, Pie,
  Cell, LineChart, Line, Legend
} from "recharts";
import { Panel, PanelTitle } from "./card";
import type { getVisitors } from "@/lib/visiteurs.functions";

type VisitorData = Awaited<ReturnType<typeof getVisitors>>;

export type VisitorFilters = {
  year?: number;
  continent?: string;
  country?: string;
  mode?: string;
};

const COLORS = [
  "#6366f1", "#14b8a6", "#f59e0b",
  "#ec4899", "#3b82f6", "#8b5cf6", "#64748b"
];

const fmt = (n: number) =>
  new Intl.NumberFormat("fr-FR").format(n);

const labels: Record<string, string> = {
  Couples: "Couples", Couple: "Couple", Family: "Famille", Families: "Familles",
  Friends: "Amis", Solo: "Solo", Business: "Affaires", Asia: "Asie",
  Europe: "Europe", Africa: "Afrique", Oceania: "Océanie", America: "Amérique",
  "North America": "Amérique du Nord", "South America": "Amérique du Sud",
  Indonesia: "Indonésie", Australia: "Australie", India: "Inde", China: "Chine",
  "United States": "États-Unis", "United Kingdom": "Royaume-Uni", Germany: "Allemagne",
  Netherlands: "Pays-Bas", Malaysia: "Malaisie", Singapore: "Singapour",
  Japan: "Japon", Canada: "Canada", France: "France", Thailand: "Thaïlande",
  Philippines: "Philippines", Italy: "Italie", Spain: "Espagne", Russia: "Russie",
  "South Korea": "Corée du Sud", "New Zealand": "Nouvelle-Zélande", Switzerland: "Suisse",
  Sweden: "Suède", Belgium: "Belgique", Morocco: "Maroc", Brazil: "Brésil",
};
const labelOf = (value: string) => labels[value] ?? value;

export function VisitorsPage({
  data,
  filters,
  onFilter,
}: {
  data: VisitorData;
  filters: VisitorFilters;
  onFilter: (filters: VisitorFilters) => void;
}) {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const { totals, options } = data;
  const allRows = data.allCountries.filter((r) =>
    `${r.name} ${labelOf(r.name)}`.toLowerCase().includes(search.toLowerCase())
  );
  const pageCount = Math.max(1, Math.ceil(allRows.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const visibleRows = allRows.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const topCountry = data.byCountry[0];
  const topMode = [...data.byMode].sort((a, b) => b.visits - a.visits)[0];
  const multiple = data.frequency.filter((r) => r._id !== 1)
    .reduce((sum, r) => sum + r.visitors, 0);
  const multipleRate = totals.visitors ? 100 * multiple / totals.visitors : 0;
  function exportCSV() {
    const escape = (v: unknown) => {
      let text = String(v ?? "");
      if (/^[=+\-@\t\r]/.test(text)) text = "'" + text;
      return '"' + text.replace(/"/g, '""') + '"';
    };
    const lines = [["Pays", "Visiteurs", "Visites", "Note moyenne"],
      ...allRows.map((r) => [labelOf(r.name), r.visitors, r.visits, String(r.avgRating).replace(".", ",")])
    ].map((row) => row.map(escape).join(";"));
    const url = URL.createObjectURL(new Blob(["\uFEFF" + lines.join("\r\n")], {type: "text/csv;charset=utf-8;"}));
    const link = document.createElement("a");
    link.href = url;
    link.download = "tourex-visiteurs-pays.csv";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const kpis = [
    {
      label: "Visiteurs uniques",
      value: fmt(totals.visitors),
      icon: Users,
      color: "#6366f1",
    },
    {
      label: "Visites par visiteur",
      value: totals.visitsPerVisitor,
      icon: Activity,
      color: "#14b8a6",
    },
    {
      label: "Note moyenne",
      value: totals.visits ? `${totals.avgRating}/5` : "—",
      icon: Star,
      color: "#f59e0b",
    },
    {
      label: "Taux de satisfaction",
      value: totals.visits ? `${totals.satisfaction}%` : "—",
      icon: ThumbsUp,
      color: "#3b82f6",
    },
  ];

  const filterItems = [
    { key: "year", label: "Année", values: options.years },
    { key: "continent", label: "Continent", values: options.continents },
    { key: "country", label: "Pays", values: options.countries },
    { key: "mode", label: "Mode de voyage", values: options.modes },
  ] as const;

  const countries = data.byCountry.map((r) => r.name);
  const modes = data.byMode.map((r) => r.name);

  const maxHeat = Math.max(
    1,
    ...data.countryMode.map((r) => r.visits)
  );

  const frequency = data.frequency.map((r) => ({
    name:
      r._id === 1 ? "1 visite" :
      r._id === 2 ? "2 visites" :
      r._id === 3 ? "3–5 visites" :
      r._id === 6 ? "6–10 visites" :
      "11+ visites",
    visitors: r.visitors,
  }));

  return (
    <div className="space-y-4">

      {/* Header */}
      <div>
        <h1 className="text-2xl font-semibold">
          Analyse des visiteurs
        </h1>
        <p className="text-sm text-muted-foreground">
          Profils, comportements et satisfaction des voyageurs
        </p>
      </div>

      {/* Filters */}
      <Panel>
        <div className="flex flex-wrap items-end gap-3">
          {filterItems.map(({ key, label, values }) => (
            <div key={key} className="flex-1 min-w-[140px]">
              <label className="mb-1 block text-xs font-medium">
                {label}
              </label>

              <select
                className="w-full rounded-md border bg-card p-2 text-sm"
                value={filters[key] ?? ""}
                onChange={(e) => {
                  const value = e.target.value;
                  setPage(1);
                  onFilter({
                    ...filters,
                    [key]: value
                      ? key === "year" ? Number(value) : value
                      : undefined,
                  });
                }}
              >
                <option value="">Tous</option>
                {values.map((value) => (
                  <option key={value} value={value}>
                    {labelOf(String(value))}
                  </option>
                ))}
              </select>
            </div>
          ))}

          <button
            onClick={() => { setPage(1); onFilter({}); }}
            className="flex items-center gap-2 rounded-md border px-3 py-2 text-sm hover:bg-accent"
          >
            <RotateCcw size={15} />
            Réinitialiser
          </button>
        </div>
      </Panel>

      {/* KPI */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map(({ label, value, icon: Icon, color }) => (
          <Panel key={label}>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-muted-foreground">
                  {label}
                </p>
                <p className="mt-2 text-2xl font-bold">
                  {value}
                </p>
              </div>

              <div
                className="rounded-lg p-3"
                style={{ backgroundColor: `${color}18` }}
              >
                <Icon size={22} style={{ color }} />
              </div>
            </div>
          </Panel>
        ))}
      </div>

      {/* Decision insights */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Panel><p className="text-xs text-muted-foreground">Premier marché d'origine</p><p className="mt-2 text-lg font-semibold">{topCountry ? labelOf(topCountry.name) : "—"}</p><p className="text-sm text-muted-foreground">{topCountry ? `${fmt(topCountry.visitors)} visiteurs` : "Aucune donnée"}</p></Panel>
        <Panel><p className="text-xs text-muted-foreground">Mode le plus fréquent</p><p className="mt-2 text-lg font-semibold">{topMode ? labelOf(topMode.name) : "—"}</p><p className="text-sm text-muted-foreground">{topMode ? `${(100 * topMode.visits / totals.visits).toFixed(1)} % des visites` : "Aucune donnée"}</p></Panel>
        <Panel><p className="text-xs text-muted-foreground">Visiteurs avec plusieurs visites</p><p className="mt-2 text-lg font-semibold">{totals.visitors ? `${multipleRate.toFixed(1)} %` : "—"}</p><p className="text-sm text-muted-foreground">{fmt(multiple)} visiteurs avec au moins deux visites enregistrées</p></Panel>
      </div>
      {/* Countries and modes */}
      <div className="grid gap-4 xl:grid-cols-2">

        <Panel>
          <PanelTitle>Top 10 pays d'origine</PanelTitle>
          <div className="mt-4 h-[320px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.byCountry.map((r) => ({ ...r, name: labelOf(r.name) }))} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                <XAxis type="number" />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={145}
                  interval={0}
                  tick={{ fontSize: 11 }}
                />
                <Tooltip />
                <Bar
                  dataKey="visitors"
                  name="Visiteurs"
                  fill="#6366f1"
                  radius={[0, 5, 5, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel>
          <PanelTitle>Modes de voyage</PanelTitle>
          <div className="mt-4 h-[320px]">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data.byMode.map((r) => ({ ...r, name: labelOf(r.name) }))}
                  dataKey="visits"
                  nameKey="name"
                  innerRadius={65}
                  outerRadius={105}
                  paddingAngle={3}
                >
                  {data.byMode.map((r, i) => (
                    <Cell
                      key={r.name}
                      fill={COLORS[i % COLORS.length]}
                    />
                  ))}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </Panel>

      </div>

      {/* Timeline */}
      <Panel>
        <PanelTitle>Évolution annuelle des visiteurs</PanelTitle>
        <div className="mt-4 h-[280px]">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data.timeline}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="name" />
              <YAxis />
              <Tooltip />
              <Legend />
              <Line
                type="monotone"
                dataKey="visitors"
                name="Visiteurs uniques"
                stroke="#6366f1"
                strokeWidth={3}
              />
              <Line
                type="monotone"
                dataKey="visits"
                name="Visites"
                stroke="#14b8a6"
                strokeWidth={2}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </Panel>

      {/* Frequency and satisfaction */}
      <div className="grid gap-4 xl:grid-cols-2">

        <Panel>
          <PanelTitle>Fréquence des visites</PanelTitle>
          <div className="mt-4 h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={frequency}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="name" interval={0} tick={{ fontSize: 10 }} />
                <YAxis />
                <Tooltip />
                <Bar
                  dataKey="visitors"
                  name="Visiteurs"
                  fill="#14b8a6"
                  radius={[5, 5, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel>
          <PanelTitle>Note moyenne par mode de voyage</PanelTitle>
          <div className="mt-4 h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.byMode.map((r) => ({ ...r, name: labelOf(r.name) }))}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="name" interval={0} tick={{ fontSize: 10 }} />
                <YAxis domain={[0, 5]} />
                <Tooltip />
                <Bar
                  dataKey="avgRating"
                  name="Note moyenne /5"
                  fill="#f59e0b"
                  radius={[5, 5, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>

      </div>

      {/* Heatmap */}
      <Panel>
        <PanelTitle>Pays et modes de voyage</PanelTitle>
        <p className="mt-1 text-xs text-muted-foreground">
          Nombre de visites par pays d'origine et mode de voyage
        </p>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full border-separate border-spacing-1 text-xs">
            <thead>
              <tr>
                <th className="p-2 text-left">Pays</th>
                {modes.map((mode) => (
                  <th key={mode} className="p-2">{labelOf(mode)}</th>
                ))}
              </tr>
            </thead>

            <tbody>
              {countries.map((country) => (
                <tr key={country}>
                  <td className="p-2 font-medium">{labelOf(country)}</td>
                  {modes.map((mode) => {
                    const count = data.countryMode.find(
                      (r) =>
                        r.country === country && r.mode === mode
                    )?.visits ?? 0;

                    const intensity = count / maxHeat;

                    return (
                      <td
                        key={mode}
                        className="rounded-md p-3 text-center font-medium"
                        style={{
                          backgroundColor:
                            `rgba(99, 102, 241, ${0.06 + intensity * 0.94})`,
                          color: intensity > 0.55 ? "#fff" : "#3730a3",
                        }}
                      >
                        {fmt(count)}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      {/* Country summary table */}
      <Panel>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <PanelTitle>Analyse détaillée par pays</PanelTitle>
          <input
            aria-label="Rechercher un pays"
            placeholder="Rechercher un pays..."
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            className="rounded-md border bg-card px-3 py-2 text-sm"
          />
          <button onClick={exportCSV} className="flex items-center gap-2 rounded-md bg-primary px-3 py-2 text-sm text-primary-foreground"><Download size={15}/> Export CSV</button>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b text-left text-muted-foreground">
              <tr>
                <th className="p-3">Pays</th>
                <th className="p-3">Visiteurs</th>
                <th className="p-3">Visites</th>
                <th className="p-3">Note moyenne</th>
              </tr>
            </thead>

            <tbody>
              {visibleRows.map((r) => (
                  <tr key={r.name} className="border-b hover:bg-accent">
                    <td className="p-3 font-medium">{labelOf(r.name)}</td>
                    <td className="p-3">{fmt(r.visitors)}</td>
                    <td className="p-3">{fmt(r.visits)}</td>
                    <td className="p-3">{r.avgRating}/5</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm">
          <span>{allRows.length} pays · Page {currentPage} / {pageCount}</span>
          <div className="flex items-center gap-2">
            <select aria-label="Pays par page" value={pageSize} onChange={(e) => {setPageSize(Number(e.target.value)); setPage(1);}} className="rounded border bg-card p-2">
              {[10,20,50].map((n) => <option key={n} value={n}>{n} / page</option>)}
            </select>
            <button disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)} className="rounded border px-3 py-2 disabled:opacity-40">Précédent</button>
            <button disabled={currentPage >= pageCount} onClick={() => setPage(currentPage + 1)} className="rounded border px-3 py-2 disabled:opacity-40">Suivant</button>
          </div>
        </div>
        {!allRows.length && <p className="p-4 text-center text-muted-foreground">Aucun pays trouvé.</p>}
      </Panel>

    </div>
  );
}
