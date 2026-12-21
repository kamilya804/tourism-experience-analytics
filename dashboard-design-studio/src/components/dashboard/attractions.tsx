import { useState } from "react";
import {
  MapPin, Eye, Star, ThumbsUp,
  RotateCcw, Download, Trophy
} from "lucide-react";
import {
  BarChart, Bar, XAxis, YAxis,
  CartesianGrid, Tooltip, ResponsiveContainer,
  ScatterChart, Scatter, ZAxis, Cell,
  ReferenceLine, LineChart, Line, Legend
} from "recharts";
import { Panel, PanelTitle } from "./card";
import type { getAttractions } from "@/lib/attractions.functions";

type AttractionData = Awaited<ReturnType<typeof getAttractions>>;

export type AttractionFilters = {
  year?: number;
  type?: string;
  city?: string;
  mode?: string;
};

const MONTHS = [
  "Jan", "Fév", "Mar", "Avr",
  "Mai", "Juin", "Juil", "Août",
  "Sep", "Oct", "Nov", "Déc"
];

const fmt = (n: number) =>
  new Intl.NumberFormat("fr-FR").format(n);

const translations: Record<string, string> = {
  "Couples": "Couples", "Couple": "Couple", "Family": "Famille", "Friends": "Amis", "Business": "Affaires", "Solo": "Solo",
  "Beaches": "Plages", "Beach": "Plage", "Parks": "Parcs", "Nature & Wildlife Areas": "Nature et faune", "Waterfalls": "Cascades", "Volcanoes": "Volcans", "Mountains": "Montagnes", "Religious Sites": "Sites religieux", "Historic Sites": "Sites historiques", "Specialty Museums": "Musées spécialisés", "Museums": "Musées", "Water Parks": "Parcs aquatiques", "Theme Parks": "Parcs à thème", "Amusement & Theme Parks": "Parcs de loisirs", "Zoos": "Zoos", "Shopping Malls": "Centres commerciaux", "Architectural Buildings": "Architecture", "Sacred & Religious Sites": "Sites sacrés et religieux", "Points of Interest & Landmarks": "Sites remarquables", "Ancient Ruins": "Ruines anciennes", "Gardens": "Jardins", "National Parks": "Parcs nationaux", "Bodies of Water": "Plans d'eau", "Islands": "Îles", "Caverns & Caves": "Grottes", "Scenic Walking Areas": "Promenades panoramiques", "Art Museums": "Musées d'art", "Monuments & Statues": "Monuments et statues", "Observation Decks & Towers": "Points d'observation", "Other": "Autres"
};
export const tr = (value: string) => translations[value] ?? value;
const scoreColor = (score: number) =>
  score >= 75 ? "#16a34a" :
  score >= 50 ? "#f59e0b" :
  "#ef4444";

export function AttractionsPage({
  data,
  filters,
  onFilter,
}: {
  data: AttractionData;
  filters: AttractionFilters;
  onFilter: (filters: AttractionFilters) => void;
}) {
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState("score");
  const [heatLimit, setHeatLimit] = useState(10);

  const { totals, options, attractions, ranked } = data;
  const [selectedId, setSelectedId] = useState("");
  const selected = attractions.find((a) => a.id === selectedId);
  const categoryData = data.byType.map((r) => ({ ...r, name: tr(r.name) }));
  const scatterData = attractions.map((a) => ({ ...a, logVisits: Math.log10(a.visits) }));
  const minSatisfaction = Math.max(0, Math.floor(Math.min(totals.satisfaction, ...attractions.map((a) => a.satisfaction)) / 10) * 10 - 10);
  const profile = (field: "country" | "mode") => {
    const counts = new Map<string, number>();
    for (const r of data.profiles) {
      if (r.id !== selected?.id) continue;
      const name = String(r[field] ?? "Non renseigné");
      counts.set(name, (counts.get(name) ?? 0) + r.visits);
    }
    return [...counts].map(([name, visits]) => ({ name: tr(name), visits })).sort((a,b) => b.visits - a.visits).slice(0, 5);
  };
  const monthly = MONTHS.map((name, i) => ({ name, visits: data.seasonality.filter((r) => r.attraction === selected?.name && Number(r.month) === i + 1).reduce((sum, r) => sum + r.visits, 0) }));

  const kpis = [
    {
      label: "Attractions visitées",
      value: fmt(totals.attractionCount),
      icon: MapPin,
      color: "#6366f1",
    },
    {
      label: "Nombre de visites",
      value: fmt(totals.visits),
      icon: Eye,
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
    { key: "type", label: "Catégorie", values: options.types },
    { key: "city", label: "Destination", values: options.cities },
    { key: "mode", label: "Mode de voyage", values: options.modes },
  ] as const;

  const meanVisits = attractions.length
    ? totals.visits / attractions.length
    : 0;

  const best = ranked[0];

  const mostVisited = [...attractions].sort(
    (a, b) => b.visits - a.visits
  )[0];

  const bestRated = [...attractions]
    .filter((a) => a.visits >= 30)
    .sort((a, b) => b.avgRating - a.avgRating)[0];

  const heatAttractions = [...attractions]
    .sort((a, b) => b.visits - a.visits)
    .slice(0, heatLimit);

  const maxHeat = Math.max(
    1,
    ...data.seasonality
      .filter((r) =>
        heatAttractions.some((a) => a.name === r.attraction)
      )
      .map((r) => r.visits)
  );

  const rows = [...attractions]
    .filter((a) =>
      `${a.name} ${tr(a.type)} ${tr(a.type)} ${a.city}`
        .toLowerCase()
        .includes(search.toLowerCase())
    )
    .sort((a, b) => {
      switch (sortBy) {
        case "visits":
          return b.visits - a.visits;
        case "rating":
          return b.avgRating - a.avgRating;
        case "satisfaction":
          return b.satisfaction - a.satisfaction;
        case "name":
          return a.name.localeCompare(b.name);
        default:
          return b.score - a.score;
      }
    });

  function exportCSV() {
    const escape = (value: unknown) => {
      let text = String(value ?? "");
      if (/^[=+\-@\t\r]/.test(text)) text = "'" + text;
      return `"${text.replace(/"/g, '""')}"`;
    };

    const lines = [
      [
        "Attraction", "Catégorie", "Destination",
        "Visites", "Visiteurs", "Note moyenne",
        "Satisfaction (%)", "Score"
      ].map(escape).join(";"),

      ...rows.map((a) => [
        a.name, tr(a.type), a.city,
        a.visits, a.visitors, a.avgRating,
        a.satisfaction, a.score
      ].map(escape).join(";")),
    ];

    const blob = new Blob(
      ["\uFEFF" + lines.join("\n")],
      { type: "text/csv;charset=utf-8;" }
    );

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = "tourex-attractions.csv";
    link.click();

    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <div className="space-y-4">

      {/* Header */}
      <div>
        <h1 className="text-2xl font-semibold">
          Analyse des attractions
        </h1>
        <p className="text-sm text-muted-foreground">
          Fréquentation, satisfaction et performance des sites touristiques
        </p>
      </div>

      {/* Filters */}
      <Panel>
        <div className="flex flex-wrap items-end gap-3">
          {filterItems.map(({ key, label, values }) => (
            <div key={key} className="min-w-[140px] flex-1">
              <label className="mb-1 block text-xs font-medium">
                {label}
              </label>

              <select
                className="w-full rounded-md border bg-card p-2 text-sm"
                value={filters[key] ?? ""}
                onChange={(e) => {
                  const value = e.target.value;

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
                    {typeof value === "string" ? tr(value) : value}
                  </option>
                ))}
              </select>
            </div>
          ))}

          <button
            onClick={() => onFilter({})}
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

        <Panel>
          <div className="flex items-center gap-2 text-sm font-medium text-emerald-600">
            <Trophy size={17} />
            Meilleur score
          </div>

          <p className="mt-3 font-semibold">
            {best?.name ?? "Aucune donnée"}
          </p>

          <p className="mt-1 text-sm text-muted-foreground">
            {best ? `Score : ${best.score}/100` : "—"}
          </p>
        </Panel>

        <Panel>
          <div className="flex items-center gap-2 text-sm font-medium text-indigo-600">
            <Eye size={17} />
            Attraction la plus visitée
          </div>

          <p className="mt-3 font-semibold">
            {mostVisited?.name ?? "Aucune donnée"}
          </p>

          <p className="mt-1 text-sm text-muted-foreground">
            {mostVisited ? `${fmt(mostVisited.visits)} visites` : "—"}
          </p>
        </Panel>

        <Panel>
          <div className="flex items-center gap-2 text-sm font-medium text-amber-600">
            <Star size={17} />
            Attraction la mieux notée
          </div>

          <p className="mt-3 font-semibold">
            {bestRated?.name ?? "Échantillon insuffisant"}
          </p>

          <p className="mt-1 text-sm text-muted-foreground">
            {bestRated
              ? `${bestRated.avgRating}/5 · ${fmt(bestRated.visits)} visites`
              : "Minimum 30 visites"}
          </p>
        </Panel>

      </div>

      {/* Scatter plot */}
      <Panel>
        <PanelTitle>
          Matrice popularité — satisfaction
        </PanelTitle>

        <p className="mt-1 text-xs text-muted-foreground">
          Comparaison des attractions selon leur fréquentation
          et leur taux de satisfaction. Axe horizontal logarithmique pour distinguer les faibles fréquentations.
        </p>

        <div className="mt-4 h-[380px]">
          <ResponsiveContainer width="100%" height="100%">
            <ScatterChart
              margin={{ top: 15, right: 25, bottom: 25, left: 10 }}
            >
              <CartesianGrid strokeDasharray="3 3" />

              <XAxis
                type="number"
                dataKey="logVisits"
                tickFormatter={(v) => fmt(Math.round(10 ** Number(v)))}
                domain={[0, Math.max(1, Math.ceil(Math.log10(Math.max(1, ...attractions.map((a) => a.visits)))))]}
                name="Visites"
                label={{
                  value: "Nombre de visites",
                  position: "insideBottom",
                  offset: -12,
                }}
              />

              <YAxis
                type="number"
                dataKey="satisfaction"
                name="Satisfaction"
                unit="%"
                domain={[minSatisfaction, 100]}
              />

              <ZAxis range={[70, 70]} />

              <ReferenceLine
                x={Math.log10(Math.max(1, meanVisits))}
                stroke="#94a3b8"
                strokeDasharray="5 5"
              />

              <ReferenceLine
                y={totals.satisfaction}
                stroke="#94a3b8"
                strokeDasharray="5 5"
              />

              <Tooltip
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;

                  const a = payload[0].payload;

                  return (
                    <div className="rounded-md border bg-card p-3 text-sm shadow-lg">
                      <p className="font-semibold">{a.name}</p>
                      <p>Catégorie : {tr(a.type)}</p>
                      <p>Visites : {fmt(a.visits)}</p>
                      <p>Satisfaction : {a.satisfaction}%</p>
                      <p>Note : {a.avgRating}/5</p>
                      <p>Score : {a.score}/100</p>
                    </div>
                  );
                }}
              />

              <Scatter data={scatterData}>
                {attractions.map((a) => {
                  const popular = a.visits >= meanVisits;
                  const satisfied =
                    a.satisfaction >= totals.satisfaction;

                  const color = popular && satisfied
                    ? "#16a34a"
                    : popular && !satisfied
                    ? "#ef4444"
                    : !popular && satisfied
                    ? "#3b82f6"
                    : "#f59e0b";

                  return <Cell key={a.id} fill={color} />;
                })}
              </Scatter>
            </ScatterChart>
          </ResponsiveContainer>
        </div>

        <div className="grid gap-2 text-xs sm:grid-cols-2 xl:grid-cols-4">
          {[
            ["#16a34a", "Attractions performantes"],
            ["#ef4444", "Priorité d'amélioration"],
            ["#3b82f6", "Potentiel à promouvoir"],
            ["#f59e0b", "Performance sous les moyennes"],
          ].map(([color, label]) => (
            <div key={label} className="flex items-center gap-2">
              <span
                className="size-3 rounded-full"
                style={{ backgroundColor: color }}
              />
              {label}
            </div>
          ))}
        </div>
      </Panel>

      {/* Ranking and categories */}
      <div className="grid gap-4 xl:grid-cols-2">

        <Panel>
          <PanelTitle>Top 10 attractions par score</PanelTitle>

          <p className="mt-1 text-xs text-muted-foreground">
            40 % popularité + 60 % satisfaction
          </p>

          <div className="mt-4 space-y-4">
            {ranked.slice(0, 10).map((a, i) => (
              <div key={a.id}>
                <div className="mb-1 flex items-center justify-between gap-3 text-xs">
                  <span className="truncate font-medium">
                    {i + 1}. {a.name}
                  </span>
                  <span className="shrink-0 font-semibold">
                    {a.score}/100
                  </span>
                </div>

                <div className="h-2.5 rounded-full bg-muted">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${a.score}%`,
                      backgroundColor: scoreColor(a.score),
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </Panel>

        <Panel>
          <PanelTitle>Fréquentation par catégorie</PanelTitle>

          <div className="mt-4" style={{ height: Math.max(350, categoryData.length * 30 + 40) }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={categoryData} layout="vertical">
                <CartesianGrid
                  strokeDasharray="3 3"
                  horizontal={false}
                />
                <XAxis type="number" />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={180}
                  interval={0}
                  tick={{ fontSize: 11 }}
                />
                <Tooltip />
                <Bar
                  dataKey="visits"
                  name="Visites"
                  fill="#6366f1"
                  radius={[0, 5, 5, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>

      </div>

      {/* Timeline */}
      <Panel>
        <PanelTitle>
          {filters.year
            ? "Évolution mensuelle des visites"
            : "Évolution annuelle des visites"}
        </PanelTitle>

        <div className="mt-4 h-[280px]">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data.timeline}>
              <CartesianGrid strokeDasharray="3 3" />

              <XAxis
                dataKey="name"
                tickFormatter={(value) =>
                  filters.year
                    ? MONTHS[Number(value) - 1] ?? value
                    : value
                }
              />

              <YAxis />
              <Tooltip />
              <Legend />

              <Line
                type="monotone"
                dataKey="visits"
                name="Visites"
                stroke="#6366f1"
                strokeWidth={3}
              />

              <Line
                type="monotone"
                dataKey="visitors"
                name="Visiteurs uniques"
                stroke="#14b8a6"
                strokeWidth={2}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </Panel>

      {/* Ratings and satisfaction */}
      <div className="grid gap-4 xl:grid-cols-2">

        <Panel>
          <PanelTitle>Distribution des notes</PanelTitle>

          <div className="mt-4 h-[270px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.ratings}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="rating" />
                <YAxis />
                <Tooltip />

                <Bar
                  dataKey="visits"
                  name="Nombre d'évaluations"
                  radius={[5, 5, 0, 0]}
                >
                  {data.ratings.map((r) => (
                    <Cell
                      key={r.rating}
                      fill={
                        r.rating <= 2 ? "#ef4444" :
                        r.rating === 3 ? "#f59e0b" :
                        "#14b8a6"
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel>
          <PanelTitle>Satisfaction par catégorie</PanelTitle>

          <div className="mt-4" style={{ height: Math.max(270, categoryData.length * 30 + 40) }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={categoryData} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis type="number" domain={[0, 100]} unit="%" />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={180}
                  interval={0}
                  tick={{ fontSize: 10 }}
                />
                <Tooltip />
                <Bar
                  dataKey="satisfaction"
                  name="Satisfaction (%)"
                  fill="#14b8a6"
                  radius={[0, 5, 5, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>

      </div>

      {/* Seasonality heatmap */}
      <Panel>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <PanelTitle>Saisonnalité des attractions</PanelTitle>

            <p className="mt-1 text-xs text-muted-foreground">
              Nombre de visites par attraction et par mois
            </p>
          </div>

          <select
            value={heatLimit}
            onChange={(e) => setHeatLimit(Number(e.target.value))}
            className="rounded-md border bg-card px-3 py-2 text-sm"
          >
            <option value={10}>Top 10</option>
            <option value={20}>Top 20</option>
            <option value={30}>Toutes les attractions</option>
          </select>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full border-separate border-spacing-1 text-xs">
            <thead>
              <tr>
                <th className="p-2 text-left">Attraction</th>
                {MONTHS.map((month) => (
                  <th key={month} className="p-2">{month}</th>
                ))}
              </tr>
            </thead>

            <tbody>
              {heatAttractions.map((a) => (
                <tr key={a.id}>
                  <td
                    className="max-w-[220px] truncate p-2 font-medium"
                    title={a.name}
                  >
                    {a.name}
                  </td>

                  {MONTHS.map((month, i) => {
                    const count = data.seasonality.find(
                      (r) =>
                        r.attraction === a.name &&
                        Number(r.month) === i + 1
                    )?.visits ?? 0;

                    const intensity = count / maxHeat;

                    return (
                      <td
                        key={month}
                        className="rounded-md p-2 text-center font-medium"
                        title={`${a.name} — ${month} : ${count} visites`}
                        style={{
                          backgroundColor:
                            `rgba(20,184,166,${0.06 + intensity * 0.94})`,
                          color: intensity > 0.55 ? "#fff" : "#134e4a",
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

        <div className="mt-3 flex items-center justify-end gap-2 text-xs text-muted-foreground">
          Faible
          <div
            className="h-3 w-32 rounded"
            style={{
              background: "linear-gradient(to right, #f0fdfa, #14b8a6)",
            }}
          />
          Forte
        </div>
      </Panel>

      {/* Interactive attraction detail */}
      <Panel>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <PanelTitle>Fiche détaillée par attraction</PanelTitle>
          <select className="rounded-md border bg-card p-2 text-sm max-w-full" value={selected?.id ?? ""} onChange={(e) => setSelectedId(e.target.value)}>
            <option value="">Choisir une attraction</option>
            {attractions.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
        </div>
        {selected ? <div className="mt-4 space-y-4">
          <div><h3 className="font-semibold">{selected.name}</h3><p className="text-sm text-muted-foreground">{tr(selected.type)} · {selected.city}</p></div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
            {[["Visites", fmt(selected.visits)], ["Visiteurs", fmt(selected.visitors)], ["Note", `${selected.avgRating}/5`], ["Satisfaction", `${selected.satisfaction}%`], ["Score", `${selected.score}/100`]].map(([label,value]) => <div key={label} className="rounded-md border p-3"><p className="text-xs text-muted-foreground">{label}</p><p className="mt-1 text-xl font-semibold">{value}</p></div>)}
          </div>
          <div className="h-[220px]"><ResponsiveContainer width="100%" height="100%"><BarChart data={monthly}><CartesianGrid strokeDasharray="3 3"/><XAxis dataKey="name"/><YAxis/><Tooltip/><Bar dataKey="visits" name="Visites mensuelles" fill="#14b8a6" radius={[4,4,0,0]}/></BarChart></ResponsiveContainer></div>
          <div className="grid gap-4 lg:grid-cols-2">
            {([ ["country", "Top 5 pays d'origine"], ["mode", "Modes de voyage"] ] as const).map(([field,title]) => <div key={field}><h4 className="text-sm font-medium">{title} (visites)</h4><div className="mt-2 space-y-2">{profile(field).map((r) => <div key={r.name}><div className="flex justify-between text-xs"><span>{r.name}</span><span>{fmt(r.visits)}</span></div><div className="mt-1 h-2 rounded bg-muted"><div className="h-full rounded bg-indigo-500" style={{width: `${100*r.visits/Math.max(1,selected.visits)}%`}}/></div></div>)}</div></div>)}
          </div>
          <p className="text-xs text-muted-foreground">Statistiques calculées selon les filtres actifs.</p>
        </div> : <p className="mt-4 text-sm text-muted-foreground">Sélectionnez une attraction pour explorer ses données.</p>}
      </Panel>
      {/* Detailed table */}
      <Panel>
        <div className="flex flex-wrap items-center justify-between gap-3">

          <div>
            <PanelTitle>Analyse détaillée des attractions</PanelTitle>
            <p className="mt-1 text-xs text-muted-foreground">
              {rows.length} attraction(s)
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <input
              placeholder="Rechercher..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="rounded-md border bg-card px-3 py-2 text-sm"
            />

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="rounded-md border bg-card px-3 py-2 text-sm"
            >
              <option value="score">Score</option>
              <option value="visits">Fréquentation</option>
              <option value="rating">Note moyenne</option>
              <option value="satisfaction">Satisfaction</option>
              <option value="name">Nom</option>
            </select>

            <button
              onClick={exportCSV}
              className="flex items-center gap-2 rounded-md bg-primary px-3 py-2 text-sm text-primary-foreground"
            >
              <Download size={15} />
              Export CSV
            </button>
          </div>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-sm">

            <thead className="border-b text-left text-muted-foreground">
              <tr>
                <th className="p-3">#</th>
                <th className="p-3">Attraction</th>
                <th className="p-3">Catégorie</th>
                <th className="p-3">Destination</th>
                <th className="p-3">Visites</th>
                <th className="p-3">Visiteurs</th>
                <th className="p-3">Note</th>
                <th className="p-3">Satisfaction</th>
                <th className="p-3">Score</th>
              </tr>
            </thead>

            <tbody>
              {rows.map((a, i) => (
                <tr key={a.id} className="border-b hover:bg-accent">
                  <td className="p-3 text-muted-foreground">
                    {i + 1}
                  </td>

                  <td className="p-3 font-medium"><button type="button" className="text-left text-primary hover:underline" onClick={() => setSelectedId(a.id)}>{a.name}</button></td>
                  <td className="p-3">{tr(a.type)}</td>
                  <td className="p-3">{a.city}</td>
                  <td className="p-3">{fmt(a.visits)}</td>
                  <td className="p-3">{fmt(a.visitors)}</td>

                  <td className="p-3">
                    <span className="flex items-center gap-1">
                      <Star size={13} className="fill-amber-400 text-amber-400" />
                      {a.avgRating}
                    </span>
                  </td>

                  <td className="p-3">{a.satisfaction}%</td>

                  <td className="p-3">
                    <span
                      className="rounded-md px-2 py-1 text-xs font-semibold"
                      style={{
                        backgroundColor: `${scoreColor(a.score)}18`,
                        color: scoreColor(a.score),
                      }}
                    >
                      {a.score}/100
                    </span>
                  </td>
                </tr>
              ))}

              {rows.length === 0 && (
                <tr>
                  <td
                    colSpan={9}
                    className="p-8 text-center text-muted-foreground"
                  >
                    Aucune attraction ne correspond aux critères.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Panel>

      <p className="text-xs text-muted-foreground">
        Le score combine 40 % de popularité relative et 60 %
        de satisfaction. Il dépend des filtres actifs.
        Les résultats issus de faibles effectifs doivent
        être interprétés avec prudence.
      </p>

    </div>
  );
}
