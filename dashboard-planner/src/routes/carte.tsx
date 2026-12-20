import { createFileRoute } from "@tanstack/react-router";
import { CountryMap, type MapActions } from "@/components/dashboard/country-map";
import { SidebarContent } from "@/components/dashboard/sidebar";
import { getMapData } from "@/lib/map.functions";
import type { Scale } from "@/lib/map-model";

type Search = { year?: number; mode?: string; scale?: Scale };

// Untrusted search params: anything malformed is dropped.
function parseSearch(raw: Record<string, unknown>): Search {
  const out: Search = {};
  const year = Number(raw["year"]);
  if (Number.isInteger(year) && year > 1990 && year < 2100) out.year = year;
  if (typeof raw["mode"] === "string" && /^[A-Za-z]{2,20}$/.test(raw["mode"])) out.mode = raw["mode"];
  if (raw["scale"] === "absolute") out.scale = "absolute";
  return out;
}

const without = (s: Search, patch: Partial<Record<keyof Search, unknown>>): Search => {
  const next: Record<string, unknown> = { ...s, ...patch };
  for (const k of Object.keys(next)) if (next[k] === undefined) delete next[k];
  return next as Search;
};

export const Route = createFileRoute("/carte")({
  head: () => ({
    meta: [
      { title: "Carte des pays — TourEx" },
      { name: "description", content: "Carte OpenStreetMap des pays d'origine des visiteurs, colorés selon leur note moyenne (MongoDB Atlas)." },
    ],
  }),
  validateSearch: parseSearch,
  loaderDeps: ({ search }) => ({ year: search.year, mode: search.mode }),
  loader: ({ deps }) =>
    getMapData({ data: { ...(deps.year !== undefined ? { year: deps.year } : {}), ...(deps.mode ? { mode: deps.mode } : {}) } }),
  component: Carte,
});

function Carte() {
  const data = Route.useLoaderData();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const go = (patch: Partial<Record<keyof Search, unknown>>) => void navigate({ search: (s) => without(s, patch), resetScroll: false });
  const actions: MapActions = {
    setScale: (scale) => go({ scale: scale === "absolute" ? scale : undefined }),
    setYear: (year) => go({ year }),
    setMode: (mode) => go({ mode }),
  };
  return (
    <div className="flex min-h-screen bg-background">
      <aside className="sticky top-0 hidden h-screen w-56 shrink-0 overflow-y-auto border-r bg-card 2xl:block">
        <SidebarContent />
      </aside>
      <CountryMap data={data} scale={search.scale ?? "relative"} actions={actions} />
    </div>
  );
}
