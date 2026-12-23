/**
 * Report aggregation. Three kinds of number are kept apart and never added together:
 *  - measured: minutes the owner recorded against a real run;
 *  - estimated: a workflow's baseline × its successful runs;
 *  - demo: built-in sample history, shown only to illustrate the report.
 */
import { isoDate } from "./dates";
import type { AppState } from "@/lib/poa/schema";

import { findBottlenecks, findOpportunities, type Bottleneck, type Opportunity } from "./patterns";
import type { LoomRun } from "./schema";

export type Period = "day" | "week" | "month";
export const PERIOD_DAYS: Record<Period, number> = { day: 1, week: 7, month: 30 };
export const PERIOD_TITLE: Record<Period, string> = {
  day: "Daily activity summary",
  week: "Weekly operations review",
  month: "Monthly impact report",
};

export type DisplayRun = LoomRun & { demo: boolean };

const DAY = 86_400_000;

/** Built-in sample run history for the last 30 days. Illustrative only; never saved. */
export function demoRuns(now: Date): DisplayRun[] {
  const out: DisplayRun[] = [];
  const make = (
    dayBack: number,
    hour: number,
    name: string,
    status: LoomRun["status"],
    estimate: number,
    error = "",
  ): void => {
    const d = new Date(now.getTime() - dayBack * DAY);
    d.setHours(hour, 0, 0, 0);
    out.push({
      id: `demo-${name}-${dayBack}`,
      workflowId: `demo-${name}`,
      workflowName: name,
      workflowVersion: 1,
      trigger: "schedule",
      startedAt: d.toISOString(),
      finishedAt: d.toISOString(),
      status,
      matched: status === "success" ? 4 + (dayBack % 5) : 0,
      usedDemoData: true,
      simulated: name === "Notion project update draft",
      steps: [],
      output: "",
      error,
      guidance: error ? "Reconnect the source in Integrations, then retry." : "",
      estimateMinutes: estimate,
      measuredMinutes: null,
      demo: true,
    });
  };
  for (let back = 1; back <= 30; back += 1) {
    const weekday = new Date(now.getTime() - back * DAY).getDay();
    const workday = weekday !== 0 && weekday !== 6;
    if (workday) make(back, 8, "Daily project digest", "success", 10);
    make(
      back,
      9,
      "Task and deadline scan",
      back === 6 || back === 17 ? "failed" : "success",
      5,
      back === 6 || back === 17 ? "Notion is “Permission revoked”." : "",
    );
    if (back % 3 === 0)
      make(
        back,
        11,
        "New GitHub activity summary",
        back === 12 ? "failed" : "success",
        15,
        back === 12 ? "GitHub is “Sync error”." : "",
      );
    if (weekday === 5) make(back, 16, "Notion project update draft", "success", 20);
  }
  return out;
}

export type Tally = {
  total: number;
  success: number;
  failed: number;
  awaiting: number;
  skipped: number;
  estimatedMinutes: number;
};

function tally(runs: LoomRun[]): Tally {
  const success = runs.filter((r) => r.status === "success");
  return {
    total: runs.length,
    success: success.length,
    failed: runs.filter((r) => r.status === "failed").length,
    awaiting: runs.filter((r) => r.status === "awaiting_approval").length,
    skipped: runs.filter((r) => r.status === "skipped").length,
    estimatedMinutes: success.reduce((sum, r) => sum + r.estimateMinutes, 0),
  };
}

export type TopRow = {
  name: string;
  runs: number;
  success: number;
  estimatedMinutes: number;
  demo: boolean;
};

function top(runs: DisplayRun[]): TopRow[] {
  const map = new Map<string, TopRow>();
  for (const r of runs) {
    const key = `${r.workflowName}|${r.demo}`;
    const row = map.get(key) ?? {
      name: r.workflowName,
      runs: 0,
      success: 0,
      estimatedMinutes: 0,
      demo: r.demo,
    };
    row.runs += 1;
    if (r.status === "success") {
      row.success += 1;
      row.estimatedMinutes += r.estimateMinutes;
    }
    map.set(key, row);
  }
  return [...map.values()].sort((a, b) => b.runs - a.runs).slice(0, 6);
}

export type Report = {
  period: Period;
  from: string;
  to: string;
  /** Runs recorded in this workspace. */
  real: Tally;
  /** Built-in sample history, or null when demo data is hidden. */
  demo: Tally | null;
  /** Minutes the owner recorded, and for how many runs. */
  measuredMinutes: number;
  measuredRuns: number;
  /** Steps performed inside the app, and steps simulated after approval. */
  localSteps: number;
  simulatedSteps: number;
  /** Things the owner did by hand in the period: tasks finished, log entries, decisions. */
  manualActivity: number;
  /** Steps automation carried out in the period. */
  automatedActivity: number;
  approvalsDecided: number;
  approvalsPending: number;
  top: TopRow[];
  daily: { day: string; real: number; demo: number; failed: number }[];
  bottlenecks: Bottleneck[];
  opportunities: Opportunity[];
};

function inRange(iso: string, from: number, to: number): boolean {
  const t = Date.parse(iso);
  return !Number.isNaN(t) && t >= from && t <= to;
}

export function aggregate(state: AppState, period: Period, now: Date): Report {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  const from = start.getTime() - (PERIOD_DAYS[period] - 1) * DAY;
  const to = now.getTime();
  const realRuns = state.loom.runs.filter((r) => inRange(r.startedAt, from, to));
  const sample = state.loom.prefs.showDemo
    ? demoRuns(now).filter((r) => inRange(r.startedAt, from, to))
    : [];
  const measured = realRuns.filter((r) => r.measuredMinutes !== null);
  const steps = realRuns.flatMap((r) => r.steps);
  const manualActivity =
    state.tasks.filter((t) => t.done && inRange(t.doneAt, from, to)).length +
    state.actionLog.filter((a) => inRange(a.date, from, to)).length +
    state.decisions.filter((d) => inRange(d.date, from, to)).length;
  const days = Math.min(PERIOD_DAYS[period], 14);
  const daily = Array.from({ length: days }, (_, i) => {
    const d = isoDate(new Date(to - (days - 1 - i) * DAY));
    const on = (r: LoomRun) => isoDate(new Date(r.startedAt)) === d;
    return {
      day: d,
      real: realRuns.filter(on).length,
      demo: sample.filter(on).length,
      failed:
        realRuns.filter((r) => on(r) && r.status === "failed").length +
        sample.filter((r) => on(r) && r.status === "failed").length,
    };
  });
  const localSteps = steps.filter((s) => s.status === "local_done").length;
  const simulatedSteps = steps.filter((s) => s.status === "simulated").length;
  return {
    period,
    from: isoDate(new Date(from)),
    to: isoDate(now),
    real: tally(realRuns),
    demo: state.loom.prefs.showDemo ? tally(sample) : null,
    measuredMinutes: measured.reduce((sum, r) => sum + (r.measuredMinutes ?? 0), 0),
    measuredRuns: measured.length,
    localSteps,
    simulatedSteps,
    manualActivity,
    automatedActivity: localSteps + simulatedSteps,
    approvalsDecided: state.loom.approvals.filter(
      (a) => a.decidedAt !== "" && inRange(a.decidedAt, from, to),
    ).length,
    approvalsPending: state.loom.approvals.filter((a) => a.status === "pending").length,
    top: top([...realRuns.map((r) => ({ ...r, demo: false })), ...sample]),
    daily,
    bottlenecks: findBottlenecks(state, now),
    opportunities: findOpportunities(state, now)
      .filter((o) => !o.exists)
      .slice(0, 3),
  };
}

export function minutesText(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

/** The report as plain text, for copying, downloading or saving with a run. */
export function reportText(r: Report): string {
  const lines = [
    `WORKLOOM · ${PERIOD_TITLE[r.period]}`,
    `${r.from} to ${r.to}`,
    "",
    "RUNS IN THIS WORKSPACE",
    `Total ${r.real.total} · successful ${r.real.success} · failed ${r.real.failed} · waiting for approval ${r.real.awaiting} · skipped ${r.real.skipped}`,
    `Steps performed in the app: ${r.localSteps} · steps simulated after approval: ${r.simulatedSteps}`,
    `Activity done by hand: ${r.manualActivity} · automated steps: ${r.automatedActivity}`,
    "",
    "TIME SAVED",
    r.measuredRuns > 0
      ? `Measured (recorded by you for ${r.measuredRuns} run${r.measuredRuns === 1 ? "" : "s"}): ${minutesText(r.measuredMinutes)}`
      : "Measured: nothing recorded yet. Record minutes on a successful run to measure it.",
    `Estimated (your baseline × successful runs, not measured): ${minutesText(r.real.estimatedMinutes)}`,
  ];
  if (r.demo) {
    lines.push(
      "",
      "DEMO SAMPLE HISTORY (illustrative, not your data)",
      `Total ${r.demo.total} · successful ${r.demo.success} · failed ${r.demo.failed} · estimated ${minutesText(r.demo.estimatedMinutes)}`,
    );
  }
  lines.push("", "TOP AUTOMATIONS");
  if (r.top.length === 0) lines.push("No runs in this period.");
  for (const t of r.top)
    lines.push(
      `- ${t.name}${t.demo ? " (DEMO)" : ""}: ${t.runs} runs, ${t.success} successful, est. ${minutesText(t.estimatedMinutes)}`,
    );
  lines.push("", "BOTTLENECKS");
  if (r.bottlenecks.length === 0) lines.push("None found.");
  for (const b of r.bottlenecks) lines.push(`- ${b.title}${b.demo ? " (DEMO)" : ""}. ${b.detail}`);
  lines.push("", "FUTURE OPPORTUNITIES");
  if (r.opportunities.length === 0) lines.push("None found.");
  for (const o of r.opportunities)
    lines.push(
      `- ${o.title}: est. ${minutesText(o.estMinutesPerWeek)} a week, confidence ${o.confidence}${o.demoEvidence ? ", based on DEMO evidence" : ""}`,
    );
  return lines.join("\n");
}