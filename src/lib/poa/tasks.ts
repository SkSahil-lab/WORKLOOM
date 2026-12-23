import { backupOverdue } from "./automation";
import { isoDate, isStale } from "./health";
import type { AppState, Cadence, Task } from "./schema";

type Clock = { now: string; newId: () => string };
export type TaskResult = { ok: true; state: AppState } | { ok: false; error: string };

export function addTask(
  state: AppState,
  input: { title: string; moduleId: string; dueDate: string; needsApproval: boolean },
  clock: Clock,
): AppState {
  const task: Task = {
    id: clock.newId(),
    title: input.title.trim().slice(0, 300),
    moduleId: input.moduleId,
    dueDate: /^\d{4}-\d{2}-\d{2}$/.test(input.dueDate) ? input.dueDate : "",
    done: false,
    doneAt: "",
    createdAt: clock.now,
    origin: "manual",
    needsApproval: input.needsApproval,
    proposalId: null,
  };
  return { ...state, tasks: [task, ...state.tasks] };
}

/**
 * Marks a task done. It records that the owner did the work themselves; the app performs nothing.
 * A task that needs approval stays open until its proposal has the owner's typed approval.
 */
export function completeTask(state: AppState, id: string, clock: Clock): TaskResult {
  const task = state.tasks.find((t) => t.id === id);
  if (!task) return { ok: false, error: "That task no longer exists." };
  if (task.done) return { ok: true, state };
  if (task.needsApproval) {
    const proposal = state.proposals.find((p) => p.id === task.proposalId);
    if (!proposal) {
      return {
        ok: false,
        error:
          "This task needs approval and has no proposal yet. Create one in the Approval Queue first.",
      };
    }
    if (proposal.status !== "Approved") {
      return {
        ok: false,
        error: `This task needs approval. Proposal ${proposal.id} is ${proposal.status}, not Approved.`,
      };
    }
  }
  return {
    ok: true,
    state: {
      ...state,
      tasks: state.tasks.map((t) => (t.id === id ? { ...t, done: true, doneAt: clock.now } : t)),
      actionLog: [
        {
          id: clock.newId(),
          date: clock.now,
          moduleId: task.moduleId,
          action: `Task marked done by owner: ${task.title}`.slice(0, 1000),
          status: "Completed",
          approvalRef: task.proposalId !== null ? `Proposal ${task.proposalId}` : "",
        },
        ...state.actionLog,
      ],
    },
  };
}

export function reopenTask(state: AppState, id: string): AppState {
  return {
    ...state,
    tasks: state.tasks.map((t) => (t.id === id ? { ...t, done: false, doneAt: "" } : t)),
  };
}

export function addTemplate(
  state: AppState,
  input: { title: string; moduleId: string; cadence: Cadence },
  clock: Clock,
): AppState {
  return {
    ...state,
    templates: [
      ...state.templates,
      {
        id: clock.newId(),
        title: input.title.trim().slice(0, 300),
        moduleId: input.moduleId,
        cadence: input.cadence,
        enabled: true,
        lastPeriod: "",
      },
    ],
  };
}

export type Reminders = { overdue: Task[]; today: Task[]; backup: boolean; total: number };

/** What is due now, worked out from the records each time. Nothing is scheduled in the background. */
export function reminders(state: AppState, now: Date): Reminders {
  const today = isoDate(now);
  const open = state.tasks.filter((t) => !t.done && t.dueDate !== "");
  const overdue = open.filter((t) => t.dueDate < today);
  const dueToday = open.filter((t) => t.dueDate === today);
  const backup = backupOverdue(state, now);
  return { overdue, today: dueToday, backup, total: overdue.length + dueToday.length };
}

export type ChecklistItem = {
  label: string;
  count: number;
  to: "/tasks" | "/approvals" | "/projects" | "/research" | "/settings";
};

/** The fixed review checklist, with counts taken from the records. */
export function reviewChecklist(
  state: AppState,
  kind: "daily" | "weekly",
  now: Date,
): ChecklistItem[] {
  const r = reminders(state, now);
  const items: ChecklistItem[] = [
    { label: "Overdue tasks", count: r.overdue.length, to: "/tasks" },
    { label: "Tasks due today", count: r.today.length, to: "/tasks" },
    {
      label: "Proposals awaiting your typed approval",
      count: state.proposals.filter((p) => p.status === "Awaiting Approval").length,
      to: "/approvals",
    },
    {
      label: "Open blockers across projects",
      count: state.modules.reduce((sum, m) => sum + m.blockers.length, 0),
      to: "/projects",
    },
  ];
  if (kind === "weekly") {
    items.push(
      {
        label: "Sources to recheck",
        count: state.sources.filter((s) => isStale(s.checkedDate, state.settings.staleDays, now))
          .length,
        to: "/research",
      },
      {
        label: "Projects with no next action",
        count: state.modules.filter((m) => m.nextActions.length === 0).length,
        to: "/projects",
      },
      {
        label: "Projects with no weekly numbers entered",
        count: state.modules.filter((m) => m.weeklyNumbers.length === 0).length,
        to: "/projects",
      },
      { label: "Backup overdue", count: r.backup ? 1 : 0, to: "/settings" },
    );
  }
  return items;
}

export function completeReview(
  state: AppState,
  kind: "daily" | "weekly",
  now: Date,
  clock: Clock,
): AppState {
  const open = reviewChecklist(state, kind, now).filter((item) => item.count > 0);
  const summary =
    open.length === 0
      ? "Nothing open."
      : open.map((item) => `${item.label}: ${item.count}`).join("; ");
  const name = kind === "daily" ? "Daily review" : "Weekly review";
  return {
    ...state,
    reviews: [{ id: clock.newId(), at: clock.now, kind, summary }, ...state.reviews].slice(0, 200),
    actionLog: [
      {
        id: clock.newId(),
        date: clock.now,
        moduleId: "",
        action: `${name} completed. ${summary}`.slice(0, 1000),
        status: "Completed",
        approvalRef: "",
      },
      ...state.actionLog,
    ],
  };
}

/** The free text held in tasks and automation records, for the secrets and injection checks. */
export function automationText(state: AppState): string {
  return [
    ...state.tasks.map((t) => t.title),
    ...state.templates.map((t) => t.title),
    ...state.automationLog.map((e) => e.summary),
    ...state.reviews.map((r) => r.summary),
    ...state.memoryFiles.map((f) => f.body),
  ].join("\n");
}