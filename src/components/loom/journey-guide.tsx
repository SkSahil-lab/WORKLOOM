import { useState, type CSSProperties } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowRight, Check } from "lucide-react";

import { Button } from "@/components/ui/button";
import type { Journey, JourneyId } from "@/lib/loom/guide";
import { cn } from "@/lib/utils";

function order(value: number): CSSProperties {
  return { ["--o" as string]: value } as CSSProperties;
}

/**
 * The product in five steps. Each step opens to say what it means and where this workspace
 * stands. On a phone the explanation opens under the step that was tapped; on a wide screen the
 * steps sit in a row with the explanation below.
 */
export function JourneyGuide({ journey, onHide }: { journey: Journey; onHide: () => void }) {
  const [selected, setSelected] = useState<JourneyId>(journey.next ?? "connect");
  const index = Math.max(
    0,
    journey.steps.findIndex((s) => s.id === selected),
  );
  const step = journey.steps[index];
  const doneCount = journey.steps.filter((s) => s.done).length;

  return (
    <section aria-labelledby="guide-title" className="surface p-5 sm:p-8">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-4">
        <div className="min-w-0">
          <p className="label-mono text-primary-ink">How WORKLOOM works</p>
          <h2 id="guide-title" className="mt-2 text-[1.35rem] leading-tight sm:text-[1.6rem]">
            Five steps, and you stay in charge
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground sm:text-[15px]">
            Tap a step to see what it means. {doneCount} of 5 tried in this workspace.
          </p>
        </div>
        <Button variant="ghost" size="sm" onClick={onHide}>
          Hide guide
        </Button>
      </div>

      <ol className="mt-6 grid gap-2.5 md:grid-cols-5 md:gap-3">
        {journey.steps.map((s, i) => {
          const open = s.id === selected;
          return (
            <li key={s.id} style={order(i * 2)} className="order-(--o) min-w-0 md:order-none">
              <button
                type="button"
                aria-expanded={open}
                aria-controls="guide-detail"
                onClick={() => setSelected(s.id)}
                className={cn(
                  "grid h-full min-h-16 w-full cursor-pointer grid-cols-[auto_minmax(0,1fr)] items-center gap-3.5 rounded-xl border p-3.5 text-left transition-colors md:grid-cols-1 md:items-start md:gap-4 md:p-4",
                  open
                    ? "border-primary bg-primary/[0.06]"
                    : "bg-card hover:border-primary/50 hover:bg-accent/40",
                )}
              >
                <span
                  className={cn(
                    "step-dot",
                    s.done && "border-primary bg-primary text-primary-foreground",
                    !s.done && open && "border-primary text-primary-ink",
                  )}
                >
                  {s.done ? <Check aria-hidden className="size-4" /> : i + 1}
                </span>
                <span className="min-w-0">
                  <span className="title-serif block text-[15px] leading-snug text-foreground">
                    {s.title}
                  </span>
                  <span className="mt-1 hidden text-sm leading-snug text-muted-foreground md:block">
                    {s.short}
                  </span>
                  <span className="sr-only">{s.done ? " (tried)" : " (not tried yet)"}</span>
                </span>
              </button>
            </li>
          );
        })}
        {step ? (
          <li
            id="guide-detail"
            style={order(index * 2 + 1)}
            className="order-(--o) rounded-xl bg-muted/60 p-5 sm:p-6 md:order-last md:col-span-5"
          >
            <p className="title-serif text-[1.0625rem] text-foreground">
              {index + 1}. {step.title}
            </p>
            <p className="mt-2 max-w-3xl text-[15px] leading-relaxed text-foreground/90">
              {step.detail}
            </p>
            <p className="mt-4 max-w-3xl text-sm leading-relaxed text-muted-foreground">
              <span className="font-medium text-foreground">In this workspace:</span> {step.status}
            </p>
            <Button asChild variant="outline" className="mt-4">
              <Link to={step.to}>
                {step.linkLabel} <ArrowRight />
              </Link>
            </Button>
          </li>
        ) : null}
      </ol>
    </section>
  );
}