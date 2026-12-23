/**
 * Deterministic pattern rules. No AI: each rule counts records and reports what it counted.
 * Minutes are ESTIMATES built from a template's baseline; they are never shown as measured.
 */
import { isoDate } from "./dates";
import type { AppState } from "@/lib/poa/schema";

import {
  collectRecords,
  daysAgo,
  sourceConn,
  sourceName,
  SOURCES,
  STATE_LABEL,
  type Confidence,
  type WorkRecord,
} from "./adapters";
import type { RiskLevel } from "./schema";
import { needsApproval, templateDef, fromTemplate } from "./workflows";

export type Effort = "low" | "medium" | "high";

export type Opportunity = {
  id: string;
  templateId: string;
  title: string;
  summary: string;
  /** What was counted, in words, with the sources it came from. */
  evidence: string[];
  runsPerWeek: number;
  effort: Effort;
  risk: RiskLevel;
  /** baseline minutes × runs per week. An estimate. */
  estMinutesPerWeek: number;
  confidence: Confidence;
  /** True when any of the evidence is demo data. */
  demoEvidence: boolean;
  /** True when a workflow built from this template already exists. */
  exists: boolean;
  score: number;
};

const WEIGHT: Record<Confidence, number> = { high: 1, medium: 0.7, low: 0.4 };
const RISK_WEIGHT: Record<RiskLevel, number> = { low: 1, medium: 0.8, high: 0.6 };
const EFFORT_WEIGHT: Record<Effort, number> = { low: 1, medium: 0.8, high: 0.6 };

function sourcesOf(rows: WorkRecord[]): string {
  return [...new Set(rows.map((r) => sourceName(r.sourceId) + (r.demo ? " (DEMO)" : "")))].join(
    ", ",
  );
}

function confidenceFor(count: number, strong: number, rows: WorkRecord[]): Confidence {
  if (rows.length > 0 && rows.every((r) => r.demo)) return count >= strong ? "medium" : "low";
  return count >= strong ? "high" : "medium";
}

function build(
  state: AppState,
  templateId: string,
  input: {
    summary: string;
    evidence: string[];
    runsPerWeek: number;
    effort: Effort;
    confidence: Confidence;
    rows: WorkRecord[];
  },
): Opportunity | null {
  const t = templateDef(templateId);
  const wf = fromTemplate(templateId, () => "x", "");
  if (!t || !wf) return null;
  const risk: RiskLevel = needsApproval(wf) ? "medium" : "low";
  const est = Math.round(t.baselineMinutes * input.runsPerWeek);
  return {
    id: `opp-${templateId}`,
    templateId,
    title: t.name,
    summary: input.summary,
    evidence: input.evidence,
    runsPerWeek: input.runsPerWeek,
    effort: input.effort,
    risk,
    estMinutesPerWeek: est,
    confidence: input.confidence,
    demoEvidence: input.rows.some((r) => r.demo),
    exists: state.loom.workflows.some((w) => w.templateId === templateId),
    score: Math.round(
      est * WEIGHT[input.confidence] * RISK_WEIGHT[risk] * EFFORT_WEIGHT[input.effort],
    ),
  };
}

/** Ranked automation suggestions. A suggestion appears only when its rule found something to count. */
export function findOpportunities(state: AppState, now: Date): Opportunity[] {
  const records = collectRecords(state, now).filter((r) => !r.id.startsWith("local:run:"));
  const today = isoDate(now);
  const soon = isoDate(new Date(now.getTime() + 3 * 86_400_000));
  const out: (Opportunity | null)[] = [];
  const open = records.filter((r) => r.status === "open" || r.status === "blocked");

  const streams = new Set(open.filter((r) => r.kind === "project").map((r) => r.workstream));
  if (streams.size >= 3) {
    const rows = open.filter((r) => r.kind === "project");
    out.push(
      build(state, "daily-digest", {
        summary:
          "Several workstreams are open across your sources. One morning digest replaces checking each place.",
        evidence: [
          `${streams.size} open workstreams`,
          `${open.length} open records in ${sourcesOf(open)}`,
        ],
        runsPerWeek: 5,
        effort: "low",
        confidence: confidenceFor(streams.size, 4, rows),
        rows,
      }),
    );
  }

  const deadlines = open.filter((r) => r.kind === "task" && r.due !== "" && r.due <= soon);
  if (deadlines.length >= 2) {
    const overdue = deadlines.filter((r) => r.due < today).length;
    out.push(
      build(state, "deadline-scan", {
        summary:
          "Tasks are overdue or due within three days. A daily scan surfaces them before they slip.",
        evidence: [
          `${overdue} overdue, ${deadlines.length - overdue} due within 3 days`,
          `From ${sourcesOf(deadlines)}`,
        ],
        runsPerWeek: 7,
        effort: "low",
        confidence: confidenceFor(deadlines.length, 3, deadlines),
        rows: deadlines,
      }),
    );
  }

  const github = records.filter((r) => r.sourceId === "github" && (daysAgo(r.at, now) ?? 99) <= 7);
  if (github.length >= 4) {
    out.push(
      build(state, "github-summary", {
        summary:
          "The repository changes most days. A summary on sync saves reading the activity feed.",
        evidence: [
          `${github.length} repository events in the last 7 days`,
          `From ${sourcesOf(github)}`,
        ],
        runsPerWeek: 3,
        effort: "low",
        confidence: confidenceFor(github.length, 6, github),
        rows: github,
      }),
    );
  }

  const quiet = open.filter(
    (r) => r.sourceId === "notion" && r.kind === "project" && (daysAgo(r.at, now) ?? 0) >= 7,
  );
  if (quiet.length >= 1) {
    out.push(
      build(state, "notion-update", {
        summary:
          "A Notion project has had no update for a week or more. A drafted update keeps it current, with your approval.",
        evidence: quiet
          .map((r) => `“${r.title}” last changed ${daysAgo(r.at, now)} days ago`)
          .concat(`From ${sourcesOf(quiet)}`),
        runsPerWeek: 1,
        effort: "medium",
        confidence: confidenceFor(quiet.length, 2, quiet),
        rows: quiet,
      }),
    );
  }

  const groups = new Map<string, WorkRecord[]>();
  for (const r of records.filter((x) => x.kind === "task")) {
    const key = r.title
      .toLowerCase()
      .replace(/[^a-z ]/g, "")
      .split(/\s+/)
      .slice(0, 2)
      .join(" ");
    if (key.split(" ").length < 2) continue;
    groups.set(key, [...(groups.get(key) ?? []), r]);
  }
  const repeated = [...groups.entries()]
    .filter(([, rows]) => rows.length >= 3)
    .sort((a, b) => b[1].length - a[1].length)[0];
  if (repeated) {
    const [key, rows] = repeated;
    out.push(
      build(state, "follow-up", {
        summary:
          "The same kind of task keeps being written by hand. A reminder workflow prepares it for you.",
        evidence: [
          `${rows.length} tasks start with “${key}”`,
          ...rows.slice(0, 3).map((r) => `“${r.title}”`),
          `From ${sourcesOf(rows)}`,
        ],
        runsPerWeek: 5,
        effort: "medium",
        confidence: confidenceFor(rows.length, 4, rows),
        rows,
      }),
    );
  }

  const reviews = records.filter((r) => /weekly review/i.test(r.title));
  if (reviews.length >= 2 || state.reviews.filter((r) => r.kind === "weekly").length >= 1) {
    out.push(
      build(state, "weekly-review", {
        summary:
          "A weekly review is already being written by hand. The report can be prepared for you.",
        evidence: [
          `${reviews.length} hand-written weekly review notes${reviews.length > 0 ? ` in ${sourcesOf(reviews)}` : ""}`,
          `${state.reviews.filter((r) => r.kind === "weekly").length} weekly reviews completed in this workspace`,
        ],
        runsPerWeek: 1,
        effort: "low",
        confidence: confidenceFor(reviews.length, 3, reviews),
        rows: reviews,
      }),
    );
  }

  if (state.loom.runs.length >= 3) {
    out.push(
      build(state, "monthly-impact", {
        summary:
          "There is enough run history to report on. A monthly report shows what ran and what it saved.",
        evidence: [`${state.loom.runs.length} runs recorded in this workspace`],
        runsPerWeek: 0.25,
        effort: "low",
        confidence: state.loom.runs.length >= 10 ? "high" : "medium",
        rows: [],
      }),
    );
  }

  return out
    .filter((o): o is Opportunity => o !== null)
    .filter((o) => !state.loom.prefs.dismissed.includes(o.id))
    .sort((a, b) => Number(a.exists) - Number(b.exists) || b.score - a.score);
}

export type Bottleneck = {
  id: string;
  title: string;
  detail: string;
  severity: "high" | "medium";
  to: "/work" | "/approvals" | "/monitor" | "/integrations";
  demo: boolean;
};

/** Where work is stuck right now, counted from records, approvals, runs and source states. */
export function findBottlenecks(state: AppState, now: Date): Bottleneck[] {
  const records = collectRecords(state, now);
  const today = isoDate(now);
  const out: Bottleneck[] = [];
  const overdue = records.filter(
    (r) => (r.status === "open" || r.status === "blocked") && r.due !== "" && r.due < today,
  );
  if (overdue.length > 0) {
    out.push({
      id: "overdue",
      title: `${overdue.length} overdue task${overdue.length === 1 ? "" : "s"}`,
      detail: `In ${[...new Set(overdue.map((r) => r.workstream))].join(", ")}.`,
      severity: "high",
      to: "/work",
      demo: overdue.every((r) => r.demo),
    });
  }
  const blocked = records.filter((r) => r.status === "blocked" && !r.id.startsWith("local:run:"));
  if (blocked.length > 0) {
    out.push({
      id: "blocked",
      title: `${blocked.length} blocked item${blocked.length === 1 ? "" : "s"}`,
      detail: blocked
        .slice(0, 3)
        .map((r) => r.title)
        .join("; "),
      severity: "medium",
      to: "/work",
      demo: blocked.every((r) => r.demo),
    });
  }
  const pending = state.loom.approvals.filter((a) => a.status === "pending");
  const old = pending.filter((a) => (daysAgo(a.createdAt, now) ?? 0) >= 1);
  const proposals = state.proposals.filter((p) => p.status === "Awaiting Approval").length;
  if (pending.length + proposals > 0) {
    out.push({
      id: "approvals",
      title: `${pending.length + proposals} approval${pending.length + proposals === 1 ? "" : "s"} waiting on you`,
      detail:
        old.length > 0
          ? `${old.length} waiting more than a day.`
          : "Runs stay paused until you decide.",
      severity: old.length > 0 ? "high" : "medium",
      to: "/approvals",
      demo: false,
    });
  }
  const failed = state.loom.runs.filter(
    (r) => r.status === "failed" && (daysAgo(r.startedAt, now) ?? 99) <= 7,
  );
  if (failed.length > 0) {
    out.push({
      id: "failed",
      title: `${failed.length} failed run${failed.length === 1 ? "" : "s"} this week`,
      detail: failed[0]?.error ?? "",
      severity: "high",
      to: "/monitor",
      demo: false,
    });
  }
  for (const def of SOURCES) {
    const conn = sourceConn(state, def.id);
    if (conn.state === "error" || conn.state === "revoked") {
      out.push({
        id: `source-${def.id}`,
        title: `${def.name}: ${STATE_LABEL[conn.state]}`,
        detail: "Workflows that depend on it will fail until it is reconnected.",
        severity: "high",
        to: "/integrations",
        demo: true,
      });
    }
  }
  const stale = records.filter(
    (r) => r.kind === "project" && r.status === "open" && (daysAgo(r.at, now) ?? 0) >= 7,
  );
  if (stale.length > 0) {
    out.push({
      id: "stale",
      title: `${stale.length} workstream${stale.length === 1 ? "" : "s"} gone quiet`,
      detail: stale.map((r) => r.title).join(", "),
      severity: "medium",
      to: "/work",
      demo: stale.every((r) => r.demo),
    });
  }
  return out;
}