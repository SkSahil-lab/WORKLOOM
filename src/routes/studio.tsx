import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowLeft,
  CalendarClock,
  ChevronDown,
  Eye,
  Pause,
  Pencil,
  Play,
  Plus,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";

import {
  Chip,
  DemoBadge,
  RiskChip,
  Segmented,
  useNow,
  WorkflowStatusChip,
} from "@/components/loom/bits";
import { LinkedDiagrams } from "@/components/loom/diagram-links";
import { WorkflowPreview } from "@/components/loom/workflow-preview";
import {
  ConfirmButton,
  EmptyState,
  FieldRow,
  Fold,
  Notice,
  PageHeader,
  Panel,
} from "@/components/poa/ui-bits";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { sourceConn, sourceName, SOURCES, sourceUsable } from "@/lib/loom/adapters";
import { matchRecords, nextDueText, runWorkflow } from "@/lib/loom/engine";
import { explainWorkflow } from "@/lib/loom/guide";
import {
  ACTION_TYPES,
  CONDITION_TYPES,
  SCHEDULES,
  TRIGGER_TYPES,
  type Workflow,
  type WorkflowStatus,
} from "@/lib/loom/schema";
import {
  ACTIONS,
  blankWorkflow,
  CONDITIONS,
  deleteWorkflow,
  describeTrigger,
  fromTemplate,
  neededSources,
  needsApproval,
  newAction,
  newCondition,
  permissionsFor,
  requiresApproval,
  RISK_CLASS_LABEL,
  saveWorkflow,
  SCHEDULE_LABEL,
  setWorkflowStatus,
  TEMPLATES,
} from "@/lib/loom/workflows";
import { pageHead } from "@/lib/poa/head";
import { oneOf } from "@/lib/poa/schema";
import { clock, newId, useStore } from "@/state/store";

export const Route = createFileRoute("/studio")({
  validateSearch: (search: Record<string, unknown>): { template?: string; edit?: string } => {
    const template = search["template"];
    const edit = search["edit"];
    return {
      ...(typeof template === "string" ? { template } : {}),
      ...(typeof edit === "string" ? { edit } : {}),
    };
  },
  head: () =>
    pageHead(
      "Automation Studio",
      "Build a workflow: trigger, conditions, actions, schedule, permissions and expected outcome.",
    ),
  component: StudioPage,
});

const TRIGGER_LABEL = {
  manual: "Manual",
  schedule: "Schedule",
  source_event: "Source sync",
} as const;
const KINDS = ["project", "task", "decision", "activity"] as const;

function StudioPage() {
  const { template, edit } = Route.useSearch();
  const navigate = Route.useNavigate();
  const { state, replace } = useStore();
  const now = useNow();
  const [draft, setDraft] = useState<Workflow | null>(null);
  // A plain-language walk through a template or a saved workflow. Opening it changes nothing.
  const [preview, setPreview] = useState<Workflow | null>(null);
  const saved = (wf: Workflow) => state.loom.workflows.some((w) => w.id === wf.id);

  // A link from elsewhere can ask for a template or a workflow to edit; open it once, then tidy the address.
  useEffect(() => {
    if (template === undefined && edit === undefined) return;
    if (template !== undefined) setPreview(fromTemplate(template, newId, new Date().toISOString()));
    else setDraft(state.loom.workflows.find((w) => w.id === edit) ?? null);
    void navigate({ to: ".", search: {}, replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [template, edit, navigate]);

  const run = (wf: Workflow) => {
    const result = runWorkflow(state, wf.id, "manual", clock());
    if (!result.ok) return void toast.error(result.error);
    replace(result.state);
    const status = result.run?.status;
    if (status === "failed") toast.error(`${wf.name} failed. ${result.run?.error ?? ""}`);
    else if (status === "awaiting_approval")
      toast.message(`${wf.name} is waiting for your approval. Nothing was sent.`);
    else if (status === "skipped")
      toast.message(`${wf.name}: nothing matched, so nothing was done.`);
    else toast.success(`${wf.name} finished. See the Automation Monitor for its output.`);
  };
  const setStatus = (wf: Workflow, status: WorkflowStatus) => {
    const result = setWorkflowStatus(state, wf.id, status, clock());
    if (!result.ok) return void toast.error(result.error);
    replace(result.state);
    toast.success(
      status === "active"
        ? `${wf.name} is scheduled. It runs while the app is open.`
        : `${wf.name} paused.`,
    );
  };

  if (draft) {
    return (
      <Builder
        key={draft.id}
        initial={draft}
        isNew={!state.loom.workflows.some((w) => w.id === draft.id)}
        onClose={() => setDraft(null)}
      />
    );
  }

  return (
    <>
      <PageHeader
        eyebrow="Build"
        title="Automation Studio"
        description="Pick a chore to hand over. Each automation says in plain words when it runs, what it does and what needs your approval. Anything outside WORKLOOM is only simulated in this demo."
        actions={
          <Button
            variant="outline"
            onClick={() => setDraft(blankWorkflow(newId, new Date().toISOString()))}
          >
            <Plus /> Build from scratch
          </Button>
        }
      />

      <section aria-labelledby="mine-title">
        <h2 id="mine-title" className="text-[1.35rem]">
          Your workflows
        </h2>
        <p className="mt-1.5 mb-5 text-sm leading-relaxed text-muted-foreground sm:text-[15px]">
          Switched off until you run or schedule them. Schedules only run while WORKLOOM is open.
        </p>
        {state.loom.workflows.length === 0 ? (
          <EmptyState title="No workflows yet">
            Preview a template below to see exactly what it would do, then add it.
          </EmptyState>
        ) : (
          <ul className="grid gap-5 lg:grid-cols-2 lg:gap-6">
            {state.loom.workflows.map((wf) => {
              const plain = explainWorkflow(wf);
              const demo = neededSources(wf).some((id) => sourceConn(state, id).state === "demo");
              return (
                <li key={wf.id} className="surface flex min-w-0 flex-col p-6 sm:p-7">
                  <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
                    <h3 className="title-serif min-w-0 text-[1.125rem] leading-snug">{wf.name}</h3>
                    <WorkflowStatusChip status={wf.status} />
                  </div>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                    {wf.description || "No description."}
                  </p>
                  <dl className="mt-5 grid flex-1 content-start gap-3 text-sm leading-relaxed">
                    <div>
                      <dt className="font-medium">Runs</dt>
                      <dd className="text-muted-foreground">
                        {plain.when}
                        {now && wf.status === "active" ? ` ${nextDueText(wf, now)}.` : ""}
                      </dd>
                    </div>
                    <div>
                      <dt className="font-medium">Does</dt>
                      <dd className="text-muted-foreground">
                        {plain.steps
                          .map((st, i) => (i === 0 ? st.does : st.plain))
                          .join(", then ") || "Nothing yet"}
                        .
                      </dd>
                    </div>
                    <div>
                      <dt className="font-medium">Needs your approval</dt>
                      <dd className="text-muted-foreground">
                        {plain.approval} {demo ? <DemoBadge label="Uses sample data" /> : null}
                      </dd>
                    </div>
                  </dl>
                  <div className="mt-6 grid grid-cols-2 gap-2.5 sm:flex sm:flex-wrap">
                    <Button onClick={() => run(wf)}>
                      <Play /> Run now
                    </Button>
                    {wf.status === "active" ? (
                      <Button variant="outline" onClick={() => setStatus(wf, "paused")}>
                        <Pause /> Pause
                      </Button>
                    ) : wf.trigger.type === "manual" ? null : (
                      <Button variant="outline" onClick={() => setStatus(wf, "active")}>
                        <CalendarClock /> Schedule
                      </Button>
                    )}
                    <Button variant="ghost" onClick={() => setPreview(wf)}>
                      Explain it
                    </Button>
                  </div>
                  <Collapsible className="mt-4 border-t pt-2">
                    <CollapsibleTrigger className="group flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 rounded-md text-left text-sm font-medium text-muted-foreground hover:text-foreground">
                      <span>Edit, sketch or delete · version {wf.version}</span>
                      <ChevronDown
                        aria-hidden
                        className="size-4 transition-transform group-data-[state=open]:rotate-180"
                      />
                    </CollapsibleTrigger>
                    <CollapsibleContent className="grid gap-4 pt-2 pb-1">
                      <LinkedDiagrams
                        linkType="workflow"
                        linkId={wf.id}
                        label={wf.name}
                        kind="workflow"
                        compact
                      />
                      <div className="grid grid-cols-2 gap-2.5 sm:flex sm:flex-wrap">
                        <Button size="sm" variant="outline" onClick={() => setDraft(wf)}>
                          <Pencil /> Edit
                        </Button>
                        <ConfirmButton
                          trigger={
                            <Button size="sm" variant="ghost" aria-label={`Delete ${wf.name}`}>
                              <Trash2 /> Delete
                            </Button>
                          }
                          title={`Delete “${wf.name}”?`}
                          description="Its run history stays in the monitor. Open approvals for it are cancelled."
                          confirmLabel="Delete workflow"
                          onConfirm={() => {
                            const result = deleteWorkflow(state, wf.id, clock());
                            if (!result.ok) return void toast.error(result.error);
                            replace(result.state);
                            toast.success("Workflow deleted.");
                          }}
                        />
                      </div>
                    </CollapsibleContent>
                  </Collapsible>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section aria-labelledby="templates-title" className="mt-12 lg:mt-16">
        <h2 id="templates-title" className="text-[1.35rem]">
          Start from a template
        </h2>
        <p className="mt-1.5 mb-5 text-sm leading-relaxed text-muted-foreground sm:text-[15px]">
          Preview one first. It walks you through when it runs, what it touches and what you get,
          and sets nothing up until you say so.
        </p>
        <ul className="grid gap-5 md:grid-cols-2 lg:gap-6">
          {TEMPLATES.map((t) => {
            const wf = fromTemplate(t.id, () => "preview", "");
            if (!wf) return null;
            const asks = needsApproval(wf);
            return (
              <li key={t.id} className="surface flex min-w-0 flex-col p-6 sm:p-7">
                <h3 className="title-serif text-[1.125rem] leading-snug">{t.name}</h3>
                <p className="mt-2 flex-1 text-sm leading-relaxed text-muted-foreground">
                  {t.description}
                </p>
                <p className="mt-4 text-sm leading-relaxed">
                  <span className="font-medium">Runs:</span>{" "}
                  <span className="text-muted-foreground">{describeTrigger(wf)}.</span>
                </p>
                <p className="mt-1 grid grid-cols-[auto_minmax(0,1fr)] items-start gap-2 text-sm leading-relaxed">
                  <span
                    aria-hidden
                    className={
                      asks
                        ? "mt-1.5 size-2 rounded-full bg-thread"
                        : "mt-1.5 size-2 rounded-full bg-success"
                    }
                  />
                  <span className="text-muted-foreground">
                    {asks
                      ? "Asks you before anything outside WORKLOOM."
                      : "Stays inside WORKLOOM. No approval needed."}
                  </span>
                </p>
                <Button
                  variant="outline"
                  className="mt-6 sm:self-start"
                  aria-label={`Preview ${t.name}`}
                  onClick={() => setPreview(fromTemplate(t.id, newId, new Date().toISOString()))}
                >
                  <Eye /> Preview
                </Button>
              </li>
            );
          })}
        </ul>
        <p className="mt-6 text-sm leading-relaxed text-muted-foreground">
          See what ran in the{" "}
          <Link
            to="/monitor"
            className="font-medium text-primary-ink underline-offset-4 hover:underline"
          >
            Automation Monitor
          </Link>
          .
        </p>
      </section>

      {preview ? (
        <WorkflowPreview
          key={preview.id}
          workflow={preview}
          onClose={() => setPreview(null)}
          {...(saved(preview)
            ? {}
            : {
                onAdd: (wf: Workflow) => {
                  const result = saveWorkflow(state, { ...wf, status: "paused" }, clock());
                  if (!result.ok) return void toast.error(result.error);
                  replace(result.state);
                  setPreview(null);
                  toast.success(`“${wf.name}” added, switched off. Press Run now to try it.`);
                },
              })}
          onCustomise={(wf) => {
            setPreview(null);
            setDraft(wf);
          }}
        />
      ) : null}
    </>
  );
}

function Builder({
  initial,
  isNew,
  onClose,
}: {
  initial: Workflow;
  isNew: boolean;
  onClose: () => void;
}) {
  const { state, replace } = useStore();
  const now = useNow();
  const [wf, setWf] = useState<Workflow>(initial);
  const [error, setError] = useState("");
  const patch = (next: Partial<Workflow>) => {
    setWf((prev) => ({ ...prev, ...next }));
    setError("");
  };
  const matched = useMemo(() => (now ? matchRecords(state, wf, now) : []), [state, wf, now]);
  const permissions = permissionsFor(wf);
  const sources = neededSources(wf);
  const plain = explainWorkflow(wf);
  const approvals = state.loom.approvals.filter(
    (a) => a.workflowId === wf.id && (a.status === "pending" || a.status === "approved"),
  ).length;

  const save = (status: WorkflowStatus) => {
    const result = saveWorkflow(state, { ...wf, status }, clock());
    if (!result.ok) return setError(result.error);
    replace(result.state);
    toast.success(
      status === "active"
        ? "Saved and scheduled."
        : status === "paused"
          ? "Saved. Not scheduled."
          : "Saved as a draft.",
    );
    onClose();
  };

  return (
    <>
      <div className="mb-4">
        <Button variant="ghost" size="sm" onClick={onClose}>
          <ArrowLeft /> All workflows
        </Button>
      </div>
      <PageHeader
        eyebrow={isNew ? "New workflow" : `Editing · version ${wf.version}`}
        title={wf.name.trim() || "Untitled workflow"}
        description="Start with the name and when it runs. The finer settings are folded away until you want them."
      />
      <section aria-labelledby="plain-title" className="surface weave mb-6 p-6 sm:p-7">
        <h2 id="plain-title" className="text-[1.125rem]">
          In plain words
        </h2>
        <dl className="mt-4 grid gap-4 text-sm leading-relaxed md:grid-cols-3" aria-live="polite">
          <div>
            <dt className="font-medium">Runs</dt>
            <dd className="mt-0.5 text-muted-foreground">{plain.when}</dd>
          </div>
          <div>
            <dt className="font-medium">Looks at</dt>
            <dd className="mt-0.5 text-muted-foreground">
              {plain.looksAt} Right now: {matched.length} record{matched.length === 1 ? "" : "s"}.
            </dd>
          </div>
          <div>
            <dt className="font-medium">Needs your approval</dt>
            <dd className="mt-0.5 text-muted-foreground">{plain.approval}</dd>
          </div>
        </dl>
      </section>
      {!isNew && approvals > 0 ? (
        <Notice
          tone="warning"
          title="Changing this workflow cancels its open approvals"
          className="mb-5"
        >
          {approvals} approval{approvals === 1 ? " is" : "s are"} tied to version {wf.version}. If
          you change the name, trigger, conditions or steps, they are invalidated and the action
          must be approved again.
        </Notice>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_21rem] lg:gap-8">
        <div className="grid min-w-0 content-start gap-6">
          <Panel title="Name and purpose">
            <div className="grid gap-4">
              <FieldRow label="Name" htmlFor="wf-name">
                <Input
                  id="wf-name"
                  value={wf.name}
                  maxLength={120}
                  onChange={(e) => patch({ name: e.target.value })}
                  placeholder="Daily project digest"
                />
              </FieldRow>
              <FieldRow label="What it is for" htmlFor="wf-desc">
                <Textarea
                  id="wf-desc"
                  value={wf.description}
                  maxLength={500}
                  rows={2}
                  onChange={(e) => patch({ description: e.target.value })}
                />
              </FieldRow>
            </div>
          </Panel>

          <Panel title="When it runs" description="What starts a run.">
            <div className="grid gap-4">
              <Segmented
                label="Trigger"
                value={wf.trigger.type}
                options={TRIGGER_TYPES.map((t) => ({ value: t, label: TRIGGER_LABEL[t] }))}
                onChange={(type) =>
                  patch({
                    trigger: {
                      ...wf.trigger,
                      type,
                      sourceId:
                        type === "source_event"
                          ? wf.trigger.sourceId || "github"
                          : wf.trigger.sourceId,
                    },
                  })
                }
              />
              {wf.trigger.type === "schedule" ? (
                <div className="grid gap-4 sm:grid-cols-2">
                  <FieldRow label="How often" htmlFor="wf-schedule">
                    <Select
                      value={wf.trigger.schedule}
                      onValueChange={(v) => {
                        const schedule = oneOf(SCHEDULES, v);
                        if (schedule) patch({ trigger: { ...wf.trigger, schedule } });
                      }}
                    >
                      <SelectTrigger id="wf-schedule">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {SCHEDULES.map((s) => (
                          <SelectItem key={s} value={s}>
                            {SCHEDULE_LABEL[s]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </FieldRow>
                  <FieldRow
                    label="Not before"
                    htmlFor="wf-time"
                    hint="Runs the first time the app is open after this time."
                  >
                    <Input
                      id="wf-time"
                      type="time"
                      value={wf.trigger.time}
                      onChange={(e) => patch({ trigger: { ...wf.trigger, time: e.target.value } })}
                    />
                  </FieldRow>
                </div>
              ) : null}
              {wf.trigger.type === "source_event" ? (
                <FieldRow
                  label="When this source syncs"
                  htmlFor="wf-source"
                  hint="In this demo a sync happens when you press “Sync now” in Integrations."
                >
                  <Select
                    value={wf.trigger.sourceId || "github"}
                    onValueChange={(sourceId) => patch({ trigger: { ...wf.trigger, sourceId } })}
                  >
                    <SelectTrigger id="wf-source">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {SOURCES.filter((s) => s.kind === "demo").map((s) => (
                        <SelectItem key={s.id} value={s.id}>
                          {s.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </FieldRow>
              ) : null}
              {wf.trigger.type === "manual" ? (
                <p className="text-sm text-muted-foreground">Runs only when you press Run now.</p>
              ) : null}
            </div>
          </Panel>

          <Fold
            title="Narrow what it looks at"
            summary={
              wf.conditions.length === 0
                ? "Optional. Right now it looks at everything you have linked."
                : `${wf.conditions.length} condition${wf.conditions.length === 1 ? "" : "s"} · ${matched.length} record${matched.length === 1 ? "" : "s"} match`
            }
          >
            {wf.conditions.length === 0 ? (
              <p className="mb-3 text-sm text-muted-foreground">No conditions yet.</p>
            ) : (
              <ul className="mb-3 grid gap-2">
                {wf.conditions.map((c) => {
                  const def = CONDITIONS[c.type];
                  const set = (value: string) =>
                    patch({
                      conditions: wf.conditions.map((x) => (x.id === c.id ? { ...x, value } : x)),
                    });
                  return (
                    <li
                      key={c.id}
                      className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-lg border bg-muted/40 p-2.5 sm:grid-cols-[minmax(0,1fr)_11rem_auto]"
                    >
                      <p className="min-w-0 text-sm font-medium">
                        {def.label}
                        <span className="block text-xs font-normal text-muted-foreground">
                          {def.hint}
                        </span>
                      </p>
                      <div className="order-last col-span-2 sm:order-none sm:col-span-1">
                        {def.value === "number" ? (
                          <Input
                            aria-label={`${def.label} value`}
                            type="number"
                            min={0}
                            max={365}
                            value={c.value}
                            onChange={(e) => set(e.target.value)}
                          />
                        ) : def.value === "text" ? (
                          <Input
                            aria-label={`${def.label} value`}
                            value={c.value}
                            maxLength={120}
                            onChange={(e) => set(e.target.value)}
                          />
                        ) : def.value === "source" ? (
                          <Select value={c.value || "local"} onValueChange={set}>
                            <SelectTrigger aria-label="Source">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {SOURCES.filter((s) => s.kind !== "planned").map((s) => (
                                <SelectItem key={s.id} value={s.id}>
                                  {s.name}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        ) : def.value === "kind" ? (
                          <Select value={c.value || "task"} onValueChange={set}>
                            <SelectTrigger aria-label="Record kind">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {KINDS.map((k) => (
                                <SelectItem key={k} value={k}>
                                  {k[0]?.toUpperCase()}
                                  {k.slice(1)}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        ) : null}
                      </div>
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        aria-label={`Remove condition: ${def.label}`}
                        onClick={() =>
                          patch({ conditions: wf.conditions.filter((x) => x.id !== c.id) })
                        }
                      >
                        <X />
                      </Button>
                    </li>
                  );
                })}
              </ul>
            )}
            <Select
              value=""
              onValueChange={(v) => {
                const type = oneOf(CONDITION_TYPES, v);
                if (type && wf.conditions.length < 8)
                  patch({ conditions: [...wf.conditions, newCondition(type, newId)] });
              }}
            >
              <SelectTrigger aria-label="Add a condition" className="sm:w-64">
                <SelectValue placeholder="+ Add a condition" />
              </SelectTrigger>
              <SelectContent>
                {CONDITION_TYPES.map((t) => (
                  <SelectItem key={t} value={t}>
                    {CONDITIONS[t].label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="mt-3 text-sm text-muted-foreground" aria-live="polite">
              Right now this matches{" "}
              <span className="font-semibold text-foreground tabular-nums">{matched.length}</span>{" "}
              record{matched.length === 1 ? "" : "s"}
              {matched.some((r) => r.demo) ? (
                <>
                  , including demo records <DemoBadge className="ml-1" />
                </>
              ) : null}
              .
            </p>
          </Fold>

          <Panel
            title="What it does"
            description="Steps run in order. A step outside WORKLOOM stops and waits for your approval."
          >
            <ul className="grid gap-3">
              {wf.actions.map((a, index) => {
                const def = ACTIONS[a.type];
                const set = (next: Partial<typeof a>) =>
                  patch({
                    actions: wf.actions.map((x) => (x.id === a.id ? { ...x, ...next } : x)),
                  });
                return (
                  <li key={a.id} className="rounded-xl border p-4 sm:p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="label-mono">Step {index + 1}</p>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Chip tone={requiresApproval(def.riskClass) ? "wait" : "good"}>
                          {requiresApproval(def.riskClass) ? "Approval · simulated" : "Runs in app"}
                        </Chip>
                        <RiskChip risk={def.risk} />
                        <Button
                          size="icon-sm"
                          variant="ghost"
                          aria-label={`Remove step ${index + 1}`}
                          onClick={() =>
                            patch({ actions: wf.actions.filter((x) => x.id !== a.id) })
                          }
                        >
                          <X />
                        </Button>
                      </div>
                    </div>
                    <div className="mt-2 grid gap-3">
                      <Select
                        value={a.type}
                        onValueChange={(v) => {
                          const type = oneOf(ACTION_TYPES, v);
                          if (type)
                            set({
                              type,
                              destination: ACTIONS[type].destination,
                              text: ACTIONS[type].text,
                            });
                        }}
                      >
                        <SelectTrigger aria-label={`Step ${index + 1} action`}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {ACTION_TYPES.map((t) => (
                            <SelectItem key={t} value={t}>
                              {ACTIONS[t].label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <p className="text-sm leading-relaxed text-muted-foreground">
                        {def.blurb} {RISK_CLASS_LABEL[def.riskClass]}.
                        {def.undoable === "none" ? "" : ` Can it be undone? ${def.undo}`}
                      </p>
                      <Collapsible>
                        <CollapsibleTrigger className="group flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 rounded-md text-left text-sm font-medium text-primary-ink md:min-h-9">
                          <span>Change where it goes or what it says</span>
                          <ChevronDown
                            aria-hidden
                            className="size-4 transition-transform group-data-[state=open]:rotate-180"
                          />
                        </CollapsibleTrigger>
                        <CollapsibleContent className="grid gap-3 pt-2">
                          <FieldRow label="Destination" htmlFor={`dest-${a.id}`}>
                            <Input
                              id={`dest-${a.id}`}
                              value={a.destination}
                              maxLength={200}
                              onChange={(e) => set({ destination: e.target.value })}
                            />
                          </FieldRow>
                          <FieldRow
                            label={
                              a.type === "local.report"
                                ? "Report period (day, week or month)"
                                : a.type === "local.task"
                                  ? "Task title"
                                  : "Instruction"
                            }
                            htmlFor={`text-${a.id}`}
                          >
                            <Textarea
                              id={`text-${a.id}`}
                              value={a.text}
                              rows={2}
                              maxLength={1000}
                              onChange={(e) => set({ text: e.target.value })}
                            />
                          </FieldRow>
                        </CollapsibleContent>
                      </Collapsible>
                    </div>
                  </li>
                );
              })}
            </ul>
            <Button
              size="sm"
              variant="outline"
              className="mt-3"
              disabled={wf.actions.length >= 8}
              onClick={() => patch({ actions: [...wf.actions, newAction("local.digest", newId)] })}
            >
              <Plus /> Add a step
            </Button>
          </Panel>

          <Fold
            title="Expected outcome and time estimate"
            summary={`About ${wf.baselineMinutes} min by hand per run (your estimate, never counted as measured).`}
          >
            <div className="grid gap-4">
              <FieldRow
                label="Expected outcome"
                htmlFor="wf-outcome"
                hint="What you should be able to see after a successful run."
              >
                <Textarea
                  id="wf-outcome"
                  value={wf.expectedOutcome}
                  rows={2}
                  maxLength={500}
                  onChange={(e) => patch({ expectedOutcome: e.target.value })}
                />
              </FieldRow>
              <FieldRow
                label="Baseline: minutes this takes by hand, per run"
                htmlFor="wf-baseline"
                hint="Your own estimate. Reports show it as an estimate, never as measured time."
              >
                <Input
                  id="wf-baseline"
                  type="number"
                  min={0}
                  max={600}
                  className="w-32"
                  value={String(wf.baselineMinutes)}
                  onChange={(e) =>
                    patch({
                      baselineMinutes: Math.max(
                        0,
                        Math.min(600, Math.round(Number(e.target.value) || 0)),
                      ),
                    })
                  }
                />
              </FieldRow>
            </div>
          </Fold>
        </div>

        <aside className="grid min-w-0 content-start gap-6 lg:sticky lg:top-16 lg:self-start">
          <Panel title="What it may do">
            <ul className="grid gap-2.5">
              {permissions.map((p) => (
                <li key={p.label} className="grid grid-cols-[auto_minmax(0,1fr)] gap-2 text-sm">
                  <ShieldCheck
                    aria-hidden
                    className={
                      p.approval ? "mt-0.5 size-4 text-warning" : "mt-0.5 size-4 text-success"
                    }
                  />
                  <span>
                    {p.label}
                    <span className="block text-xs text-muted-foreground">
                      {p.approval
                        ? "Each use needs your approval · simulated"
                        : "No approval needed"}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
            <dl className="mt-4 grid gap-2 border-t pt-3 text-sm">
              <div className="flex items-center justify-between gap-2">
                <dt className="text-muted-foreground">Mode</dt>
                <dd>
                  <Chip tone="info">
                    {needsApproval(wf) ? "Simulated outside the app" : "In-app only"}
                  </Chip>
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="shrink-0 text-muted-foreground">Starts</dt>
                <dd className="text-right">{describeTrigger(wf)}</dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="shrink-0 text-muted-foreground">Matches now</dt>
                <dd className="tabular-nums">{matched.length}</dd>
              </div>
            </dl>
            {sources.map((id) => {
              const conn = sourceConn(state, id);
              return sourceUsable(conn) ? null : (
                <Notice key={id} tone="warning" className="mt-3">
                  {sourceName(id)} is not linked, so a run would fail.{" "}
                  <Link to="/integrations" className="font-medium underline underline-offset-4">
                    Open Integrations
                  </Link>
                  .
                </Notice>
              );
            })}
          </Panel>

          {!isNew ? (
            <Panel
              title="Visual sketch"
              description="A drawing of this workflow for planning. It never runs; these settings do."
            >
              <LinkedDiagrams linkType="workflow" linkId={wf.id} label={wf.name} kind="workflow" />
            </Panel>
          ) : null}

          <div className="surface sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-10 grid gap-2 p-3 md:static">
            {error ? (
              <p role="alert" className="text-xs font-medium text-destructive">
                {error}
              </p>
            ) : null}
            <Button onClick={() => save(wf.trigger.type === "manual" ? "paused" : "active")}>
              {wf.trigger.type === "manual" ? "Save workflow" : "Save and schedule"}
            </Button>
            <div className="grid grid-cols-2 gap-2">
              <Button variant="outline" onClick={() => save("paused")}>
                Save paused
              </Button>
              <Button variant="ghost" onClick={onClose}>
                Discard
              </Button>
            </div>
          </div>
        </aside>
      </div>
    </>
  );
}