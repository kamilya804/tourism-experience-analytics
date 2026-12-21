import {
  BarChart3,
  CalendarRange,
  ChevronDown,
  CircleHelp,
  Compass,
  Globe2,
  LayoutGrid,
  Map,
  MapPin,
  MessageCircle,
  Route as RouteIcon,
  Settings,
  Sparkles,
  UserCircle,
  Users,
  type LucideIcon,
} from "lucide-react";

import { Link, useRouterState } from "@tanstack/react-router";
import { currentUser } from "@/lib/dashboard-data";
import { cn } from "@/lib/utils";

type NavRoute =
  | "/"
  | "/rapports"
  | "/messagerie"
  | "/carte"
  | "/visiteurs"
  | "/attractions"
  | "/guide"
  | "/calendrier"
  | "/planifier";

const mainNav: { label: string; icon: LucideIcon; to?: NavRoute }[] = [
  { label: "Tableau de bord", icon: LayoutGrid, to: "/" },
  { label: "Guide Indonésie", icon: Compass, to: "/guide" },
  { label: "Visiteurs", icon: Users, to: "/visiteurs" },
  { label: "Attractions", icon: MapPin, to: "/attractions" },
  { label: "Planifier un voyage", icon: RouteIcon, to: "/planifier" },
  { label: "Carte des pays", icon: Globe2, to: "/carte" },
  { label: "Calendrier", icon: CalendarRange, to: "/calendrier" },
  { label: "Messagerie", icon: MessageCircle, to: "/messagerie" },
  { label: "Rapports", icon: BarChart3, to: "/rapports" },
];

const secondaryNav: { label: string; icon: LucideIcon; to?: NavRoute }[] = [
  { label: "Assistant IA", icon: Sparkles, to: "/guide" },
  { label: "Compte", icon: UserCircle },
  { label: "Paramètres", icon: Settings },
  { label: "Aide et support", icon: CircleHelp },
];

function NavItem({ label, icon: Icon, to, exact = true }: { label: string; icon: LucideIcon; to?: NavRoute; exact?: boolean }) {
  const path = useRouterState({ select: (st) => st.location.pathname });
  const active = exact && to !== undefined && path === to;

  const className = cn(
    "flex w-full items-center gap-3 rounded-lg border px-3 py-2 text-left text-[13px] transition-colors",
    active
      ? "border-white/25 bg-white/15 font-semibold text-white shadow-sm"
      : "border-transparent text-blue-100/85 hover:bg-white/10 hover:text-white",
  );

  const inner = (
    <>
      <Icon className={cn("size-[18px] shrink-0", active ? "text-white" : "text-blue-200")} strokeWidth={1.8} />
      {label}
    </>
  );

  return to ? (
    <Link to={to} aria-current={active ? "page" : undefined} className={className}>
      {inner}
    </Link>
  ) : (
    <button type="button" className={className}>
      {inner}
    </button>
  );
}

// Menu latéral bleu : dégradé bleu nuit, texte blanc, élément actif encadré.
export function SidebarContent() {
  return (
    <div className="flex min-h-full flex-col gap-6 bg-[radial-gradient(120%_60%_at_20%_100%,#2f6fd6_0%,transparent_60%),linear-gradient(180deg,#0b2a5b_0%,#123d82_55%,#1a4fa3_100%)] px-3 py-6 text-white">
      {/* Logo TourEx */}
      <div className="flex items-center gap-2 px-2">
        <span className="flex size-8 items-center justify-center rounded-full bg-white/15 ring-1 ring-white/30">
          <Map className="size-[18px] text-white" />
        </span>
        <span className="text-[22px] font-semibold tracking-tight">TourEx</span>
      </div>

      {/* Profil utilisateur */}
      <button
        type="button"
        className="flex items-center gap-2.5 rounded-lg border border-white/25 bg-white/10 px-3 py-2.5 text-left hover:bg-white/15"
      >
        <span className="relative shrink-0">
          {currentUser.avatar ? (
            <img
              src={currentUser.avatar}
              alt={`Photo de profil de ${currentUser.name}`}
              referrerPolicy="no-referrer"
              className="size-9 rounded-full object-cover ring-2 ring-white/70"
            />
          ) : (
            <span className="flex size-9 items-center justify-center rounded-full bg-white text-xs font-bold text-[#123d82]">
              {currentUser.initials}
            </span>
          )}
          <span className="absolute -bottom-0.5 -right-0.5 size-2.5 rounded-full bg-emerald-400 ring-2 ring-[#123d82]" aria-label="En ligne" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13px] font-semibold">{currentUser.name}</span>
          <span className="block truncate text-[11px] text-blue-100/80">{currentUser.role}</span>
        </span>
        <ChevronDown className="size-4 shrink-0 text-blue-100" />
      </button>

      {/* Navigation principale */}
      <nav aria-label="Navigation principale" className="flex flex-col gap-1">
        {mainNav.map((item) => (
          <NavItem key={item.label} {...item} />
        ))}
      </nav>

      {/* Navigation secondaire, en bas */}
      <nav aria-label="Navigation secondaire" className="mt-auto flex flex-col gap-1 border-t border-white/15 pt-4">
        {secondaryNav.map((item) => (
          <NavItem key={item.label} {...item} exact={item.label !== "Assistant IA"} />
        ))}
      </nav>
    </div>
  );
}
