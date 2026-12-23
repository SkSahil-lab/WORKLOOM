/**
 * Workflow definitions: the fixed action catalogue, the starter templates and the functions
 * that save a workflow. Saving a changed workflow raises its version and cancels every
 * approval that was given for the earlier version.
 */
import { sensitiveMessage } from "@/lib/poa/guards";
import { isoDate } from "./dates";
import type { AppState } from "@/lib/poa/schema";

import { sourceName } from "./adapters";
import type {
  ActionType,
  AuditEvent,
  Condition,
  ConditionType,
  LoomState,
  RiskClass,
  RiskLevel,
  Schedule,
  Workflow,
  WorkflowAction,
  WorkflowStatus,
} from "./schema";

export type Clock = { now: string; newId: () => string };
export type LoomResult = { ok: true; state: AppState } | { ok: false; error: string };

export type ActionDef = {
  type: ActionType;
  label: string;
  /** The source this step writes to, or empty for a step that stays inside this app. */
  sourceId: string;
  /** The scope the source must have granted. Empty for local steps. */
  scope: string;
  riskClass: RiskClass;
  risk: RiskLevel;
  permission: string;
  blurb: string;
  destination: string;
  text: string;
  /** The step as the end of the sentence "WORKLOOM would ...". */
  plain: string;
  /** Whether the step can be taken back, and by whom. */
  undoable: Undoable;
  undo: string;
};

/** "none": nothing changes that needs undoing. "manual": only by hand, at the destination. */
export type Undoable = "none" | "yes" | "manual" | "no";

export const ACTIONS: Record<ActionType, ActionDef> = {
  "local.digest": {
    type: "local.digest",
    label: "Compile a digest in this app",
    sourceId: "",
    scope: "",
    riskClass: "local",
    risk: "low",
    permission: "Read matched records",
    blurb: "Groups the matched records by workstream and saves the text with the run.",
    destination: "This app · run output",
    text: "Summarise the matched work by workstream.",
    plain: "put together a summary inside WORKLOOM",
    undoable: "none",
    undo: "Nothing to undo. It only saves text with the run.",
  },
  "local.task": {
    type: "local.task",
    label: "Add a task in this app",
    sourceId: "",
    scope: "",
    riskClass: "local",
    risk: "low",
    permission: "Add one task to your task list",
    blurb: "Adds one task to your own list, at most once per schedule period.",
    destination: "This app · Tasks",
    text: "Review the items this workflow found",
    plain: "add one task to your own list",
    undoable: "yes",
    undo: "Yes. Delete the task from your list.",
  },
  "local.report": {
    type: "local.report",
    label: "Write a report in this app",
    sourceId: "",
    scope: "",
    riskClass: "local",
    risk: "low",
    permission: "Read run history and matched records",
    blurb: "Builds a report from run history and saves the text with the run.",
    destination: "This app · run output",
    text: "week",
    plain: "write a report inside WORKLOOM",
    undoable: "none",
    undo: "Nothing to undo. It only saves text with the run.",
  },
  "notion.update_page": {
    type: "notion.update_page",
    label: "Update a Notion page",
    sourceId: "notion",
    scope: "notion.write.pages",
    riskClass: "external_write",
    risk: "medium",
    permission: "Notion · update pages",
    blurb: "Would write to a page outside this app. Simulated in this demo.",
    destination: "Notion · Projects · status update",
    text: "Post a short status update listing the open items for each matched project.",
    plain: "update a page in Notion",
    undoable: "manual",
    undo: "Not from WORKLOOM. You would restore the earlier wording in Notion yourself.",
  },
  "github.comment": {
    type: "github.comment",
    label: "Comment on a GitHub issue",
    sourceId: "github",
    scope: "github.write.comments",
    riskClass: "public",
    risk: "medium",
    permission: "GitHub · write comments",
    blurb: "Would post a comment others can read. Simulated in this demo.",
    destination: "GitHub · demo-org/storefront · issue comment",
    text: "Ask whether this issue is still needed.",
    plain: "post a comment on a GitHub issue",
    undoable: "manual",
    undo: "Not from WORKLOOM. You could delete the comment on GitHub yourself, but people may already have read it.",
  },
  "github.close_stale": {
    type: "github.close_stale",
    label: "Close stale GitHub issues",
    sourceId: "github",
    scope: "github.write.issues",
    riskClass: "destructive",
    risk: "high",
    permission: "GitHub · close and edit issues",
    blurb: "Would close issues for everyone. Simulated in this demo.",
    destination: "GitHub · demo-org/storefront · issues",
    text: "Close each matched issue with a note that it went quiet.",
    plain: "close issues on GitHub",
    undoable: "manual",
    undo: "Not from WORKLOOM. Each issue would have to be reopened on GitHub by hand.",
  },
  "obsidian.append": {
    type: "obsidian.append",
    label: "Append to a note in a folder",
    sourceId: "obsidian",
    scope: "obsidian.write",
    riskClass: "external_write",
    risk: "low",
    permission: "Local folder · append to notes",
    blurb: "Would change a file outside this app. Simulated in this demo.",
    destination: "Obsidian · Daily/ today's note",
    text: "Append the digest under a “WORKLOOM” heading.",
    plain: "add text to a note in your folder",
    undoable: "manual",
    undo: "Not from WORKLOOM. You would remove the added text from the note yourself.",
  },
  "message.send": {
    type: "message.send",
    label: "Send a message or email",
    sourceId: "",
    scope: "",
    riskClass: "public",
    risk: "high",
    permission: "Send a message as you",
    blurb: "Would send words to another person. Simulated in this demo; no channel is connected.",
    destination: "Email · recipient chosen at approval",
    text: "A short, polite follow-up that names the overdue item.",
    plain: "send a message to another person",
    undoable: "no",
    undo: "No. A sent message cannot be taken back.",
  },
};

/** Anything that is not a change inside this app needs the owner's approval of the exact payload. */
export function requiresApproval(riskClass: RiskClass): boolean {
  return riskClass !== "local";
}

export const RISK_CLASS_LABEL: Record<RiskClass, string> = {
  local: "Inside this app",
  external_write: "Writes outside this app",
  public: "Visible to other people",
  financial: "Moves money",
  destructive: "Removes or closes something",
  permission_change: "Changes who can access something",
};

export const CONDITIONS: Record<
  ConditionType,
  { label: string; value: "none" | "number" | "text" | "source" | "kind"; hint: string }
> = {
  source_is: { label: "Comes from source", value: "source", hint: "Only records from one source." },
  kind_is: { label: "Is a", value: "kind", hint: "Project, task, decision or activity." },
  workstream_contains: {
    label: "Workstream contains",
    value: "text",
    hint: "Part of a project or workstream name.",
  },
  open_only: {
    label: "Is still open",
    value: "none",
    hint: "Leaves out finished and informational records.",
  },
  overdue: { label: "Is overdue", value: "none", hint: "Open, with a due date before today." },
  due_within_days: {
    label: "Due within (days)",
    value: "number",
    hint: "Open and due within this many days, overdue included.",
  },
  updated_within_days: {
    label: "Changed within (days)",
    value: "number",
    hint: "Changed in the last so many days.",
  },
  stale_days: {
    label: "Not changed for (days)",
    value: "number",
    hint: "Open and untouched for at least this long.",
  },
};

export const SCHEDULE_LABEL: Record<Schedule, string> = {
  daily: "Every day",
  weekdays: "Weekdays",
  weekly: "Once a week",
  monthly: "Once a month",
};

type TemplateDef = {
  id: string;
  name: string;
  description: string;
  trigger: Workflow["trigger"];
  conditions: { type: ConditionType; value: string }[];
  actions: { type: ActionType; text?: string; destination?: string }[];
  expectedOutcome: string;
  baselineMinutes: number;
};

export const TEMPLATES: readonly TemplateDef[] = [
  {
    id: "daily-digest",
    name: "Daily project digest",
    description: "Open work across every linked source, grouped by workstream, ready each morning.",
    trigger: { type: "schedule", schedule: "weekdays", time: "08:30", sourceId: "" },
    conditions: [{ type: "open_only", value: "" }],
    actions: [{ type: "local.digest" }],
    expectedOutcome: "One digest of open work per weekday, saved with the run.",
    baselineMinutes: 10,
  },
  {
    id: "deadline-scan",
    name: "Task and deadline scan",
    description: "Finds tasks that are overdue or due in the next three days.",
    trigger: { type: "schedule", schedule: "daily", time: "09:00", sourceId: "" },
    conditions: [
      { type: "kind_is", value: "task" },
      { type: "due_within_days", value: "3" },
    ],
    actions: [
      { type: "local.digest", text: "List what is overdue or due within three days." },
      { type: "local.task", text: "Review tasks that are overdue or due soon" },
    ],
    expectedOutcome:
      "A short list of deadlines and one review task, only on days something is due.",
    baselineMinutes: 5,
  },
  {
    id: "github-summary",
    name: "New GitHub activity summary",
    description: "Summarises the last week of pull requests, issues and builds when GitHub syncs.",
    trigger: { type: "source_event", schedule: "daily", time: "09:00", sourceId: "github" },
    conditions: [
      { type: "source_is", value: "github" },
      { type: "updated_within_days", value: "7" },
    ],
    actions: [
      { type: "local.digest", text: "Summarise repository activity from the last 7 days." },
    ],
    expectedOutcome: "A summary each time GitHub syncs, saved with the run.",
    baselineMinutes: 15,
  },
  {
    id: "notion-update",
    name: "Notion project update draft",
    description:
      "Drafts a status update for Notion projects that have gone quiet, then waits for approval.",
    trigger: { type: "schedule", schedule: "weekly", time: "16:00", sourceId: "" },
    conditions: [
      { type: "source_is", value: "notion" },
      { type: "kind_is", value: "project" },
      { type: "stale_days", value: "7" },
    ],
    actions: [{ type: "notion.update_page" }],
    expectedOutcome:
      "A drafted status update waiting in the Approval Centre. Nothing is written without approval.",
    baselineMinutes: 20,
  },
  {
    id: "follow-up",
    name: "Recurring follow-up reminder",
    description:
      "Finds overdue items and prepares a follow-up for each. Sending always needs approval.",
    trigger: { type: "schedule", schedule: "weekdays", time: "10:00", sourceId: "" },
    conditions: [
      { type: "kind_is", value: "task" },
      { type: "overdue", value: "" },
    ],
    actions: [
      { type: "local.task", text: "Send follow-ups for overdue items" },
      { type: "message.send" },
    ],
    expectedOutcome: "A reminder task, plus a drafted follow-up that waits for approval.",
    baselineMinutes: 12,
  },
  {
    id: "weekly-review",
    name: "Weekly review",
    description: "Runs, approvals, open work and bottlenecks from the last seven days.",
    trigger: { type: "schedule", schedule: "weekly", time: "17:00", sourceId: "" },
    conditions: [],
    actions: [{ type: "local.report", text: "week" }],
    expectedOutcome: "A weekly operations review, saved with the run.",
    baselineMinutes: 30,
  },
  {
    id: "monthly-impact",
    name: "Monthly impact report",
    description:
      "What ran, what failed, and estimated against recorded time saved for the last 30 days.",
    trigger: { type: "schedule", schedule: "monthly", time: "09:00", sourceId: "" },
    conditions: [],
    actions: [{ type: "local.report", text: "month" }],
    expectedOutcome: "A monthly impact report, saved with the run.",
    baselineMinutes: 45,
  },
];

export function templateDef(id: string): TemplateDef | undefined {
  return TEMPLATES.find((t) => t.id === id);
}

/** A new, unsaved draft built from a template. `ids` supplies the step ids. */
export function fromTemplate(templateId: string, ids: () => string, now: string): Workflow | null {
  const t = templateDef(templateId);
  if (!t) return null;
  return {
    id: ids(),
    name: t.name,
    description: t.description,
    templateId: t.id,
    trigger: { ...t.trigger },
    conditions: t.conditions.map((c) => ({ id: ids(), type: c.type, value: c.value })),
    actions: t.actions.map((a) => {
      const def = ACTIONS[a.type];
      return {
        id: ids(),
        type: a.type,
        destination: a.destination ?? def.destination,
        text: a.text ?? def.text,
      };
    }),
    expectedOutcome: t.expectedOutcome,
    baselineMinutes: t.baselineMinutes,
    status: "draft",
    version: 1,
    lastPeriod: "",
    createdAt: now,
    updatedAt: now,
  };
}

export function blankWorkflow(ids: () => string, now: string): Workflow {
  return {
    id: ids(),
    name: "",
    description: "",
    templateId: "",
    trigger: { type: "manual", schedule: "daily", time: "09:00", sourceId: "" },
    conditions: [],
    actions: [
      {
        id: ids(),
        type: "local.digest",
        destination: ACTIONS["local.digest"].destination,
        text: ACTIONS["local.digest"].text,
      },
    ],
    expectedOutcome: "",
    baselineMinutes: 0,
    status: "draft",
    version: 1,
    lastPeriod: "",
    createdAt: now,
    updatedAt: now,
  };
}

export function newAction(type: ActionType, ids: () => string): WorkflowAction {
  const def = ACTIONS[type];
  return { id: ids(), type, destination: def.destination, text: def.text };
}

export function newCondition(type: ConditionType, ids: () => string): Condition {
  const kind = CONDITIONS[type].value;
  const value =
    kind === "number" ? "7" : kind === "source" ? "local" : kind === "kind" ? "task" : "";
  return { id: ids(), type, value };
}

/** The sources a workflow depends on: named in a condition, written to by a step, or its trigger. */
export function neededSources(wf: Workflow): string[] {
  const ids = new Set<string>();
  for (const c of wf.conditions) if (c.type === "source_is" && c.value !== "") ids.add(c.value);
  for (const a of wf.actions)
    if (ACTIONS[a.type].sourceId !== "") ids.add(ACTIONS[a.type].sourceId);
  if (wf.trigger.type === "source_event" && wf.trigger.sourceId !== "")
    ids.add(wf.trigger.sourceId);
  return [...ids];
}

/** Every permission a workflow uses, in plain words, with whether the step needs approval. */
export function permissionsFor(
  wf: Workflow,
): { label: string; approval: boolean; risk: RiskLevel }[] {
  const seen = new Set<string>();
  const out: { label: string; approval: boolean; risk: RiskLevel }[] = [];
  for (const id of neededSources(wf)) {
    const label = `${sourceName(id)} · read`;
    if (!seen.has(label)) {
      seen.add(label);
      out.push({ label, approval: false, risk: "low" });
    }
  }
  for (const a of wf.actions) {
    const def = ACTIONS[a.type];
    if (seen.has(def.permission)) continue;
    seen.add(def.permission);
    out.push({ label: def.permission, approval: requiresApproval(def.riskClass), risk: def.risk });
  }
  return out;
}

export function needsApproval(wf: Workflow): boolean {
  return wf.actions.some((a) => requiresApproval(ACTIONS[a.type].riskClass));
}

export function describeTrigger(wf: Workflow): string {
  const t = wf.trigger;
  if (t.type === "manual") return "Only when you press Run";
  if (t.type === "source_event") return `When ${sourceName(t.sourceId || "local")} syncs`;
  return `${SCHEDULE_LABEL[t.schedule]} after ${t.time}, while the app is open`;
}

/** The schedule period a moment falls in, or empty when the schedule does not run that day. */
export function loomPeriod(schedule: Schedule, date: Date): string {
  if (schedule === "monthly") return isoDate(date).slice(0, 7);
  if (schedule === "weekly") {
    const monday = new Date(date);
    monday.setDate(date.getDate() - ((date.getDay() + 6) % 7));
    return `week-of-${isoDate(monday)}`;
  }
  if (schedule === "weekdays" && (date.getDay() === 0 || date.getDay() === 6)) return "";
  return isoDate(date);
}

export function withAudit(
  loom: LoomState,
  clock: Clock,
  kind: string,
  summary: string,
  ref: string,
): LoomState {
  const event: AuditEvent = {
    id: clock.newId(),
    at: clock.now,
    kind,
    summary: summary.slice(0, 500),
    ref,
  };
  return { ...loom, audit: [event, ...loom.audit].slice(0, 600) };
}

function definitionOf(wf: Workflow): string {
  return JSON.stringify([wf.name, wf.trigger, wf.conditions, wf.actions]);
}

/**
 * Saves a new or edited workflow. A change to its name, trigger, conditions or steps raises
 * the version, and approvals given for the earlier version stop counting.
 */
export function saveWorkflow(state: AppState, draft: Workflow, clock: Clock): LoomResult {
  const name = draft.name.trim();
  if (name.length === 0) return { ok: false, error: "Give the workflow a name." };
  if (draft.actions.length === 0) return { ok: false, error: "Add at least one action." };
  if (!/^\d{2}:\d{2}$/.test(draft.trigger.time))
    return { ok: false, error: "Enter the time as HH:MM." };
  if (draft.trigger.type === "source_event" && draft.trigger.sourceId === "")
    return { ok: false, error: "Choose the source whose sync starts this workflow." };
  for (const c of draft.conditions) {
    if (CONDITIONS[c.type].value === "number" && !/^\d{1,3}$/.test(c.value.trim()))
      return { ok: false, error: `“${CONDITIONS[c.type].label}” needs a whole number of days.` };
  }
  const sensitive = sensitiveMessage([
    name,
    draft.description,
    draft.expectedOutcome,
    ...draft.actions.flatMap((a) => [a.destination, a.text]),
    ...draft.conditions.map((c) => c.value),
  ]);
  if (sensitive) return { ok: false, error: sensitive };

  const existing = state.loom.workflows.find((w) => w.id === draft.id);
  const cleaned: Workflow = {
    ...draft,
    name,
    conditions: draft.conditions.map((c) => ({ ...c, value: c.value.trim() })),
  };
  if (!existing) {
    const created: Workflow = {
      ...cleaned,
      version: 1,
      createdAt: clock.now,
      updatedAt: clock.now,
    };
    const loom = withAudit(
      { ...state.loom, workflows: [created, ...state.loom.workflows] },
      clock,
      "workflow.created",
      `Workflow created: ${name} (${created.status}).`,
      created.id,
    );
    return { ok: true, state: { ...state, loom } };
  }
  const changed = definitionOf(existing) !== definitionOf(cleaned);
  const next: Workflow = {
    ...cleaned,
    version: changed ? existing.version + 1 : existing.version,
    lastPeriod: existing.lastPeriod,
    createdAt: existing.createdAt,
    updatedAt: clock.now,
  };
  let loom: LoomState = {
    ...state.loom,
    workflows: state.loom.workflows.map((w) => (w.id === next.id ? next : w)),
  };
  if (changed)
    loom = invalidateApprovals(
      loom,
      next.id,
      `The workflow changed (version ${existing.version} to ${next.version}), so this approval no longer matches.`,
      clock,
    );
  loom = withAudit(
    loom,
    clock,
    "workflow.saved",
    changed
      ? `Workflow changed: ${name} is now version ${next.version}.`
      : `Workflow details saved: ${name}.`,
    next.id,
  );
  return { ok: true, state: { ...state, loom } };
}

/** Cancels open approvals for a workflow and releases the run steps that were waiting on them. */
export function invalidateApprovals(
  loom: LoomState,
  workflowId: string,
  note: string,
  clock: Clock,
): LoomState {
  const hit = loom.approvals.filter(
    (a) => a.workflowId === workflowId && (a.status === "pending" || a.status === "approved"),
  );
  if (hit.length === 0) return loom;
  const numbers = new Set(hit.map((a) => a.number));
  let next: LoomState = {
    ...loom,
    approvals: loom.approvals.map((a) =>
      numbers.has(a.number)
        ? { ...a, status: "invalidated" as const, note, decidedAt: clock.now }
        : a,
    ),
    runs: loom.runs.map((r) => {
      if (!r.steps.some((s) => s.approvalNumber !== null && numbers.has(s.approvalNumber)))
        return r;
      const steps = r.steps.map((s) =>
        s.approvalNumber !== null &&
        numbers.has(s.approvalNumber) &&
        s.status === "awaiting_approval"
          ? {
              ...s,
              status: "skipped" as const,
              detail: "Not performed: the approval was cancelled because the workflow changed.",
            }
          : s,
      );
      return { ...r, steps, status: runStatus(steps), finishedAt: clock.now };
    }),
  };
  for (const a of hit) {
    next = withAudit(
      next,
      clock,
      "approval.invalidated",
      `Approval W${a.number} invalidated. ${note}`,
      a.id,
    );
  }
  return next;
}

export function runStatus(
  steps: { status: string }[],
): "success" | "failed" | "awaiting_approval" | "skipped" {
  if (steps.some((s) => s.status === "awaiting_approval")) return "awaiting_approval";
  if (steps.some((s) => s.status === "failed")) return "failed";
  if (steps.some((s) => s.status === "local_done" || s.status === "simulated")) return "success";
  return "skipped";
}

export function setWorkflowStatus(
  state: AppState,
  id: string,
  status: WorkflowStatus,
  clock: Clock,
): LoomResult {
  const wf = state.loom.workflows.find((w) => w.id === id);
  if (!wf) return { ok: false, error: "That workflow no longer exists." };
  const loom = withAudit(
    {
      ...state.loom,
      workflows: state.loom.workflows.map((w) =>
        w.id === id ? { ...w, status, updatedAt: clock.now } : w,
      ),
    },
    clock,
    `workflow.${status}`,
    `Workflow ${status === "active" ? "switched on" : status === "paused" ? "paused" : "moved to draft"}: ${wf.name}.`,
    id,
  );
  return { ok: true, state: { ...state, loom } };
}

export function deleteWorkflow(state: AppState, id: string, clock: Clock): LoomResult {
  const wf = state.loom.workflows.find((w) => w.id === id);
  if (!wf) return { ok: false, error: "That workflow no longer exists." };
  let loom = invalidateApprovals(state.loom, id, "The workflow was deleted.", clock);
  loom = withAudit(
    { ...loom, workflows: loom.workflows.filter((w) => w.id !== id) },
    clock,
    "workflow.deleted",
    `Workflow deleted: ${wf.name}. Its run history is kept.`,
    id,
  );
  return { ok: true, state: { ...state, loom } };
}