import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { NOT_SPECIFIED, TRAVEL_STYLES, planRanking, type PlannerModel } from "./planner-model";

const inputSchema = z.object({
  style: z.enum(TRAVEL_STYLES).optional(),
  month: z.number().int().min(1).max(12).optional(),
  origin: z.string().optional(),
  seen: z.array(z.number().int()).max(60).optional(),
  city: z.string().optional(),
  type: z.string().optional(),
});

export type PlannerSearch = z.infer<typeof inputSchema>;

export const DEFAULT_MONTH = 7;

// Le JSON (≈ 450 Ko) est chargé côté serveur uniquement : il ne part jamais dans le bundle navigateur.
// Les données viennent de `scripts/export_planner_model.py`, pas de MongoDB.
async function loadModel(): Promise<PlannerModel> {
  return (await import("../data/planner-model.json")).default as unknown as PlannerModel;
}

export const planTrip = createServerFn({ method: "GET" })
  .inputValidator((input: unknown) => inputSchema.parse(input ?? {}))
  .handler(async ({ data }) => {
    const model = await loadModel();
    const origin =
      data.origin && model.countries.includes(data.origin) ? data.origin : NOT_SPECIFIED;
    const month = data.month ?? DEFAULT_MONTH;
    const style = data.style ?? null;

    const results = planRanking(model, {
      seenIds: data.seen ?? [],
      month,
      style,
      country: origin,
      city: data.city,
      type: data.type,
      n: 10,
    });

    return {
      results,
      applied: { style, month, origin, seen: data.seen ?? [], city: data.city, type: data.type },
      options: {
        countries: model.countries.filter((c) => c !== NOT_SPECIFIED),
        attractions: model.attractions
          .map(({ id, name, city, type }) => ({ id, name, city, type }))
          .sort((a, b) => a.name.localeCompare(b.name)),
        cities: [...new Set(model.attractions.map((a) => a.city))].sort(),
        types: [...new Set(model.attractions.map((a) => a.type))].sort(),
      },
      model: {
        weights: model.meta.weights,
        rocAuc: model.meta.riskModel.roc_auc,
        topRiskRate: model.meta.riskModel.disappointment_rate_in_top20pct_risk,
        year: model.meta.year,
        dataSpan: model.meta.dataSpan,
      },
    };
  });
