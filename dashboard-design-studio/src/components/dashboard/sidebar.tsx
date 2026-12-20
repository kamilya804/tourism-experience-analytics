
import {
  BarChart3,
  CalendarDays,
  CalendarRange,
  ChevronDown,
  CircleHelp,
  Globe2,
  LayoutGrid,
  Map,
  MapPin,
  MessageCircle,
  Settings,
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
  | "/attractions";

const mainNav: {
  label: string;
  icon: LucideIcon;
  to?: NavRoute;
}[] = [
  {
    label: "Tableau de bord",
    icon: LayoutGrid,
    to: "/",
  },
  {
    label: "Visiteurs",
    icon: Users,
    to: "/visiteurs",
  },
  {
    label: "Attractions",
    icon: MapPin,
    to: "/attractions",
  },
  {
    label: "Carte des pays",
    icon: Globe2,
    to: "/carte",
  },
  {
    label: "Événements",
    icon: CalendarDays,
  },
  {
    label: "Messagerie",
    icon: MessageCircle,
    to: "/messagerie",
  },
  {
    label: "Calendrier",
    icon: CalendarRange,
  },
  {
    label: "Rapports",
    icon: BarChart3,
    to: "/rapports",
  },
];

const secondaryNav: {
  label: string;
  icon: LucideIcon;
}[] = [
  { label: "Compte", icon: UserCircle },
  { label: "Aide", icon: CircleHelp },
  { label: "Paramètres", icon: Settings },
];

function NavItem({
  label,
  icon: Icon,
  to,
}: {
  label: string;
  icon: LucideIcon;
  to?: NavRoute;
}) {
  const path = useRouterState({
    select: (st) => st.location.pathname,
  });

  const active = to !== undefined && path === to;

  const className = cn(
    "flex w-full items-center gap-3 rounded-md px-3 py-2 text-left text-[13px] transition-colors hover:bg-accent",
    active
      ? "font-medium text-primary"
      : "text-muted-foreground hover:text-foreground",
  );

  const inner = (
    <>
      <Icon
        className={cn(
          "size-4 shrink-0",
          active && "fill-primary",
        )}
        strokeWidth={1.6}
      />
      {label}
    </>
  );

  return to ? (
    <Link
      to={to}
      aria-current={active ? "page" : undefined}
      className={className}
    >
      {inner}
    </Link>
  ) : (
    <button type="button" className={className}>
      {inner}
    </button>
  );
}

export function SidebarContent() {
  return (
    <div className="flex h-full flex-col gap-6 px-4 py-6">

      {/* Logo TourEx */}
      <div className="flex items-center gap-2 px-1">
        <Map className="size-6 fill-primary-soft text-primary" />

        <span className="text-[22px] font-semibold tracking-tight text-foreground">
          TourEx
        </span>
      </div>

      {/* Profil utilisateur */}
      <button
        type="button"
        className="flex items-center gap-2.5 rounded-md bg-surface px-3 py-2.5 text-left hover:bg-accent"
      >
        <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary text-[11px] font-semibold text-primary-foreground">
          {currentUser.initials}
        </span>

        <span className="min-w-0 flex-1">
          <span className="block truncate text-xs font-semibold text-foreground">
            {currentUser.name}
          </span>

          <span className="block truncate text-[11px] text-muted-foreground">
            {currentUser.role}
          </span>
        </span>

        <ChevronDown className="size-4 shrink-0 text-foreground" />
      </button>

      {/* Navigation principale */}
      <nav
        aria-label="Navigation principale"
        className="flex flex-col gap-1"
      >
        {mainNav.map((item) => (
          <NavItem key={item.label} {...item} />
        ))}
      </nav>

      <div className="border-t" />

      {/* Navigation secondaire */}
      <nav
        aria-label="Navigation secondaire"
        className="flex flex-col gap-1"
      >
        {secondaryNav.map((item) => (
          <NavItem key={item.label} {...item} />
        ))}
      </nav>

    </div>
  );
}
