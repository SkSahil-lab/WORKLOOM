import { useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  ChevronDown,
  Files,
  FlaskConical,
  Lock,
  MapPin,
  Play,
  TriangleAlert,
  Undo2,
  type LucideIcon,
} from "lucide-react";
import type { ReactNode } from "react";
import { toast } from "sonner";

import { ago, ApprovalStatusChip, Chip, Segmented, useNow } from "@/components/loom/bits";
import { EmptyState, Notice } from "@/components/poa/ui-bits";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  approvalCommand,
  approvalProblem,
  approveAction,
  executeApproved,
  rejectAction,
  type EngineResult,
} from "@/lib/loom/engine";
import type { LoomApproval } from "@/lib/loom/schema";
import { explainApproval } from "@/lib/loom/guide";
import { RISK_CLASS_LABEL } from "@/lib/loom/workflows";
import { formatDateTime } from "@/lib/poa/storage";
import { cn } from "@/lib/utils";
import { clock, useStore } from "@/state/store";

const FILTERS = [
  { value: "open", label: "Needs action" },
  { value: "done", label: "Decided" },
] as const;

/** Workflow steps that would act outside this app. Each is approved against its exact payload. */
export function WorkflowApprovals() {
  const { state, replace } = useStore();
  const [filter, setFilter] = useState<"open" | "done">("open");
  const open = state.loom.approvals.filter(
    (a) => a.status === "pending" || a.status === "approved",
  );
  const done = state.loom.approvals.filter(
    (a) => a.status !== "pending" && a.status !== "approved",
  );
  const shown = filter === "open" ? open : done;

  const apply = (result: EngineResult, message: string): string => {
    if (result.ok) {
      replace(result.state);
      toast.success(message, { duration: 7000 });
      return "";
    }
    if (result.state) replace(result.state);
    return result.error;
  };

  return (
    <div className="grid gap-6">
      <Notice tone="info" title="You decide, and approving does not send anything">
        Each request covers one exact piece of wording. If the wording or the workflow changes, your
        approval no longer counts and you are asked again. After approving, you run the step
        yourself, and in this demo that run is a simulation: nothing reaches Notion, GitHub, a
        folder or anyone’s inbox.
      </Notice>
      <Segmented
        label="Show approvals"
        value={filter}
        options={FILTERS.map((f) => ({
          value: f.value,
          label: `${f.label} (${f.value === "open" ? open.length : done.length})`,
        }))}
        onChange={setFilter}
      />
      {shown.length === 0 ? (
        <EmptyState
          title={filter === "open" ? "Nothing needs your decision" : "No decisions recorded yet"}
          icon={Lock}
        >
          {filter === "open" ? (
            <>
              Run a workflow with an outside step, such as “Notion project update draft”, from the{" "}
              <Link
                to="/studio"
                className="font-medium text-primary-ink underline-offset-4 hover:underline"
              >
                Studio
              </Link>{" "}
              to see a request here.
            </>
          ) : (
            "Approved, rejected and invalidated requests are kept here."
          )}
        </EmptyState>
      ) : (
        <ul className="grid gap-6">
          {shown.map((approval) => (
            <ApprovalCard key={approval.id} approval={approval} apply={apply} />
          ))}
        </ul>
      )}
    </div>
  );
}

function Fact({
  icon: Icon,
  label,
  tone = "quiet",
  children,
}: {
  icon: LucideIcon;
  label: string;
  tone?: "quiet" | "wait" | "bad";
  children: ReactNode;
}) {
  return (
    <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-3.5">
      <span
        aria-hidden
        className={cn(
          "flex size-10 items-center justify-center rounded-full",
          tone === "bad"
            ? "bg-danger-soft text-destructive"
            : tone === "wait"
              ? "bg-warning-soft text-warning"
              : "bg-muted text-muted-foreground",
        )}
      >
        <Icon className="size-[1.125rem]" />
      </span>
      <div className="min-w-0">
        <dt className="text-sm text-muted-foreground">{label}</dt>
        <dd className="mt-0.5">{children}</dd>
      </div>
    </div>
  );
}

function ApprovalCard({
  approval,
  apply,
}: {
  approval: LoomApproval;
  apply: (result: EngineResult, message: string) => string;
}) {
  const { state } = useStore();
  const now = useNow();
  const [typed, setTyped] = useState("");
  const [error, setError] = useState("");
  const plain = explainApproval(approval);
  const command = approvalCommand(approval.number);
  const problem =
    approval.status === "pending" || approval.status === "approved"
      ? approvalProblem(state, approval)
      : null;
  const inputId = `approve-${approval.id}`;

  return (
    <li className="surface min-w-0 overflow-hidden">
      <div className="grid gap-6 p-6 sm:p-8">
        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start">
          <div className="min-w-0">
            <p className="label-mono">
              Request W{approval.number} · from “{approval.workflowName}”
            </p>
            <h3 className="title-serif mt-2 text-[1.35rem] leading-tight">
              WORKLOOM wants to {plain.wants}
            </h3>
          </div>
          <ApprovalStatusChip status={approval.status} />
        </div>

        <dl className="grid gap-5 text-[15px] leading-relaxed sm:grid-cols-2">
          <Fact icon={MapPin} label="Where it would go">
            {plain.where}
          </Fact>
          <Fact icon={Files} label="What it touches">
            {plain.affected}
            {approval.affected.length > 0 ? (
              <span className="mt-0.5 block text-sm text-muted-foreground">
                {approval.affected.slice(0, 2).join(" · ")}
                {approval.affected.length > 2 ? ` · and ${approval.affected.length - 2} more` : ""}
              </span>
            ) : null}
          </Fact>
          <Fact
            icon={TriangleAlert}
            label="Risk"
            tone={approval.risk === "high" ? "bad" : approval.risk === "medium" ? "wait" : "quiet"}
          >
            {plain.riskLine}
          </Fact>
          <Fact icon={Undo2} label="Can it be undone?">
            {plain.undo}
          </Fact>
        </dl>

        <div>
          <p className="text-sm font-medium">Exactly what would be written</p>
          <pre className="mt-2 max-h-64 overflow-auto rounded-xl border bg-muted/50 p-4 font-sans text-sm leading-relaxed whitespace-pre-wrap">
            {approval.preview}
          </pre>
        </div>

        <p className="grid grid-cols-[auto_minmax(0,1fr)] gap-2.5 rounded-xl bg-muted/60 p-4 text-sm leading-relaxed">
          <FlaskConical aria-hidden className="mt-0.5 size-4 text-muted-foreground" />
          <span>{plain.demo}</span>
        </p>

        <Collapsible>
          <CollapsibleTrigger className="group flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 rounded-lg border px-3 text-left text-sm font-medium md:min-h-9">
            <span>Technical detail: all affected records, permission and exact payload</span>
            <ChevronDown
              aria-hidden
              className="size-4 text-muted-foreground transition-transform group-data-[state=open]:rotate-180"
            />
          </CollapsibleTrigger>
          <CollapsibleContent className="mt-3 grid gap-4">
            <dl className="grid gap-3 text-sm sm:grid-cols-3">
              <div>
                <dt className="text-muted-foreground">Permission used</dt>
                <dd className="mt-0.5 font-medium">{approval.permission}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Kind of action</dt>
                <dd className="mt-0.5 font-medium">{RISK_CLASS_LABEL[approval.riskClass]}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Asked · workflow version</dt>
                <dd className="mt-0.5 font-medium">
                  {now ? ago(approval.createdAt, now) : formatDateTime(approval.createdAt)} · v
                  {approval.workflowVersion}
                </dd>
              </div>
            </dl>
            <ul className="grid gap-1 text-sm">
              {approval.affected.length === 0 ? (
                <li className="text-muted-foreground">No records.</li>
              ) : (
                approval.affected.map((row) => (
                  <li key={row} className="grid grid-cols-[auto_minmax(0,1fr)] gap-2">
                    <span aria-hidden className="mt-2 size-1 rounded-full bg-muted-foreground" />
                    {row}
                  </li>
                ))
              )}
            </ul>
            <div>
              <p className="label-mono mb-1">Payload · fingerprint {approval.fingerprint}</p>
              <pre className="max-h-72 overflow-auto rounded-lg border bg-muted/50 p-3 font-mono text-[11.5px] leading-relaxed whitespace-pre-wrap">
                {approval.payload}
              </pre>
            </div>
          </CollapsibleContent>
        </Collapsible>

        {approval.note ? (
          <p className="text-sm text-muted-foreground">
            <span className="font-medium text-foreground">Note:</span> {approval.note}
          </p>
        ) : null}
        {problem ? (
          <Notice tone="danger">{problem} This request can no longer be approved or run.</Notice>
        ) : null}
      </div>

      {approval.status === "pending" ? (
        <form
          className="grid gap-4 border-t bg-muted/40 p-6 sm:px-8"
          onSubmit={(e) => {
            e.preventDefault();
            const failure = apply(
              approveAction(state, approval.id, typed, clock()),
              `Approval W${approval.number} recorded. Nothing was performed.`,
            );
            setError(failure);
            if (failure === "") setTyped("");
          }}
        >
          <div className="grid gap-1.5">
            <Label htmlFor={inputId}>
              To approve exactly this and nothing else, type{" "}
              <span className="font-mono font-semibold">{command}</span>
            </Label>
            <Input
              id={inputId}
              value={typed}
              onChange={(e) => {
                setTyped(e.target.value);
                setError("");
              }}
              placeholder={command}
              autoComplete="off"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              className="font-mono sm:max-w-xs"
              aria-invalid={error ? true : undefined}
            />
            {error ? (
              <p role="alert" className="text-xs font-medium text-destructive">
                {error}
              </p>
            ) : null}
          </div>
          <div className="grid grid-cols-2 gap-2 sm:flex">
            <Button type="submit">Record approval</Button>
            <Button
              type="button"
              variant="outline"
              onClick={() =>
                setError(
                  apply(
                    rejectAction(state, approval.id, "", clock()),
                    `Approval W${approval.number} rejected. Nothing was sent.`,
                  ),
                )
              }
            >
              Reject
            </Button>
            <Button asChild type="button" variant="ghost" className="col-span-2">
              <Link to="/studio" search={{ edit: approval.workflowId }}>
                Change the workflow instead
              </Link>
            </Button>
          </div>
        </form>
      ) : null}

      {approval.status === "approved" ? (
        <div className="grid gap-4 border-t bg-muted/40 p-6 sm:px-8">
          <p className="flex flex-wrap items-center gap-2 text-sm">
            <Chip tone="info">Simulated in this demo</Chip> Running it re-checks the payload against
            your approval, logs the outcome and sends nothing.
          </p>
          {error ? (
            <p role="alert" className="text-xs font-medium text-destructive">
              {error}
            </p>
          ) : null}
          <div className="grid grid-cols-2 gap-2 sm:flex">
            <Button
              onClick={() =>
                setError(
                  apply(
                    executeApproved(state, approval.id, clock()),
                    `Simulated. Nothing was sent to ${approval.destination}.`,
                  ),
                )
              }
            >
              <Play /> Run simulation
            </Button>
            <Button
              variant="outline"
              onClick={() =>
                setError(
                  apply(
                    rejectAction(
                      state,
                      approval.id,
                      "Approval withdrawn before it was used.",
                      clock(),
                    ),
                    `Approval W${approval.number} withdrawn.`,
                  ),
                )
              }
            >
              Withdraw approval
            </Button>
          </div>
        </div>
      ) : null}
    </li>
  );
}