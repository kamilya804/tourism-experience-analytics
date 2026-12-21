import { Compass, RotateCcw, ShieldCheck, Sparkles, Target, Trophy, X } from "lucide-react";
import { Panel, PanelTitle } from "./card";
import { tr } from "./attractions";
import { modeLabels } from "@/lib/dashboard-data";
import { TRAVEL_STYLES, type RiskLevel, type TravelStyle } from "@/lib/planner-model";
import type { PlannerSearch, planTrip } from "@/lib/planner.functions";
import { cn } from "@/lib/utils";

type PlanData = Awaited<ReturnType<typeof planTrip>>;

const MONTHS = [
  "Janvier",
  "Février",
  "Mars",
  "Avril",
  "Mai",
  "Juin",
  "Juillet",
  "Août",
  "Septembre",
  "Octobre",
  "Novembre",
  "Décembre",
];

const RISK: Record<RiskLevel, { label: string; color: string }> = {
  low: { label: "Faible", color: "#16a34a" },
  medium: { label: "Moyen", color: "#f59e0b" },
  high: { label: "Élevé", color: "#ef4444" },
};

const PART_COLORS = { covisit: "#6366f1", style: "#14b8a6", safety: "#3b82f6" } as const;

const percent = new Intl.NumberFormat("fr-FR", { style: "percent", maximumFractionDigits: 0 });
const ratio = new Intl.NumberFormat("fr-FR", {
  maximumFractionDigits: 2,
  minimumFractionDigits: 2,
});

function styleNote(lift: number, style: TravelStyle | undefined) {
  if (!style) return "Style non précisé";
  if (lift >= 1.15) return "Plébiscité par ce profil";
  if (lift <= 0.85) return "Peu choisi par ce profil";
  return "Dans la moyenne";
}

export function TripPlanPage({
  data,
  onChange,
}: {
  data: PlanData;
  onChange: (search: PlannerSearch) => void;
}) {
  const { applied, options, results, model } = data;
  const style = applied.style ?? undefined;

  const current = (): PlannerSearch => ({
    style,
    month: applied.month,
    origin: applied.origin === "Not specified" ? undefined : applied.origin,
    seen: applied.seen.length ? applied.seen : undefined,
    city: applied.city,
    type: applied.type,
  });
  const update = (patch: PlannerSearch) => onChange({ ...current(), ...patch });

  const toggleSeen = (id: number) =>
    update({
      seen: applied.seen.includes(id)
        ? applied.seen.filter((x) => x !== id)
        : [...applied.seen, id],
    });

  const best = results[0];
  const originLabel = applied.origin === "Not specified" ? "origine non précisée" : applied.origin;
  const cities = options.cities;

  const kpis = [
    { label: "Meilleur choix", value: best?.name ?? "—", icon: Trophy, color: "#f59e0b" },
    {
      label: "Score du meilleur choix",
      value: best ? `${Math.round(best.finalScore * 100)}/100` : "—",
      icon: Target,
      color: "#6366f1",
    },
    {
      label: "Risque de déception",
      value: best ? percent.format(best.risk) : "—",
      icon: ShieldCheck,
      color: best ? RISK[best.riskLevel].color : "#16a34a",
    },
    {
      label: "Fiabilité du modèle (AUC)",
      value: ratio.format(model.rocAuc),
      icon: Sparkles,
      color: "#14b8a6",
    },
  ];

  const selectClass = "w-full rounded-md border bg-card p-2 text-sm";

  return (
    <div className="space-y-4">
      {/* En-tête */}
      <div>
        <h1 className="text-2xl font-semibold">Planifier un voyage</h1>
        <p className="text-sm text-muted-foreground">
          Classement des attractions selon les visiteurs similaires, le style de voyage et le risque
          de déception
        </p>
      </div>

      {/* Profil du voyageur */}
      <Panel>
        <div className="space-y-4">
          <div>
            <span id="style-label" className="mb-1 block text-xs font-medium">
              Style de voyage
            </span>
            <div role="radiogroup" aria-labelledby="style-label" className="flex flex-wrap gap-2">
              {[undefined, ...TRAVEL_STYLES].map((s) => {
                const active = s === style;
                return (
                  <button
                    key={s ?? "none"}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => update({ style: s })}
                    className={cn(
                      "rounded-full border px-3 py-1.5 text-sm transition-colors",
                      active
                        ? "border-primary bg-primary text-primary-foreground"
                        : "bg-card text-muted-foreground hover:bg-accent hover:text-foreground",
                    )}
                  >
                    {s ? modeLabels[s] : "Indifférent"}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-end gap-3">
            <div className="min-w-[140px] flex-1">
              <label htmlFor="plan-month" className="mb-1 block text-xs font-medium">
                Mois du voyage
              </label>
              <select
                id="plan-month"
                className={selectClass}
                value={applied.month}
                onChange={(e) => update({ month: Number(e.target.value) })}
              >
                {MONTHS.map((name, i) => (
                  <option key={name} value={i + 1}>
                    {name}
                  </option>
                ))}
              </select>
            </div>

            <div className="min-w-[160px] flex-1">
              <label htmlFor="plan-origin" className="mb-1 block text-xs font-medium">
                Pays d'origine
              </label>
              <select
                id="plan-origin"
                className={selectClass}
                value={applied.origin === "Not specified" ? "" : applied.origin}
                onChange={(e) => update({ origin: e.target.value || undefined })}
              >
                <option value="">Non précisé</option>
                {options.countries.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div className="min-w-[140px] flex-1">
              <label htmlFor="plan-city" className="mb-1 block text-xs font-medium">
                Destination
              </label>
              <select
                id="plan-city"
                className={selectClass}
                value={applied.city ?? ""}
                onChange={(e) => update({ city: e.target.value || undefined })}
              >
                <option value="">Toutes</option>
                {cities.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div className="min-w-[160px] flex-1">
              <label htmlFor="plan-type" className="mb-1 block text-xs font-medium">
                Catégorie
              </label>
              <select
                id="plan-type"
                className={selectClass}
                value={applied.type ?? ""}
                onChange={(e) => update({ type: e.target.value || undefined })}
              >
                <option value="">Toutes</option>
                {options.types.map((t) => (
                  <option key={t} value={t}>
                    {tr(t)}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={() => onChange({})}
              className="flex items-center gap-2 rounded-md border px-3 py-2 text-sm hover:bg-accent"
            >
              <RotateCcw size={15} />
              Réinitialiser
            </button>
          </div>
        </div>
      </Panel>

      {/* Lieux déjà visités */}
      <Panel>
        <div className="mb-3 flex items-center justify-between gap-3">
          <PanelTitle>Lieux déjà visités</PanelTitle>
          <span className="shrink-0 text-xs text-muted-foreground">
            {applied.seen.length
              ? `${applied.seen.length} sélectionné${applied.seen.length > 1 ? "s" : ""}`
              : "Optionnel : sans historique, le classement suit la popularité"}
          </span>
        </div>
        <div className="max-h-44 space-y-3 overflow-y-auto pr-1">
          {cities.map((city) => (
            <div key={city}>
              <p className="mb-1.5 text-xs font-medium text-muted-foreground">{city}</p>
              <div className="flex flex-wrap gap-1.5">
                {options.attractions
                  .filter((a) => a.city === city)
                  .map((a) => {
                    const on = applied.seen.includes(a.id);
                    return (
                      <button
                        key={a.id}
                        type="button"
                        aria-pressed={on}
                        onClick={() => toggleSeen(a.id)}
                        className={cn(
                          "flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs transition-colors",
                          on
                            ? "border-primary bg-primary/10 font-medium text-primary"
                            : "bg-card text-muted-foreground hover:bg-accent hover:text-foreground",
                        )}
                      >
                        {a.name}
                        {on && <X size={12} aria-hidden />}
                      </button>
                    );
                  })}
              </div>
            </div>
          ))}
        </div>
      </Panel>

      {/* KPI */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map(({ label, value, icon: Icon, color }) => (
          <Panel key={label}>
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs text-muted-foreground">{label}</p>
                <p className="mt-2 truncate text-xl font-bold" title={value}>
                  {value}
                </p>
              </div>
              <div className="shrink-0 rounded-lg p-3" style={{ backgroundColor: `${color}18` }}>
                <Icon size={22} style={{ color }} />
              </div>
            </div>
          </Panel>
        ))}
      </div>

      {/* Classement */}
      <Panel>
        <div className="mb-1 flex items-center justify-between gap-3">
          <PanelTitle>Votre classement</PanelTitle>
          <span className="shrink-0 text-xs text-muted-foreground">
            {MONTHS[applied.month - 1]} · {style ? modeLabels[style] : "style indifférent"} ·{" "}
            {originLabel}
          </span>
        </div>

        <div className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
          {(
            [
              ["covisit", "Visiteurs similaires", model.weights.covisit],
              ["style", "Adéquation au style", model.weights.style],
              ["safety", "Faible risque", model.weights.safety],
            ] as const
          ).map(([key, label, weight]) => (
            <span key={key} className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-sm" style={{ backgroundColor: PART_COLORS[key] }} />
              {label} ({percent.format(weight)})
            </span>
          ))}
        </div>

        {results.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            Aucune attraction ne correspond à ces filtres.
          </p>
        ) : (
          <ol aria-label="Classement des attractions" className="divide-y">
            {results.map((r, i) => {
              const risk = RISK[r.riskLevel];
              return (
                <li
                  key={r.id}
                  className="grid gap-3 py-3 md:grid-cols-[2rem_minmax(0,1.3fr)_minmax(0,1fr)_7rem] md:items-center"
                >
                  <span className="flex size-7 items-center justify-center rounded-full bg-surface text-xs font-semibold">
                    {i + 1}
                  </span>

                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{r.name}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {r.city} · {tr(r.type)}
                    </p>
                    <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                      {r.because
                        ? `Parce que vous avez visité ${r.because}`
                        : "Populaire auprès des visiteurs"}
                    </p>
                  </div>

                  <div className="min-w-0">
                    <div className="flex items-baseline justify-between text-xs">
                      <span className="font-semibold">{Math.round(r.finalScore * 100)}/100</span>
                      <span className="text-muted-foreground">
                        Style ×{ratio.format(r.styleFit)} · {styleNote(r.styleFit, style)}
                      </span>
                    </div>
                    <div
                      role="img"
                      aria-label={`Score ${Math.round(r.finalScore * 100)} sur 100`}
                      className="mt-1.5 flex h-2 overflow-hidden rounded-full bg-surface"
                    >
                      {(["covisit", "style", "safety"] as const).map((key) => (
                        <span
                          key={key}
                          style={{
                            width: `${r.parts[key] * 100}%`,
                            backgroundColor: PART_COLORS[key],
                          }}
                        />
                      ))}
                    </div>
                  </div>

                  <div className="md:text-right">
                    <span
                      className="inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium"
                      style={{ backgroundColor: `${risk.color}18`, color: risk.color }}
                    >
                      Risque {risk.label.toLowerCase()} · {percent.format(r.risk)}
                    </span>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </Panel>

      <p className="flex items-start gap-2 text-xs text-muted-foreground">
        <Compass size={14} className="mt-0.5 shrink-0" aria-hidden />
        <span>
          Le risque de déception (note ≤ 3) est un signal modeste (AUC {ratio.format(model.rocAuc)})
          : un indicateur, pas une garantie. Un « style ×1,00 » signifie un profil dans la moyenne ;
          au-dessus, ce style est sur-représenté parmi les visiteurs passés. Données :{" "}
          {model.dataSpan}, risque calculé pour {model.year}.
        </span>
      </p>
    </div>
  );
}
