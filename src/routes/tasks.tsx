import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { CalendarCheck, ListTodo, Repeat, Trash2 } from "lucide-react";
import { toast } from "sonner";

import {
  EmptyState,
  FieldRow,
  ModuleSelect,
  Notice,
  PageHeader,
  Panel,
  StatusBadge,
} from "@/components/poa/ui-bits";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { VoiceField } from "@/components/poa/voice";
import { pageHead } from "@/lib/poa/head";
import { healthSummary, isoDate, moduleHealth } from "@/lib/poa/health";
import { CADENCES, oneOf, type Cadence, type Task } from "@/lib/poa/schema";
import { formatDate, formatDateTime } from "@/lib/poa/storage";
import {
  addTask,
  addTemplate,
  completeReview,
  completeTask,
  reopenTask,
  reviewChecklist,
} from "@/lib/poa/tasks";
import {
  blockedForSensitive,
  clock,
  moduleName,
  useStore,
  withInjectionWarnings,
} from "@/state/store";

const TABS = ["tasks", "recurring", "daily", "weekly", "health"] as const;

export const Route = createFileRoute("/tasks")({
  // title, add and url are how text shared to the installed app arrives. They only fill the box.
  validateSearch: (
    search: Record<string, unknown>,
  ): { tab?: string; title?: string; add?: string; url?: string } => {
    const pick = (key: string) => {
      const value = search[key];
      return typeof value === "string" && value.trim().length > 0 ? value.slice(0, 300) : undefined;
    };
    const tab = pick("tab");
    const title = pick("title");
    const add = pick("add");
    const url = pick("url");
    return {
      ...(tab ? { tab } : {}),
      ...(title ? { title } : {}),
      ...(add ? { add } : {}),
      ...(url ? { url } : {}),
    };
  },
  head: () =>
    pageHead(
      "Tasks & Reviews",
      "Tasks with due dates, recurring tasks, daily and weekly reviews, and project health counts.",
    ),
  component: TasksPage,
});

function TasksPage() {
  const { tab, title, add, url } = Route.useSearch();
  const shared = [title, add, url]
    .filter((part) => part !== undefined)
    .join(" — ")
    .slice(0, 300);
  const navigate = Route.useNavigate();
  const active = TABS.find((t) => t === tab) ?? "tasks";
  return (
    <>
      <PageHeader
        title="Tasks & Reviews"
        description="Your own to-do list. Marking a task done records that you did it; the app itself does nothing outside this browser."
      />
      <Tabs value={active} onValueChange={(value) => navigate({ to: ".", search: { tab: value } })}>
        <TabsList>
          <TabsTrigger value="tasks">Tasks</TabsTrigger>
          <TabsTrigger value="recurring">Recurring</TabsTrigger>
          <TabsTrigger value="daily">Daily review</TabsTrigger>
          <TabsTrigger value="weekly">Weekly review</TabsTrigger>
          <TabsTrigger value="health">Project health</TabsTrigger>
        </TabsList>
        <TabsContent value="tasks" className="mt-4 grid gap-5">
          <TaskComposer initialTitle={shared} />
          <TaskList />
        </TabsContent>
        <TabsContent value="recurring" className="mt-4">
          <Recurring />
        </TabsContent>
        <TabsContent value="daily" className="mt-4">
          <Review kind="daily" />
        </TabsContent>
        <TabsContent value="weekly" className="mt-4">
          <Review kind="weekly" />
        </TabsContent>
        <TabsContent value="health" className="mt-4">
          <Health />
        </TabsContent>
      </Tabs>
    </>
  );
}

function TaskComposer({ initialTitle }: { initialTitle: string }) {
  const { update } = useStore();
  const [title, setTitle] = useState(initialTitle);
  const [moduleId, setModuleId] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [needsApproval, setNeedsApproval] = useState(false);
  const [error, setError] = useState("");

  const submit = () => {
    const trimmed = title.trim();
    if (trimmed.length === 0) return setError("Give the task a title.");
    if (blockedForSensitive(trimmed)) return;
    setError("");
    // A pasted title is data like any other: instruction-like text is quoted as a warning, never followed.
    update(
      (s) =>
        withInjectionWarnings(
          addTask(s, { title: trimmed, moduleId, dueDate, needsApproval }, clock()),
          trimmed,
          "Task title",
        ).state,
    );
    setTitle("");
    setDueDate("");
    setNeedsApproval(false);
    toast.success("Task added.");
  };

  return (
    <Panel title="Add a task">
      <form
        className="grid gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <FieldRow label="Task" htmlFor="task-title" error={error || undefined}>
          <VoiceField value={title} onChange={setTitle} maxLength={300} label="Task">
            <Input
              id="task-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={300}
              placeholder="What do you need to do?"
              className="h-12 md:h-10"
            />
          </VoiceField>
        </FieldRow>
        <div className="grid gap-4 sm:grid-cols-2">
          <FieldRow label="Project" htmlFor="task-module">
            <ModuleSelect id="task-module" value={moduleId} onChange={setModuleId} />
          </FieldRow>
          <FieldRow label="Due date (optional)" htmlFor="task-due">
            <Input
              id="task-due"
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
            />
          </FieldRow>
        </div>
        <div className="flex items-start gap-2.5">
          <Checkbox
            id="task-approval"
            checked={needsApproval}
            onCheckedChange={(checked) => setNeedsApproval(checked === true)}
            className="mt-0.5"
          />
          <div className="grid gap-0.5">
            <Label htmlFor="task-approval" className="font-normal">
              Needs approval
            </Label>
            <p className="text-xs text-muted-foreground">
              For anything that publishes, sends, charges, deletes or changes something live. It
              cannot be marked done until its proposal has your typed approval.
            </p>
          </div>
        </div>
        <div>
          <Button type="submit" className="w-full sm:w-auto">
            Add task
          </Button>
        </div>
      </form>
    </Panel>
  );
}

function TaskRow({ task }: { task: Task }) {
  const { state, update } = useStore();
  const today = isoDate(new Date());
  const overdue = !task.done && task.dueDate !== "" && task.dueDate < today;
  const proposal = state.proposals.find((p) => p.id === task.proposalId);

  const toggle = () => {
    if (task.done) return update((s) => reopenTask(s, task.id));
    const result = completeTask(state, task.id, clock());
    if (!result.ok) return void toast.error(result.error, { duration: 9000 });
    update((s) => {
      const again = completeTask(s, task.id, clock());
      return again.ok ? again.state : s;
    });
  };

  return (
    <li className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-3 py-3 first:pt-0 last:pb-0">
      <Checkbox
        checked={task.done}
        onCheckedChange={toggle}
        aria-label={`${task.done ? "Reopen" : "Mark done"}: ${task.title}`}
        className="mt-0.5"
      />
      <div className="min-w-0">
        <p
          className={
            task.done
              ? "text-sm break-words text-muted-foreground line-through"
              : "text-sm break-words"
          }
        >
          {task.title}
        </p>
        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
          <span>{moduleName(state, task.moduleId)}</span>
          {task.dueDate !== "" ? (
            <span className={overdue ? "font-medium text-destructive" : ""}>
              {overdue ? "Overdue: " : "Due "}
              {formatDate(task.dueDate)}
            </span>
          ) : (
            <span>No due date</span>
          )}
          {task.origin !== "manual" ? <span>Added by automation</span> : null}
          {task.needsApproval ? (
            proposal ? (
              <Link to="/approvals" className="inline-flex items-center gap-1.5 underline">
                Proposal {proposal.id} <StatusBadge status={proposal.status} />
              </Link>
            ) : (
              <Link
                to="/approvals"
                search={{ compose: "1" }}
                className="font-medium text-warning underline"
              >
                Needs approval — no proposal yet
              </Link>
            )
          ) : null}
        </div>
      </div>
      <Button
        size="icon"
        variant="ghost"
        className="-my-1.5 shrink-0 text-muted-foreground"
        aria-label={`Remove task: ${task.title}`}
        onClick={() => update((s) => ({ ...s, tasks: s.tasks.filter((t) => t.id !== task.id) }))}
      >
        <Trash2 className="size-4" />
      </Button>
    </li>
  );
}

function TaskList() {
  const { state } = useStore();
  const [showDone, setShowDone] = useState(false);
  const open = state.tasks
    .filter((t) => !t.done)
    .sort((a, b) => (a.dueDate || "9999").localeCompare(b.dueDate || "9999"));
  const done = state.tasks.filter((t) => t.done);
  return (
    <Panel
      title={`Open tasks (${open.length})`}
      action={
        done.length > 0 ? (
          <Button size="sm" variant="ghost" onClick={() => setShowDone((v) => !v)}>
            {showDone ? "Hide done" : `Show done (${done.length})`}
          </Button>
        ) : null
      }
    >
      {open.length === 0 ? (
        <EmptyState title="No open tasks" icon={ListTodo}>
          Add one above, or switch on a rule in Automation to have reminders added for you.
        </EmptyState>
      ) : (
        <ul className="divide-y">
          {open.map((t) => (
            <TaskRow key={t.id} task={t} />
          ))}
        </ul>
      )}
      {showDone && done.length > 0 ? (
        <div className="mt-5 border-t pt-4">
          <h3 className="mb-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            Done
          </h3>
          <ul className="divide-y">
            {done.map((t) => (
              <TaskRow key={t.id} task={t} />
            ))}
          </ul>
        </div>
      ) : null}
    </Panel>
  );
}

const CADENCE_LABEL: Record<Cadence, string> = {
  daily: "Every day",
  weekly: "Every week",
  monthly: "Every month",
};

function Recurring() {
  const { state, update } = useStore();
  const [title, setTitle] = useState("");
  const [moduleId, setModuleId] = useState("");
  const [cadence, setCadence] = useState<Cadence>("weekly");
  const [error, setError] = useState("");
  const ruleOn = state.rules.some((r) => r.id === "recurring-tasks" && r.enabled);

  const submit = () => {
    const trimmed = title.trim();
    if (trimmed.length === 0) return setError("Give the recurring task a title.");
    if (blockedForSensitive(trimmed)) return;
    setError("");
    update(
      (s) =>
        withInjectionWarnings(
          addTemplate(s, { title: trimmed, moduleId, cadence }, clock()),
          trimmed,
          "Recurring task title",
        ).state,
    );
    setTitle("");
    toast.success("Recurring task saved.");
  };

  return (
    <div className="grid gap-5">
      {!ruleOn ? (
        <Notice tone="warning" title="Recurring tasks are not being added yet">
          The “Recurring tasks” rule is switched off.{" "}
          <Link to="/automation" className="underline">
            Switch it on in Automation
          </Link>{" "}
          to have these added to your list while the app is open.
        </Notice>
      ) : null}
      <Panel title="Add a recurring task">
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <FieldRow label="Task" htmlFor="template-title" error={error || undefined}>
            <Input
              id="template-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={300}
              placeholder="For example: enter this week’s numbers"
            />
          </FieldRow>
          <div className="grid gap-4 sm:grid-cols-2">
            <FieldRow label="Project" htmlFor="template-module">
              <ModuleSelect id="template-module" value={moduleId} onChange={setModuleId} />
            </FieldRow>
            <FieldRow label="Repeats" htmlFor="template-cadence">
              <Select
                value={cadence}
                onValueChange={(v) => {
                  const next = oneOf(CADENCES, v);
                  if (next) setCadence(next);
                }}
              >
                <SelectTrigger id="template-cadence">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CADENCES.map((c) => (
                    <SelectItem key={c} value={c}>
                      {CADENCE_LABEL[c]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FieldRow>
          </div>
          <div>
            <Button type="submit" size="sm">
              Save recurring task
            </Button>
          </div>
        </form>
      </Panel>
      <Panel title={`Recurring tasks (${state.templates.length})`}>
        {state.templates.length === 0 ? (
          <EmptyState title="No recurring tasks" icon={Repeat}>
            Nothing repeats until you add it here.
          </EmptyState>
        ) : (
          <ul className="divide-y">
            {state.templates.map((t) => (
              <li
                key={t.id}
                className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-3 first:pt-0 last:pb-0"
              >
                <div className="min-w-0">
                  <p className="text-sm break-words">{t.title}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {CADENCE_LABEL[t.cadence]} · {moduleName(state, t.moduleId)} ·{" "}
                    {t.lastPeriod === "" ? "Not added yet" : `Last added: ${t.lastPeriod}`}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <Switch
                    checked={t.enabled}
                    aria-label={`Recurring task on or off: ${t.title}`}
                    onCheckedChange={(checked) =>
                      update((s) => ({
                        ...s,
                        templates: s.templates.map((x) =>
                          x.id === t.id ? { ...x, enabled: checked } : x,
                        ),
                      }))
                    }
                  />
                  <Button
                    size="icon"
                    variant="ghost"
                    className="size-8 text-muted-foreground"
                    aria-label={`Remove recurring task: ${t.title}`}
                    onClick={() =>
                      update((s) => ({
                        ...s,
                        templates: s.templates.filter((x) => x.id !== t.id),
                      }))
                    }
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}

function Review({ kind }: { kind: "daily" | "weekly" }) {
  const { state, update } = useStore();
  const items = reviewChecklist(state, kind, new Date());
  const past = state.reviews.filter((r) => r.kind === kind).slice(0, 5);
  const name = kind === "daily" ? "Daily review" : "Weekly review";
  return (
    <div className="grid gap-5">
      <Panel
        title={name}
        description="Each line is counted from your records right now. Open a line to deal with it."
      >
        <ul className="divide-y">
          {items.map((item) => (
            <li key={item.label}>
              <Link
                to={item.to}
                className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-md px-1 py-2.5 text-sm transition-colors hover:bg-muted/50"
              >
                <span className="min-w-0 break-words">{item.label}</span>
                <span
                  className={
                    item.count > 0
                      ? "rounded-sm bg-warning-soft px-2 py-0.5 font-mono text-xs text-warning"
                      : "rounded-sm bg-muted px-2 py-0.5 font-mono text-xs text-muted-foreground"
                  }
                >
                  {item.count}
                </span>
              </Link>
            </li>
          ))}
        </ul>
        <Button
          size="sm"
          className="mt-4"
          onClick={() => {
            update((s) => completeReview(s, kind, new Date(), clock()));
            toast.success(`${name} recorded in the Action Log.`);
          }}
        >
          <CalendarCheck className="size-4" /> Record {name.toLowerCase()} as done
        </Button>
      </Panel>
      <Panel title="Earlier reviews">
        {past.length === 0 ? (
          <EmptyState title="No reviews recorded" icon={CalendarCheck}>
            Reviews you record appear here and in the Action Log.
          </EmptyState>
        ) : (
          <ul className="divide-y">
            {past.map((r) => (
              <li key={r.id} className="py-2.5 first:pt-0 last:pb-0">
                <p className="text-xs text-muted-foreground">{formatDateTime(r.at)}</p>
                <p className="mt-0.5 text-sm break-words">{r.summary}</p>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}

function Health() {
  const { state } = useStore();
  const now = new Date();
  return (
    <Panel
      title="Project health"
      description="Counts taken from each project’s records. No score is calculated."
    >
      {state.modules.length === 0 ? (
        <EmptyState title="No projects">There are no projects to check.</EmptyState>
      ) : (
        <ul className="divide-y">
          {state.modules.map((m) => {
            const h = moduleHealth(m, state, now);
            return (
              <li key={m.id} className="py-3 first:pt-0 last:pb-0">
                <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
                  <Link
                    to="/projects/$moduleId"
                    params={{ moduleId: m.id }}
                    className="min-w-0 truncate text-sm font-medium underline-offset-4 hover:underline"
                  >
                    {m.name}
                  </Link>
                  <StatusBadge status={m.status} />
                </div>
                <p className="mt-1 text-sm break-words">
                  {h.attention === 0 ? "Nothing needs attention." : `${healthSummary(h)}.`}
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {h.unfilled} fields not filled in · {h.notVerified} marked Not Verified
                </p>
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}