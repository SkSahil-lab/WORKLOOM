import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Download, FlaskConical, History, Play } from "lucide-react";
import { toast } from "sonner";

import { EmptyState, Notice, PageHeader, Panel, StatusBadge } from "@/components/poa/ui-bits";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  applyRun,
  dryRun,
  nextRunFor,
  RULES,
  ruleState,
  setRuleEnabled,
  type RuleDef,
  type RunPlan,
} from "@/lib/poa/automation";
import { pageHead } from "@/lib/poa/head";
import { downloadText, formatDateTime, toCsv, todayIso } from "@/lib/poa/storage";
import { clock, moduleName, useStore } from "@/state/store";

const TABS = ["rules", "log", "roadmap"] as const;

export const Route = createFileRoute("/automation")({
  validateSearch: (search: Record<string, unknown>): { tab?: string } => {
    const tab = search["tab"];
    return typeof tab === "string" ? { tab } : {};
  },
  head: () =>
    pageHead(
      "Automation",
      "Built-in rules that add tasks and Draft proposals inside this browser, with dry runs and a run log.",
    ),
  component: AutomationPage,
});

const CADENCE_TEXT = { daily: "Once a day", weekly: "Once a week", monthly: "Once a month" };

function AutomationPage() {
  const { tab } = Route.useSearch();
  const navigate = Route.useNavigate();
  const active = TABS.find((t) => t === tab) ?? "rules";
  return (
    <>
      <PageHeader
        title="Automation"
        description="Rules that tidy your own to-do list. They run only while this app is open."
      />
      <Notice title="What a rule can and cannot do" className="mb-5">
        A rule can only add tasks and Draft proposals to the records in this browser. It can never
        ask for approval, approve, execute, send, post, pay, delete or change anything outside the
        app. Approval still needs you to type <span className="font-mono">approve [numbers]</span>{" "}
        in the Approval Queue, and execution integrations are not connected.
      </Notice>
      <CapabilityPanel />
      <Tabs value={active} onValueChange={(value) => navigate({ to: ".", search: { tab: value } })}>
        <TabsList>
          <TabsTrigger value="rules">Rules</TabsTrigger>
          <TabsTrigger value="log">Run log</TabsTrigger>
          <TabsTrigger value="roadmap">Integration roadmap</TabsTrigger>
        </TabsList>
        <TabsContent value="rules" className="mt-4">
          <ul className="grid gap-4">
            {RULES.map((def) => (
              <li key={def.id}>
                <RuleCard def={def} />
              </li>
            ))}
          </ul>
        </TabsContent>
        <TabsContent value="log" className="mt-4">
          <RunLog />
        </TabsContent>
        <TabsContent value="roadmap" className="mt-4">
          <Roadmap />
        </TabsContent>
      </Tabs>
    </>
  );
}

const CAPABILITIES = [
  {
    status: "In-app only",
    title: "Rules inside this app",
    can: "Add tasks and Draft proposals to your own records, on a schedule or when you press Run now.",
    limit:
      "Runs only while this app is open in a browser tab. Nothing runs when the tab or the device is closed; missed runs catch up the next time you open it.",
  },
  {
    status: "Copy and paste",
    title: "AI handoff",
    can: "Build a prompt from your records for ChatGPT, Claude, Gemini or another AI, and store the answer you paste back.",
    limit:
      "You carry the text across yourself. The AI never sees this app, and nothing it writes is followed or run.",
  },
  {
    status: "Not Connected",
    title: "Computer and phone actions",
    can: "Nothing. This app cannot click, type, open apps, send messages, post, pay or change anything on a device or a website.",
    limit:
      "There is no background service, extension, push server or remote control. See the integration roadmap for what could be evaluated later.",
  },
] as const;

function CapabilityPanel() {
  return (
    <section aria-labelledby="capability-title" className="surface mb-5">
      <header className="border-b px-4 py-3">
        <h2 id="capability-title" className="text-[15px] leading-snug">
          What can run, and where
        </h2>
        <p className="mt-0.5 text-xs text-muted-foreground">
          Three different things are easy to confuse. Only the first is automatic, and only while
          the app is open.
        </p>
      </header>
      <ul className="grid divide-y md:grid-cols-3 md:divide-x md:divide-y-0">
        {CAPABILITIES.map((c, i) => (
          <li key={c.title} className="min-w-0 p-4">
            <p className="label-mono mb-2">{String(i + 1).padStart(2, "0")}</p>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-semibold">{c.title}</h3>
              <StatusBadge status={c.status} />
            </div>
            <p className="mt-2 text-sm leading-snug">{c.can}</p>
            <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">{c.limit}</p>
            {c.status === "Copy and paste" ? (
              <Link
                to="/workbench"
                className="mt-2 inline-block text-xs font-medium text-primary-ink underline-offset-4 hover:underline"
              >
                Open AI Workbench
              </Link>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}

const ROADMAP = [
  {
    title: "Self-hosted workflow tool (n8n Community or Activepieces)",
    status: "Not Connected",
    could: "Run scheduled workflows between services you connect to it.",
    needs:
      "A computer or server that stays switched on, installing and updating it yourself, and credentials for each service. Check each project's current licence, requirements and limits at its own site before deciding.",
  },
  {
    title: "Browser automation scripts",
    status: "Not Connected",
    could: "Repeat fixed steps on websites, started by you on your own computer.",
    needs:
      "Scripts written and maintained by hand, a computer that is on while they run, and care with sign-ins: many sites forbid automated use in their terms.",
  },
  {
    title: "Phone automation",
    status: "Not Connected",
    could: "Trigger routines on a phone, such as opening an app at a set time.",
    needs:
      "A separate app or the phone's own routines feature, set up on the phone itself. This web app cannot control a phone.",
  },
  {
    title: "AI model running on this laptop",
    status: "Not recommended",
    could: "Answer prompts without an online AI app.",
    needs:
      "Not shown to be workable on an 8 GB laptop with no graphics card, so it is not offered. The AI Workbench handoff is the supported route.",
  },
] as const;

function Roadmap() {
  return (
    <div className="grid gap-4">
      <Notice title="Nothing on this page is installed or connected">
        These are options to evaluate later, not features. Anything that runs while this app is
        closed needs a device or service that stays on, and would be set up by you outside this app.
        If one is ever connected, every consequential action would still need your typed approval
        first.
      </Notice>
      <ul className="surface divide-y">
        {ROADMAP.map((item) => (
          <li key={item.title} className="grid gap-1.5 p-4">
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
              <h2 className="text-[15px] leading-snug">{item.title}</h2>
              <StatusBadge status={item.status} />
            </div>
            <dl className="grid gap-x-6 gap-y-1.5 text-sm sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
              <div>
                <dt className="label-mono">Could do</dt>
                <dd className="mt-0.5">{item.could}</dd>
              </div>
              <div>
                <dt className="label-mono">Would need</dt>
                <dd className="mt-0.5 text-muted-foreground">{item.needs}</dd>
              </div>
            </dl>
          </li>
        ))}
      </ul>
    </div>
  );
}

function PlanPreview({ plan }: { plan: RunPlan }) {
  const { state } = useStore();
  const nothing = plan.tasks.length === 0 && plan.proposals.length === 0;
  return (
    <div
      role="status"
      className="mt-3 rounded-md border border-dashed bg-muted/30 px-3 py-2.5 text-sm"
    >
      <p className="font-semibold">Dry run — nothing was changed</p>
      {nothing ? (
        <p className="mt-1 text-muted-foreground">This rule would add nothing right now.</p>
      ) : (
        <ul className="mt-1.5 grid gap-1">
          {plan.tasks.map((t) => (
            <li key={t.title} className="break-words">
              Would add task: {t.title}{" "}
              <span className="text-muted-foreground">({moduleName(state, t.moduleId)})</span>
            </li>
          ))}
          {plan.proposals.map((p) => (
            <li key={p.taskId} className="break-words">
              Would start a Draft proposal for: {p.input.action}
            </li>
          ))}
        </ul>
      )}
      {plan.notes.map((note) => (
        <p key={note} className="mt-1 text-xs text-muted-foreground">
          {note}
        </p>
      ))}
    </div>
  );
}

function RuleCard({ def }: { def: RuleDef }) {
  const { state, update, snapshot } = useStore();
  const [preview, setPreview] = useState<RunPlan | null>(null);
  const rule = ruleState(state, def.id);
  const now = new Date();
  const next = nextRunFor(state, def, now);
  const switchId = `rule-${def.id}`;

  return (
    <section className="surface p-4" aria-labelledby={`${switchId}-title`}>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
        <div className="min-w-0">
          <h2 id={`${switchId}-title`} className="text-[15px] leading-snug">
            {def.name}
          </h2>
          <p className="mt-0.5 text-sm text-muted-foreground">{def.description}</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <StatusBadge status={rule.enabled ? "On" : "Off"} />
          <Switch
            id={switchId}
            checked={rule.enabled}
            aria-label={`${def.name}: on or off`}
            onCheckedChange={(checked) => {
              update((s) => setRuleEnabled(s, def.id, checked));
              toast.success(`${def.name} switched ${checked ? "on" : "off"}.`);
            }}
          />
        </div>
      </div>
      <dl className="mt-3 grid gap-x-6 gap-y-2 text-xs sm:grid-cols-3">
        <div>
          <dt className="text-muted-foreground">Schedule</dt>
          <dd className="mt-0.5">{CADENCE_TEXT[def.cadence]}, while the app is open</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Last run</dt>
          <dd className="mt-0.5">
            {rule.lastRunAt === "" ? "Never" : formatDateTime(rule.lastRunAt)}
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Next run</dt>
          <dd className="mt-0.5">
            {next === null
              ? "Off — will not run"
              : next.getTime() <= now.getTime()
                ? "Within a minute"
                : `After ${formatDateTime(next.toISOString())}, when the app is next open`}
          </dd>
        </div>
      </dl>
      {rule.lastResult !== "" ? (
        <p className="mt-2 text-xs break-words text-muted-foreground">
          Last result: {rule.lastResult}
        </p>
      ) : null}
      <div className="mt-3 flex flex-wrap gap-2">
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            setPreview(dryRun(state, def.id, new Date())?.plan ?? null);
          }}
        >
          <FlaskConical className="size-4" /> Dry run
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            setPreview(null);
            snapshot("Before automation run");
            const result = applyRun(state, def.id, "Manual", new Date(), clock());
            update((s) => applyRun(s, def.id, "Manual", new Date(), clock())?.state ?? s);
            if (result) toast.success(result.summary);
          }}
        >
          <Play className="size-4" /> Run now
        </Button>
      </div>
      {preview ? <PlanPreview plan={preview} /> : null}
    </section>
  );
}

function RunLog() {
  const { state } = useStore();
  const entries = state.automationLog;
  const exportCsv = () =>
    downloadText(
      `automation-log-${todayIso()}.csv`,
      toCsv(entries, [
        { header: "Time", value: (e) => e.at },
        { header: "Rule", value: (e) => e.ruleName },
        { header: "Trigger", value: (e) => e.trigger },
        { header: "Items added", value: (e) => String(e.created) },
        { header: "Summary", value: (e) => e.summary },
      ]),
      "text/csv",
    );
  const exportJson = () =>
    downloadText(
      `automation-log-${todayIso()}.json`,
      JSON.stringify(entries, null, 2),
      "application/json",
    );
  return (
    <Panel
      title={`Run log (${entries.length})`}
      description="Every run, newest first. Dry runs change nothing and are not recorded. The newest 500 are kept."
      action={
        entries.length > 0 ? (
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={exportCsv}>
              <Download className="size-4" /> CSV
            </Button>
            <Button size="sm" variant="outline" onClick={exportJson}>
              <Download className="size-4" /> JSON
            </Button>
          </div>
        ) : null
      }
    >
      {entries.length === 0 ? (
        <EmptyState title="No runs yet" icon={History}>
          Nothing has run. All rules start switched off.
        </EmptyState>
      ) : (
        <ul className="divide-y">
          {entries.map((e) => (
            <li key={e.id} className="py-3 first:pt-0 last:pb-0">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <p className="text-sm font-medium">{e.ruleName}</p>
                <StatusBadge status={e.trigger} />
                <span className="text-xs text-muted-foreground">{formatDateTime(e.at)}</span>
              </div>
              <p className="mt-1 text-sm break-words text-muted-foreground">{e.summary}</p>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}