import type { ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

export function Panel({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <section className={cn("rounded-md border bg-card p-4 shadow-card", className)}>
      {children}
    </section>
  );
}

export function PanelTitle({ children }: { children: ReactNode }) {
  return <h2 className="truncate text-[17px] font-semibold text-foreground">{children}</h2>;
}

export function ViewAll({ onClick, label = "Voir tout" }: { onClick?: () => void; label?: string }) {
  return (
    <button type="button" onClick={onClick} className="shrink-0 text-xs text-muted-foreground hover:text-primary">
      {label}
    </button>
  );
}

export function FilterMenu({
  value,
  options,
  onChange,
  label,
}: {
  value: string;
  options: string[];
  onChange: (value: string) => void;
  label: string;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={label}
        className="flex h-8 shrink-0 items-center gap-1.5 rounded-md border bg-card px-3 text-xs text-foreground hover:bg-accent"
      >
        {value}
        <ChevronDown className="size-3.5" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {options.map((option) => (
          <DropdownMenuItem key={option} className="text-xs" onSelect={() => onChange(option)}>
            {option}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
