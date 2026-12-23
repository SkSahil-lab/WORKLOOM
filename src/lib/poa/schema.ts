import { z } from "zod";

import { defaultLoom } from "@/lib/loom/defaults";
import { diagramSchema } from "@/lib/loom/diagrams";
import { loomSchema } from "@/lib/loom/schema";

/** Work status vocabulary. These are kept separate on purpose: "Completed" is never "Verified". */
export const WORK_STATUSES = [
  "Verified",
  "Completed",
  "In Progress",
  "Planned",
  "Blocked",
  "Not Verified",
  "Requires Approval",
] as const;
export type WorkStatus = (typeof WORK_STATUSES)[number];

export const PROPOSAL_STATUSES = [
  "Draft",
  "Awaiting Approval",
  "Approved",
  "Rejected",
  "Executed",
  "Failed",
  "Cancelled",
] as const;
export type ProposalStatus = (typeof PROPOSAL_STATUSES)[number];

export const SUPPORT_STRENGTHS = [
  "Strong",
  "Moderate",
  "Weak",
  "Conflicting",
  "Unsupported",
] as const;
export type SupportStrength = (typeof SUPPORT_STRENGTHS)[number];

export const SOURCE_STRENGTHS = ["Strong", "Moderate", "Weak", "Conflicting"] as const;

export const FIELD_SECTION_KEYS = [
  "brief",
  "validation",
  "build",
  "securityLegal",
  "store",
  "launch",
] as const;
export type FieldSectionKey = (typeof FIELD_SECTION_KEYS)[number];

export const SECTION_TABS = [
  { key: "brief", label: "Brief" },
  { key: "validation", label: "Validation" },
  { key: "build", label: "Build" },
  { key: "securityLegal", label: "Security & Legal" },
  { key: "store", label: "Store" },
  { key: "launch", label: "Launch" },
  { key: "weeklyNumbers", label: "Weekly Numbers" },
  { key: "decisionsLog", label: "Decisions Log" },
] as const;
export type SectionTabKey = (typeof SECTION_TABS)[number]["key"];

export const MODULE_KINDS = ["product", "linkedin", "jobs", "ideas"] as const;
export type ModuleKind = (typeof MODULE_KINDS)[number];

export const LINKEDIN_FORMATS = [
  "News with my take",
  "Red-team lesson",
  "Project update",
  "Beginner explainer",
  "Discussion question",
] as const;
export type LinkedInFormat = (typeof LINKEDIN_FORMATS)[number];

export const THEMES = ["light", "dark", "system"] as const;

/**
 * Narrows a value coming from a dropdown to one of the allowed options. Dropdowns can emit an
 * empty value (for example when a browser resets a form), and that must never reach saved records.
 */
export function oneOf<T extends string>(options: readonly T[], value: string): T | undefined {
  return options.find((option) => option === value);
}

const text = (max: number) => z.string().max(max);

export const fieldSchema = z.object({
  id: z.string().min(1),
  label: text(120),
  /** Empty string means "Not verified" — the UI never invents a value. */
  value: text(4000),
  status: z.enum(WORK_STATUSES),
  sourceUrl: text(2000),
  checkedDate: text(40),
  /** Prices, fees, laws and platform rules: must be re-verified at the source. */
  volatile: z.boolean(),
});
export type ModuleField = z.infer<typeof fieldSchema>;

const noteSchema = z.object({ id: z.string().min(1), text: text(1000) });
export type NoteItem = z.infer<typeof noteSchema>;

export const weeklyNumberSchema = z.object({
  id: z.string().min(1),
  weekOf: text(40),
  metric: text(200),
  value: text(200),
  source: text(2000),
});
export type WeeklyNumber = z.infer<typeof weeklyNumberSchema>;

export const moduleSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(80),
  renamePending: z.boolean(),
  kind: z.enum(MODULE_KINDS),
  description: text(1000),
  status: z.enum(WORK_STATUSES),
  sections: z.object({
    brief: z.array(fieldSchema),
    validation: z.array(fieldSchema),
    build: z.array(fieldSchema),
    securityLegal: z.array(fieldSchema),
    store: z.array(fieldSchema),
    launch: z.array(fieldSchema),
  }),
  blockers: z.array(noteSchema),
  nextActions: z.array(noteSchema),
  weeklyNumbers: z.array(weeklyNumberSchema),
});
export type ProjectModule = z.infer<typeof moduleSchema>;

export const proposalHistorySchema = z.object({
  at: text(40),
  from: z.enum(PROPOSAL_STATUSES).nullable(),
  to: z.enum(PROPOSAL_STATUSES),
  note: text(1000),
});

export const proposalSchema = z.object({
  id: z.number().int().positive(),
  moduleId: z.string(),
  action: text(300),
  target: text(300),
  reason: text(2000),
  scope: text(2000),
  affected: text(2000),
  risks: text(2000),
  verificationPlan: text(2000),
  rollbackPlan: text(2000),
  evidence: text(2000),
  status: z.enum(PROPOSAL_STATUSES),
  createdAt: text(40),
  updatedAt: text(40),
  history: z.array(proposalHistorySchema),
});
export type Proposal = z.infer<typeof proposalSchema>;

export const PROPOSAL_TEXT_FIELDS = [
  { key: "action", label: "Action" },
  { key: "target", label: "Target / system" },
  { key: "reason", label: "Reason" },
  { key: "scope", label: "Exact scope" },
  { key: "affected", label: "Files / pages / services affected" },
  { key: "risks", label: "Risks" },
  { key: "verificationPlan", label: "Verification plan" },
  { key: "rollbackPlan", label: "Rollback plan" },
  { key: "evidence", label: "Source / evidence" },
] as const;
export type ProposalTextKey = (typeof PROPOSAL_TEXT_FIELDS)[number]["key"];
export type ProposalInput = { moduleId: string } & Record<ProposalTextKey, string>;

export const actionLogSchema = z.object({
  id: z.string().min(1),
  date: text(40),
  moduleId: z.string(),
  action: text(1000),
  status: text(60),
  approvalRef: text(60),
});
export type ActionLogEntry = z.infer<typeof actionLogSchema>;

export const decisionSchema = z.object({
  id: z.string().min(1),
  date: text(40),
  moduleId: z.string(),
  decision: text(1000),
  rationale: text(2000),
  source: text(2000),
});
export type DecisionEntry = z.infer<typeof decisionSchema>;

export const sourceSchema = z.object({
  id: z.string().min(1),
  title: text(300),
  url: text(2000),
  checkedDate: text(40),
  claim: text(1000),
  strength: z.enum(SOURCE_STRENGTHS),
  volatile: z.boolean(),
  moduleId: z.string(),
  addedAt: text(40),
});
export type ResearchSource = z.infer<typeof sourceSchema>;

export const evidenceSchema = z.object({
  id: z.string().min(1),
  claim: text(1000),
  source: text(2000),
  checkedDate: text(40),
  strength: z.enum(SUPPORT_STRENGTHS),
  note: text(1000),
});
export type EvidenceItem = z.infer<typeof evidenceSchema>;

export const draftSchema = z.object({
  id: z.string().min(1),
  /** "ai" is a response the owner pasted back from an AI app. It is untrusted until reviewed. */
  kind: z.enum(["linkedin", "job", "ai"]),
  /** Which AI app a pasted response came from. Empty for drafts prepared inside this app. */
  provider: text(60).default(""),
  moduleId: z.string(),
  label: text(200),
  title: text(300),
  body: text(150000),
  evidence: z.array(evidenceSchema),
  createdAt: text(40),
});
export type Draft = z.infer<typeof draftSchema>;

export const injectionWarningSchema = z.object({
  id: z.string().min(1),
  date: text(40),
  sourceLabel: text(300),
  quote: text(1000),
  explanation: text(1000),
});
export type InjectionWarning = z.infer<typeof injectionWarningSchema>;

export const ideaSchema = z.object({
  id: z.string().min(1),
  title: text(200),
  problem: text(1000),
  audience: text(500),
  status: z.enum(WORK_STATUSES),
  createdAt: text(40),
});
export type Idea = z.infer<typeof ideaSchema>;

export const sessionSchema = z.object({
  done: z.array(noteSchema),
  next: z.array(noteSchema).max(3),
  waiting: z.array(noteSchema),
  risks: z.array(noteSchema),
});
export type SessionSummary = z.infer<typeof sessionSchema>;
export type SessionKey = keyof SessionSummary;

export const CADENCES = ["daily", "weekly", "monthly"] as const;
export type Cadence = (typeof CADENCES)[number];

/** Something the owner intends to do. A task is never performed by the app. */
export const taskSchema = z.object({
  id: z.string().min(1),
  title: text(300),
  moduleId: z.string(),
  /** YYYY-MM-DD, or empty when no date is set. */
  dueDate: text(40),
  done: z.boolean(),
  doneAt: text(40),
  createdAt: text(40),
  /** "manual", or the rule and period that created it, so a rule never creates the same task twice. */
  origin: text(200),
  /** A consequential task: it can only be marked done once its linked proposal is Approved. */
  needsApproval: z.boolean(),
  proposalId: z.number().int().positive().nullable(),
});
export type Task = z.infer<typeof taskSchema>;

export const templateSchema = z.object({
  id: z.string().min(1),
  title: text(300),
  moduleId: z.string(),
  cadence: z.enum(CADENCES),
  enabled: z.boolean(),
  /** Period (day, week or month) for which a task was last created. */
  lastPeriod: text(40),
});
export type TaskTemplate = z.infer<typeof templateSchema>;

/** Saved state of one built-in rule. The rules themselves are fixed in code. */
export const ruleStateSchema = z.object({
  id: text(80),
  enabled: z.boolean(),
  lastRunAt: text(40),
  lastResult: text(500),
});
export type RuleState = z.infer<typeof ruleStateSchema>;

export const RUN_TRIGGERS = ["Schedule", "Catch-up", "Manual", "Dry run"] as const;
export type RunTrigger = (typeof RUN_TRIGGERS)[number];

export const automationLogSchema = z.object({
  id: z.string().min(1),
  at: text(40),
  ruleId: text(80),
  ruleName: text(200),
  trigger: z.enum(RUN_TRIGGERS),
  created: z.number().int().min(0),
  summary: text(2000),
});
export type AutomationLogEntry = z.infer<typeof automationLogSchema>;

export const reviewSchema = z.object({
  id: z.string().min(1),
  at: text(40),
  kind: z.enum(["daily", "weekly"]),
  summary: text(2000),
});
export type ReviewEntry = z.infer<typeof reviewSchema>;

export const MEMORY_FILE_NAMES = [
  "MASTER_CONTEXT.md",
  "PROJECTS.md",
  "DECISIONS.md",
  "CURRENT_STATE.md",
  "OPEN_QUESTIONS.md",
  "PROMPT_RULES.md",
] as const;
export type MemoryFileName = (typeof MEMORY_FILE_NAMES)[number];

/** How far a memory file can be trusted. A file built from records starts as "unverified". */
export const MEMORY_STATUSES = ["confirmed", "user-provided", "unverified"] as const;
export type MemoryStatus = (typeof MEMORY_STATUSES)[number];

/** A compact text record the owner keeps to hand the same context to an AI app again. */
export const memoryFileSchema = z.object({
  name: z.enum(MEMORY_FILE_NAMES),
  body: text(20000),
  status: z.enum(MEMORY_STATUSES),
  /** Where the text came from, in plain words. */
  provenance: text(300),
  updatedAt: text(40),
});
export type MemoryFile = z.infer<typeof memoryFileSchema>;

export const settingsSchema = z.object({
  theme: z.enum(THEMES),
  /** Sources checked longer ago than this are flagged for a recheck. */
  staleDays: z.number().int().min(1).max(365),
  linkedinRotation: z.number().int().min(0),
  linkedinTopics: text(500),
  /** When a full backup was last exported from this browser. Empty means never. */
  lastExportAt: text(40).default(""),
  /** The owner switched on system reminders. The browser's own permission still decides. */
  systemReminders: z.boolean().default(false),
  /** Set once the light "paper" look has been applied; the owner can still switch theme after. */
  paperLook: z.boolean().default(false),
  /** Set once the dark NOVA Desk look has been applied; the theme button still works after. */
  novaLook: z.boolean().default(false),
  /** The owner read the voice notice on this device and chose to use the microphone. */
  voiceConsent: z.boolean().default(false),
  /** Show a "Read aloud" button on pasted AI responses. Nothing is ever read automatically. */
  readAloud: z.boolean().default(false),
  /** Set once WORKLOOM has moved the theme to "match my device"; the theme control still works after. */
  loomLook: z.boolean().default(false),
});
export type Settings = z.infer<typeof settingsSchema>;

export const appStateSchema = z.object({
  version: z.literal(1),
  modules: z.array(moduleSchema),
  proposals: z.array(proposalSchema),
  nextProposalId: z.number().int().positive(),
  actionLog: z.array(actionLogSchema),
  decisions: z.array(decisionSchema),
  sources: z.array(sourceSchema),
  drafts: z.array(draftSchema),
  injectionWarnings: z.array(injectionWarningSchema),
  ideas: z.array(ideaSchema),
  masterResume: z
    .object({ text: z.string().max(60000), fileName: text(300), updatedAt: text(40) })
    .nullable(),
  session: sessionSchema,
  settings: settingsSchema,
  // Added after the first release. Each has a default so earlier saves and backups still load.
  tasks: z.array(taskSchema).default([]),
  templates: z.array(templateSchema).default([]),
  rules: z.array(ruleStateSchema).default([]),
  automationLog: z.array(automationLogSchema).default([]),
  reviews: z.array(reviewSchema).default([]),
  memoryFiles: z.array(memoryFileSchema).default([]),
  /** WORKLOOM records: sources, workflows, approvals, runs and the audit trail. */
  loom: loomSchema.default(defaultLoom),
  /** Drawings made with the Excalidraw editor. Pictures only: they never drive a workflow. */
  diagrams: z.array(diagramSchema).max(30).default([]),
});
export type AppState = z.infer<typeof appStateSchema>;