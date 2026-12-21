import { createFileRoute } from "@tanstack/react-router";
import { SidebarContent } from "@/components/dashboard/sidebar";
import { TripPlanPage } from "@/components/dashboard/trip-plan";
import { planTrip, type PlannerSearch } from "@/lib/planner.functions";
import { TRAVEL_STYLES } from "@/lib/planner-model";

const text = (value: unknown) => (typeof value === "string" && value ? value : undefined);

export const Route = createFileRoute("/planifier")({
  head: () => ({
    meta: [
      { title: "Planifier un voyage — TourEx" },
      {
        name: "description",
        content:
          "Classement personnalisé des attractions : visiteurs similaires, style de voyage et risque de déception au mois choisi.",
      },
    ],
  }),

  validateSearch: (search: Record<string, unknown>): PlannerSearch => {
    const month = Number(search["month"]);
    const seen = (Array.isArray(search["seen"]) ? (search["seen"] as unknown[]) : [])
      .map(Number)
      .filter((id) => Number.isInteger(id));
    return {
      style: TRAVEL_STYLES.find((s) => s === search["style"]),
      month: Number.isInteger(month) && month >= 1 && month <= 12 ? month : undefined,
      origin: text(search["origin"]),
      seen: seen.length ? seen : undefined,
      city: text(search["city"]),
      type: text(search["type"]),
    };
  },

  loaderDeps: ({ search }) => search,
  loader: ({ deps }) => planTrip({ data: deps }),

  component: Planifier,
});

function Planifier() {
  const data = Route.useLoaderData();
  const navigate = Route.useNavigate();

  return (
    <div className="flex min-h-screen bg-[#eef1f5]">
      <aside className="sticky top-0 hidden h-screen w-56 shrink-0 overflow-y-auto border-r bg-card lg:block">
        <SidebarContent />
      </aside>

      <main className="min-w-0 flex-1 p-4">
        <TripPlanPage
          data={data}
          onChange={(search) => void navigate({ search, resetScroll: false })}
        />
      </main>
    </div>
  );
}
