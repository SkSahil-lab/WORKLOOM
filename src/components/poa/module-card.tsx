import type { CSSProperties } from "react";
import { Link } from "@tanstack/react-router";
import {
  ArrowUpRight,
  Briefcase,
  FileText,
  Lightbulb,
  Package,
  type LucideIcon,
} from "lucide-react";

import { StatusBadge } from "@/components/poa/ui-bits";
import { moduleAccent, moduleProgress } from "@/lib/poa/progress";
import type { ModuleKind, ProjectModule } from "@/lib/poa/schema";

const KIND_ICON: Record<ModuleKind, LucideIcon> = {
  product: Package,
  linkedin: FileText,
  jobs: Briefcase,
  ideas: Lightbulb,
};

export function ModuleCard({ module, index }: { module: ProjectModule; index: number }) {
  const progress = moduleProgress(module);
  const Icon = KIND_ICON[module.kind];
  const next = module.nextActions[0]?.text;
  return (
    <Link
      to="/projects/$moduleId"
      params={{ moduleId: module.id }}
      style={{ "--mod": moduleAccent(index), animationDelay: `${index * 30}ms` } as CSSProperties}
      className="group surface surface-interactive animate-rise relative flex h-full flex-col overflow-hidden p-4"
    >
      <span className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-3">
        <span
          aria-hidden
          className="flex size-8 items-center justify-center rounded-sm border bg-muted/50 text-muted-foreground transition-colors group-hover:border-primary/50 group-hover:text-primary-ink"
        >
          <Icon className="size-4" />
        </span>
        <span className="min-w-0">
          <span className="block truncate text-[15px] font-semibold tracking-[-0.01em] text-foreground">
            {module.name}
          </span>
          <span className="mt-1 flex flex-wrap items-center gap-1.5">
            <StatusBadge status={module.status} />
            {module.renamePending ? <StatusBadge status="Rename pending" /> : null}
          </span>
        </span>
        <ArrowUpRight
          aria-hidden
          className="size-4 text-muted-foreground transition-colors duration-150 group-hover:text-primary-ink"
        />
      </span>

      <span className="mt-3 line-clamp-2 block min-h-10 text-sm text-muted-foreground">
        {module.description || "No description supplied."}
      </span>

      <span className="mt-4 block">
        <span className="flex items-baseline justify-between gap-3 text-xs text-muted-foreground">
          <span>
            <span className="font-mono text-foreground">{progress.filled}</span> of {progress.total}{" "}
            fields filled in
          </span>
          <span>{progress.verified} verified</span>
        </span>
        <span
          role="progressbar"
          aria-label={`${module.name}: fields filled in`}
          aria-valuemin={0}
          aria-valuemax={progress.total}
          aria-valuenow={progress.filled}
          aria-valuetext={`${progress.filled} of ${progress.total} fields filled in`}
          className="mt-1.5 block h-1 overflow-hidden bg-muted"
        >
          <span
            className="block h-full bg-foreground/70 transition-[width] duration-300 group-hover:bg-primary"
            style={{ width: `${progress.percent}%` }}
          />
        </span>
      </span>

      <span className="mt-4 grid gap-1 border-t pt-3 text-xs text-muted-foreground">
        <span className={module.blockers.length > 0 ? "font-medium text-destructive" : ""}>
          {module.blockers.length} open blocker{module.blockers.length === 1 ? "" : "s"}
        </span>
        <span className="truncate">{next ? `Next: ${next}` : "No next action set"}</span>
      </span>
    </Link>
  );
}