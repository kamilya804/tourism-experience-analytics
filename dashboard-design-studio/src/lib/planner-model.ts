// Classement « Planifier un voyage » : port TypeScript de `app/traveler_ds.py`.
//
// Trois signaux, chacun normalisé entre 0 et 1 sur les candidats :
//   1. visiteurs similaires (co-visites)  -> « ceux qui ont visité X ont aussi visité Y »
//   2. adéquation au style de voyage      -> lift P(style | attraction), lissé
//   3. sécurité                           -> 1 - risque de déception à la date et pour l'origine donnée
// Score final = 0,5 · co-visites + 0,3 · style + 0,2 · sécurité (poids de départ, voir traveler_ds.py).
//
// Le modèle de risque (scikit-learn) ne tourne pas dans Node : `scripts/export_planner_model.py`
// pré-calcule sa sortie par (pays, mois, attraction) dans `src/data/planner-model.json`.
// Ce fichier reste sans code serveur pour pouvoir être testé et importé partout.

export const TRAVEL_STYLES = ["Family", "Couples", "Friends", "Solo", "Business"] as const;
export type TravelStyle = (typeof TRAVEL_STYLES)[number];

export const NOT_SPECIFIED = "Not specified";

export type RiskLevel = "low" | "medium" | "high";

export type PlannerModel = {
  meta: {
    year: number;
    weights: { covisit: number; style: number; safety: number };
    k: number;
    riskBins: [number, number];
    riskModel: {
      roc_auc: number;
      average_precision: number;
      disappointment_rate_in_top20pct_risk: number;
    };
    styles: string[];
    dataSpan: string;
  };
  attractions: {
    id: number;
    name: string;
    type: string;
    city: string;
    interactions: number;
    meanRating: number;
  }[];
  covisit: { items: number[]; co: number[][]; n: number[]; popularity: number[] };
  styleFit: Record<string, Partial<Record<TravelStyle, number>>>;
  countries: string[];
  /** risk[pays][mois - 1][index de l'attraction dans `attractions`] */
  risk: Record<string, number[][]>;
};

export type PlanInput = {
  seenIds: number[];
  month: number;
  style: TravelStyle | null;
  country: string;
  city?: string | null | undefined;
  type?: string | null | undefined;
  n?: number | undefined;
};

export type PlanRow = {
  id: number;
  name: string;
  type: string;
  city: string;
  /** Score final, de 0 à 1. */
  finalScore: number;
  /** Part estimée de visiteurs similaires qui y sont aussi allés (valeur brute). */
  covisit: number;
  /** Lift du style de voyage (> 1 : sur-représenté parmi les visiteurs passés). */
  styleFit: number;
  /** Probabilité de note <= 3. */
  risk: number;
  riskLevel: RiskLevel;
  /** Contributions pondérées au score final (leur somme vaut `finalScore`). */
  parts: { covisit: number; style: number; safety: number };
  /** Lieu déjà visité qui explique le mieux cette recommandation. */
  because: string | null;
};

// `noUncheckedIndexedAccess` : une cellule hors matrice vaut 0 plutôt que `undefined`.
const cell = (m: number[][], i: number, j: number) => m[i]?.[j] ?? 0;
const at = (v: number[], i: number) => v[i] ?? 0;

function minmax(values: number[]): number[] {
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const range = hi - lo;
  return values.map((v) => (range > 0 ? (v - lo) / range : 0.5));
}

export function riskLevel(risk: number, bins: [number, number]): RiskLevel {
  return risk <= bins[0] ? "low" : risk <= bins[1] ? "medium" : "high";
}

export function planRanking(model: PlannerModel, input: PlanInput): PlanRow[] {
  const { covisit, attractions, meta } = model;
  const month = Math.min(12, Math.max(1, Math.round(input.month)));
  const slot = new Map(covisit.items.map((id, i) => [id, i]));

  // Indices (dans la matrice de co-visites) des lieux déjà visités, sans doublon.
  const seen = [...new Set(input.seenIds)].filter((id) => slot.has(id));
  const seenIdx = seen.map((id) => slot.get(id)!);
  const seenSet = new Set(seen);

  // 1. Score de co-visites : moyenne sur les lieux vus de (C[i,j] + k·p[j]) / (n[i] + k).
  const covisitScore = covisit.items.map((_, j) =>
    seenIdx.length
      ? seenIdx.reduce(
          (sum, i) =>
            sum +
            (cell(covisit.co, i, j) + meta.k * at(covisit.popularity, j)) /
              (at(covisit.n, i) + meta.k),
          0,
        ) / seenIdx.length
      : at(covisit.popularity, j),
  );

  // Candidats : attractions non vues, filtrées par ville / type.
  const rows = attractions
    .map((a, index) => ({ a, index }))
    .filter(({ a }) => !seenSet.has(a.id))
    .filter(({ a }) => !input.type || a.type === input.type)
    .filter(({ a }) => !input.city || a.city === input.city);
  if (!rows.length) return [];

  const riskTable = model.risk[input.country] ?? model.risk[NOT_SPECIFIED] ?? [];
  const score = rows.map(({ a }) => at(covisitScore, slot.get(a.id)!));
  const style = rows.map(({ a }) =>
    input.style ? (model.styleFit[a.name]?.[input.style] ?? 1) : 1,
  );
  const risk = rows.map(({ index }) => riskTable[month - 1]?.[index] ?? 0);

  const nScore = minmax(score);
  const nStyle = minmax(style);
  const nRisk = minmax(risk);

  const out = rows.map(({ a }, k): PlanRow => {
    const parts = {
      covisit: meta.weights.covisit * at(nScore, k),
      style: meta.weights.style * at(nStyle, k),
      safety: meta.weights.safety * (1 - at(nRisk, k)),
    };
    // Lieu déjà visité qui « explique » la recommandation : meilleur C[i,j] / n[i] (le premier en cas d'égalité).
    let because: string | null = null;
    if (seenIdx.length) {
      const j = slot.get(a.id)!;
      const share = (i: number) => cell(covisit.co, i, j) / Math.max(at(covisit.n, i), 1);
      let best = seenIdx[0] ?? 0;
      for (const i of seenIdx) if (share(i) > share(best)) best = i;
      because = attractions.find((x) => x.id === covisit.items[best])?.name ?? null;
    }
    return {
      id: a.id,
      name: a.name,
      type: a.type,
      city: a.city,
      finalScore: parts.covisit + parts.style + parts.safety,
      covisit: at(score, k),
      styleFit: at(style, k),
      risk: at(risk, k),
      riskLevel: riskLevel(at(risk, k), meta.riskBins),
      parts,
      because,
    };
  });

  return out.sort((x, y) => y.finalScore - x.finalScore).slice(0, input.n ?? 10);
}
