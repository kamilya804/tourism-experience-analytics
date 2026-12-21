import { useMemo, useState } from "react";
import { Ellipsis } from "lucide-react";
import { continentLabels, fmt, monthsShort, type Dashboard } from "@/lib/dashboard-data";
import { FilterMenu, Panel, PanelTitle } from "./card";

const yTicks = [100, 66, 33, 0];
// Years with enough visits for a percentage to mean something (2020-2022 have a few hundred).
const MIN_YEAR_VISITS = 1000;

export function Satisfaction({ data }: { data: Dashboard["satisfaction"] }) {
  const windows = useMemo(() => {
    const years = [...new Set(data.map((d) => d.year))].filter(
      (y) => data.filter((d) => d.year === y).reduce((s, d) => s + d.visits, 0) >= MIN_YEAR_VISITS,
    );
    const out: { label: string; years: number[] }[] = [];
    for (let i = years.length - 4; i >= 0; i--) {
      const ys = years.slice(i, i + 4);
      out.push({ label: `${ys[0]} – ${ys[3]}`, years: ys });
    }
    return out;
  }, [data]);
  const [range, setRange] = useState(windows[0]?.label ?? "");
  const win = windows.find((w) => w.label === range) ?? windows[0];
  const points = (win?.years ?? []).flatMap((year) =>
    ([1, 2] as const).map((half) => {
      const row = data.find((d) => d.year === year && d.half === half);
      return {
        label: half === 1 ? "S1" : "S2",
        year,
        visits: row?.visits ?? 0,
        value: row && row.visits ? Math.round((row.satisfied / row.visits) * 100) : 0,
      };
    }),
  );
  const [active, setActive] = useState(points.length - 2);
  const coords = points.map((p, i) => ({ x: ((i + 0.5) / points.length) * 100, y: 100 - p.value, ...p }));
  const start = points[0]?.value ?? 0;
  const end = points.at(-1)?.value ?? 0;
  const line = [`0,${100 - start}`, ...coords.map((c) => `${c.x},${c.y}`), `100,${100 - end}`].join(" ");
  const current = coords[Math.min(active, coords.length - 1)];

  return (
    <Panel>
      <div className="flex items-center justify-between gap-3">
        <PanelTitle>Satisfaction des visiteurs</PanelTitle>
        <FilterMenu
          label="Période"
          value={win?.label ?? ""}
          onChange={setRange}
          options={windows.map((w) => w.label)}
        />
      </div>
      <p className="mt-1 text-[10px] text-muted-foreground">Part des visites notées 4 ou 5 sur 5, par semestre</p>

      <div className="mt-4 grid grid-cols-[2rem_minmax(0,1fr)] text-[10px] text-muted-foreground">
        <div className="relative h-36">
          {yTicks.map((tick) => (
            <span key={tick} className="absolute left-0 -translate-y-1/2" style={{ top: `${100 - tick}%` }}>
              {tick}%
            </span>
          ))}
        </div>
        <div className="relative h-36">
          {yTicks.map((tick) => (
            <span key={tick} className="absolute inset-x-0 border-t" style={{ top: `${100 - tick}%` }} />
          ))}
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full" aria-hidden>
            <defs>
              <linearGradient id="perf-fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--success)" stopOpacity="0.4" />
                <stop offset="100%" stopColor="var(--success)" stopOpacity="0.06" />
              </linearGradient>
            </defs>
            <polygon points={`0,100 ${line} 100,100`} fill="url(#perf-fill)" />
            <polyline
              points={line}
              fill="none"
              stroke="var(--success)"
              strokeWidth="2"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
          {current && (
            <>
              <span
                className="pointer-events-none absolute bottom-0 border-l border-dashed border-success"
                style={{ left: `${current.x}%`, top: `${current.y}%` }}
              />
              <span
                className="pointer-events-none absolute z-10 -translate-x-1/2 whitespace-nowrap rounded-sm bg-foreground px-1.5 py-0.5 text-[10px] font-medium text-background"
                style={{ left: `${current.x}%`, top: `calc(${current.y}% - 28px)` }}
              >
                {current.value}% · {fmt(current.visits)} visites
              </span>
            </>
          )}
          {coords.map((c, i) => (
            <button
              key={i}
              type="button"
              aria-label={`${c.label} ${c.year} : ${c.value}% de visiteurs satisfaits`}
              onMouseEnter={() => setActive(i)}
              onFocus={() => setActive(i)}
              className="absolute size-5 -translate-x-1/2 -translate-y-1/2"
              style={{ left: `${c.x}%`, top: `${c.y}%` }}
            >
              <span className="mx-auto block size-2 rounded-full border-[1.5px] border-success bg-card" />
            </button>
          ))}
        </div>
        <div />
        <div className="mt-2 grid grid-cols-8 text-center">
          {points.map((p, i) => (
            <span key={i}>{p.label}</span>
          ))}
        </div>
        <div />
        <div className="mt-1.5 grid grid-cols-4 rounded-sm bg-muted py-1 text-center">
          {(win?.years ?? []).map((year) => (
            <span key={year}>{year}</span>
          ))}
        </div>
      </div>
    </Panel>
  );
}

function niceMax(value: number) {
  const step = 10 ** Math.floor(Math.log10(Math.max(value, 1)));
  return Math.ceil(value / step) * step;
}

export function MonthlyVisits({ data }: { data: Dashboard["monthly"] }) {
  const semesters = useMemo(() => {
    const seen = new Map<string, { label: string; year: number; half: 1 | 2; visits: number }>();
    for (const row of data) {
      const half = (row.month <= 6 ? 1 : 2) as 1 | 2;
      const key = `${row.year}-${half}`;
      const s = seen.get(key) ?? { label: `S${half} ${row.year}`, year: row.year, half, visits: 0 };
      s.visits += row.visits;
      seen.set(key, s);
    }
    // Semesters with too few visits (2020-2022) would show near-empty bars.
    return [...seen.values()].filter((s) => s.visits >= MIN_YEAR_VISITS).reverse();
  }, [data]);
  const [range, setRange] = useState(semesters[0]?.label ?? "");
  const sem = semesters.find((s) => s.label === range) ?? semesters[0];
  const months = Array.from({ length: 6 }, (_, i) => {
    const month = (sem?.half === 2 ? 7 : 1) + i;
    const row = data.find((d) => d.year === sem?.year && d.month === month);
    return { month, visits: row?.visits ?? 0, satisfied: row?.satisfied ?? 0 };
  });
  const max = niceMax(Math.max(...months.map((m) => m.visits), 1));
  const ticks = [1, 0.75, 0.5, 0.25, 0].map((f) => Math.round(max * f));

  return (
    <Panel>
      <div className="flex items-center justify-between gap-3">
        <PanelTitle>Visites par mois</PanelTitle>
        <FilterMenu label="Semestre" value={sem?.label ?? ""} onChange={setRange} options={semesters.map((s) => s.label)} />
      </div>
      <div className="mt-2 flex items-center gap-4 text-[10px] text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <span className="size-1.5 rounded-full bg-primary" /> Visites
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-1.5 rounded-full bg-success" /> Visiteurs satisfaits
        </span>
      </div>
      <div className="mt-4 grid grid-cols-[2rem_minmax(0,1fr)] text-[10px] text-muted-foreground">
        <div className="relative h-36">
          {ticks.map((tick, i) => (
            <span key={i} className="absolute left-0 -translate-y-1/2" style={{ top: `${i * 25}%` }}>
              {fmt(tick)}
            </span>
          ))}
        </div>
        <div className="relative h-36">
          {ticks.map((_, i) => (
            <span key={i} className="absolute inset-x-0 border-t" style={{ top: `${i * 25}%` }} />
          ))}
          <div className="absolute inset-0 grid grid-cols-6">
            {months.map((row) => (
              <div key={row.month} className="flex items-end justify-center gap-1.5">
                <span
                  title={`${monthsShort[row.month - 1]} : ${fmt(row.satisfied)} visiteurs satisfaits`}
                  className="w-2.5 rounded-t-[2px] bg-success"
                  style={{ height: `${(row.satisfied / max) * 100}%` }}
                />
                <span
                  title={`${monthsShort[row.month - 1]} : ${fmt(row.visits)} visites`}
                  className="w-2.5 rounded-t-[2px] bg-primary"
                  style={{ height: `${(row.visits / max) * 100}%` }}
                />
              </div>
            ))}
          </div>
        </div>
        <div />
        <div className="mt-2 grid grid-cols-6 text-center">
          {months.map((row) => (
            <span key={row.month}>{monthsShort[row.month - 1]}</span>
          ))}
        </div>
      </div>
    </Panel>
  );
}

const donutColors = [
  "var(--primary)",
  "var(--primary-light)",
  "var(--success)",
  "var(--success-light)",
  "var(--muted-foreground)",
];

export function VisitorsDonut({ data, total }: { data: Dashboard["continents"]; total: number }) {
  const top = data.slice(0, 4);
  const rest = data.slice(4).reduce((s, c) => s + c.visitors, 0);
  const rows = [...top.map((c) => ({ name: continentLabels[c.name] ?? c.name, visitors: c.visitors })), { name: "Autres", visitors: rest }]
    .filter((r) => r.visitors > 0)
    .map((r, i) => ({ ...r, color: donutColors[i], percent: (r.visitors / total) * 100 }));

  const radius = 42;
  const circumference = 2 * Math.PI * radius;
  const gap = 9;
  let offset = 0;
  const arcs = rows.map((item) => {
    const length = (item.percent / 100) * circumference;
    const arc = { ...item, length: Math.max(length - gap, 0.5), start: offset + gap / 2 };
    offset += length;
    return arc;
  });

  return (
    <Panel>
      <div className="flex items-center justify-between gap-3">
        <PanelTitle>Visiteurs</PanelTitle>
        <button type="button" aria-label="Plus d'options" className="text-muted-foreground hover:text-foreground">
          <Ellipsis className="size-4" />
        </button>
      </div>
      <div className="relative mx-auto mt-4 size-40">
        <svg viewBox="0 0 100 100" className="size-full -rotate-90" role="img" aria-label="Visiteurs par continent">
          {arcs.map((arc) => (
            <circle
              key={arc.name}
              cx="50"
              cy="50"
              r={radius}
              fill="none"
              stroke={arc.color}
              strokeWidth="7"
              strokeLinecap="round"
              strokeDasharray={`${arc.length} ${circumference - arc.length}`}
              strokeDashoffset={-arc.start}
            />
          ))}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-2xl font-semibold text-foreground">{fmt(total)}</span>
          <span className="text-[10px] text-muted-foreground">Visiteurs uniques</span>
        </div>
      </div>
      <ul className="mt-5 space-y-3">
        {rows.map((item) => (
          <li key={item.name} className="flex items-center justify-between gap-1.5 text-xs">
            <span className="flex min-w-0 items-center gap-1.5">
              <span className="size-2 shrink-0 rounded-[2px]" style={{ backgroundColor: item.color }} />
              <span className="truncate font-medium text-foreground">{item.name}</span>
              <span className="shrink-0 text-[10px] text-muted-foreground">({item.percent.toFixed(1).replace(".", ",")}%)</span>
            </span>
            <span className="shrink-0 whitespace-nowrap text-[11px] text-foreground">{fmt(item.visitors)}</span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
