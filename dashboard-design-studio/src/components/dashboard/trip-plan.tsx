import { useEffect, useMemo, useState } from "react";
import { ArrowRight, Check, Compass, Map as MapIcon, RotateCcw, ShieldCheck, Sparkles, Target, Trophy, X } from "lucide-react";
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
  low: { label: "Faible", color: "#2e9e5b" },
  medium: { label: "Moyen", color: "#c98a1a" },
  high: { label: "Élevé", color: "#c2562e" },
};

// Palette du Guide : terracotta, lagon, safran.
const PART_COLORS = { covisit: "#c2562e", style: "#00897b", safety: "#e0a63a" } as const;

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

/** Ce que la recommandation ML transmet au planificateur IA (onglet « Planifier avec l'IA »). */
export type PlanHandoff = { dest: string; days: number; style?: string | undefined; prefs: string };

export function TripPlanPage({
  data,
  onChange,
  onPlan,
}: {
  data: PlanData;
  onChange: (search: PlannerSearch) => void;
  onPlan: (handoff: PlanHandoff) => void;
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
    { label: "Meilleur choix", value: best?.name ?? "—", icon: Trophy, color: "#e0a63a" },
    {
      label: "Score du meilleur choix",
      value: best ? `${Math.round(best.finalScore * 100)}/100` : "—",
      icon: Target,
      color: "#c2562e",
    },
    {
      label: "Risque de déception",
      value: best ? percent.format(best.risk) : "—",
      icon: ShieldCheck,
      color: best ? RISK[best.riskLevel].color : "#2e9e5b",
    },
    {
      label: "Fiabilité du modèle (AUC)",
      value: ratio.format(model.rocAuc),
      icon: Sparkles,
      color: "#00897b",
    },
  ];

  const selectClass = "w-full rounded-md border bg-card p-2 text-sm";

  return (
    <div className="space-y-4">
      {/* En-tête */}
      <section className="px-1 pt-2 text-center">
        <p className="guide-eyebrow">Recommandation · modèle TourEx</p>
        <h2 className="guide-serif mt-1 text-[34px] font-bold leading-tight">
          Les lieux faits <em className="font-semibold text-primary">pour vous</em>
        </h2>
        <p className="mx-auto mt-1 max-w-2xl text-sm text-muted-foreground">
          Notre modèle classe les 30 attractions selon les visiteurs qui vous ressemblent, votre
          style de voyage et le risque de déception au mois choisi. Gardez ensuite les meilleurs
          lieux et confiez-les à l'IA pour un itinéraire jour par jour.
        </p>
      </section>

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
                <p className="guide-serif mt-1 truncate text-2xl font-bold" title={value}>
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

      {/* Étape 2 : itinéraire jour par jour construit à partir du classement */}
      <ItineraryStep
        results={results}
        style={style}
        month={applied.month}
        city={applied.city}
        onPlan={onPlan}
      />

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

// Style du classement ML -> style proposé par le planificateur IA (boutons de index.html).
const TRAVEL_TYPE: Record<TravelStyle, string> = {
  Family: "Famille",
  Couples: "Romantique",
  Friends: "Aventure",
  Solo: "Découverte",
  Business: "Culture",
};

function ItineraryStep({
  results,
  style,
  month,
  city,
  onPlan,
}: {
  results: PlanData["results"];
  style: TravelStyle | undefined;
  month: number;
  city: string | undefined;
  onPlan: (handoff: PlanHandoff) => void;
}) {
  const candidates = results.slice(0, 10);
  const idsKey = candidates.map((r) => r.id).join(",");
  const defaultPick = () =>
    new Set(candidates.filter((r) => r.riskLevel !== "high").slice(0, 5).map((r) => r.id));
  const [picked, setPicked] = useState<Set<number>>(defaultPick);
  // Nouveau classement (filtres changés) : on repart des 5 meilleurs lieux sans risque élevé.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => setPicked(defaultPick()), [idsKey]);

  const chosen = candidates.filter((r) => picked.has(r.id));
  const avoided = candidates.filter((r) => r.riskLevel === "high" && !picked.has(r.id));

  // Destination : la ville filtrée, sinon la ville la plus représentée parmi les lieux retenus.
  const destination = useMemo(() => {
    if (city) return city;
    const counts = new Map<string, number>();
    for (const r of chosen) counts.set(r.city, (counts.get(r.city) ?? 0) + 1);
    return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "Bali";
  }, [city, chosen]);

  const days = Math.min(7, Math.max(2, Math.ceil(chosen.length / 2) + 1));
  const prefs = [
    chosen.length ? `À inclure en priorité (classement TourEx) : ${chosen.map((r) => r.name).join(", ")}.` : "",
    avoided.length ? `Éviter si possible (risque de déception élevé) : ${avoided.map((r) => r.name).join(", ")}.` : "",
    `Voyage en ${MONTHS[month - 1]?.toLowerCase()}.`,
  ]
    .filter(Boolean)
    .join(" ");

  const toggle = (id: number) =>
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <Panel>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <PanelTitle>
          <span className="inline-flex items-center gap-2">
            <MapIcon className="size-4 text-primary" aria-hidden /> Garder mes lieux pour l'itinéraire
          </span>
        </PanelTitle>
        <span className="text-xs text-muted-foreground">
          {chosen.length} lieu{chosen.length > 1 ? "x" : ""} retenu{chosen.length > 1 ? "s" : ""} · {destination} · {days} jours
        </span>
      </div>

      <p className="mb-3 text-xs text-muted-foreground">
        Les 5 meilleurs lieux sans risque élevé sont présélectionnés. Cliquez pour en ajouter ou en
        retirer.
      </p>
      <ul className="mb-4 flex flex-wrap gap-2" aria-label="Lieux à inclure dans l'itinéraire">
        {candidates.map((r) => {
          const on = picked.has(r.id);
          return (
            <li key={r.id}>
              <button
                type="button"
                aria-pressed={on}
                onClick={() => toggle(r.id)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs transition-colors",
                  on
                    ? "border-primary bg-primary text-primary-foreground"
                    : "bg-card text-muted-foreground hover:border-primary/50 hover:text-foreground",
                )}
              >
                {on && <Check className="size-3" aria-hidden />}
                {r.name}
                <span
                  className="size-2 rounded-full"
                  style={{ backgroundColor: RISK[r.riskLevel].color }}
                  title={`Risque ${RISK[r.riskLevel].label.toLowerCase()}`}
                />
              </button>
            </li>
          );
        })}
      </ul>

      <div className="flex flex-wrap items-end justify-between gap-3 rounded-xl border border-dashed bg-accent/60 p-3">
        <div className="min-w-0 flex-1 text-[11px] leading-relaxed text-muted-foreground">
          <p className="mb-1 font-medium text-foreground">Ce qui sera envoyé au planificateur IA</p>
          {prefs}
        </div>
        <button
          type="button"
          disabled={!chosen.length}
          onClick={() =>
            onPlan({ dest: destination, days, style: style ? TRAVEL_TYPE[style] : undefined, prefs })
          }
          className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground shadow-sm transition-opacity hover:opacity-90 disabled:opacity-50"
        >
          <Sparkles className="size-4" aria-hidden />
          Planifier ces lieux avec l'IA
          <ArrowRight className="size-4" aria-hidden />
        </button>
      </div>
    </Panel>
  );
}
