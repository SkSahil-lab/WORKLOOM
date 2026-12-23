/**
 * Runs workflows. Steps that stay inside this app are performed for real. Every other step
 * waits for the owner's approval of its exact payload and is then SIMULATED: this build has
 * no code path that writes to Notion, GitHub, a folder, email or anything else outside the app.
 */
import { isoDate } from "./dates";
import type { AppState } from "@/lib/poa/schema";

import {
  collectRecords,
  daysAgo,
  sourceConn,
  sourceName,
  sourceUsable,
  STATE_LABEL,
  type WorkRecord,
} from "./adapters";
import { aggregate, reportText } from "./reports";
import type {
  Condition,
  LoomApproval,
  LoomRun,
  LoomState,
  LoomTrigger,
  RunStep,
  Workflow,
  WorkflowAction,
} from "./schema";
import {
  ACTIONS,
  loomPeriod,
  neededSources,
  requiresApproval,
  runStatus,
  withAudit,
  type Clock,
} from "./workflows";

/** External writes are never live in this build. The UI reads this to label every run. */
export const LIVE_EXTERNAL_WRITES = false;

export type EngineResult =
  { ok: true; state: AppState; run?: LoomRun } | { ok: false; error: string; state?: AppState };

function matches(record: WorkRecord, c: Condition, now: Date): boolean {
  const today = isoDate(now);
  const n = Number(c.value);
  const open = record.status === "open" || record.status === "blocked";
  switch (c.type) {
    case "source_is":
      return record.sourceId === c.value;
    case "kind_is":
      return record.kind === c.value;
    case "workstream_contains":
      return record.workstream.toLowerCase().includes(c.value.toLowerCase());
    case "open_only":
      return open;
    case "overdue":
      return open && record.due !== "" && record.due < today;
    case "due_within_days": {
      if (!open || record.due === "") return false;
      const limit = isoDate(new Date(now.getTime() + n * 86_400_000));
      return record.due <= limit;
    }
    case "updated_within_days": {
      const age = daysAgo(record.at, now);
      return age !== null && age <= n;
    }
    case "stale_days": {
      const age = daysAgo(record.at, now);
      return open && age !== null && age >= n;
    }
  }
}

/** The records a workflow acts on: those that pass every condition. Its own run records are left out. */
export function matchRecords(state: AppState, wf: Workflow, now: Date): WorkRecord[] {
  return collectRecords(state, now)
    .filter((r) => !r.id.startsWith("local:run:"))
    .filter((r) => wf.conditions.every((c) => matches(r, c, now)));
}

/** A short, stable fingerprint of a payload. Any change to the text changes it. */
export function fingerprint(textValue: string): string {
  let a = 0x811c9dc5;
  let b = 0x1b873593;
  for (let i = 0; i < textValue.length; i += 1) {
    const code = textValue.charCodeAt(i);
    a = Math.imul(a ^ code, 0x01000193) >>> 0;
    b = Math.imul(b ^ (code + i), 0x85ebca6b) >>> 0;
  }
  return a.toString(16).padStart(8, "0") + b.toString(16).padStart(8, "0");
}

/** The exact thing an external step would send. It contains no time, so equal content gives an equal fingerprint. */
export function buildPayload(wf: Workflow, action: WorkflowAction, matched: WorkRecord[]): string {
  return JSON.stringify(
    {
      mode: "simulated",
      action: action.type,
      destination: action.destination,
      workflow: { id: wf.id, name: wf.name, version: wf.version },
      instruction: action.text,
      records: matched.slice(0, 25).map((r) => ({
        id: r.id,
        title: r.title,
        source: r.sourceId,
        status: r.status,
        due: r.due,
      })),
    },
    null,
    2,
  );
}

function previewOf(action: WorkflowAction, matched: WorkRecord[]): string {
  const lines = matched.slice(0, 25).map((r) => `- ${r.title}${r.due ? ` (due ${r.due})` : ""}`);
  return [`To: ${action.destination}`, "", action.text, "", ...lines].join("\n").slice(0, 4000);
}

export function digestText(matched: WorkRecord[]): string {
  if (matched.length === 0) return "Nothing matched.";
  const groups = new Map<string, WorkRecord[]>();
  for (const r of matched) groups.set(r.workstream, [...(groups.get(r.workstream) ?? []), r]);
  const out: string[] = [];
  for (const [name, rows] of groups) {
    out.push(`${name} (${rows.length})`);
    for (const r of rows.slice(0, 12)) {
      out.push(
        `  - [${r.status}] ${r.title}${r.due ? ` · due ${r.due}` : ""} · ${sourceName(r.sourceId)}${r.demo ? " (DEMO)" : ""}`,
      );
    }
    if (rows.length > 12) out.push(`  … and ${rows.length - 12} more`);
  }
  return out.join("\n");
}

function failedRun(
  wf: Workflow,
  trigger: LoomTrigger,
  clock: Clock,
  error: string,
  guidance: string,
): LoomRun {
  return {
    id: clock.newId(),
    workflowId: wf.id,
    workflowName: wf.name,
    workflowVersion: wf.version,
    trigger,
    startedAt: clock.now,
    finishedAt: clock.now,
    status: "failed",
    matched: 0,
    usedDemoData: false,
    simulated: false,
    steps: [],
    output: "",
    error,
    guidance,
    estimateMinutes: wf.baselineMinutes,
    measuredMinutes: null,
  };
}

function storeRun(state: AppState, loom: LoomState, run: LoomRun, clock: Clock): AppState {
  const summary =
    run.status === "failed"
      ? `Run failed: ${run.workflowName}. ${run.error}`
      : run.status === "awaiting_approval"
        ? `Run paused for approval: ${run.workflowName}.`
        : run.status === "skipped"
          ? `Run skipped: ${run.workflowName}. Nothing matched.`
          : `Run finished: ${run.workflowName}${run.simulated ? " (simulated steps)" : ""}.`;
  const next = withAudit(
    { ...loom, runs: [run, ...loom.runs].slice(0, 500) },
    clock,
    `run.${run.status}`,
    summary,
    run.id,
  );
  return { ...state, loom: next };
}

/**
 * Runs one workflow now. Local steps happen; external steps create an approval request for
 * their exact payload and stop there.
 */
export function runWorkflow(
  state: AppState,
  workflowId: string,
  trigger: LoomTrigger,
  clock: Clock,
): EngineResult {
  const wf = state.loom.workflows.find((w) => w.id === workflowId);
  if (!wf) return { ok: false, error: "That workflow no longer exists." };
  const now = new Date(clock.now);

  for (const id of neededSources(wf)) {
    const conn = sourceConn(state, id);
    if (!sourceUsable(conn)) {
      const run = failedRun(
        wf,
        trigger,
        clock,
        `${sourceName(id)} is “${STATE_LABEL[conn.state]}”.`,
        `Open Integrations, ${conn.state === "not_connected" ? "link" : "reconnect"} ${sourceName(id)}, then press Retry.`,
      );
      return { ok: true, state: storeRun(state, state.loom, run, clock), run };
    }
  }
  for (const a of wf.actions) {
    const def = ACTIONS[a.type];
    if (def.scope !== "" && !sourceConn(state, def.sourceId).scopes.includes(def.scope)) {
      const run = failedRun(
        wf,
        trigger,
        clock,
        `${sourceName(def.sourceId)} has not been given “${def.permission}”.`,
        `Open Integrations, review permissions for ${sourceName(def.sourceId)}, grant it, then press Retry.`,
      );
      return { ok: true, state: storeRun(state, state.loom, run, clock), run };
    }
  }

  const matched = matchRecords(state, wf, now);
  const base: LoomRun = {
    ...failedRun(wf, trigger, clock, "", ""),
    status: "skipped",
    matched: matched.length,
    usedDemoData: matched.some((r) => r.demo),
  };
  if (wf.conditions.length > 0 && matched.length === 0) {
    const run: LoomRun = {
      ...base,
      output: "No records matched the conditions, so nothing was done.",
    };
    return { ok: true, state: storeRun(state, state.loom, run, clock), run };
  }

  let next = state;
  let loom = state.loom;
  const steps: RunStep[] = [];
  const output: string[] = [];
  const period =
    wf.trigger.type === "schedule"
      ? loomPeriod(wf.trigger.schedule, now) || isoDate(now)
      : isoDate(now);

  for (const action of wf.actions) {
    const def = ACTIONS[action.type];
    if (!requiresApproval(def.riskClass)) {
      if (action.type === "local.digest") {
        output.push(`${action.text}\n${digestText(matched)}`);
        steps.push({
          actionId: action.id,
          type: action.type,
          status: "local_done",
          detail: `Digest of ${matched.length} record${matched.length === 1 ? "" : "s"} saved with this run.`,
          approvalNumber: null,
        });
      } else if (action.type === "local.report") {
        const range =
          action.text.trim() === "month" ? "month" : action.text.trim() === "day" ? "day" : "week";
        output.push(reportText(aggregate({ ...next, loom }, range, now)));
        steps.push({
          actionId: action.id,
          type: action.type,
          status: "local_done",
          detail: `Report for the last ${range} saved with this run.`,
          approvalNumber: null,
        });
      } else {
        const origin = `loom:${wf.id}:${action.id}:${period}`;
        if (next.tasks.some((t) => t.origin === origin)) {
          steps.push({
            actionId: action.id,
            type: action.type,
            status: "skipped",
            detail: "A task for this period already exists, so no second one was added.",
            approvalNumber: null,
          });
        } else {
          const title = `${action.text.trim() || def.text} (${matched.length})`.slice(0, 300);
          next = {
            ...next,
            tasks: [
              {
                id: clock.newId(),
                title,
                moduleId: "",
                dueDate: isoDate(now),
                done: false,
                doneAt: "",
                createdAt: clock.now,
                origin,
                needsApproval: false,
                proposalId: null,
              },
              ...next.tasks,
            ],
          };
          steps.push({
            actionId: action.id,
            type: action.type,
            status: "local_done",
            detail: `Added the task “${title}” to your list.`,
            approvalNumber: null,
          });
        }
      }
      continue;
    }
    const payload = buildPayload(wf, action, matched);
    const print = fingerprint(payload);
    const waiting = loom.approvals.find(
      (a) =>
        a.workflowId === wf.id &&
        a.actionId === action.id &&
        a.fingerprint === print &&
        (a.status === "pending" || a.status === "approved"),
    );
    if (waiting) {
      steps.push({
        actionId: action.id,
        type: action.type,
        status: "skipped",
        detail: `Same payload as approval W${waiting.number}, which is ${waiting.status}. No second request was made.`,
        approvalNumber: null,
      });
      continue;
    }
    const approval: LoomApproval = {
      id: clock.newId(),
      number: loom.nextApprovalNumber,
      workflowId: wf.id,
      workflowName: wf.name,
      workflowVersion: wf.version,
      actionId: action.id,
      actionType: action.type,
      destination: action.destination,
      permission: def.permission,
      riskClass: def.riskClass,
      risk: def.risk,
      payload,
      fingerprint: print,
      affected: matched
        .slice(0, 25)
        .map((r) =>
          `${r.title} · ${sourceName(r.sourceId)}${r.demo ? " (DEMO)" : ""}`.slice(0, 300),
        ),
      preview: previewOf(action, matched),
      status: "pending",
      note: "",
      runId: base.id,
      createdAt: clock.now,
      decidedAt: "",
    };
    loom = withAudit(
      {
        ...loom,
        approvals: [approval, ...loom.approvals].slice(0, 500),
        nextApprovalNumber: loom.nextApprovalNumber + 1,
      },
      clock,
      "approval.requested",
      `Approval W${approval.number} requested: ${def.label} for ${wf.name}.`,
      approval.id,
    );
    steps.push({
      actionId: action.id,
      type: action.type,
      status: "awaiting_approval",
      detail: `Waiting for approval W${approval.number}. Nothing has been sent.`,
      approvalNumber: approval.number,
    });
  }

  const run: LoomRun = {
    ...base,
    steps,
    status: runStatus(steps),
    output: output.join("\n\n").slice(0, 8000),
  };
  return { ok: true, state: storeRun(next, loom, run, clock), run };
}

export function approvalCommand(number: number): string {
  return `approve W${number}`;
}

/** Why an approval can no longer be used, or null when it still matches its workflow and payload. */
export function approvalProblem(state: AppState, approval: LoomApproval): string | null {
  const wf = state.loom.workflows.find((w) => w.id === approval.workflowId);
  if (!wf) return "The workflow no longer exists.";
  if (wf.version !== approval.workflowVersion)
    return `The workflow is now version ${wf.version}; this approval was for version ${approval.workflowVersion}.`;
  if (!wf.actions.some((a) => a.id === approval.actionId))
    return "The step was removed from the workflow.";
  if (fingerprint(approval.payload) !== approval.fingerprint)
    return "The payload no longer matches what was shown for approval.";
  return null;
}

function setApproval(loom: LoomState, id: string, patch: Partial<LoomApproval>): LoomState {
  return { ...loom, approvals: loom.approvals.map((a) => (a.id === id ? { ...a, ...patch } : a)) };
}

function setStep(
  loom: LoomState,
  approval: LoomApproval,
  status: RunStep["status"],
  detail: string,
  clock: Clock,
): LoomState {
  return {
    ...loom,
    runs: loom.runs.map((r) => {
      if (r.id !== approval.runId) return r;
      const steps = r.steps.map((s) =>
        s.approvalNumber === approval.number ? { ...s, status, detail } : s,
      );
      return {
        ...r,
        steps,
        status: runStatus(steps),
        simulated: steps.some((s) => s.status === "simulated"),
        finishedAt: clock.now,
      };
    }),
  };
}

function invalidate(
  state: AppState,
  approval: LoomApproval,
  problem: string,
  clock: Clock,
): AppState {
  let loom = setApproval(state.loom, approval.id, {
    status: "invalidated",
    note: problem,
    decidedAt: clock.now,
  });
  loom = setStep(
    loom,
    approval,
    "skipped",
    `Not performed: approval W${approval.number} was invalidated.`,
    clock,
  );
  loom = withAudit(
    loom,
    clock,
    "approval.invalidated",
    `Approval W${approval.number} invalidated. ${problem}`,
    approval.id,
  );
  return { ...state, loom };
}

/**
 * Records the owner's approval. Only the exact typed phrase counts, and only while the
 * workflow version and payload are the ones that were shown. Approving performs nothing.
 */
export function approveAction(
  state: AppState,
  approvalId: string,
  typed: string,
  clock: Clock,
): EngineResult {
  const approval = state.loom.approvals.find((a) => a.id === approvalId);
  if (!approval) return { ok: false, error: "That approval request no longer exists." };
  if (approval.status !== "pending")
    return { ok: false, error: `Approval W${approval.number} is ${approval.status}, not pending.` };
  const problem = approvalProblem(state, approval);
  if (problem)
    return {
      ok: false,
      error: `${problem} The request was cancelled; run the workflow again.`,
      state: invalidate(state, approval, problem, clock),
    };
  if (typed !== approvalCommand(approval.number))
    return {
      ok: false,
      error: `Type exactly “${approvalCommand(approval.number)}”. Nothing else approves it.`,
    };
  let loom = setApproval(state.loom, approval.id, { status: "approved", decidedAt: clock.now });
  loom = withAudit(
    loom,
    clock,
    "approval.approved",
    `Approval W${approval.number} recorded for ${approval.workflowName}. Nothing was performed.`,
    approval.id,
  );
  return { ok: true, state: { ...state, loom } };
}

export function rejectAction(
  state: AppState,
  approvalId: string,
  reason: string,
  clock: Clock,
): EngineResult {
  const approval = state.loom.approvals.find((a) => a.id === approvalId);
  if (!approval) return { ok: false, error: "That approval request no longer exists." };
  if (approval.status !== "pending" && approval.status !== "approved")
    return { ok: false, error: `Approval W${approval.number} is already ${approval.status}.` };
  const note = reason.trim().slice(0, 400) || "Rejected by you.";
  let loom = setApproval(state.loom, approval.id, {
    status: "rejected",
    note,
    decidedAt: clock.now,
  });
  loom = setStep(
    loom,
    approval,
    "rejected",
    `Not performed: you rejected approval W${approval.number}.`,
    clock,
  );
  loom = withAudit(
    loom,
    clock,
    "approval.rejected",
    `Approval W${approval.number} rejected. ${note}`,
    approval.id,
  );
  return { ok: true, state: { ...state, loom } };
}

/**
 * Carries out an approved step. In this build that always means a simulation: the payload is
 * re-checked against its approval and the outcome is logged, but nothing leaves the app.
 */
export function executeApproved(state: AppState, approvalId: string, clock: Clock): EngineResult {
  const approval = state.loom.approvals.find((a) => a.id === approvalId);
  if (!approval) return { ok: false, error: "That approval request no longer exists." };
  if (approval.status !== "approved")
    return {
      ok: false,
      error: `Approval W${approval.number} is ${approval.status}. Only an approved action can run.`,
    };
  const problem = approvalProblem(state, approval);
  if (problem)
    return {
      ok: false,
      error: `${problem} Nothing was run.`,
      state: invalidate(state, approval, problem, clock),
    };
  const def = ACTIONS[approval.actionType];
  const detail = `Simulated only: “${def.label}” was not sent to ${approval.destination}. Payload fingerprint ${approval.fingerprint}.`;
  let loom = setApproval(state.loom, approval.id, { status: "executed", decidedAt: clock.now });
  loom = setStep(loom, approval, "simulated", detail, clock);
  loom = withAudit(
    loom,
    clock,
    "action.simulated",
    `Approval W${approval.number} used. ${detail}`,
    approval.id,
  );
  return { ok: true, state: { ...state, loom } };
}

/** Records how many minutes the owner says a run actually saved. This is the only source of "measured" time. */
export function recordMeasured(
  state: AppState,
  runId: string,
  minutes: number | null,
  clock: Clock,
): EngineResult {
  const run = state.loom.runs.find((r) => r.id === runId);
  if (!run) return { ok: false, error: "That run no longer exists." };
  if (run.status !== "success")
    return { ok: false, error: "Time saved can only be recorded for a successful run." };
  if (minutes !== null && (!Number.isInteger(minutes) || minutes < 0 || minutes > 600))
    return { ok: false, error: "Enter whole minutes from 0 to 600." };
  const loom = withAudit(
    {
      ...state.loom,
      runs: state.loom.runs.map((r) => (r.id === runId ? { ...r, measuredMinutes: minutes } : r)),
    },
    clock,
    "run.measured",
    minutes === null
      ? `Recorded time removed for a run of ${run.workflowName}.`
      : `You recorded ${minutes} min saved for a run of ${run.workflowName}.`,
    runId,
  );
  return { ok: true, state: { ...state, loom } };
}

/** Active scheduled workflows whose period has come round and whose time of day has passed. */
export function dueWorkflows(state: AppState, now: Date): Workflow[] {
  const hhmm = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  return state.loom.workflows.filter((wf) => {
    if (wf.status !== "active" || wf.trigger.type !== "schedule") return false;
    const period = loomPeriod(wf.trigger.schedule, now);
    return period !== "" && period !== wf.lastPeriod && hhmm >= wf.trigger.time;
  });
}

/** Runs what is due, once per period. Called only while the app is open. */
export function runDueWorkflows(state: AppState, now: Date, newId: () => string): AppState {
  let next = state;
  for (const wf of dueWorkflows(state, now)) {
    const result = runWorkflow(next, wf.id, "schedule", { now: now.toISOString(), newId });
    if (!result.ok) continue;
    const period = loomPeriod(wf.trigger.schedule, now);
    next = {
      ...result.state,
      loom: {
        ...result.state.loom,
        workflows: result.state.loom.workflows.map((w) =>
          w.id === wf.id ? { ...w, lastPeriod: period } : w,
        ),
      },
    };
  }
  return next;
}

/** When a scheduled workflow next becomes due, in words. */
export function nextDueText(wf: Workflow, now: Date): string {
  if (wf.status !== "active") return wf.status === "paused" ? "Paused" : "Draft";
  if (wf.trigger.type === "manual") return "Runs when you press Run";
  if (wf.trigger.type === "source_event")
    return `Runs when ${sourceName(wf.trigger.sourceId)} syncs`;
  const period = loomPeriod(wf.trigger.schedule, now);
  if (period !== "" && period !== wf.lastPeriod) return `Due today after ${wf.trigger.time}`;
  return wf.trigger.schedule === "monthly"
    ? "Next month"
    : wf.trigger.schedule === "weekly"
      ? "Next week"
      : "Next working day";
}