import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ChevronDown, Pause, Play, RotateCcw } from "lucide-react";
import { toast } from "sonner";

import {
  ago,
  Chip,
  DemoBadge,
  EstimateBadge,
  RunStatusChip,
  Segmented,
  Stat,
  StepStatusChip,
  useNow,
  WorkflowStatusChip,
} from "@/components/loom/bits";
import { EmptyState, PageHeader, Panel } from "@/components/poa/ui-bits";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Input } from "@/components/ui/input";
import { nextDueText, recordMeasured, runWorkflow } from "@/lib/loom/engine";
import { demoRuns, type DisplayRun } from "@/lib/loom/reports";
import { ACTIONS, describeTrigger, setWorkflowStatus } from "@/lib/loom/workflows";
import { pageHead } from "@/lib/poa/head";
import { formatDateTime } from "@/lib/poa/storage";
import { clock, useStore } from "@/state/store";

export const Route = createFileRoute("/monitor")({
  head: () =>
    pageHead(
      "Automation Monitor",
      "What is scheduled, what ran, what failed and why, with the audit trail.",
    ),
  component: MonitorPage,
});

const FILTERS = [
  { value: "all", label: "All" },
  { value: "success", label: "Success" },
  { value: "failed", label: "Failed" },
  { value: "awaiting_approval", label: "Waiting" },
  { value: "skipped", label: "Skipped" },
] as const;
type Filter = (typeof FILTERS)[number]["value"];
const TRIGGER_WORD = {
  manual: "Run by you",
  schedule: "Scheduled",
  source_event: "Source sync",
  retry: "Retry",
} as const;

function MonitorPage() {
  const { state, replace } = useStore();
  const now = useNow();
  const [filter, setFilter] = useState<Filter>("all");
  const [tab, setTab] = useState<"runs" | "audit">("runs");
  const real: DisplayRun[] = state.loom.runs.map((r) => ({ ...r, demo: false }));
  const sample = now && state.loom.prefs.showDemo ? demoRuns(now) : [];
  const runs = [...real, ...sample]
    .filter((r) => filter === "all" || r.status === filter)
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  const flows = state.loom.workflows;
  const week = now
    ? real.filter((r) => now.getTime() - Date.parse(r.startedAt) < 7 * 86_400_000)
    : [];

  const act = (
    result: { ok: true; state: typeof state } | { ok: false; error: string },
    message: string,
  ) => {
    if (!result.ok) return void toast.error(result.error);
    replace(result.state);
    toast.success(message);
  };

  return (
    <>
      <PageHeader
        eyebrow="Operate"
        title="Automation Monitor"
        description="Scheduled workflows run only while this app is open. Every run, approval and source change is written to the audit trail."
      />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat
          label="Scheduled"
          value={flows.filter((w) => w.status === "active").length}
          hint={`${flows.filter((w) => w.status !== "active").length} paused or draft`}
        />
        <Stat label="Runs, 7 days" value={week.length} hint="Recorded in this workspace" />
        <Stat
          label="Failed, 7 days"
          value={week.filter((r) => r.status === "failed").length}
          {...(week.some((r) => r.status === "failed") ? { tone: "bad" as const } : {})}
        />
        <Stat
          label="Waiting for approval"
          value={real.filter((r) => r.status === "awaiting_approval").length}
          {...(real.some((r) => r.status === "awaiting_approval") ? { tone: "wait" as const } : {})}
        />
      </div>

      <Panel title="Workflows" className="mt-5">
        {flows.length === 0 ? (
          <EmptyState title="No workflows">
            Build one in{" "}
            <Link
              to="/studio"
              className="font-medium text-primary-ink underline-offset-4 hover:underline"
            >
              Automation Studio
            </Link>
            .
          </EmptyState>
        ) : (
          <ul className="-my-3 divide-y">
            {flows.map((wf) => {
              const last = state.loom.runs.find((r) => r.workflowId === wf.id);
              return (
                <li
                  key={wf.id}
                  className="grid gap-2 py-3 md:grid-cols-[minmax(0,1fr)_auto] md:items-center"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-semibold">{wf.name}</p>
                      <WorkflowStatusChip status={wf.status} />
                      {last ? <RunStatusChip status={last.status} /> : <Chip>Never run</Chip>}
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {describeTrigger(wf)} · {now ? nextDueText(wf, now) : "…"} · last run{" "}
                      {last && now ? ago(last.startedAt, now) : "never"}
                    </p>
                  </div>
                  <div className="grid grid-cols-2 gap-2 md:flex">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        const result = runWorkflow(state, wf.id, "manual", clock());
                        if (!result.ok) return void toast.error(result.error);
                        replace(result.state);
                        toast.message(
                          `${wf.name}: ${result.run?.status.replace("_", " ") ?? "done"}.`,
                        );
                      }}
                    >
                      <Play /> Run now
                    </Button>
                    {wf.status === "active" ? (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          act(
                            setWorkflowStatus(state, wf.id, "paused", clock()),
                            `${wf.name} paused.`,
                          )
                        }
                      >
                        <Pause /> Pause
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={wf.trigger.type === "manual"}
                        onClick={() =>
                          act(
                            setWorkflowStatus(state, wf.id, "active", clock()),
                            `${wf.name} scheduled.`,
                          )
                        }
                      >
                        <Play /> Schedule
                      </Button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>

      <div className="mt-6 grid gap-2 sm:flex sm:items-center sm:justify-between">
        <Segmented
          label="Section"
          value={tab}
          options={[
            { value: "runs", label: "Run history" },
            { value: "audit", label: "Audit trail" },
          ]}
          onChange={setTab}
        />
        {tab === "runs" ? (
          <Segmented
            label="Filter runs by status"
            value={filter}
            options={FILTERS}
            onChange={setFilter}
          />
        ) : null}
      </div>

      {tab === "runs" ? (
        <div className="mt-3">
          {runs.length === 0 ? (
            <EmptyState title="No runs to show">
              Press Run now on a workflow above to create one.
            </EmptyState>
          ) : (
            <ul className="grid gap-2">
              {runs.slice(0, 60).map((run) => (
                <RunRow
                  key={run.id}
                  run={run}
                  onRetry={() => {
                    const result = runWorkflow(state, run.workflowId, "retry", clock());
                    if (!result.ok) return void toast.error(result.error);
                    replace(result.state);
                    toast.message(`Retry: ${result.run?.status.replace("_", " ") ?? "done"}.`);
                  }}
                  onMeasure={(minutes) =>
                    act(
                      recordMeasured(state, run.id, minutes, clock()),
                      minutes === null
                        ? "Recorded time removed."
                        : `Recorded ${minutes} min saved.`,
                    )
                  }
                />
              ))}
            </ul>
          )}
          {sample.length > 0 ? (
            <p className="mt-3 text-xs text-muted-foreground">
              Rows marked DEMO are built-in sample history. They are not saved and can be hidden in
              Settings → Privacy &amp; data.
            </p>
          ) : null}
        </div>
      ) : (
        <Panel className="mt-3">
          {state.loom.audit.length === 0 ? (
            <EmptyState title="Nothing recorded yet">
              Runs, approvals, workflow changes and source changes appear here.
            </EmptyState>
          ) : (
            <ol className="-my-2.5 divide-y">
              {state.loom.audit.slice(0, 120).map((event) => (
                <li
                  key={event.id}
                  className="grid gap-0.5 py-2.5 sm:grid-cols-[10.5rem_9.5rem_minmax(0,1fr)] sm:gap-3"
                >
                  <time className="font-mono text-[11.5px] text-muted-foreground">
                    {formatDateTime(event.at)}
                  </time>
                  <span className="font-mono text-[11.5px] text-primary-ink">{event.kind}</span>
                  <span className="text-sm leading-relaxed">{event.summary}</span>
                </li>
              ))}
            </ol>
          )}
        </Panel>
      )}
    </>
  );
}

function RunRow({
  run,
  onRetry,
  onMeasure,
}: {
  run: DisplayRun;
  onRetry: () => void;
  onMeasure: (minutes: number | null) => void;
}) {
  const [minutes, setMinutes] = useState(
    run.measuredMinutes === null ? "" : String(run.measuredMinutes),
  );
  return (
    <li className="surface min-w-0">
      <Collapsible>
        <CollapsibleTrigger className="group grid min-h-14 w-full cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 text-left">
          <span className="min-w-0">
            <span className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold">{run.workflowName}</span>
              <RunStatusChip status={run.status} />
              {run.demo ? <DemoBadge /> : null}
              {run.simulated ? <Chip tone="info">Simulated steps</Chip> : null}
            </span>
            <span className="mt-1 block text-xs text-muted-foreground">
              {formatDateTime(run.startedAt)} · {TRIGGER_WORD[run.trigger]} · v{run.workflowVersion}{" "}
              · {run.matched} matched
            </span>
          </span>
          <ChevronDown
            aria-hidden
            className="size-4 text-muted-foreground transition-transform group-data-[state=open]:rotate-180"
          />
        </CollapsibleTrigger>
        <CollapsibleContent className="border-t px-4 py-3">
          {run.demo ? (
            <p className="text-sm text-muted-foreground">
              Sample history only. There are no steps or output to inspect.
              {run.error ? ` Sample failure reason: ${run.error}` : ""}
            </p>
          ) : (
            <div className="grid gap-3">
              {run.status === "failed" ? (
                <div className="rounded-lg border border-destructive/30 bg-danger-soft/60 p-3 text-sm">
                  <p className="font-semibold">Why it failed</p>
                  <p className="mt-0.5">{run.error}</p>
                  <p className="mt-1.5 font-semibold">What to do</p>
                  <p className="mt-0.5">{run.guidance}</p>
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    <Button size="sm" onClick={onRetry}>
                      <RotateCcw /> Retry
                    </Button>
                    <Button size="sm" variant="outline" asChild>
                      <Link to="/integrations">Open Integrations</Link>
                    </Button>
                  </div>
                </div>
              ) : null}
              {run.usedDemoData ? (
                <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <DemoBadge /> Some matched records were demo samples.
                </p>
              ) : null}
              {run.steps.length > 0 ? (
                <ol className="grid gap-2">
                  {run.steps.map((step, i) => (
                    <li
                      key={`${step.actionId}-${i}`}
                      className="grid gap-1 rounded-lg border p-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-sm font-medium">
                          {i + 1}. {ACTIONS[step.type].label}
                        </p>
                        <StepStatusChip status={step.status} />
                      </div>
                      <p className="text-xs leading-relaxed text-muted-foreground">{step.detail}</p>
                      {step.status === "awaiting_approval" ? (
                        <Link
                          to="/approvals"
                          className="text-xs font-medium text-primary-ink underline-offset-4 hover:underline"
                        >
                          Open the Approval Centre
                        </Link>
                      ) : null}
                    </li>
                  ))}
                </ol>
              ) : null}
              {run.output ? (
                <div>
                  <p className="label-mono mb-1">Output</p>
                  <pre className="max-h-72 overflow-auto rounded-lg border bg-muted/50 p-3 font-mono text-[13px] leading-relaxed whitespace-pre-wrap">
                    {run.output}
                  </pre>
                </div>
              ) : null}
              {run.status === "success" ? (
                <form
                  className="grid gap-2 rounded-lg border p-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end"
                  onSubmit={(e) => {
                    e.preventDefault();
                    onMeasure(minutes.trim() === "" ? null : Number(minutes));
                  }}
                >
                  <div>
                    <label htmlFor={`m-${run.id}`} className="text-sm font-medium">
                      Minutes this run actually saved you
                    </label>
                    <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                      <EstimateBadge /> {run.estimateMinutes} min from your baseline. Only what you
                      record here counts as measured.
                    </p>
                    <Input
                      id={`m-${run.id}`}
                      type="number"
                      min={0}
                      max={600}
                      inputMode="numeric"
                      value={minutes}
                      onChange={(e) => setMinutes(e.target.value)}
                      className="mt-2 w-32"
                      placeholder="e.g. 8"
                    />
                  </div>
                  <Button type="submit" size="sm" variant="outline">
                    {run.measuredMinutes === null ? "Record" : "Update"}
                  </Button>
                </form>
              ) : null}
            </div>
          )}
        </CollapsibleContent>
      </Collapsible>
    </li>
  );
}