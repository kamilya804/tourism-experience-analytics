// Structure commune à toutes les pages : menu latéral bleu, barre mobile avec menu et
// recherche, et recherche globale (Ctrl + K) qui relie pages, attractions, pays, événements
// et visiteurs.
import { useEffect, useState, type ReactNode } from "react";
import { useNavigate } from "@tanstack/react-router";
import { CalendarDays, Globe2, Loader2, Map, MapPin, Menu, Search, UserRound } from "lucide-react";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from "@/components/ui/command";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { globalSearch, type SearchHit } from "@/lib/account.functions";
import { fmt } from "@/lib/dashboard-data";
import { openGlobalSearch } from "@/lib/preferences";
import { cn } from "@/lib/utils";
import { allPages, SidebarContent, type NavRoute } from "./sidebar";

export function AppShell({
  children,
  wide = false,
  fullHeight = false,
  className,
}: {
  children: ReactNode;
  /** Pages larges (carte, messagerie) : le menu latéral ne s'affiche qu'à partir de 1536 px. */
  wide?: boolean;
  /** Pages qui occupent toute la hauteur de l'écran (carte, messagerie, guide). */
  fullHeight?: boolean;
  className?: string | undefined;
}) {
  return (
    <div className={cn("flex min-h-screen bg-background", fullHeight && "h-screen", className)}>
      <aside
        className={cn(
          "sticky top-0 hidden h-screen w-56 shrink-0 overflow-y-auto border-r",
          wide ? "2xl:block" : "lg:block",
        )}
      >
        <SidebarContent />
      </aside>
      <div className={cn("flex min-w-0 flex-1 flex-col", fullHeight && "min-h-0")}>
        <MobileBar wide={wide} />
        <div className={cn("flex min-w-0 flex-1", fullHeight ? "min-h-0" : "flex-col")}>{children}</div>
      </div>
      <GlobalSearch />
    </div>
  );
}

function MobileBar({ wide }: { wide: boolean }) {
  return (
    <div
      className={cn(
        "flex items-center gap-2 bg-[linear-gradient(90deg,#0b2a5b,#1a4fa3)] px-3 py-2 text-white",
        wide ? "2xl:hidden" : "lg:hidden",
      )}
    >
      <Sheet>
        <SheetTrigger aria-label="Ouvrir le menu" className="flex size-9 items-center justify-center rounded-md hover:bg-white/15">
          <Menu className="size-5" />
        </SheetTrigger>
        <SheetContent side="left" className="w-64 border-0 p-0">
          <SheetTitle className="sr-only">Menu</SheetTitle>
          <SidebarContent />
        </SheetContent>
      </Sheet>
      <span className="flex items-center gap-1.5 text-[17px] font-semibold">
        <Map className="size-4" /> TourEx
      </span>
      <button
        type="button"
        onClick={openGlobalSearch}
        className="ml-auto flex items-center gap-2 rounded-md bg-white/15 px-3 py-1.5 text-[12px] hover:bg-white/25"
      >
        <Search className="size-4" /> Rechercher
      </button>
    </div>
  );
}

function GlobalSearch() {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === "k" && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    const onOpen = () => setOpen(true);
    window.addEventListener("keydown", onKey);
    window.addEventListener("tourex:search", onOpen);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("tourex:search", onOpen);
    };
  }, []);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setHits([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    const timer = setTimeout(() => {
      globalSearch({ data: { q } })
        .then(setHits)
        .catch(() => setHits([]))
        .finally(() => setLoading(false));
    }, 250);
    return () => clearTimeout(timer);
  }, [query]);

  const close = () => {
    setOpen(false);
    setQuery("");
  };
  const go = (to: NavRoute) => {
    close();
    void navigate({ to });
  };

  const q = query.trim().toLowerCase();
  const pages = allPages.filter((p) => !q || p.label.toLowerCase().includes(q) || p.keywords.includes(q));
  const byKind = <K extends SearchHit["kind"]>(k: K) => hits.filter((h): h is Extract<SearchHit, { kind: K }> => h.kind === k);

  return (
    <CommandDialog open={open} onOpenChange={setOpen} shouldFilter={false} title="Recherche globale">
      {/* Le filtrage est fait par le serveur : cmdk ne doit pas masquer les résultats. */}
      <CommandInput value={query} onValueChange={setQuery} placeholder="Page, attraction, pays, événement ou n° de visiteur…" />
      <CommandList>
        <CommandEmpty>{loading ? "Recherche…" : "Aucun résultat."}</CommandEmpty>
        {loading && (
          <p className="flex items-center gap-2 px-4 py-2 text-xs text-muted-foreground">
            <Loader2 className="size-3.5 animate-spin" /> Recherche dans la base…
          </p>
        )}
        {pages.length > 0 && (
          <CommandGroup heading="Pages">
            {pages.map((p) => (
              <CommandItem key={p.to + p.label} value={`page ${p.label}`} onSelect={() => go(p.to)}>
                <p.icon className="text-primary" /> {p.label}
                <CommandShortcut>{p.hint}</CommandShortcut>
              </CommandItem>
            ))}
          </CommandGroup>
        )}
        {byKind("visitor").map((v) => (
          <CommandGroup key="visitor" heading="Visiteur">
            <CommandItem value={`visiteur ${v.id}`} onSelect={() => {
                close();
                void navigate({ to: "/messagerie", search: { with: v.id } });
              }}>
              <UserRound className="text-primary" /> Visiteur {v.id}
              <CommandShortcut>
                {[v.city, v.country].filter(Boolean).join(", ")} · écrire
              </CommandShortcut>
            </CommandItem>
          </CommandGroup>
        ))}
        {byKind("attraction").length > 0 && (
          <>
            <CommandSeparator />
            <CommandGroup heading="Attractions">
              {byKind("attraction").map((a) => (
                <CommandItem key={a.id} value={`attraction ${a.id} ${a.name}`} onSelect={() => {
                    close();
                    void navigate({ to: "/attractions", search: { city: a.city } });
                  }}>
                  <MapPin className="text-primary" /> {a.name}
                  <CommandShortcut>
                    {a.city} · {a.type}
                  </CommandShortcut>
                </CommandItem>
              ))}
            </CommandGroup>
          </>
        )}
        {byKind("country").length > 0 && (
          <>
            <CommandSeparator />
            <CommandGroup heading="Pays des visiteurs">
              {byKind("country").map((c) => (
                <CommandItem key={c.name} value={`pays ${c.name}`} onSelect={() => {
                    close();
                    void navigate({ to: "/visiteurs", search: { country: c.name } });
                  }}>
                  <Globe2 className="text-primary" /> {c.name}
                  <CommandShortcut>{fmt(c.visits)} visites</CommandShortcut>
                </CommandItem>
              ))}
            </CommandGroup>
          </>
        )}
        {byKind("event").length > 0 && (
          <>
            <CommandSeparator />
            <CommandGroup heading="Événements">
              {byKind("event").map((e) => (
                <CommandItem key={e.id} value={`evenement ${e.id} ${e.title}`} onSelect={() => go("/calendrier")}>
                  <CalendarDays className="text-primary" /> {e.title}
                  <CommandShortcut>
                    {e.date} · {e.place}
                  </CommandShortcut>
                </CommandItem>
              ))}
            </CommandGroup>
          </>
        )}
      </CommandList>
    </CommandDialog>
  );
}
