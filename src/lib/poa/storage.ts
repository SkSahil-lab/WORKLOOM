import { appStateSchema, settingsSchema, type AppState, type Proposal } from "./schema";
import { sceneTexts } from "@/lib/loom/diagrams";

import { detectSensitive } from "./guards";
import { firstRunLoom } from "@/lib/loom/defaults";

import { createSeedState } from "./seed";

export const STORAGE_KEY = "poa.state.v1";
export const THEME_KEY = "poa.theme";

/**
 * User-written text in a record, leaving out generated IDs so they can never trip the secrets
 * check. A diagram's scene is drawing data full of long numbers; only its written text is checked.
 */
export function collectText(value: unknown, out: string[] = []): string[] {
  if (typeof value === "string") out.push(value);
  else if (Array.isArray(value)) for (const item of value) collectText(item, out);
  else if (value !== null && typeof value === "object") {
    for (const [key, item] of Object.entries(value))
      if (key !== "id" && key !== "scene") collectText(item, out);
  }
  return out;
}

/**
 * This prototype cannot execute anything, so a stored record claiming Executed or Failed is wrong
 * however it got there. It is kept, but marked Cancelled with a note.
 */
function withoutExecutions(
  proposals: Proposal[],
  now: string,
): { proposals: Proposal[]; corrected: number } {
  let corrected = 0;
  const next = proposals.map((p) => {
    if (p.status !== "Executed" && p.status !== "Failed") return p;
    corrected += 1;
    return {
      ...p,
      status: "Cancelled" as const,
      updatedAt: now,
      history: [
        ...p.history,
        {
          at: now,
          from: p.status,
          to: "Cancelled" as const,
          note: "Marked as executed, which this prototype cannot do. Corrected to Cancelled.",
        },
      ],
    };
  });
  return { proposals: next, corrected };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Parses saved records. If only the preferences are damaged, the records are kept and the
 * damaged preferences fall back to their defaults, so a bad setting can never cost the data.
 * Returns null when the records themselves do not match the expected shape.
 */
export function parseStored(raw: string): AppState | null {
  try {
    const json: unknown = JSON.parse(raw);
    let parsed = appStateSchema.safeParse(json);
    if (!parsed.success && isRecord(json)) {
      const defaults = createSeedState().settings;
      const saved = isRecord(json["settings"]) ? json["settings"] : {};
      const shape = settingsSchema.shape;
      const settings = {
        theme: shape.theme.catch(defaults.theme).parse(saved["theme"]),
        staleDays: shape.staleDays.catch(defaults.staleDays).parse(saved["staleDays"]),
        linkedinRotation: shape.linkedinRotation
          .catch(defaults.linkedinRotation)
          .parse(saved["linkedinRotation"]),
        linkedinTopics: shape.linkedinTopics
          .catch(defaults.linkedinTopics)
          .parse(saved["linkedinTopics"]),
        lastExportAt: shape.lastExportAt.catch(defaults.lastExportAt).parse(saved["lastExportAt"]),
        systemReminders: shape.systemReminders
          .catch(defaults.systemReminders)
          .parse(saved["systemReminders"]),
        paperLook: shape.paperLook.catch(false).parse(saved["paperLook"]),
        novaLook: shape.novaLook.catch(false).parse(saved["novaLook"]),
        voiceConsent: shape.voiceConsent.catch(false).parse(saved["voiceConsent"]),
        readAloud: shape.readAloud.catch(false).parse(saved["readAloud"]),
        loomLook: shape.loomLook.catch(false).parse(saved["loomLook"]),
      };
      parsed = appStateSchema.safeParse({ ...json, settings });
    }
    if (!parsed.success) return null;
    const { proposals } = withoutExecutions(parsed.data.proposals, new Date().toISOString());
    const maxId = proposals.reduce((max, p) => Math.max(max, p.id), 0);
    return {
      ...parsed.data,
      proposals,
      nextProposalId: Math.max(parsed.data.nextProposalId, maxId + 1),
    };
  } catch {
    return null;
  }
}

export type SetAsideCopy = {
  key: string;
  savedAt: number | null;
  state: AppState | null;
  raw: string;
};

/** Copies of saved records that were set aside because they could not be read at the time. */
export function listSetAside(): SetAsideCopy[] {
  try {
    const prefix = `${STORAGE_KEY}.unreadable`;
    const copies: SetAsideCopy[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const key = window.localStorage.key(i);
      if (!key || !key.startsWith(prefix)) continue;
      const raw = window.localStorage.getItem(key);
      if (raw === null) continue;
      const stamp = Number(key.slice(prefix.length + 1));
      copies.push({
        key,
        savedAt: Number.isFinite(stamp) && stamp > 0 ? stamp : null,
        state: parseStored(raw),
        raw,
      });
    }
    return copies.sort((a, b) => (b.savedAt ?? 0) - (a.savedAt ?? 0));
  } catch {
    return [];
  }
}

/** issue is set when records could not be read; missing is true when nothing was saved at all. */
export type LoadResult = { state: AppState; issue: string | null; missing: boolean };

/** Reads this browser's saved records. Unreadable data is set aside, never silently overwritten. */
export function loadState(): LoadResult {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === null)
      return {
        state: { ...createSeedState(), loom: firstRunLoom() },
        issue: null,
        missing: true,
      };
    const stored = parseStored(raw);
    if (stored) return { state: stored, issue: null, missing: false };
    // Keep every unreadable copy: never overwrite one that was set aside earlier.
    window.localStorage.setItem(`${STORAGE_KEY}.unreadable.${Date.now()}`, raw);
    return {
      state: createSeedState(),
      missing: false,
      issue:
        "Saved records in this browser could not be read, so the dashboard started fresh. The old data was kept aside in browser storage.",
    };
  } catch {
    return {
      state: createSeedState(),
      missing: false,
      issue: "Browser storage is not available. Changes will be lost when this tab closes.",
    };
  }
}

export function saveState(state: AppState): boolean {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export type ImportResult =
  { ok: true; state: AppState; notes: string[] } | { ok: false; errors: string[] };

/**
 * Validates a backup file. The file is untrusted data: it is checked against the expected shape,
 * refused if it holds secrets, and it can never carry an approval or an execution into the app.
 */
export function parseImport(textValue: string): ImportResult {
  let json: unknown;
  try {
    json = JSON.parse(textValue);
  } catch {
    return { ok: false, errors: ["This file is not valid JSON."] };
  }
  const parsed = appStateSchema.safeParse(json);
  if (!parsed.success) {
    const errors = parsed.error.issues
      .slice(0, 6)
      .map((issue) => `${issue.path.join(" › ") || "file"}: ${issue.message}`);
    return {
      ok: false,
      errors: ["This file does not match a WORKLOOM backup.", ...errors],
    };
  }
  const sensitive = detectSensitive(
    [...collectText(parsed.data), ...parsed.data.diagrams.flatMap((d) => sceneTexts(d.scene))].join(
      "\n",
    ),
  );
  if (sensitive.length > 0) {
    return {
      ok: false,
      errors: [`The file appears to contain ${sensitive.join(" and ")}. It was not imported.`],
    };
  }
  const state = parsed.data;
  const ids = state.proposals.map((p) => p.id);
  if (new Set(ids).size !== ids.length) {
    return {
      ok: false,
      errors: ["Two proposals share the same number. The file was not imported."],
    };
  }
  if (new Set(state.modules.map((m) => m.id)).size !== state.modules.length) {
    return { ok: false, errors: ["Two modules share the same ID. The file was not imported."] };
  }
  if (state.proposals.some((p) => p.status === "Executed" || p.status === "Failed")) {
    return {
      ok: false,
      errors: [
        "The file marks a proposal as Executed or Failed. This prototype cannot execute anything, so those records are not accepted.",
      ],
    };
  }
  const notes: string[] = [];
  const now = new Date().toISOString();
  let reset = 0;
  const proposals = state.proposals.map((p) => {
    if (p.status !== "Approved") return p;
    reset += 1;
    return {
      ...p,
      status: "Awaiting Approval" as const,
      updatedAt: now,
      history: [
        ...p.history,
        {
          at: now,
          from: "Approved" as const,
          to: "Awaiting Approval" as const,
          note: "Approval is not carried over by an import. It must be typed again.",
        },
      ],
    };
  });
  if (reset > 0) {
    notes.push(
      `${reset} approved proposal${reset === 1 ? " was" : "s were"} moved back to Awaiting Approval. Approvals are never imported.`,
    );
  }
  if (new Set(state.tasks.map((t) => t.id)).size !== state.tasks.length) {
    return { ok: false, errors: ["Two tasks share the same ID. The file was not imported."] };
  }
  // A file can never switch automation on: every rule and recurring task arrives switched off.
  const switchedOff =
    state.rules.filter((r) => r.enabled).length + state.templates.filter((t) => t.enabled).length;
  if (switchedOff > 0) {
    notes.push(
      `${switchedOff} automation rule${switchedOff === 1 ? " or recurring task was" : "s or recurring tasks were"} switched off. Automation is never switched on by an import.`,
    );
  }
  // Workflows arrive paused and approvals never carry over: both must be given again here.
  const activeFlows = state.loom.workflows.filter((w) => w.status === "active").length;
  const openApprovals = state.loom.approvals.filter(
    (a) => a.status === "pending" || a.status === "approved",
  ).length;
  if (activeFlows > 0) {
    notes.push(
      `${activeFlows} workflow${activeFlows === 1 ? " was" : "s were"} paused. A file never switches a workflow on.`,
    );
  }
  if (openApprovals > 0) {
    notes.push(
      `${openApprovals} workflow approval${openApprovals === 1 ? " was" : "s were"} cancelled. Approvals are never imported.`,
    );
  }
  // A task can only point at a proposal that is in the same file.
  const known = new Set(ids);
  const maxId = ids.reduce((max, id) => Math.max(max, id), 0);
  return {
    ok: true,
    notes,
    state: {
      ...state,
      proposals,
      nextProposalId: Math.max(state.nextProposalId, maxId + 1),
      rules: state.rules.map((r) => ({ ...r, enabled: false })),
      templates: state.templates.map((t) => ({ ...t, enabled: false })),
      tasks: state.tasks.map((t) =>
        t.proposalId !== null && !known.has(t.proposalId) ? { ...t, proposalId: null } : t,
      ),
      // Reminders and voice are choices made on each device; a file never switches them on.
      settings: {
        ...state.settings,
        systemReminders: false,
        voiceConsent: false,
        readAloud: false,
      },
      loom: {
        ...state.loom,
        workflows: state.loom.workflows.map((w) =>
          w.status === "active" ? { ...w, status: "paused" as const } : w,
        ),
        approvals: state.loom.approvals.map((a) =>
          a.status === "pending" || a.status === "approved"
            ? {
                ...a,
                status: "invalidated" as const,
                note: "Approvals are not carried over by an import.",
                decidedAt: now,
              }
            : a,
        ),
      },
      // One saved copy per memory file: a later duplicate in the file is dropped.
      memoryFiles: state.memoryFiles.filter(
        (f, index, all) => all.findIndex((other) => other.name === f.name) === index,
      ),
    },
  };
}

/** The most recent date recorded anywhere in the records, or null when nothing has been recorded. */
export function lastChanged(state: AppState): string | null {
  const stamps = [
    ...state.actionLog.map((e) => e.date),
    ...state.proposals.map((p) => p.updatedAt),
    ...state.decisions.map((d) => d.date),
    ...state.sources.map((s) => s.addedAt),
    ...state.drafts.map((d) => d.createdAt),
    ...state.tasks.flatMap((t) => [t.createdAt, t.doneAt]),
    ...state.automationLog.map((e) => e.at),
    ...state.reviews.map((r) => r.at),
  ].filter((value) => value.length > 0 && !Number.isNaN(new Date(value).getTime()));
  if (stamps.length === 0) return null;
  return stamps.reduce((latest, value) =>
    new Date(value).getTime() > new Date(latest).getTime() ? value : latest,
  );
}

export function toCsv<T>(
  rows: T[],
  columns: { header: string; value: (row: T) => string }[],
): string {
  const escape = (cell: string) => {
    // Neutralise spreadsheet formulas in exported text.
    const safe = /^[=+\-@\t\r]/.test(cell) ? `'${cell}` : cell;
    return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  const lines = [columns.map((c) => escape(c.header)).join(",")];
  for (const row of rows) lines.push(columns.map((c) => escape(c.value(row))).join(","));
  return lines.join("\r\n");
}

export function downloadText(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

export function todayIso(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function formatDate(value: string): string {
  if (!value) return "Not verified";
  const d = new Date(value.length === 10 ? `${value}T00:00:00` : value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

export function formatDateTime(value: string): string {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function daysSince(dateValue: string, now: Date = new Date()): number | null {
  const d = new Date(dateValue.length === 10 ? `${dateValue}T00:00:00` : dateValue);
  if (Number.isNaN(d.getTime())) return null;
  return Math.floor((now.getTime() - d.getTime()) / 86_400_000);
}