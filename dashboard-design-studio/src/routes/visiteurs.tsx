
import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/dashboard/app-shell";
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
    <AppShell className="bg-[#eef1f5]">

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
    </AppShell>
  );
}
