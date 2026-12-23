import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, X } from "lucide-react";

import {
  Chip,
  ConfidenceChip,
  DemoBadge,
  EstimateBadge,
  RiskChip,
  useNow,
} from "@/components/loom/bits";
import { EmptyState, Notice, PageHeader } from "@/components/poa/ui-bits";
import { Button } from "@/components/ui/button";
import { findOpportunities } from "@/lib/loom/patterns";
import { minutesText } from "@/lib/loom/reports";
import { pageHead } from "@/lib/poa/head";
import { useStore } from "@/state/store";

export const Route = createFileRoute("/opportunities")({
  head: () =>
    pageHead(
      "Opportunities",
      "Ranked automation suggestions with the evidence, frequency, effort, risk, expected value and confidence behind each.",
    ),
  component: OpportunitiesPage,
});

function OpportunitiesPage() {
  const { state, update } = useStore();
  const now = useNow();
  const found = now ? findOpportunities(state, now) : [];
  const dismissed = state.loom.prefs.dismissed.length;
  const fresh = found.filter((o) => !o.exists);
  const built = found.filter((o) => o.exists);

  return (
    <>
      <PageHeader
        eyebrow="Understand"
        title="Future opportunities"
        description="Suggestions come from counting rules, not from an AI. Each one shows exactly what was counted. Minutes are estimates from a template baseline."
        actions={
          dismissed > 0 ? (
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                update((s) => ({
                  ...s,
                  loom: { ...s.loom, prefs: { ...s.loom.prefs, dismissed: [] } },
                }))
              }
            >
              Restore {dismissed} dismissed
            </Button>
          ) : undefined
        }
      />
      {!now ? null : fresh.length === 0 ? (
        <EmptyState title="No new suggestions">
          Nothing repetitive was found in the linked sources, or every suggestion already has a
          workflow.
        </EmptyState>
      ) : (
        <ol className="grid gap-4">
          {fresh.map((o, i) => (
            <li
              key={o.id}
              className="surface grid min-w-0 gap-4 p-4 sm:p-5 lg:grid-cols-[minmax(0,1fr)_17rem]"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary font-mono text-xs font-semibold text-primary-foreground">
                    {i + 1}
                  </span>
                  <h2 className="min-w-0 text-[1.0625rem] leading-tight">{o.title}</h2>
                  {o.demoEvidence ? <DemoBadge label="Demo evidence" /> : null}
                </div>
                <p className="mt-2 text-sm leading-relaxed">{o.summary}</p>
                <p className="label-mono mt-3">Evidence</p>
                <ul className="mt-1 grid gap-1 text-sm text-muted-foreground">
                  {o.evidence.map((e) => (
                    <li key={e} className="grid grid-cols-[auto_minmax(0,1fr)] gap-2">
                      <span aria-hidden className="mt-2 size-1 rounded-full bg-muted-foreground" />
                      {e}
                    </li>
                  ))}
                </ul>
              </div>
              <div className="grid content-start gap-3">
                <dl className="grid grid-cols-2 gap-x-3 gap-y-2.5 rounded-lg border bg-muted/40 p-3 text-sm">
                  <div>
                    <dt className="text-xs text-muted-foreground">Frequency</dt>
                    <dd className="font-medium">
                      {o.runsPerWeek >= 1 ? `${o.runsPerWeek}× a week` : "Monthly"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">Effort to set up</dt>
                    <dd className="font-medium capitalize">{o.effort}</dd>
                  </div>
                  <div className="col-span-2">
                    <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      Expected value <EstimateBadge />
                    </dt>
                    <dd className="font-display text-xl font-semibold">
                      {minutesText(o.estMinutesPerWeek)}{" "}
                      <span className="text-xs font-normal text-muted-foreground">a week</span>
                    </dd>
                  </div>
                </dl>
                <div className="flex flex-wrap gap-1.5">
                  <RiskChip risk={o.risk} />
                  <ConfidenceChip confidence={o.confidence} />
                </div>
                <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
                  <Button asChild>
                    <Link to="/studio" search={{ template: o.templateId }}>
                      Prepare workflow <ArrowRight />
                    </Link>
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Dismiss suggestion: ${o.title}`}
                    onClick={() =>
                      update((s) => ({
                        ...s,
                        loom: {
                          ...s.loom,
                          prefs: {
                            ...s.loom.prefs,
                            dismissed: [...s.loom.prefs.dismissed, o.id].slice(-60),
                          },
                        },
                      }))
                    }
                  >
                    <X />
                  </Button>
                </div>
              </div>
            </li>
          ))}
        </ol>
      )}

      {built.length > 0 ? (
        <>
          <h2 className="mt-8 mb-3 text-[1.0625rem]">Already built</h2>
          <ul className="grid gap-2 sm:grid-cols-2">
            {built.map((o) => (
              <li
                key={o.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3"
              >
                <span className="text-sm font-medium">{o.title}</span>
                <Chip tone="good">Workflow exists</Chip>
              </li>
            ))}
          </ul>
        </>
      ) : null}
      <Notice className="mt-6" title="How the ranking works">
        Score = estimated minutes a week × confidence × risk × setup effort. Confidence is lower
        when the only evidence is demo data. Preparing a workflow opens it in the Studio as a draft;
        nothing runs until you save and start it.
      </Notice>
    </>
  );
}