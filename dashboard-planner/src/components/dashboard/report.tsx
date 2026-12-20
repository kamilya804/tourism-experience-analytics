// "Rapports" page panels. Logic (measures, scales, insights) lives in @/lib/report-model;
// every panel receives rows + the active measure and reports clicks as filter changes.
import type { ReactNode } from "react";
import { ArrowDownRight, ArrowUpRight, Footprints, Lightbulb, Smile, Star, Users, X, type LucideIcon } from "lucide-react";
import {
  axisMax,
  filterKeys,
  filterLabel,
  insights,
  measures,
  MIN_SAMPLE,
  periodLabel,
  reliable,
  type FilterKey,
  type Measure,
  type MeasureKey,
  type Report,
  type Row,
} from "@/lib/report-model";
import { monthsShort } from "@/lib/dashboard-data";
import { cn } from "@/lib/utils";

// Greyscale palette with one accent, after the reference report design.
const slate = ["#c3c9d5", "#a5adbe", "#8b95aa", "#666f83", "#3f4554"];
const ACCENT = "#f4c542";
const icons: Record<MeasureKey, LucideIcon> = { visitors: Users, visits: Footprints, rating: Star, satisfaction: Smile };

export type ReportActions = {
  setMeasure: (m: MeasureKey) => void;
  /** Sets a filter; passing the active value again clears it. */
  toggle: (key: FilterKey, value: string | number) => void;
  clear: (key?: FilterKey) => void;
};

// ---- Building blocks ------------------------------------------------------------------------

function Panel({ title, subtitle, right, children, className }: { title: string; subtitle: string; right?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn("rounded-md bg-card p-5 shadow-card", className)}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-[15px] font-medium text-foreground">{title}</h2>
          <p className="mt-0.5 text-[10px] uppercase tracking-[0.2em] text-muted-foreground">{subtitle}</p>
        </div>
        {right}
      </div>
      {children}
    </section>
  );
}

const SampleNote = ({ m, hidden }: { m: Measure; hidden: number }) =>
  m.rate && hidden > 0 ? (
    <p className="mt-3 text-[10px] text-muted-foreground">
      {hidden} valeur{hidden > 1 ? "s" : ""} masquée{hidden > 1 ? "s" : ""} : moins de {MIN_SAMPLE} visites.
    </p>
  ) : null;

/** Horizontal bars; a click filters on the row, the selected row is highlighted. */
function Bars({ rows, m, selected, onPick, label = (k) => k }: { rows: Row[]; m: Measure; selected: string | undefined; onPick: (key: string) => void; label?: (key: string) => string }) {
  const shown = reliable(m, rows);
  const max = axisMax(m, shown.map(m.value));
  return (
    <>
      <ul className="mt-5 space-y-2.5">
        {shown.map((r) => {
          const active = selected === r.key;
          return (
            <li key={r.key}>
              <button
                type="button"
                onClick={() => onPick(r.key)}
                aria-pressed={active}
                title={`${label(r.key)} : ${m.format(m.value(r))} · ${r.visits} visites`}
                className={cn("grid w-full grid-cols-[7rem_minmax(0,1fr)] items-center gap-3 text-left", selected && !active && "opacity-45")}
              >
                <span className="truncate text-right text-[11px] text-muted-foreground">{label(r.key)}</span>
                <span className="relative h-6 border-l border-dashed">
                  <span
                    className="absolute inset-y-0 left-0 flex items-center justify-end rounded-r-[2px] pr-2 text-[10px] font-medium text-white"
                    style={{ width: `${Math.max((m.value(r) / max) * 100, 14)}%`, backgroundColor: active ? "#3f4554" : "#8b95aa" }}
                  >
                    {m.short(m.value(r))}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <div className="mt-2 grid grid-cols-[7rem_minmax(0,1fr)] gap-3 text-[10px] text-muted-foreground">
        <span />
        <span className="flex justify-between">
          <span>0</span>
          <span>{m.short(max / 2)}</span>
          <span>{m.short(max)}</span>
        </span>
      </div>
      <SampleNote m={m} hidden={rows.length - shown.length} />
    </>
  );
}

// ---- Panels ---------------------------------------------------------------------------------

function KpiCards({ report, m, setMeasure }: { report: Report; m: Measure; setMeasure: ReportActions["setMeasure"] }) {
  const prevYear = report.filters.year ? report.filters.year - 1 : undefined;
  return (
    <div className="grid grid-cols-2 gap-5 md:grid-cols-4">
      {measures.map((x) => {
        const Icon = icons[x.key];
        const now = x.value(report.totals);
        const before = report.previous ? x.value(report.previous) : undefined;
        const up = before !== undefined && now >= before;
        return (
          <button
            key={x.key}
            type="button"
            onClick={() => setMeasure(x.key)}
            aria-pressed={x.key === m.key}
            className={cn(
              "flex flex-col items-center rounded-md bg-card px-3 py-5 text-center shadow-card outline-offset-2 transition-shadow hover:shadow-md",
              x.key === m.key && "outline outline-2 outline-[#3f4554]",
            )}
          >
            <span className="flex size-12 items-center justify-center rounded-sm text-[#555b6b]" style={{ backgroundColor: x.key === m.key ? "#fdf0c4" : "var(--surface)" }}>
              <Icon className="size-5" strokeWidth={1.6} />
            </span>
            <span className="mt-4 text-[10px] uppercase tracking-[0.2em] text-muted-foreground">{x.label}</span>
            <span className="mt-1.5 text-lg font-medium text-foreground">{report.totals.visits ? x.format(now) : "—"}</span>
            {before !== undefined && (
              <span className={cn("mt-1 flex items-center gap-0.5 text-[10px]", up ? "text-success" : "text-destructive")}>
                {up ? <ArrowUpRight className="size-3" /> : <ArrowDownRight className="size-3" />}
                {x.delta(now, before)} vs {prevYear}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/** Additive measure: share of the whole (donut). Rate: bars, since rates have no "whole". */
function ModePanel({ report, m, actions }: { report: Report; m: Measure; actions: ReportActions }) {
  const selected = report.filters.mode;
  const subtitle = "par mode de visite · cliquez pour filtrer";
  if (m.rate)
    return (
      <Panel title={m.label} subtitle={subtitle}>
        <Bars rows={report.byMode} m={m} selected={selected} onPick={(k) => actions.toggle("mode", k)} label={(k) => filterLabel("mode", k)} />
      </Panel>
    );

  const total = report.byMode.reduce((s, r) => s + m.value(r), 0) || 1;
  const R = 38;
  const C = 2 * Math.PI * R;
  let offset = 0;
  const arcs = report.byMode.map((r, i) => {
    const share = m.value(r) / total;
    const start = offset;
    offset += share * C;
    const mid = (start / C + share / 2) * 2 * Math.PI - Math.PI / 2;
    return { r, i, share, start, len: share * C, x: 50 + R * Math.cos(mid), y: 50 + R * Math.sin(mid) };
  });
  const focus = report.byMode.find((r) => r.key === selected);

  return (
    <Panel title={m.label} subtitle={subtitle}>
      <div className="relative mx-auto mt-5 aspect-square w-full max-w-56">
        <svg viewBox="0 0 100 100" className="size-full -rotate-90" role="img" aria-label={`${m.label} par mode de visite`}>
          {arcs.map((a) => (
            <circle
              key={a.r.key}
              cx="50"
              cy="50"
              r={R}
              fill="none"
              stroke={slate[a.i % slate.length]}
              strokeWidth={a.r.key === selected ? 20 : 16}
              strokeDasharray={`${a.len} ${C - a.len}`}
              strokeDashoffset={-a.start}
              opacity={selected && a.r.key !== selected ? 0.35 : 1}
              className="cursor-pointer transition-all"
              onClick={() => actions.toggle("mode", a.r.key)}
            >
              <title>{`${filterLabel("mode", a.r.key)} : ${m.format(m.value(a.r))}`}</title>
            </circle>
          ))}
        </svg>
        {arcs
          .filter((a) => a.share >= 0.06)
          .map((a) => (
            <span
              key={a.r.key}
              className={cn("pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 text-[10px] font-medium", a.i >= 3 ? "text-white" : "text-[#2f3340]")}
              style={{ left: `${a.x}%`, top: `${a.y}%` }}
            >
              {Math.round(a.share * 100)}%
            </span>
          ))}
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-10 text-center">
          <span className="text-[9px] uppercase tracking-[0.2em] text-muted-foreground">{focus ? filterLabel("mode", focus.key) : "Visites / visiteur"}</span>
          <span className="mt-1 text-xl font-medium text-foreground">
            {focus ? m.short(m.value(focus)) : (report.totals.visits / (report.totals.visitors || 1)).toLocaleString("fr-FR", { maximumFractionDigits: 2 })}
          </span>
        </div>
      </div>
      <ul className="mt-5 flex flex-wrap justify-center gap-x-3 gap-y-1 text-[10px] text-muted-foreground">
        {report.byMode.map((r, i) => (
          <li key={r.key}>
            <button type="button" onClick={() => actions.toggle("mode", r.key)} className={cn("flex items-center gap-1", r.key === selected && "font-semibold text-foreground")}>
              <span className="size-2 rounded-full" style={{ backgroundColor: slate[i % slate.length] }} /> {filterLabel("mode", r.key)}
            </button>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

function Timeline({ report, m, actions }: { report: Report; m: Measure; actions: ReportActions }) {
  const year = report.filters.year;
  // Fill missing months with zero so the curve keeps its 12 points.
  const rows: Row[] = year
    ? monthsShort.map((_, i) => report.timeline.find((r) => r.key === String(i + 1)) ?? { key: String(i + 1), visits: 0, visitors: 0, ratingSum: 0, satisfied: 0 })
    : report.timeline;
  const values = rows.map((r) => (m.rate && r.visits < MIN_SAMPLE ? null : m.value(r)));
  const max = axisMax(m, values.filter((v): v is number => v !== null));
  const n = Math.max(rows.length - 1, 1);
  const xy = values.map((v, i) => (v === null ? null : ([(i / n) * 100, 100 - (v / max) * 100] as const)));
  const pts = xy.filter((p) => p !== null).map((p) => p.join(",")).join(" ");
  const first = xy.find((p) => p !== null)?.[0] ?? 0;
  const last = [...xy].reverse().find((p) => p !== null)?.[0] ?? 100;
  const ticks = [1, 0.75, 0.5, 0.25, 0];

  return (
    <Panel
      title={m.label}
      subtitle={year ? `par mois · ${year}` : "par année · cliquez une année pour le détail mensuel"}
      right={
        year ? (
          <button type="button" onClick={() => actions.clear("year")} className="rounded-sm bg-surface px-2 py-1 text-[10px] text-muted-foreground hover:bg-accent">
            Toutes les années
          </button>
        ) : undefined
      }
    >
      <div className="mt-5 grid grid-cols-[3rem_minmax(0,1fr)] text-[10px] text-muted-foreground">
        <div className="relative h-48">
          {ticks.map((t) => (
            <span key={t} className="absolute right-2 -translate-y-1/2" style={{ top: `${(1 - t) * 100}%` }}>
              {m.short(max * t)}
            </span>
          ))}
        </div>
        <div className="relative h-48">
          {ticks.map((t) => (
            <span key={t} className="absolute inset-x-0 border-t border-dotted" style={{ top: `${(1 - t) * 100}%` }} />
          ))}
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full" role="img" aria-label={`${m.label} ${year ? `par mois en ${year}` : "par année"}`}>
            {pts && <polygon points={`${first},100 ${pts} ${last},100`} fill="#d3d7e0" />}
            <polyline points={pts} fill="none" stroke="#8b95aa" strokeWidth="2" vectorEffect="non-scaling-stroke" />
          </svg>
          {rows.map((r, i) => {
            const p = xy[i];
            if (!p) return null;
            const clickable = !year;
            return (
              <button
                key={r.key}
                type="button"
                disabled={!clickable}
                onClick={() => actions.toggle("year", Number(r.key))}
                title={`${periodLabel(r.key, year)} : ${m.format(values[i]!)} · ${r.visits} visites`}
                className={cn("absolute size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-card bg-[#8b95aa]", clickable ? "cursor-pointer hover:scale-150" : "cursor-default opacity-0 hover:opacity-100")}
                style={{ left: `${p[0]}%`, top: `${p[1]}%` }}
                aria-label={`${periodLabel(r.key, year)} : ${m.format(values[i]!)}`}
              />
            );
          })}
        </div>
        <div />
        <div className="relative mt-2 h-3">
          {rows.map((r, i) =>
            year && i % 3 !== 0 ? null : (
              <span key={r.key} className="absolute -translate-x-1/2 whitespace-nowrap" style={{ left: `${(i / n) * 100}%` }}>
                {year ? monthsShort[i] : r.key}
              </span>
            ),
          )}
        </div>
      </div>
      <SampleNote m={m} hidden={values.filter((v) => v === null).length} />
    </Panel>
  );
}

function TopAttractions({ report, m }: { report: Report; m: Measure }) {
  const rows = reliable(m, report.topAttractions).sort((a, b) => m.value(b) - m.value(a)).slice(0, 8);
  const max = axisMax(m, rows.map(m.value));
  return (
    <Panel title="Attractions" subtitle={`classées par ${m.label.toLowerCase()}`}>
      <table className="mt-4 w-full text-[11px]">
        <thead className="text-left text-[10px] uppercase tracking-[0.15em] text-muted-foreground">
          <tr>
            <th className="w-6 pb-2 font-normal">#</th>
            <th className="pb-2 font-normal">Attraction</th>
            <th className="w-[40%] pb-2 font-normal">{m.label}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.key} className="border-t">
              <td className="py-2 text-muted-foreground">{i + 1}</td>
              <td className="py-2 pr-2">
                <span className="block truncate font-medium text-foreground">{r.key}</span>
                <span className="text-[10px] text-muted-foreground">{r.type} · {r.visits} visites</span>
              </td>
              <td className="py-2">
                <span className="flex items-center gap-2">
                  <span className="h-1.5 flex-1 rounded-full bg-surface">
                    <span className="block h-full rounded-full" style={{ width: `${(m.value(r) / max) * 100}%`, backgroundColor: i === 0 ? ACCENT : "#8b95aa" }} />
                  </span>
                  <span className="w-12 text-right tabular-nums text-foreground">{m.short(m.value(r))}</span>
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length === 0 && <p className="mt-4 text-xs text-muted-foreground">Aucune attraction avec au moins {MIN_SAMPLE} visites pour ces filtres.</p>}
    </Panel>
  );
}

function Insights({ report, m }: { report: Report; m: Measure }) {
  const items = insights(report, m);
  return (
    <Panel title="Points clés" subtitle="calculés sur les filtres actifs" right={<Lightbulb className="size-4 text-[#c79a1e]" />}>
      <ul className="mt-4 space-y-3">
        {items.map((it) => (
          <li key={it.title} className="border-l-2 pl-3" style={{ borderColor: ACCENT }}>
            <p className="text-[11px] font-medium text-foreground">{it.title}</p>
            <p className="text-[11px] leading-relaxed text-muted-foreground">{it.text}</p>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

// ---- Header with filters --------------------------------------------------------------------

function FilterBar({ report, actions }: { report: Report; actions: ReportActions }) {
  const { filters, options } = report;
  const select = "h-8 rounded-sm border-0 bg-surface px-2 text-[11px] text-foreground";
  const active = filterKeys.filter((k) => filters[k] !== undefined);
  const menus: { key: FilterKey; label: string; values: (string | number)[] }[] = [
    { key: "year", label: "Année", values: options.years },
    { key: "mode", label: "Mode", values: report.byMode.map((r) => r.key) },
    { key: "country", label: "Pays", values: options.countries },
    { key: "type", label: "Type", values: options.types },
  ];
  return (
    <div className="flex flex-wrap items-center gap-2">
      {menus.map(({ key, label, values }) => (
        <select
          key={key}
          aria-label={label}
          value={filters[key] ?? ""}
          onChange={(e) => (e.target.value ? actions.toggle(key, key === "year" ? Number(e.target.value) : e.target.value) : actions.clear(key))}
          className={cn(select, filters[key] !== undefined && "bg-[#2f3340] text-white")}
        >
          <option value="">{label} : tous</option>
          {values.map((v) => (
            <option key={v} value={v}>
              {filterLabel(key, v)}
            </option>
          ))}
        </select>
      ))}
      {active.length > 0 && (
        <button type="button" onClick={() => actions.clear()} className="flex h-8 items-center gap-1 rounded-sm px-2 text-[11px] text-muted-foreground hover:bg-accent">
          <X className="size-3" /> Réinitialiser
        </button>
      )}
    </div>
  );
}

// ---- Page -----------------------------------------------------------------------------------

export function ReportPage({ report, m, actions, pending }: { report: Report; m: Measure; actions: ReportActions; pending: boolean }) {
  const { filters } = report;
  return (
    <div className="grid gap-5">
      <header className="-mx-4 -mt-4 flex flex-wrap items-center justify-between gap-4 border-b bg-card px-6 py-4">
        <div>
          <h1 className="text-2xl font-medium text-foreground">Rapport des visites</h1>
          <p className="text-[10px] uppercase tracking-[0.25em] text-muted-foreground">
            {report.totals.visits.toLocaleString("fr-FR")} visites analysées · tourism_analytics
          </p>
        </div>
        <FilterBar report={report} actions={actions} />
      </header>

      <div className={cn("grid gap-5 transition-opacity", pending && "pointer-events-none opacity-60")} aria-busy={pending}>
        <KpiCards report={report} m={m} setMeasure={actions.setMeasure} />
        {report.totals.visits === 0 ? (
          <p className="rounded-md bg-card p-8 text-center text-sm text-muted-foreground shadow-card">Aucune visite ne correspond à ces filtres.</p>
        ) : (
          <div className="grid gap-5 xl:grid-cols-3">
            <ModePanel report={report} m={m} actions={actions} />
            <Panel title={m.label} subtitle="par pays d'origine · top 8">
              <Bars rows={report.byCountry} m={m} selected={filters.country} onPick={(k) => actions.toggle("country", k)} />
            </Panel>
            <Panel title={m.label} subtitle="par type d'attraction · top 8">
              <Bars rows={report.byType} m={m} selected={filters.type} onPick={(k) => actions.toggle("type", k)} />
            </Panel>
            <div className="xl:col-span-2">
              <Timeline report={report} m={m} actions={actions} />
            </div>
            <Insights report={report} m={m} />
            <div className="xl:col-span-3">
              <TopAttractions report={report} m={m} />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
