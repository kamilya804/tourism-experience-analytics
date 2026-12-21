
import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/dashboard/app-shell";
import {
  AttractionsPage,
  type AttractionFilters,
} from "@/components/dashboard/attractions";
import { getAttractions } from "@/lib/attractions.functions";

export const Route = createFileRoute("/attractions")({
  head: () => ({
    meta: [
      { title: "Analyse des attractions — TourEx" },
      {
        name: "description",
        content:
          "Analyse de la fréquentation, de la satisfaction et des performances des attractions touristiques.",
      },
    ],
  }),

  validateSearch: (
    search: Record<string, unknown>
  ): AttractionFilters => ({
    year:
      search.year && Number.isInteger(Number(search.year))
        ? Number(search.year)
        : undefined,

    type:
      typeof search.type === "string"
        ? search.type
        : undefined,

    city:
      typeof search.city === "string"
        ? search.city
        : undefined,

    mode:
      typeof search.mode === "string"
        ? search.mode
        : undefined,
  }),

  loaderDeps: ({ search }) => search,

  loader: ({ deps }) =>
    getAttractions({ data: deps }),

  component: Attractions,
});

function Attractions() {
  const data = Route.useLoaderData();
  const filters = Route.useSearch();
  const navigate = Route.useNavigate();

  return (
    <AppShell className="bg-[#eef1f5]">

      <main className="min-w-0 flex-1 p-4">
        <AttractionsPage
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
