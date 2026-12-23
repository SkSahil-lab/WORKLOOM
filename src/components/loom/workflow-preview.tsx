import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, Hand, Home, Undo2 } from "lucide-react";
import { toast } from "sonner";

import { DemoBadge, EstimateBadge, useNow } from "@/components/loom/bits";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { matchRecords } from "@/lib/loom/engine";
import { accessGaps, explainWorkflow, type WorkflowExplanation } from "@/lib/loom/guide";
import type { Workflow } from "@/lib/loom/schema";
import { grantScope } from "@/lib/loom/sources";
import { cn } from "@/lib/utils";
import { clock, useStore } from "@/state/store";

const STEPS = ["When it runs", "What it does", "What you get"] as const;

/** A workflow's steps in plain words, each marked as staying in the app or asking first. */
export function PlainSteps({ explanation }: { explanation: WorkflowExplanation }) {
  return (
    <ol className="grid gap-3">
      {explanation.steps.map((s, i) => (
        <li
          key={s.id}
          className="grid grid-cols-[auto_minmax(0,1fr)] gap-3.5 rounded-xl border bg-card p-4"
        >
          <span
            aria-hidden
            className={cn(
              "flex size-9 items-center justify-center rounded-full",
              s.asksFirst ? "bg-warning-soft text-warning" : "bg-success-soft text-success",
            )}
          >
            {s.asksFirst ? <Hand className="size-4" /> : <Home className="size-4" />}
          </span>
          <div className="min-w-0">
            <p className="text-[15px] leading-snug font-medium">
              {i + 1}. {s.does}
            </p>
            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
              Goes to: {s.destination}
            </p>
            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{s.boundary}</p>
            {s.undoable !== "none" ? (
              <p className="mt-2 grid grid-cols-[auto_minmax(0,1fr)] gap-2 text-sm leading-relaxed">
                <Undo2 aria-hidden className="mt-0.5 size-4 text-muted-foreground" />
                <span>
                  <span className="font-medium">Can it be undone?</span> {s.undo}
                </span>
              </p>
            ) : null}
          </div>
        </li>
      ))}
    </ol>
  );
}

/**
 * A guided look at a workflow before anything is set up: when it runs, what each step does and
 * touches, what waits for approval, and what comes out. It changes nothing until the owner
 * chooses to add or customise it.
 */
export function WorkflowPreview({
  workflow,
  onClose,
  onAdd,
  onCustomise,
}: {
  workflow: Workflow;
  onClose: () => void;
  /** Left out for a workflow that is already saved: then this only explains it. */
  onAdd?: (wf: Workflow) => void;
  onCustomise: (wf: Workflow) => void;
}) {
  const { state, replace } = useStore();
  const now = useNow();
  const [step, setStep] = useState(0);
  const explanation = useMemo(() => explainWorkflow(workflow), [workflow]);
  const matched = useMemo(
    () => (now ? matchRecords(state, workflow, now) : []),
    [state, workflow, now],
  );
  const demoCount = matched.filter((r) => r.demo).length;
  const gaps = accessGaps(state, workflow);

  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogContent className="max-h-[92dvh] gap-0 overflow-y-auto p-0 sm:max-w-xl">
        <DialogHeader className="px-5 pt-6 text-left sm:px-7">
          <p className="label-mono text-primary-ink">
            {onAdd ? "Preview · nothing is set up yet" : "Explained · looking changes nothing"}
          </p>
          <DialogTitle className="text-[1.35rem] leading-tight">{workflow.name}</DialogTitle>
          <DialogDescription className="text-[15px] leading-relaxed">
            {workflow.description}
          </DialogDescription>
        </DialogHeader>

        <div
          role="tablist"
          aria-label="Preview steps"
          className="mt-5 grid grid-cols-3 gap-1.5 px-5 sm:px-7"
        >
          {STEPS.map((label, i) => (
            <button
              key={label}
              type="button"
              role="tab"
              id={`preview-tab-${i}`}
              aria-selected={i === step}
              aria-controls="preview-panel"
              onClick={() => setStep(i)}
              className="group grid min-h-12 cursor-pointer gap-1.5 rounded-md pt-1 text-left"
            >
              <span
                aria-hidden
                className={cn(
                  "h-1 rounded-full transition-colors",
                  i <= step ? "bg-primary" : "bg-border group-hover:bg-primary/40",
                )}
              />
              <span
                className={cn(
                  "text-[13px] leading-tight font-medium",
                  i === step ? "text-foreground" : "text-muted-foreground",
                )}
              >
                {i + 1}. {label}
              </span>
            </button>
          ))}
        </div>

        <div
          id="preview-panel"
          role="tabpanel"
          aria-labelledby={`preview-tab-${step}`}
          className="grid min-h-64 content-start gap-5 px-5 py-6 sm:px-7"
        >
          {step === 0 ? (
            <>
              <div>
                <p className="label-mono">When</p>
                <p className="mt-1.5 text-[1.0625rem] leading-relaxed">{explanation.when}</p>
                {workflow.trigger.type === "schedule" ? (
                  <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                    Schedules only run while WORKLOOM is open in a browser tab. Nothing runs in the
                    background.
                  </p>
                ) : null}
              </div>
              <div>
                <p className="label-mono">What it looks at</p>
                <p className="mt-1.5 text-[1.0625rem] leading-relaxed">{explanation.looksAt}</p>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                  Right now that is{" "}
                  <span className="font-semibold text-foreground tabular-nums">
                    {matched.length}
                  </span>{" "}
                  record{matched.length === 1 ? "" : "s"}
                  {demoCount > 0 ? (
                    <>
                      , {demoCount} of them sample records <DemoBadge className="ml-1" />
                    </>
                  ) : null}
                  .
                </p>
              </div>
            </>
          ) : null}

          {step === 1 ? (
            <>
              <PlainSteps explanation={explanation} />
              <div className="rounded-xl bg-muted/60 p-4">
                <p className="text-sm font-medium">What needs your approval?</p>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                  {explanation.approval}
                </p>
              </div>
              {gaps.map((gap) => (
                <div
                  key={gap.sourceId + gap.scope}
                  role="note"
                  className="grid gap-3 rounded-xl border border-warning/40 bg-warning-soft/60 p-4"
                >
                  <p className="text-sm leading-relaxed">
                    <span className="font-medium">Before this can run:</span> {gap.text}
                  </p>
                  {gap.kind === "permission" ? (
                    <Button
                      variant="outline"
                      size="sm"
                      className="justify-self-start"
                      onClick={() => {
                        const result = grantScope(state, gap.sourceId, gap.scope, clock());
                        if (!result.ok) return void toast.error(result.error);
                        replace(result.state);
                        toast.success(
                          `${gap.sourceName} (sample source) now has that permission. Each use still needs your approval.`,
                        );
                      }}
                    >
                      Allow it for the sample source
                    </Button>
                  ) : (
                    <Button asChild variant="outline" size="sm" className="justify-self-start">
                      <Link to="/integrations">Link {gap.sourceName}</Link>
                    </Button>
                  )}
                </div>
              ))}
            </>
          ) : null}

          {step === 2 ? (
            <>
              <div>
                <p className="label-mono">Afterwards you will have</p>
                <p className="mt-1.5 text-[1.0625rem] leading-relaxed">{explanation.outcome}</p>
              </div>
              <div className="rounded-xl bg-muted/60 p-4">
                <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
                  About {workflow.baselineMinutes} min by hand each time <EstimateBadge />
                </p>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                  A starting guess you can change. Reports show it as an estimate and never count it
                  as time saved until you record how long a run really took.
                </p>
              </div>
              <p className="text-sm leading-relaxed text-muted-foreground">
                {onAdd
                  ? "Adding it puts it in your workflows, switched off. Nothing runs until you press Run now or schedule it."
                  : "This workflow is already in your list. Run it or schedule it from its card."}
              </p>
            </>
          ) : null}
        </div>

        <div className="sticky bottom-0 grid gap-2 border-t bg-background px-5 py-4 sm:flex sm:items-center sm:justify-between sm:px-7">
          {step < 2 ? (
            <>
              <Button
                variant="ghost"
                onClick={() => (step === 0 ? onClose() : setStep(step - 1))}
                className="order-last sm:order-none"
              >
                {step === 0 ? (
                  "Not now"
                ) : (
                  <>
                    <ArrowLeft /> Back
                  </>
                )}
              </Button>
              <Button onClick={() => setStep(step + 1)}>
                Next: {STEPS[step + 1]?.toLowerCase()} <ArrowRight />
              </Button>
            </>
          ) : (
            <>
              <Button
                variant="ghost"
                onClick={() => setStep(1)}
                className="order-last sm:order-none"
              >
                <ArrowLeft /> Back
              </Button>
              <div className="grid gap-2 sm:flex">
                <Button variant="outline" onClick={() => onCustomise(workflow)}>
                  {onAdd ? "Customise first" : "Edit this workflow"}
                </Button>
                {onAdd ? (
                  <Button onClick={() => onAdd(workflow)}>Add to my workflows</Button>
                ) : (
                  <Button onClick={onClose}>Done</Button>
                )}
              </div>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}