import { createFileRoute, useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { CalendarPage } from "@/components/dashboard/calendar-page";
import { SidebarContent } from "@/components/dashboard/sidebar";
import { getCalendar } from "@/lib/calendar.functions";

export const Route = createFileRoute("/calendrier")({
  head: () => ({
    meta: [
      { title: "Calendrier — TourEx" },
      {
        name: "description",
        content: "Calendrier, agenda, planning et notes de l'office du tourisme, enregistrés dans MongoDB Atlas.",
      },
    ],
  }),
  loader: () => getCalendar(),
  errorComponent: CalendarError,
  component: Calendrier,
});

function CalendarError({ error, reset }: ErrorComponentProps) {
  const router = useRouter();
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold text-foreground">Impossible de charger le calendrier</h1>
        <p className="mt-2 break-words text-xs text-muted-foreground">{error instanceof Error ? error.message : String(error)}</p>
        <button
          type="button"
          onClick={() => {
            reset();
            router.invalidate();
          }}
          className="mt-6 inline-flex rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
        >
          Réessayer
        </button>
      </div>
    </div>
  );
}

function Calendrier() {
  const data = Route.useLoaderData();
  return (
    <div className="flex min-h-screen bg-background">
      <aside className="sticky top-0 hidden h-screen w-56 shrink-0 overflow-y-auto border-r bg-card lg:block">
        <SidebarContent />
      </aside>
      <main className="min-w-0 flex-1 p-4">
        <CalendarPage data={data} />
      </main>
    </div>
  );
}
