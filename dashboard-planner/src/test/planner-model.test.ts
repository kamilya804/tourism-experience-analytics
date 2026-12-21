import { describe, expect, it } from "vitest";

import fixtures from "@/data/planner-fixtures.json";
import model from "@/data/planner-model.json";
import {
  NOT_SPECIFIED,
  planRanking,
  type PlannerModel,
  type TravelStyle,
} from "@/lib/planner-model";

const m = model as unknown as PlannerModel;
const LEVEL = { Faible: "low", Moyen: "medium", Eleve: "high" } as const;

type Fixture = {
  input: {
    seen: number[];
    month: number;
    style: TravelStyle | null;
    country: string;
    city: string | null;
    type: string | null;
  };
  expected: {
    name: string;
    finalScore: number;
    covisit: number;
    styleFit: number;
    risk: number;
    riskLabel: keyof typeof LEVEL;
  }[];
};

// Les cas de référence viennent de app/traveler_ds.py (scripts/export_planner_model.py) : le classement
// TypeScript doit donner les mêmes lieux, dans le même ordre, avec les mêmes scores.
describe("planRanking : parité avec Python", () => {
  (fixtures as unknown as Fixture[]).forEach(({ input, expected }, index) => {
    it(`cas ${index + 1} : ${input.style ?? "style indifférent"}, mois ${input.month}, ${input.country}`, () => {
      const rows = planRanking(m, {
        seenIds: input.seen,
        month: input.month,
        style: input.style,
        country: input.country,
        city: input.city,
        type: input.type,
        n: 10,
      });

      // Mêmes lieux, et scores dans le même ordre. Deux lieux à égalité exacte (cas 7) peuvent changer de
      // place : pandas ne garantit pas l'ordre des ex æquo, donc les métriques se comparent par nom.
      expect(rows.map((r) => r.name).sort()).toEqual(expected.map((e) => e.name).sort());
      rows.forEach((row, i) => {
        expect(row.finalScore).toBeCloseTo(expected[i]!.finalScore, 3);
        const want = expected.find((e) => e.name === row.name)!;
        expect(row.covisit).toBeCloseTo(want.covisit, 4);
        expect(row.styleFit).toBeCloseTo(want.styleFit, 3);
        expect(row.risk).toBeCloseTo(want.risk, 3);
        expect(row.riskLevel).toBe(LEVEL[want.riskLabel]);
      });
    });
  });
});

describe("planRanking : comportement", () => {
  const base = { seenIds: [], month: 7, style: "Family" as const, country: NOT_SPECIFIED };

  it("ne propose jamais un lieu déjà visité", () => {
    const first = planRanking(m, base)[0]!;
    const rows = planRanking(m, { ...base, seenIds: [first.id] });
    expect(rows.some((r) => r.id === first.id)).toBe(false);
    expect(rows.every((r) => r.because === first.name)).toBe(true);
  });

  it("le score final est la somme de ses trois contributions, entre 0 et 1", () => {
    for (const r of planRanking(m, base)) {
      expect(r.finalScore).toBeCloseTo(r.parts.covisit + r.parts.style + r.parts.safety, 10);
      expect(r.finalScore).toBeGreaterThanOrEqual(0);
      expect(r.finalScore).toBeLessThanOrEqual(1);
    }
  });

  it("respecte les filtres ville et catégorie, et renvoie une liste vide sans candidat", () => {
    expect(planRanking(m, { ...base, city: "Malang" }).every((r) => r.city === "Malang")).toBe(
      true,
    );
    expect(planRanking(m, { ...base, city: "Malang", type: "Ballets" })).toEqual([]);
  });

  it("le style change le classement", () => {
    const a = planRanking(m, { ...base, style: "Family" }).map((r) => r.name);
    const b = planRanking(m, { ...base, style: "Couples" }).map((r) => r.name);
    expect(a).not.toEqual(b);
  });

  it("retombe sur « origine non précisée » pour un pays inconnu", () => {
    expect(planRanking(m, { ...base, country: "Atlantis" })).toEqual(planRanking(m, base));
  });
});
