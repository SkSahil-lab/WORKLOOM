/**
 * Plain-language explanations. Everything here only reads: it turns a workflow, an approval or
 * the workspace into sentences a person can check before deciding. Nothing is invented; every
 * line is built from the saved definition it describes.
 */
import type { AppState } from "@/lib/poa/schema";

import {
  collectRecords,
  sourceConn,
  sourceDef,
  sourceName,
  SOURCES,
  sourceUsable,
} from "./adapters";
import type { Condition, LoomApproval, RiskLevel, Workflow } from "./schema";
import {
  ACTIONS,
  describeTrigger,
  neededSources,
  requiresApproval,
  RISK_CLASS_LABEL,
  type Undoable,
} from "./workflows";

function joinWords(parts: string[]): string {
  if (parts.length <= 1) return parts[0] ?? "";
  return `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1] ?? ""}`;
}

function conditionWords(c: Condition): string {
  const n = c.value.trim() === "" ? "0" : c.value.trim();
  switch (c.type) {
    case "source_is":
      return `comes from ${sourceName(c.value || "local")}`;
    case "kind_is":
      return `is a ${c.value || "task"}`;
    case "workstream_contains":
      return `belongs to a workstream containing “${c.value}”`;
    case "open_only":
      return "is still open";
    case "overdue":
      return "is overdue";
    case "due_within_days":
      return `is due within ${n} day${n === "1" ? "" : "s"}`;
    case "updated_within_days":
      return `changed in the last ${n} day${n === "1" ? "" : "s"}`;
    case "stale_days":
      return `has not changed for ${n} day${n === "1" ? "" : "s"} or more`;
  }
}

export type StepExplanation = {
  id: string;
  /** The step as a sentence starting with a capital: "Update a page in Notion". */
  does: string;
  /** The same words as they read mid-sentence: "update a page in Notion". */
  plain: string;
  destination: string;
  /** True when the step stops and waits for the owner. */
  asksFirst: boolean;
  /** What "asks first" means here, or that it stays in the app. */
  boundary: string;
  risk: RiskLevel;
  undoable: Undoable;
  undo: string;
};

export type WorkflowExplanation = {
  when: string;
  looksAt: string;
  steps: StepExplanation[];
  /** One sentence answering "what needs my approval?". */
  approval: string;
  outcome: string;
};

function capital(textValue: string): string {
  return textValue.slice(0, 1).toUpperCase() + textValue.slice(1);
}

/** A workflow in plain words: when it runs, what it reads, what each step does and what waits for approval. */
export function explainWorkflow(wf: Workflow): WorkflowExplanation {
  const steps = wf.actions.map((a): StepExplanation => {
    const def = ACTIONS[a.type];
    const asksFirst = requiresApproval(def.riskClass);
    return {
      id: a.id,
      does: capital(def.plain),
      plain: def.plain,
      destination: a.destination,
      asksFirst,
      boundary: asksFirst
        ? `${RISK_CLASS_LABEL[def.riskClass]}, so it stops and asks you first. In this demo it is only simulated.`
        : "Stays inside WORKLOOM. No approval needed.",
      risk: def.risk,
      undoable: def.undoable,
      undo: def.undo,
    };
  });
  const asking = steps.filter((s) => s.asksFirst).map((s) => s.plain);
  return {
    when: `${describeTrigger(wf)}.`,
    looksAt:
      wf.conditions.length === 0
        ? "Everything in the sources you have linked."
        : `Every record that ${joinWords(wf.conditions.map(conditionWords))}.`,
    steps,
    approval:
      steps.length === 0
        ? "Nothing yet: this workflow has no steps."
        : asking.length === 0
          ? "Nothing. Every step stays inside WORKLOOM."
          : `Before it can ${joinWords(asking)}. You see the exact wording and where it would go, and nothing happens until you approve it.`,
    outcome: wf.expectedOutcome.trim() || "No expected outcome has been written for this workflow.",
  };
}

export type AccessGap = {
  sourceId: string;
  sourceName: string;
  kind: "not_linked" | "permission";
  /** The permission to grant, when that is what is missing. */
  scope: string;
  text: string;
};

/** What would make a run fail before it starts: a source that is not linked, or a permission not given. */
export function accessGaps(state: AppState, wf: Workflow): AccessGap[] {
  const gaps: AccessGap[] = [];
  for (const id of neededSources(wf)) {
    if (sourceUsable(sourceConn(state, id))) continue;
    gaps.push({
      sourceId: id,
      sourceName: sourceName(id),
      kind: "not_linked",
      scope: "",
      text: `${sourceName(id)} is not linked, so a run would stop straight away.`,
    });
  }
  for (const a of wf.actions) {
    const def = ACTIONS[a.type];
    if (def.scope === "" || gaps.some((g) => g.sourceId === def.sourceId)) continue;
    if (sourceConn(state, def.sourceId).scopes.includes(def.scope)) continue;
    if (gaps.some((g) => g.scope === def.scope)) continue;
    const label = sourceDef(def.sourceId)?.scopes.find((s) => s.id === def.scope)?.label ?? "";
    gaps.push({
      sourceId: def.sourceId,
      sourceName: sourceName(def.sourceId),
      kind: "permission",
      scope: def.scope,
      text: `${sourceName(def.sourceId)} has not been given the permission “${label || def.permission}”.`,
    });
  }
  return gaps;
}

export type ApprovalExplanation = {
  /** "Update a page in Notion" */
  action: string;
  /** "update a page in Notion", to follow "WORKLOOM wants to". */
  wants: string;
  where: string;
  /** "3 records" or "No records" */
  affected: string;
  riskLine: string;
  undoable: Undoable;
  undo: string;
  /** What happens in this build if it is approved and run. */
  demo: string;
};

/** An approval request in plain words: the action, where it goes, what it touches, the risk and whether it can be undone. */
export function explainApproval(approval: LoomApproval): ApprovalExplanation {
  const def = ACTIONS[approval.actionType];
  const n = approval.affected.length;
  return {
    action: capital(def.plain),
    wants: def.plain,
    where: approval.destination,
    affected: n === 0 ? "No records" : `${n} record${n === 1 ? "" : "s"}`,
    riskLine: `${capital(approval.risk)} risk · ${RISK_CLASS_LABEL[approval.riskClass].toLowerCase()}`,
    undoable: def.undoable,
    undo: def.undo,
    demo: `Approving only records your decision. Running it afterwards is a simulation in this demo: nothing reaches ${approval.destination.split(" · ")[0] ?? "the destination"}.`,
  };
}

export const JOURNEY_IDS = ["connect", "understand", "recommend", "approve", "review"] as const;
export type JourneyId = (typeof JOURNEY_IDS)[number];

export type JourneyStep = {
  id: JourneyId;
  title: string;
  /** One line under the title. */
  short: string;
  /** What this step means, shown when the step is opened. */
  detail: string;
  /** Where this workspace stands, counted from saved records. */
  status: string;
  done: boolean;
  to: "/integrations" | "/work" | "/opportunities" | "/approvals" | "/reports";
  linkLabel: string;
};

export type Journey = {
  steps: JourneyStep[];
  /** The first step that is not done, or null when all five are. */
  next: JourneyId | null;
  sampleLinked: number;
};

/** The five-step product loop with where this workspace stands in it. Counts only saved records. */
export function journey(state: AppState, now: Date): Journey {
  const samples = SOURCES.filter((s) => s.kind === "demo");
  const sampleLinked = samples.filter((s) => sourceUsable(sourceConn(state, s.id))).length;
  const records = collectRecords(state, now);
  const streams = new Set(records.map((r) => r.workstream)).size;
  const { workflows, runs, approvals } = state.loom;
  const active = workflows.filter((w) => w.status === "active").length;
  const pending = approvals.filter((a) => a.status === "pending").length;
  const decided = approvals.filter((a) => a.status !== "pending").length;
  const finished = runs.filter((r) => r.status === "success").length;
  const measured = runs.filter((r) => r.measuredMinutes !== null && r.measuredMinutes > 0).length;

  const steps: JourneyStep[] = [
    {
      id: "connect",
      title: "Connect your work",
      short: "Bring projects, tasks and notes into one place.",
      detail:
        "WORKLOOM reads the places your work already lives. In this private demo your own workspace is real, and Notion, GitHub and a notes folder are sample sources: linking one switches on labelled sample records. No account is contacted and no password or key is asked for.",
      status:
        sampleLinked === 0
          ? "Only your own workspace is linked. No sample source is switched on."
          : `Your workspace plus ${sampleLinked} of ${samples.length} sample sources (DEMO data).`,
      done: sampleLinked > 0,
      to: "/integrations",
      linkLabel: "Choose sources",
    },
    {
      id: "understand",
      title: "Understand it",
      short: "See projects, tasks and decisions side by side.",
      detail:
        "Everything linked is sorted into workstreams, with where each item came from and how sure WORKLOOM is about it. Counting rules do this, not AI, so the same records always give the same picture.",
      status: `${records.length} record${records.length === 1 ? "" : "s"} in ${streams} workstream${streams === 1 ? "" : "s"}.`,
      done: sampleLinked > 0 && records.length > 0,
      to: "/work",
      linkLabel: "See your work",
    },
    {
      id: "recommend",
      title: "Recommend automation",
      short: "Spot the jobs you repeat and offer to take them over.",
      detail:
        "When the same kind of chore keeps showing up, WORKLOOM suggests a workflow for it and shows the evidence it counted. You preview a suggestion in plain words before anything is set up, and a time estimate is always labelled as an estimate.",
      status:
        runs.length === 0 && active === 0
          ? "No workflow has run yet."
          : `${active} workflow${active === 1 ? "" : "s"} scheduled · ${runs.length} run${runs.length === 1 ? "" : "s"} so far.`,
      done: runs.length > 0 || active > 0,
      to: "/opportunities",
      linkLabel: "See suggestions",
    },
    {
      id: "approve",
      title: "Approve actions",
      short: "Nothing leaves WORKLOOM without your say-so.",
      detail:
        "A step that would write somewhere else, message someone or remove something stops and waits. You see the exact wording, where it would go, what it touches, the risk and whether it can be undone. If anything changes afterwards, your approval no longer counts. In this demo an approved step is only simulated.",
      status:
        pending > 0
          ? `${pending} request${pending === 1 ? " is" : "s are"} waiting for you.`
          : decided > 0
            ? `${decided} decision${decided === 1 ? "" : "s"} recorded. Nothing is waiting.`
            : "Nothing has asked for approval yet.",
      done: decided > 0,
      to: "/approvals",
      linkLabel: "Open approvals",
    },
    {
      id: "review",
      title: "Review results",
      short: "See what ran and what it really saved.",
      detail:
        "Daily, weekly and monthly reports show what ran, what failed and what is stuck. Time saved is an estimate until you record how long a run really took; sample figures are labelled DEMO and never added to yours.",
      status:
        finished === 0
          ? "No finished run to report on yet."
          : `${finished} finished run${finished === 1 ? "" : "s"} · ${measured} with time you recorded.`,
      done: finished > 0,
      to: "/reports",
      linkLabel: "Open reports",
    },
  ];
  return { steps, next: steps.find((s) => !s.done)?.id ?? null, sampleLinked };
}