import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Copy, Download } from "lucide-react";
import { toast } from "sonner";

import { Chip, DemoBadge, EstimateBadge, Segmented, Stat, useNow } from "@/components/loom/bits";
import { EmptyState, Notice, PageHeader, Panel } from "@/components/poa/ui-bits";
import { Button } from "@/components/ui/button";
import { aggregate, minutesText, PERIOD_TITLE, reportText, type Period } from "@/lib/loom/reports";
import { copyText } from "@/lib/poa/clipboard";
import { pageHead } from "@/lib/poa/head";
import { downloadText } from "@/lib/poa/storage";
import { useStore } from "@/state/store";

export const Route = createFileRoute("/reports")({
  head: () =>
    pageHead(
      "Reports",
      "Daily, weekly and monthly reviews: runs, failures, manual against automated activity, and measured against estimated time saved.",
    ),
  component: ReportsPage,
});

const PERIODS = [
  { value: "day", label: "Today" },
  { value: "week", label: "Week" },
  { value: "month", label: "Month" },
] as const;

function ReportsPage() {
  const { state } = useStore();
  const now = useNow();
  const [period, setPeriod] = useState<Period>("week");
  const report = useMemo(() => (now ? aggregate(state, period, now) : null), [state, period, now]);

  if (!report) return <PageHeader eyebrow="Understand" title="Reports" />;
  const text = reportText(report);
  const max = Math.max(1, ...report.daily.map((d) => d.real + d.demo));
  const activity = report.manualActivity + report.automatedActivity;

  return (
    <>
      <PageHeader
        eyebrow="Understand"
        title={PERIOD_TITLE[period]}
        description={`${report.from} to ${report.to}. Counted from this workspace's run history. Measured, estimated and demo figures are kept apart and never added together.`}
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                void copyText(text).then((how) =>
                  toast.success(
                    how === "copied" ? "Report copied." : "Select the text and copy it.",
                  ),
                )
              }
            >
              <Copy /> Copy
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                downloadText(`workloom-${period}-report-${report.to}.txt`, text, "text/plain")
              }
            >
              <Download /> Download
            </Button>
          </>
        }
      />
      <Segmented label="Report period" value={period} options={PERIODS} onChange={setPeriod} />

      <h2 className="mt-6 mb-3 text-[1.0625rem]">Runs in this workspace</h2>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat
          label="Total runs"
          value={report.real.total}
          hint={`${report.real.skipped} skipped`}
        />
        <Stat label="Successful" value={report.real.success} />
        <Stat
          label="Failed"
          value={report.real.failed}
          {...(report.real.failed > 0 ? { tone: "bad" as const } : {})}
        />
        <Stat
          label="Waiting for approval"
          value={report.real.awaiting}
          {...(report.real.awaiting > 0 ? { tone: "wait" as const } : {})}
        />
      </div>

      <h2 className="mt-6 mb-3 text-[1.0625rem]">Time saved</h2>
      <div className="grid gap-3 md:grid-cols-3">
        <Stat
          label="Measured"
          value={report.measuredRuns > 0 ? minutesText(report.measuredMinutes) : "Not measured"}
          tag={
            <Chip tone="good" dot={false}>
              Recorded by you
            </Chip>
          }
          hint={
            report.measuredRuns > 0
              ? `From ${report.measuredRuns} run${report.measuredRuns === 1 ? "" : "s"} you recorded.`
              : "Open a successful run in the monitor and record the minutes it saved."
          }
        />
        <Stat
          label="Estimated"
          value={minutesText(report.real.estimatedMinutes)}
          tag={<EstimateBadge />}
          hint="Your baseline × successful runs. Not a measurement."
        />
        {report.demo ? (
          <Stat
            label="Sample history"
            value={minutesText(report.demo.estimatedMinutes)}
            tag={<DemoBadge />}
            hint={`${report.demo.total} sample runs, ${report.demo.failed} failed. Illustration only.`}
          />
        ) : (
          <Stat label="Sample history" value="Hidden" hint="Demo data is switched off." />
        )}
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <Panel
          title="Runs per day"
          description={
            report.demo
              ? "Solid: runs in this workspace. Striped: sample history (DEMO)."
              : "Runs in this workspace."
          }
        >
          <ol className="grid gap-1.5" aria-label="Runs per day">
            {report.daily.map((d) => (
              <li
                key={d.day}
                className="grid grid-cols-[4.25rem_minmax(0,1fr)_auto] items-center gap-2 text-xs"
              >
                <span className="font-mono text-muted-foreground">{d.day.slice(5)}</span>
                <span className="bar-track flex h-2.5 overflow-hidden">
                  <span
                    className="h-full bg-primary"
                    style={{ width: `${(d.real / max) * 100}%` }}
                  />
                  <span
                    className="h-full opacity-70"
                    style={{
                      width: `${(d.demo / max) * 100}%`,
                      backgroundImage:
                        "repeating-linear-gradient(135deg, var(--thread) 0 4px, transparent 4px 7px)",
                    }}
                  />
                </span>
                <span className="tabular-nums">
                  {d.real}
                  {d.demo > 0 ? <span className="text-muted-foreground"> +{d.demo}</span> : null}
                  {d.failed > 0 ? (
                    <span className="text-destructive"> · {d.failed} failed</span>
                  ) : null}
                </span>
              </li>
            ))}
          </ol>
        </Panel>

        <Panel
          title="Manual against automated"
          description="Things you did by hand in this workspace, against steps a workflow carried out."
        >
          {activity === 0 ? (
            <EmptyState title="No activity in this period" />
          ) : (
            <>
              <div
                className="bar-track flex h-3 overflow-hidden"
                role="img"
                aria-label={`${report.manualActivity} manual, ${report.automatedActivity} automated`}
              >
                <span
                  className="h-full bg-muted-foreground/60"
                  style={{ width: `${(report.manualActivity / activity) * 100}%` }}
                />
                <span
                  className="h-full bg-primary"
                  style={{ width: `${(report.automatedActivity / activity) * 100}%` }}
                />
              </div>
              <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
                <div>
                  <dt className="text-muted-foreground">By hand</dt>
                  <dd className="mt-0.5 text-lg font-semibold tabular-nums">
                    {report.manualActivity}
                  </dd>
                  <dd className="text-xs text-muted-foreground">
                    Tasks finished, log entries, decisions
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Automated steps</dt>
                  <dd className="mt-0.5 text-lg font-semibold tabular-nums">
                    {report.automatedActivity}
                  </dd>
                  <dd className="text-xs text-muted-foreground">
                    {report.localSteps} in app · {report.simulatedSteps} simulated
                  </dd>
                </div>
              </dl>
            </>
          )}
          <p className="mt-3 border-t pt-3 text-xs text-muted-foreground">
            Approvals decided: {report.approvalsDecided} · still pending: {report.approvalsPending}
          </p>
        </Panel>

        <Panel title="Top automations">
          {report.top.length === 0 ? (
            <EmptyState title="No runs in this period">
              Run a workflow from the{" "}
              <Link
                to="/studio"
                className="font-medium text-primary-ink underline-offset-4 hover:underline"
              >
                Studio
              </Link>
              .
            </EmptyState>
          ) : (
            <ul className="-my-2.5 divide-y">
              {report.top.map((t) => (
                <li
                  key={`${t.name}-${t.demo}`}
                  className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
                      {t.name}
                      {t.demo ? <DemoBadge /> : null}
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {t.success} of {t.runs} successful · est. {minutesText(t.estimatedMinutes)}
                    </p>
                  </div>
                  <span className="font-display text-lg font-semibold tabular-nums">{t.runs}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title="Bottlenecks">
          {report.bottlenecks.length === 0 ? (
            <EmptyState title="Nothing is stuck" />
          ) : (
            <ul className="-my-2.5 divide-y">
              {report.bottlenecks.map((b) => (
                <li key={b.id} className="py-2.5">
                  <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
                    <Link to={b.to} className="underline-offset-4 hover:underline">
                      {b.title}
                    </Link>
                    <Chip tone={b.severity === "high" ? "bad" : "wait"}>
                      {b.severity === "high" ? "High" : "Medium"}
                    </Chip>
                    {b.demo ? <DemoBadge /> : null}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">{b.detail}</p>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      <Panel
        title="Future opportunities"
        className="mt-5"
        action={
          <Button asChild size="sm" variant="outline">
            <Link to="/opportunities">See all</Link>
          </Button>
        }
      >
        {report.opportunities.length === 0 ? (
          <EmptyState title="No new suggestions" />
        ) : (
          <ul className="grid gap-3 md:grid-cols-3">
            {report.opportunities.map((o) => (
              <li key={o.id} className="rounded-lg border p-3">
                <p className="text-sm font-semibold">{o.title}</p>
                <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                  <EstimateBadge /> {minutesText(o.estMinutesPerWeek)} a week
                  {o.demoEvidence ? <DemoBadge label="Demo evidence" /> : null}
                </p>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Notice className="mt-5" title="How to read these numbers">
        A run counts as successful only when its steps finished. A step that waited for approval and
        was then carried out is marked simulated, because nothing in this demo writes outside the
        app. No figure here claims that a real task was completed elsewhere.
      </Notice>
    </>
  );
}