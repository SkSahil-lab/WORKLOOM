/**
 * WORKLOOM records. Everything here is saved inside the one local state object (`state.loom`).
 * There is deliberately no field anywhere that could hold a provider key, token or password.
 */
import { z } from "zod";

const text = (max: number) => z.string().max(max);

/** How a source is linked. Only the local workspace can be "connected" in this build. */
export const SOURCE_STATES = ["not_connected", "demo", "connected", "error", "revoked"] as const;
export type SourceState = (typeof SOURCE_STATES)[number];

export const sourceConnSchema = z.object({
  id: text(40),
  state: z.enum(SOURCE_STATES),
  /** Scope ids the owner agreed to when linking. Never credentials. */
  scopes: z.array(text(80)).max(20),
  lastSync: text(40),
});
export type SourceConn = z.infer<typeof sourceConnSchema>;

export const TRIGGER_TYPES = ["manual", "schedule", "source_event"] as const;
export type TriggerType = (typeof TRIGGER_TYPES)[number];
export const SCHEDULES = ["daily", "weekdays", "weekly", "monthly"] as const;
export type Schedule = (typeof SCHEDULES)[number];

export const CONDITION_TYPES = [
  "source_is",
  "kind_is",
  "workstream_contains",
  "open_only",
  "overdue",
  "due_within_days",
  "updated_within_days",
  "stale_days",
] as const;
export type ConditionType = (typeof CONDITION_TYPES)[number];

export const conditionSchema = z.object({
  id: text(60),
  type: z.enum(CONDITION_TYPES),
  value: text(120),
});
export type Condition = z.infer<typeof conditionSchema>;

export const ACTION_TYPES = [
  "local.digest",
  "local.task",
  "local.report",
  "notion.update_page",
  "github.comment",
  "github.close_stale",
  "obsidian.append",
  "message.send",
] as const;
export type ActionType = (typeof ACTION_TYPES)[number];

export const actionSchema = z.object({
  id: text(60),
  type: z.enum(ACTION_TYPES),
  destination: text(200),
  /** The instruction or body for this step. */
  text: text(1000),
});
export type WorkflowAction = z.infer<typeof actionSchema>;

export const WORKFLOW_STATUSES = ["draft", "active", "paused"] as const;
export type WorkflowStatus = (typeof WORKFLOW_STATUSES)[number];

export const workflowSchema = z.object({
  id: text(60),
  name: text(120),
  description: text(500),
  templateId: text(60),
  trigger: z.object({
    type: z.enum(TRIGGER_TYPES),
    schedule: z.enum(SCHEDULES),
    /** HH:MM, local time. */
    time: text(5),
    /** For "source_event": the source whose sync starts this workflow. */
    sourceId: text(40),
  }),
  conditions: z.array(conditionSchema).max(8),
  actions: z.array(actionSchema).max(8),
  expectedOutcome: text(500),
  /** The owner's own estimate of how long this takes by hand, per run. Never a measurement. */
  baselineMinutes: z.number().int().min(0).max(600),
  status: z.enum(WORKFLOW_STATUSES),
  /** Goes up whenever the definition changes. Approvals are tied to it. */
  version: z.number().int().positive(),
  /** The schedule period this last ran for, so it runs once per period. */
  lastPeriod: text(40),
  createdAt: text(40),
  updatedAt: text(40),
});
export type Workflow = z.infer<typeof workflowSchema>;

export const RISK_CLASSES = [
  "local",
  "external_write",
  "public",
  "financial",
  "destructive",
  "permission_change",
] as const;
export type RiskClass = (typeof RISK_CLASSES)[number];
export const RISK_LEVELS = ["low", "medium", "high"] as const;
export type RiskLevel = (typeof RISK_LEVELS)[number];

export const APPROVAL_STATUSES = [
  "pending",
  "approved",
  "rejected",
  "invalidated",
  "executed",
] as const;
export type ApprovalStatus = (typeof APPROVAL_STATUSES)[number];

export const approvalSchema = z.object({
  id: text(60),
  number: z.number().int().positive(),
  workflowId: text(60),
  workflowName: text(120),
  workflowVersion: z.number().int().positive(),
  actionId: text(60),
  actionType: z.enum(ACTION_TYPES),
  destination: text(200),
  permission: text(200),
  riskClass: z.enum(RISK_CLASSES),
  risk: z.enum(RISK_LEVELS),
  /** The exact payload, as text. The approval covers this text and nothing else. */
  payload: text(12000),
  /** Fingerprint of the payload taken when approval was requested. */
  fingerprint: text(20),
  affected: z.array(text(300)).max(40),
  preview: text(4000),
  status: z.enum(APPROVAL_STATUSES),
  /** Why it was rejected or invalidated. */
  note: text(400),
  runId: text(60),
  createdAt: text(40),
  decidedAt: text(40),
});
export type LoomApproval = z.infer<typeof approvalSchema>;

export const RUN_STATUSES = ["success", "failed", "awaiting_approval", "skipped"] as const;
export type RunStatus = (typeof RUN_STATUSES)[number];
export const STEP_STATUSES = [
  "local_done",
  "simulated",
  "awaiting_approval",
  "rejected",
  "failed",
  "skipped",
] as const;
export type StepStatus = (typeof STEP_STATUSES)[number];
export const LOOM_TRIGGERS = ["manual", "schedule", "source_event", "retry"] as const;
export type LoomTrigger = (typeof LOOM_TRIGGERS)[number];

export const runStepSchema = z.object({
  actionId: text(60),
  type: z.enum(ACTION_TYPES),
  status: z.enum(STEP_STATUSES),
  detail: text(600),
  approvalNumber: z.number().int().positive().nullable(),
});
export type RunStep = z.infer<typeof runStepSchema>;

export const runSchema = z.object({
  id: text(60),
  workflowId: text(60),
  workflowName: text(120),
  workflowVersion: z.number().int().positive(),
  trigger: z.enum(LOOM_TRIGGERS),
  startedAt: text(40),
  finishedAt: text(40),
  status: z.enum(RUN_STATUSES),
  matched: z.number().int().min(0),
  /** True when any matched record came from a demo source. */
  usedDemoData: z.boolean(),
  /** True when any step was simulated rather than performed. */
  simulated: z.boolean(),
  steps: z.array(runStepSchema).max(8),
  output: text(8000),
  error: text(500),
  guidance: text(500),
  /** The workflow's baseline estimate at the time, counted only for successful runs. */
  estimateMinutes: z.number().int().min(0).max(600),
  /** Minutes the owner recorded as actually saved. Null until they record it. */
  measuredMinutes: z.number().int().min(0).max(600).nullable(),
});
export type LoomRun = z.infer<typeof runSchema>;

export const auditSchema = z.object({
  id: text(60),
  at: text(40),
  kind: text(40),
  summary: text(500),
  ref: text(80),
});
export type AuditEvent = z.infer<typeof auditSchema>;

/** Provider ids for the optional "bring your own key" setting. No key is ever stored here. */
export const BYOK_PROVIDERS = ["none", "openai", "anthropic", "gemini", "compatible"] as const;
export type ByokProvider = (typeof BYOK_PROVIDERS)[number];

export const loomSchema = z.object({
  sources: z.array(sourceConnSchema).max(40),
  workflows: z.array(workflowSchema).max(100),
  approvals: z.array(approvalSchema).max(500),
  nextApprovalNumber: z.number().int().positive(),
  runs: z.array(runSchema).max(500),
  audit: z.array(auditSchema).max(600),
  byok: z.object({ provider: z.enum(BYOK_PROVIDERS), model: text(80) }),
  prefs: z.object({
    displayName: text(60),
    notifyApprovals: z.boolean(),
    notifyFailures: z.boolean(),
    notifyDigest: z.boolean(),
    /** Show the built-in demo records and demo run history. */
    showDemo: z.boolean(),
    dismissed: z.array(text(60)).max(60),
    /** The "how WORKLOOM works" guide on the home page has been put away. */
    guideHidden: z.boolean().default(false),
  }),
});
export type LoomState = z.infer<typeof loomSchema>;