
import { createFileRoute } from "@tanstack/react-router";
import { SidebarContent } from "@/components/dashboard/sidebar";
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
    <div className="flex min-h-screen bg-[#eef1f5]">

      <aside className="sticky top-0 hidden h-screen w-56 shrink-0 overflow-y-auto border-r bg-card lg:block">
        <SidebarContent />
      </aside>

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

    </div>
  );
}
