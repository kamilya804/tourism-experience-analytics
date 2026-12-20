
import { createFileRoute } from "@tanstack/react-router";
import { SidebarContent } from "@/components/dashboard/sidebar";
import {
  VisitorsPage,
  type VisitorFilters,
} from "@/components/dashboard/visiteurs";
import { getVisitors } from "@/lib/visiteurs.functions";

export const Route = createFileRoute("/visiteurs")({
  head: () => ({
    meta: [
      { title: "Analyse des visiteurs — TourEx" },
      {
        name: "description",
        content: "Analyse des profils et comportements des visiteurs.",
      },
    ],
  }),

  validateSearch: (search: Record<string, unknown>): VisitorFilters => ({
    year: search.year && Number.isInteger(Number(search.year))
      ? Number(search.year)
      : undefined,
    continent: typeof search.continent === "string"
      ? search.continent
      : undefined,
    country: typeof search.country === "string"
      ? search.country
      : undefined,
    mode: typeof search.mode === "string"
      ? search.mode
      : undefined,
  }),

  loaderDeps: ({ search }) => search,

  loader: ({ deps }) => getVisitors({ data: deps }),

  component: Visiteurs,
});

function Visiteurs() {
  const data = Route.useLoaderData();
  const filters = Route.useSearch();
  const navigate = Route.useNavigate();

  return (
    <div className="flex min-h-screen bg-[#eef1f5]">
      <aside className="sticky top-0 hidden h-screen w-56 shrink-0 overflow-y-auto border-r bg-card lg:block">
        <SidebarContent />
      </aside>

      <main className="min-w-0 flex-1 p-4">
        <VisitorsPage
          data={data}
          filters={filters}
          onFilter={(newFilters) =>
            void navigate({
              search: newFilters,
              resetScroll: false,
            })
          }
        />
      </main>
    </div>
  );
}
