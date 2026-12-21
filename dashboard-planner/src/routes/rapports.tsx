import { createFileRoute, useRouterState } from "@tanstack/react-router";
import { ReportPage, type ReportActions } from "@/components/dashboard/report";
import { SidebarContent } from "@/components/dashboard/sidebar";
import { getReport } from "@/lib/report.functions";
import { filterKeys, filtersOf, measureOf, parseSearch, withParam } from "@/lib/report-model";

export const Route = createFileRoute("/rapports")({
  head: () => ({
    meta: [
      { title: "Rapport des visites — TourEx" },
      {
        name: "description",
        content: "Rapport des visites touristiques : visiteurs, visites, note et satisfaction par mode, pays, type d'attraction et période, avec filtres croisés.",
      },
    ],
  }),
  // Filters live in the URL so a filtered report can be bookmarked or shared.
  validateSearch: parseSearch,
  // The measure only changes the display: it does not trigger a new query.
  loaderDeps: ({ search }) => filtersOf(search),
  loader: ({ deps }) => getReport({ data: deps }),
  component: Rapports,
});

function Rapports() {
  const report = Route.useLoaderData();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const pending = useRouterState({ select: (s) => s.status === "pending" });

  const actions: ReportActions = {
    setMeasure: (m) => void navigate({ search: (s) => withParam(s, "m", m), replace: true, resetScroll: false }),
    toggle: (key, value) =>
      void navigate({ search: (s) => withParam(s, key, s[key] === value ? undefined : value), resetScroll: false }),
    clear: (key) =>
      void navigate({
        search: (s) => (key ? withParam(s, key, undefined) : filterKeys.reduce((acc, k) => withParam(acc, k, undefined), s)),
        resetScroll: false,
      }),
  };

  return (
    <div className="flex min-h-screen bg-[#eef1f5]">
      <aside className="sticky top-0 hidden h-screen w-56 shrink-0 overflow-y-auto border-r bg-card lg:block">
        <SidebarContent />
      </aside>
      <main className="min-w-0 flex-1 p-4">
        <ReportPage report={report} m={measureOf(search.m)} actions={actions} pending={pending} />
      </main>
    </div>
  );
}
