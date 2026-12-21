import {
  BarChart3,
  CalendarRange,
  ChevronDown,
  CircleHelp,
  Compass,
  Globe2,
  LayoutGrid,
  RotateCcw,
  Map,
  MapPin,
  MessageCircle,
  Search,
  Settings,
  Sparkles,
  UserCircle,
  Users,
  type LucideIcon,
} from "lucide-react";

import { Link, useRouterState } from "@tanstack/react-router";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { currentUser } from "@/lib/dashboard-data";
import { initialsOf, openGlobalSearch, resetPreferences, usePreferences } from "@/lib/preferences";
import { cn } from "@/lib/utils";

export type NavRoute =
  | "/"
  | "/rapports"
  | "/messagerie"
  | "/carte"
  | "/visiteurs"
  | "/attractions"
  | "/guide"
  | "/calendrier"
  | "/compte"
  | "/parametres"
  | "/aide"
  | "/planifier";

type NavEntry = { label: string; icon: LucideIcon; to: NavRoute; hint: string; keywords: string };

const mainNav: NavEntry[] = [
  { label: "Tableau de bord", icon: LayoutGrid, to: "/", hint: "Accueil", keywords: "accueil bali explorer" },
  { label: "Guide Indonésie", icon: Compass, to: "/guide", hint: "IA", keywords: "chatbot question voyage plan" },
  { label: "Planifier un voyage", icon: Sparkles, to: "/planifier", hint: "Modèle", keywords: "itinéraire recommandation risque déception mois style" },
  { label: "Visiteurs", icon: Users, to: "/visiteurs", hint: "Profils", keywords: "profils pays continents" },
  { label: "Attractions", icon: MapPin, to: "/attractions", hint: "Lieux", keywords: "lieux notes types villes" },
  { label: "Carte des pays", icon: Globe2, to: "/carte", hint: "Carte", keywords: "monde satisfaction pays" },
  { label: "Calendrier", icon: CalendarRange, to: "/calendrier", hint: "Agenda", keywords: "agenda événements notes planning" },
  { label: "Messagerie", icon: MessageCircle, to: "/messagerie", hint: "Messages", keywords: "messages conversations" },
  { label: "Rapports", icon: BarChart3, to: "/rapports", hint: "Analyses", keywords: "analyses statistiques" },
];

const secondaryNav: NavEntry[] = [
  { label: "Mon compte", icon: UserCircle, to: "/compte", hint: "Profil", keywords: "compte profil historique" },
  { label: "Paramètres", icon: Settings, to: "/parametres", hint: "Réglages", keywords: "réglages préférences photo nom" },
  { label: "Aide et support", icon: CircleHelp, to: "/aide", hint: "FAQ", keywords: "aide faq support contact" },
];

/** Toutes les pages, pour la recherche globale. */
export const allPages = [
  ...mainNav,
  ...secondaryNav,
];

function NavItem({ label, icon: Icon, to }: NavEntry) {
  const path = useRouterState({ select: (st) => st.location.pathname });
  const active = path === to;
  return (
    <Link
      to={to}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex w-full items-center gap-3 rounded-lg border px-3 py-2 text-left text-[13px] transition-colors",
        active
          ? "border-white/25 bg-white/15 font-semibold text-white shadow-sm"
          : "border-transparent text-blue-100/85 hover:bg-white/10 hover:text-white",
      )}
    >
      <Icon className={cn("size-[18px] shrink-0", active ? "text-white" : "text-blue-200")} strokeWidth={1.8} />
      {label}
    </Link>
  );
}

export function UserAvatar({ className, ring = true }: { className?: string; ring?: boolean }) {
  const prefs = usePreferences();
  return prefs.avatar ? (
    <img
      src={prefs.avatar}
      alt={`Photo de profil de ${prefs.displayName}`}
      referrerPolicy="no-referrer"
      className={cn("rounded-full object-cover", ring && "ring-2 ring-white/70", className)}
    />
  ) : (
    <span className={cn("flex items-center justify-center rounded-full bg-white font-bold text-[#123d82]", className)}>
      {initialsOf(prefs.displayName)}
    </span>
  );
}

// Menu latéral bleu : dégradé bleu nuit, texte blanc, élément actif encadré.
export function SidebarContent() {
  const prefs = usePreferences();
  return (
    <div className="flex min-h-full flex-col gap-5 bg-[radial-gradient(120%_60%_at_20%_100%,#2f6fd6_0%,transparent_60%),linear-gradient(180deg,#0b2a5b_0%,#123d82_55%,#1a4fa3_100%)] px-3 py-6 text-white">
      <Link to="/" className="flex items-center gap-2 px-2">
        <span className="flex size-8 items-center justify-center rounded-full bg-white/15 ring-1 ring-white/30">
          <Map className="size-[18px] text-white" />
        </span>
        <span className="text-[22px] font-semibold tracking-tight">TourEx</span>
      </Link>

      {/* Profil : menu déroulant vers le compte, les réglages et la messagerie */}
      <DropdownMenu>
        <DropdownMenuTrigger className="flex items-center gap-2.5 rounded-lg border border-white/25 bg-white/10 px-3 py-2.5 text-left outline-none hover:bg-white/15 focus-visible:ring-2 focus-visible:ring-white/60">
          <span className="relative shrink-0">
            <UserAvatar className="size-9 text-xs" />
            <span className="absolute -bottom-0.5 -right-0.5 size-2.5 rounded-full bg-emerald-400 ring-2 ring-[#123d82]" aria-label="En ligne" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[13px] font-semibold">{prefs.displayName}</span>
            <span className="block truncate text-[11px] text-blue-100/80">
              {currentUser.role} · n° {currentUser.visitorId}
            </span>
          </span>
          <ChevronDown className="size-4 shrink-0 text-blue-100" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-56">
          <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">Connecté en tant que {prefs.displayName}</DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem asChild>
            <Link to="/compte">
              <UserCircle /> Mon compte
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <Link to="/messagerie">
              <MessageCircle /> Mes messages
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <Link to="/calendrier">
              <CalendarRange /> Mon agenda
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <Link to="/parametres">
              <Settings /> Paramètres
            </Link>
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => resetPreferences()}>
            <RotateCcw /> Réinitialiser le profil local
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <button
        type="button"
        onClick={openGlobalSearch}
        className="flex items-center gap-2 rounded-lg bg-white/10 px-3 py-2 text-left text-[12px] text-blue-100/90 hover:bg-white/15"
      >
        <Search className="size-4" />
        <span className="flex-1">Rechercher…</span>
        <kbd className="rounded bg-white/15 px-1.5 py-0.5 text-[10px]">Ctrl K</kbd>
      </button>

      <nav aria-label="Navigation principale" className="flex flex-col gap-1">
        {mainNav.map((item) => (
          <NavItem key={item.label} {...item} />
        ))}
      </nav>

      <nav aria-label="Navigation secondaire" className="mt-auto flex flex-col gap-1 border-t border-white/15 pt-4">
        {secondaryNav.map((item) => (
          <NavItem key={item.label} {...item} />
        ))}
      </nav>
    </div>
  );
}
