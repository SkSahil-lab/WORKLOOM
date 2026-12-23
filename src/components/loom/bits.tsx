import { useEffect, useState, type ReactNode } from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";

import { VoiceField } from "@/components/poa/voice";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { STATE_LABEL, type Confidence } from "@/lib/loom/adapters";
import type {
  ApprovalStatus,
  RiskLevel,
  RunStatus,
  SourceState,
  StepStatus,
  WorkflowStatus,
} from "@/lib/loom/schema";
import { captureTask, suggest } from "@/lib/poa/assistant";
import { cn } from "@/lib/utils";
import { clock, useStore } from "@/state/store";

export type Tone = "good" | "wait" | "bad" | "info" | "quiet" | "brand";

const TONE: Record<Tone, string> = {
  good: "border-success/30 bg-success-soft text-success",
  wait: "border-warning/35 bg-warning-soft text-warning",
  bad: "border-destructive/30 bg-danger-soft text-destructive",
  info: "border-info/30 bg-info-soft text-info",
  quiet: "border-border bg-muted text-muted-foreground",
  brand: "border-primary/30 bg-primary/10 text-primary-ink",
};

export function Chip({
  tone = "quiet",
  children,
  dot = true,
  className,
}: {
  tone?: Tone;
  children: ReactNode;
  dot?: boolean;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs leading-5 font-medium whitespace-nowrap",
        TONE[tone],
        className,
      )}
    >
      {dot ? <span aria-hidden className="size-1.5 rounded-full bg-current opacity-80" /> : null}
      {children}
    </span>
  );
}

/** Marks sample content. Anything carrying this is not the owner's data. */
export function DemoBadge({ label = "DEMO", className }: { label?: string; className?: string }) {
  return (
    <span
      title="Built-in sample content, not your data"
      className={cn(
        "inline-flex shrink-0 items-center rounded-sm border border-dashed border-primary-2/70 px-1.5 py-px font-mono text-[10px] leading-4 font-semibold tracking-[0.08em] text-primary-2 uppercase",
        className,
      )}
    >
      {label}
    </span>
  );
}

/** Marks a figure that is a calculation from a baseline, not a measurement. */
export function EstimateBadge() {
  return (
    <span
      title="Your baseline × successful runs. Not measured."
      className="inline-flex shrink-0 items-center rounded-sm border border-border px-1.5 py-px font-mono text-[10px] leading-4 font-semibold tracking-[0.08em] text-muted-foreground uppercase"
    >
      Estimate
    </span>
  );
}

const SOURCE_TONE: Record<SourceState, Tone> = {
  not_connected: "quiet",
  demo: "wait",
  connected: "good",
  error: "bad",
  revoked: "bad",
};
export function SourceStateChip({ state }: { state: SourceState }) {
  return <Chip tone={SOURCE_TONE[state]}>{STATE_LABEL[state]}</Chip>;
}

const RUN_LABEL: Record<RunStatus, string> = {
  success: "Success",
  failed: "Failed",
  awaiting_approval: "Waiting for approval",
  skipped: "Skipped",
};
const RUN_TONE: Record<RunStatus, Tone> = {
  success: "good",
  failed: "bad",
  awaiting_approval: "wait",
  skipped: "quiet",
};
export function RunStatusChip({ status }: { status: RunStatus }) {
  return <Chip tone={RUN_TONE[status]}>{RUN_LABEL[status]}</Chip>;
}

const STEP_LABEL: Record<StepStatus, string> = {
  local_done: "Done in app",
  simulated: "Simulated",
  awaiting_approval: "Waiting for approval",
  rejected: "Rejected",
  failed: "Failed",
  skipped: "Skipped",
};
const STEP_TONE: Record<StepStatus, Tone> = {
  local_done: "good",
  simulated: "info",
  awaiting_approval: "wait",
  rejected: "bad",
  failed: "bad",
  skipped: "quiet",
};
export function StepStatusChip({ status }: { status: StepStatus }) {
  return <Chip tone={STEP_TONE[status]}>{STEP_LABEL[status]}</Chip>;
}

const APPROVAL_LABEL: Record<ApprovalStatus, string> = {
  pending: "Needs your decision",
  approved: "Approved · not run",
  rejected: "Rejected",
  invalidated: "Invalidated",
  executed: "Simulated",
};
const APPROVAL_TONE: Record<ApprovalStatus, Tone> = {
  pending: "wait",
  approved: "info",
  rejected: "bad",
  invalidated: "quiet",
  executed: "good",
};
export function ApprovalStatusChip({ status }: { status: ApprovalStatus }) {
  return <Chip tone={APPROVAL_TONE[status]}>{APPROVAL_LABEL[status]}</Chip>;
}

const WF_LABEL: Record<WorkflowStatus, string> = {
  active: "Scheduled",
  paused: "Paused",
  draft: "Draft",
};
const WF_TONE: Record<WorkflowStatus, Tone> = { active: "good", paused: "quiet", draft: "quiet" };
export function WorkflowStatusChip({ status }: { status: WorkflowStatus }) {
  return <Chip tone={WF_TONE[status]}>{WF_LABEL[status]}</Chip>;
}

const RISK_TONE: Record<RiskLevel, Tone> = { low: "quiet", medium: "wait", high: "bad" };
export function RiskChip({ risk }: { risk: RiskLevel }) {
  return (
    <Chip tone={RISK_TONE[risk]}>
      {risk[0]?.toUpperCase()}
      {risk.slice(1)} risk
    </Chip>
  );
}

const CONF_TONE: Record<Confidence, Tone> = { high: "good", medium: "info", low: "quiet" };
export function ConfidenceChip({ confidence }: { confidence: Confidence }) {
  return (
    <Chip tone={CONF_TONE[confidence]}>
      {confidence[0]?.toUpperCase()}
      {confidence.slice(1)} confidence
    </Chip>
  );
}

export function Stat({
  label,
  value,
  hint,
  tag,
  tone,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  tag?: ReactNode;
  tone?: "bad" | "wait";
}) {
  return (
    <div className="surface min-w-0 px-5 py-4">
      <div className="flex items-center justify-between gap-2">
        <p className="min-w-0 truncate text-[13px] font-medium text-muted-foreground">{label}</p>
        {tag}
      </div>
      <p
        className={cn(
          "mt-1 font-display text-[1.6rem] leading-none font-semibold tracking-[-0.03em] tabular-nums",
          tone === "bad" && "text-destructive",
          tone === "wait" && "text-warning",
        )}
      >
        {value}
      </p>
      {hint ? (
        <p className="mt-1.5 text-[13px] leading-snug text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  );
}

/** A segmented control: one choice out of a few, all visible. */
export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  className,
}: {
  label: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
  className?: string;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn(
        "inline-flex max-w-full gap-0.5 overflow-x-auto rounded-lg border bg-muted p-0.5 no-scrollbar",
        className,
      )}
    >
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
          className={cn(
            "min-h-10 shrink-0 cursor-pointer rounded-md px-3 text-sm font-medium whitespace-nowrap text-muted-foreground transition-colors md:min-h-8",
            o.value === value ? "bg-card text-foreground shadow-xs" : "hover:text-foreground",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function LoomMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden className={className}>
      <rect width="64" height="64" rx="15" className="fill-slate" />
      <g fill="none" strokeLinecap="round" strokeWidth="6">
        <path d="M14 22h36M14 42h36" className="stroke-on-brand" />
        <path d="M24 12v40" className="stroke-thread" />
        <path d="M14 32h36" className="stroke-on-brand" />
        <path d="M40 12v40" className="stroke-thread" />
        <path d="M34 22h12M34 42h12" className="stroke-on-brand" />
      </g>
    </svg>
  );
}

/** The current time, refreshed each minute. Null until the page is running in the browser. */
export function useNow(): Date | null {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const timer = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  return now;
}

export function ago(iso: string, now: Date): string {
  if (iso === "") return "never";
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return "unknown";
  const mins = Math.round((now.getTime() - t) / 60_000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  return `${days} day${days === 1 ? "" : "s"} ago`;
}

/** Quick capture: a floating button on a phone, a header button on a desktop. It only ever adds one task. */
export function QuickCapture({ variant }: { variant: "fab" | "header" }) {
  const { state, replace } = useStore();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const hint = suggest(text);
  const add = () => {
    const result = captureTask(
      state,
      { text: hint?.text ?? text, needsApproval: hint?.needsApproval ?? false },
      clock(),
    );
    if (!result.ok) return setError(result.error);
    replace(result.state);
    setText("");
    setError("");
    setOpen(false);
    toast.success(
      hint?.needsApproval ? "Task added. It is marked as needing approval." : "Task added.",
    );
  };
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setError("");
      }}
    >
      <DialogTrigger asChild>
        {variant === "fab" ? (
          <button
            type="button"
            aria-label="Quick capture: add a task"
            className="fixed right-4 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-30 flex size-14 cursor-pointer items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-glow transition-transform active:scale-95 md:hidden"
          >
            <Plus aria-hidden className="size-6" />
          </button>
        ) : (
          <Button variant="outline" size="sm" className="hidden shrink-0 md:inline-flex">
            <Plus /> Capture
          </Button>
        )}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Quick capture</DialogTitle>
          <DialogDescription>
            Adds one task to your list. It runs nothing and approves nothing.
          </DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            add();
          }}
        >
          <VoiceField
            label="quick capture"
            maxLength={300}
            value={text}
            onChange={(v) => {
              setText(v);
              setError("");
            }}
          >
            <Textarea
              aria-label="What needs doing?"
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                setError("");
              }}
              placeholder="What needs doing?"
              rows={3}
              maxLength={300}
              autoFocus
            />
          </VoiceField>
          {hint?.needsApproval ? (
            <p className="text-xs text-warning">
              Mentions sending, posting, paying or deleting, so the task will be marked as needing
              approval.
            </p>
          ) : null}
          {error ? (
            <p role="alert" className="text-xs font-medium text-destructive">
              {error}
            </p>
          ) : null}
          <DialogFooter>
            <Button type="submit" disabled={text.trim().length === 0}>
              Add task
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}