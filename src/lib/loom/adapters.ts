/**
 * Source adapters. Each one turns what a source holds into the same normalised work records.
 * The local adapter reads the owner's real records in this browser. The Notion, GitHub and
 * Obsidian adapters are DEMO adapters: they return fixed sample records and contact nothing.
 * A real adapter would replace `pull` with a server-side call made with the owner's consent.
 */
import { isoDate } from "./dates";
import type { AppState } from "@/lib/poa/schema";

import type { SourceConn, SourceState } from "./schema";

export type ScopeDef = { id: string; label: string; access: "read" | "write" };
export type SourceKind = "local" | "demo" | "planned";

export type SourceDef = {
  id: string;
  name: string;
  kind: SourceKind;
  blurb: string;
  /** Why linking it helps, in one or two plain sentences. */
  why: string;
  scopes: ScopeDef[];
  /** What a real connection would need. Shown so nobody mistakes the demo for the real thing. */
  realNeeds: string;
};

export const SOURCES: readonly SourceDef[] = [
  {
    id: "local",
    name: "This workspace",
    kind: "local",
    blurb: "Projects, tasks, decisions and activity you keep in this browser.",
    why: "Your own projects, tasks and decisions are the starting point. Everything else is compared against them.",
    scopes: [{ id: "local.read", label: "Read records saved in this browser", access: "read" }],
    realNeeds: "Already real: these are your own records. They stay on this device.",
  },
  {
    id: "notion",
    name: "Notion",
    kind: "demo",
    blurb: "Project pages, task databases and decisions.",
    why: "Project pages and task lists often live here. Linking it lets WORKLOOM see which projects have gone quiet and draft updates for you to approve.",
    scopes: [
      { id: "notion.read.pages", label: "Read pages you share", access: "read" },
      { id: "notion.read.databases", label: "Read databases you share", access: "read" },
      {
        id: "notion.write.pages",
        label: "Update pages (each update needs approval)",
        access: "write",
      },
    ],
    realNeeds:
      "A Notion sign-in handled on a server, with the token kept in an encrypted server-side store.",
  },
  {
    id: "github",
    name: "GitHub",
    kind: "demo",
    blurb: "Issues, pull requests, releases and build results.",
    why: "Issues, pull requests and builds show what actually moved. Linking it lets WORKLOOM summarise activity and point out issues nobody has touched.",
    scopes: [
      { id: "github.read", label: "Read repositories, issues and pull requests", access: "read" },
      {
        id: "github.write.comments",
        label: "Write comments (each needs approval)",
        access: "write",
      },
      {
        id: "github.write.issues",
        label: "Close or edit issues (each needs approval)",
        access: "write",
      },
    ],
    realNeeds:
      "A GitHub App installed on chosen repositories, with its token held server-side only.",
  },
  {
    id: "obsidian",
    name: "Obsidian / local folder",
    kind: "demo",
    blurb: "Daily notes, meeting notes and reviews kept as Markdown files.",
    why: "Daily and meeting notes hold decisions and follow-ups that never reach a task list. Linking a folder brings them into the same view.",
    scopes: [
      { id: "obsidian.read", label: "Read notes in a folder you pick", access: "read" },
      { id: "obsidian.write", label: "Append to notes (each needs approval)", access: "write" },
    ],
    realNeeds:
      "A folder you pick on each device through the browser, or a desktop helper. A website cannot read your files by itself.",
  },
  {
    id: "calendar",
    name: "Google Calendar",
    kind: "planned",
    blurb: "Meetings and deadlines.",
    why: "Meetings and deadlines would show when work is really due.",
    scopes: [{ id: "calendar.read", label: "Read events", access: "read" }],
    realNeeds: "Not built. Needs a server-side Google sign-in.",
  },
  {
    id: "slack",
    name: "Slack",
    kind: "planned",
    blurb: "Channel activity and follow-ups.",
    why: "Follow-ups get lost in channels; this would surface them.",
    scopes: [{ id: "slack.read", label: "Read chosen channels", access: "read" }],
    realNeeds: "Not built. Needs a Slack app and a server.",
  },
  {
    id: "email",
    name: "Email",
    kind: "planned",
    blurb: "Threads waiting for a reply.",
    why: "Threads waiting on a reply are a common source of repeated chasing.",
    scopes: [{ id: "email.read", label: "Read message headers", access: "read" }],
    realNeeds: "Not built. Needs a mail provider sign-in and a server.",
  },
  {
    id: "linear",
    name: "Linear",
    kind: "planned",
    blurb: "Issues and cycles.",
    why: "Issue cycles would add another view of what is moving.",
    scopes: [{ id: "linear.read", label: "Read issues", access: "read" }],
    realNeeds: "Not built. Needs a Linear sign-in and a server.",
  },
];

export function sourceDef(id: string): SourceDef | undefined {
  return SOURCES.find((s) => s.id === id);
}

export function sourceName(id: string): string {
  return sourceDef(id)?.name ?? id;
}

export const STATE_LABEL: Record<SourceState, string> = {
  not_connected: "Not connected",
  demo: "Demo data",
  connected: "Connected",
  error: "Sync error",
  revoked: "Permission revoked",
};

/** The saved link for a source, or its starting state when nothing is saved. */
export function sourceConn(state: AppState, id: string): SourceConn {
  const saved = state.loom.sources.find((s) => s.id === id);
  if (saved) return id === "local" ? { ...saved, state: "connected" } : saved;
  return {
    id,
    state: id === "local" ? "connected" : "not_connected",
    scopes: id === "local" ? ["local.read"] : [],
    lastSync: "",
  };
}

/** A source can feed workflows only while it is linked and healthy. */
export function sourceUsable(conn: SourceConn): boolean {
  return conn.state === "demo" || conn.state === "connected";
}

export type RecordKind = "project" | "task" | "decision" | "activity";
export type RecordStatus = "open" | "done" | "blocked" | "info";
export type Verification = "owner-record" | "demo" | "unverified";
export type Confidence = "high" | "medium" | "low";

/** One normalised piece of work, whatever source it came from. */
export type WorkRecord = {
  id: string;
  sourceId: string;
  kind: RecordKind;
  title: string;
  workstream: string;
  status: RecordStatus;
  /** YYYY-MM-DD or empty. */
  due: string;
  /** ISO time of the last change, or empty when the source has no date. */
  at: string;
  /** Where exactly the record lives, in words. */
  provenance: string;
  linkTo: "/tasks" | "/decisions" | "/action-log" | "/projects" | "/monitor" | "";
  demo: boolean;
  verification: Verification;
  confidence: Confidence;
  actor: "owner" | "automation" | "other";
};

const DAY = 86_400_000;

function at(now: Date, dayOffset: number, hour: number): string {
  const d = new Date(now.getTime() + dayOffset * DAY);
  d.setHours(hour, 15, 0, 0);
  return d.toISOString();
}

function day(now: Date, dayOffset: number): string {
  return isoDate(new Date(now.getTime() + dayOffset * DAY));
}

type DemoRow = {
  slug: string;
  kind: RecordKind;
  title: string;
  workstream: string;
  status: RecordStatus;
  dueIn?: number;
  changed: number;
  where: string;
};

const DEMO_ROWS: Record<string, DemoRow[]> = {
  notion: [
    {
      slug: "p-web",
      kind: "project",
      title: "Website refresh",
      workstream: "Website refresh",
      status: "open",
      changed: -9,
      where: "Projects database",
    },
    {
      slug: "p-onb",
      kind: "project",
      title: "Client onboarding",
      workstream: "Client onboarding",
      status: "open",
      changed: -1,
      where: "Projects database",
    },
    {
      slug: "p-cal",
      kind: "project",
      title: "Content calendar",
      workstream: "Content calendar",
      status: "open",
      changed: -3,
      where: "Projects database",
    },
    {
      slug: "t-check",
      kind: "task",
      title: "Send onboarding checklist to new client",
      workstream: "Client onboarding",
      status: "open",
      dueIn: 1,
      changed: -1,
      where: "Tasks database",
    },
    {
      slug: "t-fu1",
      kind: "task",
      title: "Follow up on signed agreement",
      workstream: "Client onboarding",
      status: "open",
      dueIn: -2,
      changed: -4,
      where: "Tasks database",
    },
    {
      slug: "t-fu2",
      kind: "task",
      title: "Follow up on invoice query",
      workstream: "Client onboarding",
      status: "open",
      dueIn: -1,
      changed: -3,
      where: "Tasks database",
    },
    {
      slug: "t-fu3",
      kind: "task",
      title: "Follow up on kickoff date",
      workstream: "Client onboarding",
      status: "done",
      changed: -3,
      where: "Tasks database",
    },
    {
      slug: "t-copy",
      kind: "task",
      title: "Publish homepage copy",
      workstream: "Website refresh",
      status: "open",
      dueIn: 3,
      changed: -9,
      where: "Tasks database",
    },
    {
      slug: "t-tags",
      kind: "task",
      title: "Review analytics tags",
      workstream: "Website refresh",
      status: "blocked",
      changed: -11,
      where: "Tasks database",
    },
    {
      slug: "t-posts",
      kind: "task",
      title: "Draft next month's posts",
      workstream: "Content calendar",
      status: "open",
      dueIn: 5,
      changed: -3,
      where: "Tasks database",
    },
    {
      slug: "d-check",
      kind: "decision",
      title: "Use one onboarding checklist for every client",
      workstream: "Client onboarding",
      status: "info",
      changed: -6,
      where: "Decisions page",
    },
    {
      slug: "d-cta",
      kind: "decision",
      title: "Homepage keeps a single call to action",
      workstream: "Website refresh",
      status: "info",
      changed: -12,
      where: "Decisions page",
    },
  ],
  github: [
    {
      slug: "pr-48",
      kind: "activity",
      title: "Pull request #48 merged: tidy checkout form",
      workstream: "Website refresh",
      status: "done",
      changed: -1,
      where: "demo-org/storefront",
    },
    {
      slug: "pr-47",
      kind: "activity",
      title: "Pull request #47 opened: image lazy-loading",
      workstream: "Website refresh",
      status: "open",
      changed: -1,
      where: "demo-org/storefront",
    },
    {
      slug: "is-52",
      kind: "task",
      title: "Issue #52: checkout button overlaps on small screens",
      workstream: "Website refresh",
      status: "open",
      changed: -2,
      where: "demo-org/storefront",
    },
    {
      slug: "ci-main",
      kind: "activity",
      title: "Build failed on main",
      workstream: "Website refresh",
      status: "blocked",
      changed: -2,
      where: "demo-org/storefront",
    },
    {
      slug: "pr-46",
      kind: "activity",
      title: "Pull request #46 merged: footer links",
      workstream: "Website refresh",
      status: "done",
      changed: -3,
      where: "demo-org/storefront",
    },
    {
      slug: "is-51",
      kind: "activity",
      title: "Issue #51 closed: broken favicon",
      workstream: "Website refresh",
      status: "done",
      changed: -4,
      where: "demo-org/storefront",
    },
    {
      slug: "rel-092",
      kind: "activity",
      title: "Release v0.9.2 published",
      workstream: "Website refresh",
      status: "done",
      changed: -5,
      where: "demo-org/storefront",
    },
    {
      slug: "is-40",
      kind: "task",
      title: "Issue #40: add order export",
      workstream: "Website refresh",
      status: "open",
      changed: -21,
      where: "demo-org/storefront",
    },
    {
      slug: "is-38",
      kind: "task",
      title: "Issue #38: tidy old product images",
      workstream: "Website refresh",
      status: "open",
      changed: -30,
      where: "demo-org/storefront",
    },
  ],
  obsidian: [
    {
      slug: "daily-0",
      kind: "activity",
      title: "Daily note",
      workstream: "Notes",
      status: "info",
      changed: 0,
      where: "Daily/ folder",
    },
    {
      slug: "daily-1",
      kind: "activity",
      title: "Daily note",
      workstream: "Notes",
      status: "info",
      changed: -1,
      where: "Daily/ folder",
    },
    {
      slug: "daily-2",
      kind: "activity",
      title: "Daily note",
      workstream: "Notes",
      status: "info",
      changed: -2,
      where: "Daily/ folder",
    },
    {
      slug: "meet-kick",
      kind: "decision",
      title: "Client kickoff moved to Thursday",
      workstream: "Client onboarding",
      status: "info",
      changed: -2,
      where: "Meetings/ folder",
    },
    {
      slug: "wr-1",
      kind: "activity",
      title: "Weekly review written by hand",
      workstream: "Notes",
      status: "done",
      changed: -7,
      where: "Reviews/ folder",
    },
    {
      slug: "wr-2",
      kind: "activity",
      title: "Weekly review written by hand",
      workstream: "Notes",
      status: "done",
      changed: -14,
      where: "Reviews/ folder",
    },
    {
      slug: "t-test",
      kind: "task",
      title: "Collect testimonials",
      workstream: "Content calendar",
      status: "open",
      changed: -8,
      where: "Inbox.md",
    },
  ],
};

/** Fixed sample records for a demo source. Dates are placed relative to today. */
export function demoRecords(sourceId: string, now: Date): WorkRecord[] {
  const name = sourceName(sourceId);
  return (DEMO_ROWS[sourceId] ?? []).map((row) => ({
    id: `${sourceId}:${row.slug}`,
    sourceId,
    kind: row.kind,
    title: row.title,
    workstream: row.workstream,
    status: row.status,
    due: row.dueIn === undefined ? "" : day(now, row.dueIn),
    at: at(now, row.changed, 10),
    provenance: `${name} demo · ${row.where}`,
    linkTo: "",
    demo: true,
    verification: "demo",
    confidence: "medium",
    actor: "other",
  }));
}

function moduleLabel(state: AppState, moduleId: string): string {
  if (moduleId === "") return "General";
  return state.modules.find((m) => m.id === moduleId)?.name ?? "General";
}

/** The owner's own records in this browser, normalised. Nothing is added or guessed. */
export function localRecords(state: AppState): WorkRecord[] {
  const base = {
    sourceId: "local",
    demo: false,
    verification: "owner-record" as const,
    confidence: "high" as const,
  };
  const projects: WorkRecord[] = state.modules.map((m) => ({
    ...base,
    id: `local:project:${m.id}`,
    kind: "project",
    title: m.name,
    workstream: m.name,
    status:
      m.status === "Blocked"
        ? "blocked"
        : m.status === "Completed" || m.status === "Verified"
          ? "done"
          : "open",
    due: "",
    at: "",
    provenance: `This workspace · Projects · status “${m.status}”`,
    linkTo: "/projects",
    verification: m.status === "Verified" ? "owner-record" : "unverified",
    actor: "owner",
  }));
  const tasks: WorkRecord[] = state.tasks.map((t) => ({
    ...base,
    id: `local:task:${t.id}`,
    kind: "task",
    title: t.title,
    workstream: moduleLabel(state, t.moduleId),
    status: t.done ? "done" : "open",
    due: t.dueDate,
    at: t.done ? t.doneAt : t.createdAt,
    provenance: `This workspace · Tasks · ${t.origin === "manual" ? "added by you" : "added by a rule"}`,
    linkTo: "/tasks",
    actor: t.origin === "manual" ? "owner" : "automation",
  }));
  const decisions: WorkRecord[] = state.decisions.map((d) => ({
    ...base,
    id: `local:decision:${d.id}`,
    kind: "decision",
    title: d.decision,
    workstream: moduleLabel(state, d.moduleId),
    status: "info",
    due: "",
    at: d.date,
    provenance: "This workspace · Decisions log",
    linkTo: "/decisions",
    actor: "owner",
  }));
  const activity: WorkRecord[] = state.actionLog.slice(0, 200).map((a) => ({
    ...base,
    id: `local:activity:${a.id}`,
    kind: "activity",
    title: a.action,
    workstream: moduleLabel(state, a.moduleId),
    status: "info",
    due: "",
    at: a.date,
    provenance: `This workspace · Activity log · ${a.status}`,
    linkTo: "/action-log",
    actor: "owner",
  }));
  const runs: WorkRecord[] = state.loom.runs.slice(0, 100).map((r) => ({
    ...base,
    id: `local:run:${r.id}`,
    kind: "activity",
    title: `Automation run: ${r.workflowName} (${r.status.replace("_", " ")})`,
    workstream: "Automation",
    status: r.status === "failed" ? "blocked" : "info",
    due: "",
    at: r.startedAt,
    provenance: `This workspace · Automation monitor${r.simulated ? " · simulated" : ""}`,
    linkTo: "/monitor",
    actor: "automation",
  }));
  return [...projects, ...tasks, ...decisions, ...activity, ...runs];
}

/** Every record from every usable source. A source in error or revoked contributes nothing. */
export function collectRecords(state: AppState, now: Date): WorkRecord[] {
  const out = localRecords(state);
  for (const def of SOURCES) {
    if (def.kind !== "demo") continue;
    if (sourceConn(state, def.id).state === "demo") out.push(...demoRecords(def.id, now));
  }
  return out;
}

export function daysAgo(iso: string, now: Date): number | null {
  if (iso === "") return null;
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return null;
  return Math.floor((now.getTime() - t) / DAY);
}