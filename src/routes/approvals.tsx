import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ChevronDown, Lock, Plus } from "lucide-react";
import { toast } from "sonner";

import { WorkflowApprovals } from "@/components/loom/approval-centre";
import { Segmented } from "@/components/loom/bits";
import { ProposalComposer } from "@/components/poa/proposal-composer";
import {
  ConfirmButton,
  EmptyState,
  Notice,
  PageHeader,
  Panel,
  StatusBadge,
} from "@/components/poa/ui-bits";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  approveProposals,
  EXECUTION_INTEGRATIONS_CONNECTED,
  expectedApprovalCommand,
  transitionProposal,
} from "@/lib/poa/approval";
import { pageHead } from "@/lib/poa/head";
import {
  PROPOSAL_STATUSES,
  PROPOSAL_TEXT_FIELDS,
  type Proposal,
  type ProposalStatus,
} from "@/lib/poa/schema";
import { formatDateTime } from "@/lib/poa/storage";
import { clock, moduleName, useStore } from "@/state/store";

export const Route = createFileRoute("/approvals")({
  validateSearch: (
    search: Record<string, unknown>,
  ): { status?: string; compose?: string; tab?: string } => {
    const status = search["status"];
    const compose = search["compose"];
    const tab = search["tab"];
    return {
      ...(typeof status === "string" ? { status } : {}),
      ...(typeof compose === "string" ? { compose } : {}),
      ...(typeof tab === "string" ? { tab } : {}),
    };
  },
  head: () =>
    pageHead(
      "Approval Centre",
      "Review the exact payload, destination, affected records, permission and risk of each action before it may run.",
    ),
  component: ApprovalsPage,
});

function ApprovalsPage() {
  const { tab, status, compose } = Route.useSearch();
  const navigate = Route.useNavigate();
  const { state } = useStore();
  const active =
    tab === "proposals" || (tab === undefined && (status !== undefined || compose !== undefined))
      ? "proposals"
      : "workflow";
  const waiting = state.loom.approvals.filter((a) => a.status === "pending").length;
  const proposals = state.proposals.filter((p) => p.status === "Awaiting Approval").length;
  return (
    <>
      <PageHeader
        eyebrow="Operate"
        title="Approval Centre"
        description="Nothing that acts outside this app, is visible to others, moves money, removes something or changes access may run without your approval of its exact payload."
      />
      <Segmented
        label="Approval type"
        value={active}
        options={[
          { value: "workflow", label: `Workflow actions (${waiting})` },
          { value: "proposals", label: `Proposals (${proposals})` },
        ]}
        onChange={(value) => void navigate({ to: ".", search: { tab: value } })}
        className="mb-5"
      />
      {active === "workflow" ? <WorkflowApprovals /> : <ProposalsQueue />}
    </>
  );
}

function ProposalsQueue() {
  const { status, compose } = Route.useSearch();
  const navigate = Route.useNavigate();
  const { state, replace } = useStore();
  const [selected, setSelected] = useState<number[]>([]);
  const [typed, setTyped] = useState("");
  const [gateError, setGateError] = useState("");
  const [composerOpen, setComposerOpen] = useState(false);
  const [editing, setEditing] = useState<Proposal | null>(null);

  // A quick action elsewhere can ask for the composer; open it once and drop the flag from the URL.
  useEffect(() => {
    if (compose === undefined) return;
    setEditing(null);
    setComposerOpen(true);
    void navigate({
      to: ".",
      search: (prev) => ({ tab: "proposals", ...(prev.status ? { status: prev.status } : {}) }),
      replace: true,
    });
  }, [compose, navigate]);

  const filter = PROPOSAL_STATUSES.find((s) => s === status);
  const visible = filter ? state.proposals.filter((p) => p.status === filter) : state.proposals;
  const awaitingIds = state.proposals
    .filter((p) => p.status === "Awaiting Approval")
    .map((p) => p.id);
  const activeSelection = selected.filter((id) => awaitingIds.includes(id)).sort((a, b) => a - b);

  const move = (id: number, to: ProposalStatus, note: string) => {
    const result = transitionProposal(state, id, to, clock(), note);
    if (!result.ok) return void toast.error(result.error);
    replace(result.state);
    toast.success(`Proposal ${id} is now ${to}.`);
  };

  const approve = () => {
    const result = approveProposals(state, typed, activeSelection, clock());
    if (!result.ok) {
      setGateError(result.error);
      return;
    }
    replace(result.state);
    setGateError("");
    setTyped("");
    setSelected([]);
    toast.success(
      `Approval recorded for proposal${result.ids.length === 1 ? "" : "s"} ${result.ids.join(", ")}. No external action was performed.`,
      { duration: 8000 },
    );
  };

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[1.0625rem]">Proposals you wrote</h2>
        <Button
          size="sm"
          onClick={() => {
            setEditing(null);
            setComposerOpen(true);
          }}
        >
          <Plus className="size-4" /> New proposal
        </Button>
      </div>

      <Notice tone="warning" title="An approval record does not perform an action" className="mb-5">
        This prototype only records your decision. Approving a proposal does not publish, send,
        charge, delete, deploy or change anything anywhere. A proposal can never be marked Executed
        here.
      </Notice>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <aside className="grid content-start gap-5 lg:order-last">
          <Panel
            title="Approval gate"
            description="Silence, “maybe”, “ok” or “yes” approve nothing."
          >
            {awaitingIds.length === 0 ? (
              <EmptyState title="Nothing is awaiting approval" />
            ) : (
              <form
                className="grid gap-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  approve();
                }}
              >
                <p className="text-sm text-muted-foreground">
                  {activeSelection.length === 0
                    ? "Tick the proposals you want to approve, then type the confirmation."
                    : `Selected: ${activeSelection.map((id) => `#${id}`).join(", ")}`}
                </p>
                <div className="grid gap-1.5">
                  <Label htmlFor="approval-input">Typed confirmation</Label>
                  <Input
                    id="approval-input"
                    value={typed}
                    onChange={(e) => {
                      setTyped(e.target.value);
                      setGateError("");
                    }}
                    placeholder="approve [numbers]"
                    autoComplete="off"
                    autoCapitalize="off"
                    autoCorrect="off"
                    spellCheck={false}
                    className="font-mono"
                    aria-describedby="approval-help"
                    aria-invalid={gateError ? true : undefined}
                  />
                  <p id="approval-help" className="text-xs text-muted-foreground">
                    {activeSelection.length > 0 ? (
                      <>
                        Type exactly{" "}
                        <span className="font-mono text-foreground">
                          {expectedApprovalCommand(activeSelection)}
                        </span>{" "}
                        in lower case. The numbers must match the selection exactly.
                      </>
                    ) : (
                      "Lower case “approve” followed by the selected proposal numbers."
                    )}
                  </p>
                  {gateError ? (
                    <p role="alert" className="text-xs font-medium text-destructive">
                      {gateError}
                    </p>
                  ) : null}
                </div>
                <Button type="submit" disabled={activeSelection.length === 0}>
                  Record approval
                </Button>
              </form>
            )}
          </Panel>

          <Panel title="Execution" action={<StatusBadge status="Not Connected" />}>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Execution integrations not connected. Publish, send, charge, delete, edit-live,
              payment, customer-data, deploy, GitHub push or merge, and permission-changing actions
              do not exist in this prototype.
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="mt-3 w-full"
              disabled={!EXECUTION_INTEGRATIONS_CONNECTED}
              aria-describedby="execution-disabled-reason"
            >
              <Lock className="size-4" /> Execute approved proposals
            </Button>
            <p id="execution-disabled-reason" className="mt-2 text-xs text-muted-foreground">
              Disabled: there is nothing to execute with.
            </p>
          </Panel>
        </aside>

        <div className="min-w-0">
          <div className="mb-3 flex items-center gap-2">
            <Label htmlFor="status-filter" className="text-xs text-muted-foreground">
              Show
            </Label>
            <Select
              value={filter ?? "all"}
              onValueChange={(v) =>
                navigate({
                  to: ".",
                  search: v === "all" ? { tab: "proposals" } : { tab: "proposals", status: v },
                })
              }
            >
              <SelectTrigger id="status-filter" className="h-8 w-48 text-sm">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All proposals ({state.proposals.length})</SelectItem>
                {PROPOSAL_STATUSES.map((s) => (
                  <SelectItem key={s} value={s}>
                    {s} ({state.proposals.filter((p) => p.status === s).length})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {visible.length === 0 ? (
            <EmptyState title={filter ? `No ${filter} proposals` : "No proposals yet"}>
              {filter
                ? "Choose another status to see other proposals."
                : "Create a proposal for any action that would change something outside this dashboard."}
            </EmptyState>
          ) : (
            <ul className="grid gap-3">
              {visible.map((p) => (
                <li key={p.id}>
                  <ProposalCard
                    proposal={p}
                    module={moduleName(state, p.moduleId)}
                    selected={activeSelection.includes(p.id)}
                    onSelect={(checked) => {
                      setGateError("");
                      setSelected((ids) =>
                        checked
                          ? [...ids.filter((id) => id !== p.id), p.id]
                          : ids.filter((id) => id !== p.id),
                      );
                    }}
                    onEdit={() => {
                      setEditing(p);
                      setComposerOpen(true);
                    }}
                    onMove={move}
                  />
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <ProposalComposer
        open={composerOpen}
        proposal={editing}
        onClose={() => setComposerOpen(false)}
      />
    </>
  );
}

function ProposalCard({
  proposal: p,
  module,
  selected,
  onSelect,
  onEdit,
  onMove,
}: {
  proposal: Proposal;
  module: string;
  selected: boolean;
  onSelect: (checked: boolean) => void;
  onEdit: () => void;
  onMove: (id: number, to: ProposalStatus, note: string) => void;
}) {
  const [open, setOpen] = useState(p.status === "Draft" || p.status === "Awaiting Approval");
  const awaiting = p.status === "Awaiting Approval";
  return (
    <article
      aria-label={`Proposal ${p.id}`}
      className={`surface ${selected ? "border-primary ring-1 ring-primary" : ""}`}
    >
      <Collapsible open={open} onOpenChange={setOpen}>
        <header className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-3 px-4 py-3">
          {awaiting ? (
            <Checkbox
              checked={selected}
              onCheckedChange={(c) => onSelect(c === true)}
              aria-label={`Select proposal ${p.id} for approval`}
              className="mt-1"
            />
          ) : (
            <span aria-hidden className="w-4" />
          )}
          <div className="min-w-0">
            <p className="font-mono text-xs text-muted-foreground">Proposal {p.id}</p>
            <h3 className="mt-0.5 text-sm font-semibold break-words text-foreground">
              {p.action || "Untitled action"}
            </h3>
            <p className="mt-0.5 text-xs break-words text-muted-foreground">
              {p.target || "Target not stated"} · {module}
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <StatusBadge status={p.status === "Approved" ? "Approved — not executed" : p.status} />
            <CollapsibleTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="size-7"
                aria-label={`${open ? "Hide" : "Show"} details of proposal ${p.id}`}
              >
                <ChevronDown
                  className={`size-4 transition-transform ${open ? "rotate-180" : ""}`}
                />
              </Button>
            </CollapsibleTrigger>
          </div>
        </header>
        <CollapsibleContent>
          <dl className="grid gap-x-6 gap-y-3 border-t px-4 py-3 sm:grid-cols-2">
            {PROPOSAL_TEXT_FIELDS.filter((f) => f.key !== "action" && f.key !== "target").map(
              (f) => (
                <div key={f.key} className="min-w-0">
                  <dt className="text-xs font-medium text-muted-foreground">{f.label}</dt>
                  <dd className="mt-0.5 text-sm break-words whitespace-pre-wrap">
                    {p[f.key] ? (
                      p[f.key]
                    ) : (
                      <span className="text-muted-foreground italic">Not supplied</span>
                    )}
                  </dd>
                </div>
              ),
            )}
          </dl>
          <div className="border-t px-4 py-3">
            <p className="text-xs font-medium text-muted-foreground">History</p>
            <ol className="mt-1 grid gap-1">
              {p.history.map((h, index) => (
                <li key={`${h.at}-${index}`} className="text-xs break-words text-muted-foreground">
                  {formatDateTime(h.at)} — {h.to}. {h.note}
                </li>
              ))}
            </ol>
          </div>
        </CollapsibleContent>
      </Collapsible>

      <footer className="flex flex-wrap items-center gap-2 border-t px-4 py-2.5">
        {p.status === "Draft" ? (
          <>
            <Button size="sm" variant="outline" onClick={onEdit}>
              Edit
            </Button>
            <Button
              size="sm"
              onClick={() => onMove(p.id, "Awaiting Approval", "Sent to the owner for approval.")}
            >
              Send for approval
            </Button>
          </>
        ) : null}
        {awaiting ? (
          <>
            <ConfirmButton
              title={`Reject proposal ${p.id}?`}
              description="It is marked Rejected and nothing is done. You can revise it as a draft later."
              confirmLabel="Reject proposal"
              onConfirm={() => onMove(p.id, "Rejected", "Rejected by the owner.")}
              trigger={
                <Button size="sm" variant="outline">
                  Reject
                </Button>
              }
            />
            <Button
              size="sm"
              variant="ghost"
              onClick={() => onMove(p.id, "Draft", "Withdrawn to draft for changes.")}
            >
              Back to draft
            </Button>
            <span className="text-xs text-muted-foreground">
              Approve with the typed confirmation.
            </span>
          </>
        ) : null}
        {p.status === "Approved" ? (
          <span className="text-xs text-muted-foreground">
            Approval recorded. Not executed — execution integrations not connected.
          </span>
        ) : null}
        {p.status === "Rejected" ? (
          <Button
            size="sm"
            variant="outline"
            onClick={() => onMove(p.id, "Draft", "Reopened as a draft for revision.")}
          >
            Revise as draft
          </Button>
        ) : null}
        {p.status === "Draft" || awaiting || p.status === "Approved" ? (
          <ConfirmButton
            title={`Cancel proposal ${p.id}?`}
            description="It is marked Cancelled and stays in the record. This cannot be undone."
            confirmLabel="Cancel proposal"
            onConfirm={() => onMove(p.id, "Cancelled", "Cancelled by the owner.")}
            trigger={
              <Button size="sm" variant="ghost" className="ml-auto text-muted-foreground">
                Cancel proposal
              </Button>
            }
          />
        ) : null}
        {p.status === "Cancelled" ? (
          <span className="text-xs text-muted-foreground">Cancelled. No action was taken.</span>
        ) : null}
      </footer>
    </article>
  );
}