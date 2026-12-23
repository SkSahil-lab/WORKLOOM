import { FIELD_SECTION_KEYS, type AppState, type ProjectModule } from "./schema";
import { daysSince } from "./storage";

export type ModuleHealth = {
  unfilled: number;
  notVerified: number;
  blockers: number;
  staleSources: number;
  overdueTasks: number;
  missingNextAction: boolean;
  /** Number of separate things that need the owner's attention. A count, not a score. */
  attention: number;
};

export function isoDate(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** A source is stale when its checked date is missing, unreadable or older than the recheck age. */
export function isStale(checkedDate: string, staleDays: number, now: Date): boolean {
  const age = daysSince(checkedDate, now);
  return age === null || age > staleDays;
}

/** Counts worked out from the records. Nothing here is estimated or scored. */
export function moduleHealth(module: ProjectModule, state: AppState, now: Date): ModuleHealth {
  const fields = FIELD_SECTION_KEYS.flatMap((key) => module.sections[key]);
  const today = isoDate(now);
  const unfilled = fields.filter((f) => f.value.trim().length === 0).length;
  const notVerified = fields.filter((f) => f.status === "Not Verified").length;
  const staleSources = state.sources.filter(
    (s) => s.moduleId === module.id && isStale(s.checkedDate, state.settings.staleDays, now),
  ).length;
  const overdueTasks = state.tasks.filter(
    (t) => t.moduleId === module.id && !t.done && t.dueDate !== "" && t.dueDate < today,
  ).length;
  const missingNextAction = module.nextActions.length === 0;
  return {
    unfilled,
    notVerified,
    blockers: module.blockers.length,
    staleSources,
    overdueTasks,
    missingNextAction,
    attention: module.blockers.length + staleSources + overdueTasks + (missingNextAction ? 1 : 0),
  };
}

export function healthSummary(h: ModuleHealth): string {
  const parts: string[] = [];
  const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
  if (h.blockers > 0) parts.push(plural(h.blockers, "blocker"));
  if (h.overdueTasks > 0) parts.push(plural(h.overdueTasks, "overdue task"));
  if (h.staleSources > 0) parts.push(`${plural(h.staleSources, "source")} to recheck`);
  if (h.missingNextAction) parts.push("no next action set");
  return parts.join(", ");
}