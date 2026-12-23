import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  CheckCircle2,
  CircleDashed,
  GitCommitHorizontal,
  Lightbulb,
  OctagonAlert,
} from "lucide-react";

import {
  ago,
  Chip,
  ConfidenceChip,
  DemoBadge,
  Segmented,
  Stat,
  useNow,
} from "@/components/loom/bits";
import { LinkedDiagrams } from "@/components/loom/diagram-links";
import { EmptyState, PageHeader, Panel } from "@/components/poa/ui-bits";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  collectRecords,
  sourceName,
  SOURCES,
  type RecordKind,
  type WorkRecord,
} from "@/lib/loom/adapters";
import { isoDate } from "@/lib/loom/dates";
import { pageHead } from "@/lib/poa/head";
import { cn } from "@/lib/utils";
import { useStore } from "@/state/store";

export const Route = createFileRoute("/work")({
  head: () =>
    pageHead(
      "Work Intelligence",
      "Workstreams, tasks, decisions and activity from every linked source, with where each record came from.",
    ),
  component: WorkPage,
});

const VIEWS = [
  { value: "streams", label: "Workstreams" },
  { value: "task", label: "Tasks" },
  { value: "decision", label: "Decisions" },
  { value: "activity", label: "Timeline" },
] as const;
type View = (typeof VIEWS)[number]["value"];

const VERIFY_LABEL = {
  "owner-record": "Your record",
  demo: "Demo sample",
  unverified: "Not verified",
} as const;

function WorkPage() {
  const { state } = useStore();
  const now = useNow();
  const [view, setView] = useState<View>("streams");
  const [source, setSource] = useState("all");
  const [query, setQuery] = useState("");
  const all = useMemo(() => (now ? collectRecords(state, now) : []), [state, now]);
  const today = now ? isoDate(now) : "";

  const filtered = all.filter(
    (r) =>
      (source === "all" || r.sourceId === source) &&
      (query.trim() === "" ||
        `${r.title} ${r.workstream}`.toLowerCase().includes(query.trim().toLowerCase())),
  );
  const open = filtered.filter(
    (r) => r.kind === "task" && (r.status === "open" || r.status === "blocked"),
  );
  const overdue = open.filter((r) => r.due !== "" && r.due < today);
  const demoCount = filtered.filter((r) => r.demo).length;
  const streams = useMemo(() => {
    const map = new Map<string, WorkRecord[]>();
    for (const r of filtered) map.set(r.workstream, [...(map.get(r.workstream) ?? []), r]);
    return [...map.entries()].sort((a, b) => b[1].length - a[1].length);
  }, [filtered]);
  const usedSources = SOURCES.filter((s) => all.some((r) => r.sourceId === s.id));

  const list = (kind: RecordKind) =>
    filtered
      .filter((r) => r.kind === kind)
      .sort((a, b) =>
        kind === "task"
          ? (a.due || "9999").localeCompare(b.due || "9999")
          : b.at.localeCompare(a.at),
      );

  return (
    <>
      <PageHeader
        eyebrow="Understand"
        title="Work Intelligence"
        description="One normalised view of projects, tasks, decisions and activity. Every row says where it came from and how far to trust it."
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat
          label="Records"
          value={filtered.length}
          hint={`${usedSources.length} source${usedSources.length === 1 ? "" : "s"} linked`}
        />
        <Stat
          label="Open tasks"
          value={open.length}
          hint={`${overdue.length} overdue`}
          {...(overdue.length > 0 ? { tone: "bad" as const } : {})}
        />
        <Stat label="Workstreams" value={streams.length} />
        <Stat
          label="Demo records"
          value={demoCount}
          tag={demoCount > 0 ? <DemoBadge /> : undefined}
          hint={demoCount > 0 ? "Sample content, not yours" : "None in view"}
        />
      </div>

      <div className="mt-5 grid gap-2 md:grid-cols-[auto_minmax(0,1fr)_12rem] md:items-center">
        <Segmented label="View" value={view} options={VIEWS} onChange={setView} />
        <Input
          aria-label="Filter records by words"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Filter by words…"
        />
        <Select value={source} onValueChange={setSource}>
          <SelectTrigger aria-label="Filter by source">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All sources</SelectItem>
            {usedSources.map((s) => (
              <SelectItem key={s.id} value={s.id}>
                {s.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="mt-5">
        {!now ? null : filtered.length === 0 ? (
          <EmptyState title="No records match">
            Clear the filter, or link a source in{" "}
            <Link
              to="/integrations"
              className="font-medium text-primary-ink underline-offset-4 hover:underline"
            >
              Integrations
            </Link>
            .
          </EmptyState>
        ) : view === "streams" ? (
          <ul className="grid gap-4 lg:grid-cols-2">
            {streams.map(([name, rows]) => {
              const tasks = rows.filter((r) => r.kind === "task");
              const done = tasks.filter((r) => r.status === "done").length;
              const late = tasks.filter(
                (r) => r.status !== "done" && r.due !== "" && r.due < today,
              ).length;
              const blocked = rows.filter((r) => r.status === "blocked").length;
              const last =
                rows
                  .map((r) => r.at)
                  .filter((a) => a !== "")
                  .sort()
                  .at(-1) ?? "";
              const decisions = rows.filter((r) => r.kind === "decision");
              const sources = [...new Set(rows.map((r) => r.sourceId))];
              return (
                <li key={name} className="surface min-w-0 p-4 sm:p-5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <h2 className="min-w-0 text-[1.0625rem] leading-tight">{name}</h2>
                    {rows.every((r) => r.demo) ? (
                      <DemoBadge />
                    ) : rows.some((r) => r.demo) ? (
                      <DemoBadge label="Part demo" />
                    ) : null}
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {sources.map(sourceName).join(" · ")} · last change{" "}
                    {last === "" ? "not recorded" : ago(last, now)}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    <Chip tone="brand">{tasks.length - done} open</Chip>
                    <Chip tone="good">{done} done</Chip>
                    {late > 0 ? <Chip tone="bad">{late} overdue</Chip> : null}
                    {blocked > 0 ? <Chip tone="wait">{blocked} blocked</Chip> : null}
                    <Chip>
                      {decisions.length} decision{decisions.length === 1 ? "" : "s"}
                    </Chip>
                  </div>
                  {tasks.length > 0 ? (
                    <div className="mt-3">
                      <div
                        className="bar-track h-1.5 overflow-hidden"
                        role="img"
                        aria-label={`${done} of ${tasks.length} tasks done`}
                      >
                        <div
                          className="h-full rounded-full bg-primary"
                          style={{ width: `${Math.round((done / tasks.length) * 100)}%` }}
                        />
                      </div>
                    </div>
                  ) : null}
                  <div className="mt-3">
                    <LinkedDiagrams
                      linkType="workstream"
                      linkId={name}
                      label={name}
                      kind="context"
                      compact
                    />
                  </div>
                  <ul className="mt-3 divide-y">
                    {rows
                      .filter((r) => r.kind !== "project" && r.status !== "done")
                      .slice(0, 4)
                      .map((r) => (
                        <RecordRow key={r.id} record={r} now={now} today={today} compact />
                      ))}
                  </ul>
                </li>
              );
            })}
          </ul>
        ) : (
          <Panel>
            {list(view).length === 0 ? (
              <EmptyState title={`No ${view === "activity" ? "activity" : `${view}s`} in view`} />
            ) : (
              <ul className="-my-3 divide-y">
                {list(view)
                  .slice(0, 80)
                  .map((r) => (
                    <RecordRow key={r.id} record={r} now={now} today={today} />
                  ))}
              </ul>
            )}
          </Panel>
        )}
      </div>
      <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
        “Your record” means it is exactly what you saved here. “Demo sample” is built-in content.
        Confidence describes the link between the record and its source, not whether the work was
        done.
      </p>
    </>
  );
}

const KIND_ICON = {
  task: CircleDashed,
  decision: Lightbulb,
  activity: GitCommitHorizontal,
  project: CircleDashed,
} as const;

function RecordRow({
  record,
  now,
  today,
  compact = false,
}: {
  record: WorkRecord;
  now: Date;
  today: string;
  compact?: boolean;
}) {
  const Icon =
    record.status === "done"
      ? CheckCircle2
      : record.status === "blocked"
        ? OctagonAlert
        : KIND_ICON[record.kind];
  const late = record.status !== "done" && record.due !== "" && record.due < today;
  return (
    <li className={cn("grid grid-cols-[auto_minmax(0,1fr)] gap-3", compact ? "py-2.5" : "py-3")}>
      <Icon
        aria-hidden
        className={cn(
          "mt-0.5 size-4 shrink-0",
          record.status === "done"
            ? "text-success"
            : record.status === "blocked"
              ? "text-destructive"
              : "text-muted-foreground",
        )}
      />
      <div className="min-w-0">
        <p
          className={cn(
            "text-sm leading-snug",
            record.status === "done" && "text-muted-foreground",
          )}
        >
          {record.linkTo !== "" ? (
            <Link to={record.linkTo} className="underline-offset-4 hover:underline">
              {record.title}
            </Link>
          ) : (
            record.title
          )}
        </p>
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
          {record.provenance}
          {record.at !== "" ? ` · ${ago(record.at, now)}` : ""}
        </p>
        {!compact || late || record.demo ? (
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            {record.due !== "" ? (
              <Chip tone={late ? "bad" : "quiet"}>
                {late ? "Overdue" : "Due"} {record.due}
              </Chip>
            ) : null}
            {record.demo ? <DemoBadge /> : null}
            {!compact ? (
              <>
                <Chip tone={record.verification === "owner-record" ? "good" : "quiet"} dot={false}>
                  {VERIFY_LABEL[record.verification]}
                </Chip>
                <ConfidenceChip confidence={record.confidence} />
                <Chip dot={false}>{record.workstream}</Chip>
              </>
            ) : null}
          </div>
        ) : null}
      </div>
    </li>
  );
}