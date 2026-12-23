import { createProposal } from "./approval";
import { healthSummary, isoDate, isStale, moduleHealth } from "./health";
import { formatForRotation, sourcesRequired } from "./linkedin";
import type { AppState, Cadence, ProposalInput, RuleState, RunTrigger, Task } from "./schema";

/**
 * In-app automation. A rule can only add tasks and Draft proposals to the records in this browser.
 * Nothing here can submit, approve, execute, send, post, pay, delete or change anything outside
 * the app, and there is deliberately no rule type that could.
 */

export const MAX_CREATED_PER_RUN = 25;
const MAX_LOG_ENTRIES = 500;
const BACKUP_AGE_DAYS = 7;

export type PlannedTask = { title: string; moduleId: string; dueDate: string };
export type RunPlan = {
  tasks: PlannedTask[];
  /** Draft proposals to create for existing tasks that need approval. */
  proposals: { taskId: string; input: ProposalInput }[];
  templateStamps: { id: string; period: string }[];
  notes: string[];
};

export type RuleDef = {
  id: string;
  name: string;
  description: string;
  cadence: Cadence;
  plan: (state: AppState, now: Date) => RunPlan;
};

type Clock = { now: string; newId: () => string };

const emptyPlan = (): RunPlan => ({ tasks: [], proposals: [], templateStamps: [], notes: [] });

/** The day, week (named by its Monday) or month a date falls in, in this device's time zone. */
export function periodKey(cadence: Cadence, date: Date): string {
  if (cadence === "daily") return isoDate(date);
  if (cadence === "monthly") return isoDate(date).slice(0, 7);
  const monday = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  return `week of ${isoDate(monday)}`;
}

/** Start of the period after the one `from` falls in. */
export function nextRun(cadence: Cadence, from: Date): Date {
  const y = from.getFullYear();
  const m = from.getMonth();
  const d = from.getDate();
  if (cadence === "daily") return new Date(y, m, d + 1);
  if (cadence === "monthly") return new Date(y, m + 1, 1);
  return new Date(y, m, d + 7 - ((from.getDay() + 6) % 7));
}

function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

function hasOwnRecords(state: AppState): boolean {
  return (
    state.proposals.length +
      state.actionLog.length +
      state.decisions.length +
      state.sources.length +
      state.drafts.length +
      state.tasks.length >
    0
  );
}

export function backupOverdue(state: AppState, now: Date): boolean {
  if (!hasOwnRecords(state)) return false;
  const last = state.settings.lastExportAt;
  if (last === "") return true;
  const at = new Date(last).getTime();
  return Number.isNaN(at) || now.getTime() - at > BACKUP_AGE_DAYS * 86_400_000;
}

export const RULES: readonly RuleDef[] = [
  {
    id: "recurring-tasks",
    name: "Recurring tasks",
    description: "Adds a task for each recurring task that is switched on and due.",
    cadence: "daily",
    plan: (state, now) => {
      const plan = emptyPlan();
      for (const t of state.templates) {
        if (!t.enabled) continue;
        const period = periodKey(t.cadence, now);
        if (t.lastPeriod === period) continue;
        plan.tasks.push({ title: t.title, moduleId: t.moduleId, dueDate: isoDate(now) });
        plan.templateStamps.push({ id: t.id, period });
      }
      if (plan.tasks.length === 0) plan.notes.push("No recurring task is due.");
      return plan;
    },
  },
  {
    id: "daily-review",
    name: "Daily review prompt",
    description: "Adds a “Daily review” task for today.",
    cadence: "daily",
    plan: (_state, now) => ({
      ...emptyPlan(),
      tasks: [{ title: "Daily review", moduleId: "", dueDate: isoDate(now) }],
    }),
  },
  {
    id: "weekly-review",
    name: "Weekly review prompt",
    description: "Adds a “Weekly review” task once a week.",
    cadence: "weekly",
    plan: (_state, now) => ({
      ...emptyPlan(),
      tasks: [{ title: "Weekly review", moduleId: "", dueDate: isoDate(now) }],
    }),
  },
  {
    id: "approval-queue",
    name: "Approval queue reminder",
    description: "Adds a task when proposals are waiting for your typed approval.",
    cadence: "daily",
    plan: (state, now) => {
      const plan = emptyPlan();
      const awaiting = state.proposals.filter((p) => p.status === "Awaiting Approval").length;
      if (awaiting === 0) plan.notes.push("No proposal is awaiting approval.");
      else {
        plan.tasks.push({
          title: `Review ${plural(awaiting, "proposal")} awaiting your typed approval`,
          moduleId: "",
          dueDate: isoDate(now),
        });
      }
      return plan;
    },
  },
  {
    id: "approval-drafts",
    name: "Draft proposals for tasks that need approval",
    description:
      "For each open task marked “needs approval” with no proposal, starts a Draft proposal for you to complete. It is never submitted or approved for you.",
    cadence: "daily",
    plan: (state) => {
      const plan = emptyPlan();
      for (const t of state.tasks) {
        if (t.done || !t.needsApproval || t.proposalId !== null) continue;
        plan.proposals.push({
          taskId: t.id,
          input: {
            moduleId: t.moduleId,
            action: t.title,
            target: "",
            reason: "",
            scope: "",
            affected: "",
            risks: "",
            verificationPlan: "",
            rollbackPlan: "",
            evidence: "",
          },
        });
      }
      if (plan.proposals.length === 0) plan.notes.push("No task is waiting for a proposal.");
      return plan;
    },
  },
  {
    id: "project-health",
    name: "Project health check",
    description:
      "Adds a task for each project with blockers, overdue tasks, sources to recheck or no next action.",
    cadence: "weekly",
    plan: (state, now) => {
      const plan = emptyPlan();
      for (const m of state.modules) {
        const health = moduleHealth(m, state, now);
        if (health.attention === 0) continue;
        plan.tasks.push({
          title: `Project health — ${m.name}: ${healthSummary(health)}`,
          moduleId: m.id,
          dueDate: isoDate(now),
        });
      }
      if (plan.tasks.length === 0) plan.notes.push("No project needs attention.");
      return plan;
    },
  },
  {
    id: "stale-sources",
    name: "Source recheck reminder",
    description: "Adds a task when research sources are older than your recheck age.",
    cadence: "weekly",
    plan: (state, now) => {
      const plan = emptyPlan();
      const stale = state.sources.filter((s) =>
        isStale(s.checkedDate, state.settings.staleDays, now),
      ).length;
      if (stale === 0) plan.notes.push("No source needs a recheck.");
      else {
        plan.tasks.push({
          title: `Recheck ${plural(stale, "source")} not checked in the last ${state.settings.staleDays} days`,
          moduleId: "",
          dueDate: isoDate(now),
        });
      }
      return plan;
    },
  },
  {
    id: "linkedin-prep",
    name: "LinkedIn draft preparation",
    description:
      "Adds a task naming the next post format in your rotation and how many fresh sources you have. It does not write or post anything.",
    cadence: "daily",
    plan: (state, now) => {
      const plan = emptyPlan();
      const linkedin = state.modules.find((m) => m.kind === "linkedin");
      if (!linkedin) {
        plan.notes.push("There is no LinkedIn module.");
        return plan;
      }
      const format = formatForRotation(state.settings.linkedinRotation);
      const fresh = state.sources.filter(
        (s) => !isStale(s.checkedDate, state.settings.staleDays, now),
      ).length;
      plan.tasks.push({
        title: `Prepare two LinkedIn drafts — ${format} (${plural(fresh, "fresh source")})`,
        moduleId: linkedin.id,
        dueDate: isoDate(now),
      });
      if (fresh === 0 && sourcesRequired(format)) {
        plan.notes.push("This format needs a source. Add one before preparing drafts.");
      }
      return plan;
    },
  },
  {
    id: "backup-nudge",
    name: "Backup reminder",
    description: `Adds a task when no backup has been exported for more than ${BACKUP_AGE_DAYS} days.`,
    cadence: "weekly",
    plan: (state, now) => {
      const plan = emptyPlan();
      if (backupOverdue(state, now)) {
        plan.tasks.push({
          title: "Export a backup of your records (Settings → Local data)",
          moduleId: "",
          dueDate: isoDate(now),
        });
      } else plan.notes.push("A recent backup exists, or there is nothing to back up yet.");
      return plan;
    },
  },
];

export function ruleDef(id: string): RuleDef | undefined {
  return RULES.find((r) => r.id === id);
}

/** Saved state of a rule. A rule nobody has touched is switched off. */
export function ruleState(state: AppState, id: string): RuleState {
  return (
    state.rules.find((r) => r.id === id) ?? { id, enabled: false, lastRunAt: "", lastResult: "" }
  );
}

function withRuleState(state: AppState, next: RuleState): AppState {
  const exists = state.rules.some((r) => r.id === next.id);
  return {
    ...state,
    rules: exists ? state.rules.map((r) => (r.id === next.id ? next : r)) : [...state.rules, next],
  };
}

export function setRuleEnabled(state: AppState, id: string, enabled: boolean): AppState {
  if (!ruleDef(id)) return state;
  return withRuleState(state, { ...ruleState(state, id), enabled });
}

function lastRunDate(rule: RuleState): Date | null {
  if (rule.lastRunAt === "") return null;
  const d = new Date(rule.lastRunAt);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** When an enabled rule will next run by itself. Null when it is off; `now` when it is due. */
export function nextRunFor(state: AppState, def: RuleDef, now: Date): Date | null {
  const rule = ruleState(state, def.id);
  if (!rule.enabled) return null;
  const last = lastRunDate(rule);
  if (!last) return now;
  const next = nextRun(def.cadence, last);
  return next.getTime() <= now.getTime() ? now : next;
}

/** Rules that are switched on and have not run in the current period. */
type ScheduledTrigger = "Schedule" | "Catch-up";

export function dueRules(
  state: AppState,
  now: Date,
): { def: RuleDef; trigger: ScheduledTrigger }[] {
  const due: { def: RuleDef; trigger: ScheduledTrigger }[] = [];
  for (const def of RULES) {
    const rule = ruleState(state, def.id);
    if (!rule.enabled) continue;
    const last = lastRunDate(rule);
    if (last && periodKey(def.cadence, last) === periodKey(def.cadence, now)) continue;
    // More than one whole period was missed while the app was closed: one late run, not several.
    const missed =
      last !== null && nextRun(def.cadence, nextRun(def.cadence, last)).getTime() <= now.getTime();
    due.push({ def, trigger: missed ? "Catch-up" : "Schedule" });
  }
  return due;
}

/**
 * What a rule would add right now. Leaves out anything it already added in this period and any
 * task whose exact title is still open, then applies the per-run limit.
 */
export function planRun(state: AppState, def: RuleDef, now: Date): RunPlan {
  const raw = def.plan(state, now);
  const origin = `${def.id}:${periodKey(def.cadence, now)}`;
  const notes = [...raw.notes];
  const seen = new Set<string>();
  const tasks = raw.tasks.filter((planned) => {
    const duplicate =
      seen.has(planned.title) ||
      state.tasks.some((t) => t.title === planned.title && (!t.done || t.origin === origin));
    seen.add(planned.title);
    return !duplicate;
  });
  if (tasks.length < raw.tasks.length) {
    notes.push(`${plural(raw.tasks.length - tasks.length, "task")} already on your list.`);
  }
  let room = MAX_CREATED_PER_RUN;
  const keptTasks = tasks.slice(0, room);
  room -= keptTasks.length;
  const keptProposals = raw.proposals.slice(0, room);
  const dropped = tasks.length - keptTasks.length + raw.proposals.length - keptProposals.length;
  if (dropped > 0) {
    notes.push(
      `Limit of ${MAX_CREATED_PER_RUN} per run reached; ${plural(dropped, "item")} left for the next run.`,
    );
  }
  const keptTitles = new Set(keptTasks.map((t) => t.title));
  return {
    tasks: keptTasks,
    proposals: keptProposals,
    // A recurring task is only stamped as created when its task really is in this run.
    templateStamps: raw.templateStamps.filter((stamp) => {
      const template = state.templates.find((t) => t.id === stamp.id);
      return template !== undefined && keptTitles.has(template.title);
    }),
    notes,
  };
}

export function describePlan(plan: RunPlan): string {
  const parts: string[] = [];
  if (plan.tasks.length > 0) parts.push(plural(plan.tasks.length, "task"));
  if (plan.proposals.length > 0) parts.push(plural(plan.proposals.length, "Draft proposal"));
  const head = parts.length > 0 ? parts.join(" and ") : "Nothing to add";
  return [head, ...plan.notes].join(". ").replace(/\.\.$/, ".").slice(0, 480);
}

function logRun(
  state: AppState,
  def: RuleDef,
  trigger: RunTrigger,
  created: number,
  summary: string,
  clock: Clock,
): AppState {
  return {
    ...state,
    automationLog: [
      {
        id: clock.newId(),
        at: clock.now,
        ruleId: def.id,
        ruleName: def.name,
        trigger,
        created,
        summary,
      },
      ...state.automationLog,
    ].slice(0, MAX_LOG_ENTRIES),
  };
}

export type RunResult = { state: AppState; plan: RunPlan; created: number; summary: string };

/** Shows what a rule would add. It changes nothing and records nothing. */
export function dryRun(
  state: AppState,
  id: string,
  now: Date,
): { plan: RunPlan; summary: string } | null {
  const def = ruleDef(id);
  if (!def) return null;
  const plan = planRun(state, def, now);
  return { plan, summary: `Would add: ${describePlan(plan)}` };
}

/** Runs one rule: adds its tasks and Draft proposals, and records the run. */
export function applyRun(
  state: AppState,
  id: string,
  trigger: Exclude<RunTrigger, "Dry run">,
  now: Date,
  clock: Clock,
): RunResult | null {
  const def = ruleDef(id);
  if (!def) return null;
  const plan = planRun(state, def, now);
  const origin = `${def.id}:${periodKey(def.cadence, now)}`;
  const newTasks: Task[] = plan.tasks.map((t) => ({
    id: clock.newId(),
    title: t.title.slice(0, 300),
    moduleId: t.moduleId,
    dueDate: t.dueDate,
    done: false,
    doneAt: "",
    createdAt: clock.now,
    origin,
    needsApproval: false,
    proposalId: null,
  }));
  let next: AppState = { ...state, tasks: [...newTasks, ...state.tasks] };
  for (const item of plan.proposals) {
    // createProposal always creates a Draft. Asking for approval and approving stay with the owner.
    const made = createProposal(next, item.input, clock);
    next = {
      ...made.state,
      tasks: made.state.tasks.map((t) =>
        t.id === item.taskId ? { ...t, proposalId: made.id } : t,
      ),
    };
  }
  next = {
    ...next,
    templates: next.templates.map((t) => {
      const stamp = plan.templateStamps.find((s) => s.id === t.id);
      return stamp ? { ...t, lastPeriod: stamp.period } : t;
    }),
  };
  const created = newTasks.length + plan.proposals.length;
  const summary = `Added: ${describePlan(plan)}`;
  next = withRuleState(next, {
    ...ruleState(next, def.id),
    lastRunAt: clock.now,
    lastResult: summary,
  });
  return { state: logRun(next, def, trigger, created, summary, clock), plan, created, summary };
}

/** Runs every rule that is switched on and due. Returns the same state when nothing is due. */
export function runDue(state: AppState, now: Date, newId: () => string): AppState {
  let next = state;
  for (const { def, trigger } of dueRules(state, now)) {
    const result = applyRun(next, def.id, trigger, now, { now: now.toISOString(), newId });
    if (result) next = result.state;
  }
  return next;
}