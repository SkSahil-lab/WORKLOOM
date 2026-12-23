import { LinkedDiagrams } from "@/components/loom/diagram-links";
import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, ExternalLink, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { DecisionDialog } from "@/components/poa/decision-dialog";
import { FieldEditor } from "@/components/poa/field-editor";
import {
  ConfirmButton,
  EmptyState,
  FieldRow,
  NoteList,
  Notice,
  NotVerified,
  Panel,
  StatusBadge,
} from "@/components/poa/ui-bits";
import { Button } from "@/components/ui/button";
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
import { isHttpUrl } from "@/lib/poa/guards";
import { pageHead } from "@/lib/poa/head";
import {
  FIELD_SECTION_KEYS,
  SECTION_TABS,
  oneOf,
  WORK_STATUSES,
  type FieldSectionKey,
  type ModuleField,
  type ProjectModule,
} from "@/lib/poa/schema";
import { daysSince, formatDate, todayIso } from "@/lib/poa/storage";
import { blockedForSensitive, newId, updateModule, useStore } from "@/state/store";

export const Route = createFileRoute("/projects/$moduleId")({
  validateSearch: (search: Record<string, unknown>): { section?: string } => {
    const section = search["section"];
    return typeof section === "string" ? { section } : {};
  },
  head: () =>
    pageHead(
      "Project module",
      "Brief, validation, build, security and legal, store, launch, numbers and decisions.",
    ),
  component: ModulePage,
});

const SECTION_NOTES: Partial<Record<FieldSectionKey, string>> = {
  securityLegal:
    "Nothing here is described as secure without test evidence. Laws and platform rules change: verify them at the source, and get professional advice for tax, GST, VAT, contracts and licensing.",
  store:
    "Prices, fees and platform rules change. Verify the current values at the source before relying on them. No store or payment provider is connected.",
};

function ModulePage() {
  const { moduleId } = Route.useParams();
  const { section } = Route.useSearch();
  const navigate = Route.useNavigate();
  const { state, update } = useStore();
  const module = state.modules.find((m) => m.id === moduleId);

  if (!module) {
    return (
      <EmptyState title="This module does not exist in this browser">
        <Link to="/projects" className="text-primary-ink underline underline-offset-4">
          Back to projects
        </Link>
      </EmptyState>
    );
  }

  const active = SECTION_TABS.some((t) => t.key === section) ? (section as string) : "brief";
  const change = (recipe: (m: ProjectModule) => ProjectModule) =>
    update((s) => updateModule(s, module.id, recipe));

  return (
    <>
      <Link
        to="/projects"
        className="mb-4 inline-flex items-center gap-1.5 text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
      >
        <ArrowLeft className="size-3.5" /> Projects
      </Link>
      <h1 className="sr-only">{module.name}</h1>
      <ModuleHeader module={module} onChange={change} />
      <div className="mt-3">
        <LinkedDiagrams
          linkType="project"
          linkId={module.id}
          label={module.name}
          kind="architecture"
          compact
        />
      </div>

      <div className="mt-6 grid gap-5 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <div className="min-w-0">
          <Tabs
            value={active}
            onValueChange={(value) => navigate({ to: ".", search: { section: value } })}
          >
            <TabsList>
              {SECTION_TABS.map((tab) => (
                <TabsTrigger key={tab.key} value={tab.key}>
                  {tab.label}
                </TabsTrigger>
              ))}
            </TabsList>
            {FIELD_SECTION_KEYS.map((key) => (
              <TabsContent key={key} value={key} className="mt-4">
                <FieldSection
                  module={module}
                  sectionKey={key}
                  onChange={change}
                  staleDays={state.settings.staleDays}
                />
              </TabsContent>
            ))}
            <TabsContent value="weeklyNumbers" className="mt-4">
              <WeeklyNumbers module={module} onChange={change} />
            </TabsContent>
            <TabsContent value="decisionsLog" className="mt-4">
              <ModuleDecisions module={module} />
            </TabsContent>
          </Tabs>
        </div>

        <aside className="grid content-start gap-5">
          <Panel title="Blockers">
            <NoteList
              label="Blockers"
              items={module.blockers}
              placeholder="Add a blocker"
              emptyText="No blockers recorded."
              onAdd={(text) =>
                change((m) => ({ ...m, blockers: [...m.blockers, { id: newId(), text }] }))
              }
              onRemove={(id) =>
                change((m) => ({ ...m, blockers: m.blockers.filter((b) => b.id !== id) }))
              }
            />
          </Panel>
          <Panel title="Next actions">
            <NoteList
              label="Next actions"
              items={module.nextActions}
              placeholder="Add a next action"
              emptyText="No next actions recorded."
              onAdd={(text) =>
                change((m) => ({ ...m, nextActions: [...m.nextActions, { id: newId(), text }] }))
              }
              onRemove={(id) =>
                change((m) => ({ ...m, nextActions: m.nextActions.filter((a) => a.id !== id) }))
              }
            />
          </Panel>
          {module.kind === "linkedin" ? (
            <Panel title="Workflow">
              <p className="text-sm text-muted-foreground">
                Research sources and prepare two drafts with a claim check.
              </p>
              <Button asChild size="sm" variant="outline" className="mt-3">
                <Link to="/research" search={{ tab: "linkedin" }}>
                  Open LinkedIn workflow
                </Link>
              </Button>
            </Panel>
          ) : null}
          {module.kind === "jobs" ? (
            <Panel title="Workflow">
              <p className="text-sm text-muted-foreground">
                {state.masterResume ? "Master resume supplied." : "Master resume not supplied yet."}{" "}
                Applications use only that resume.
              </p>
              <Button asChild size="sm" variant="outline" className="mt-3">
                <Link to="/research" search={{ tab: "job" }}>
                  Open job workflow
                </Link>
              </Button>
            </Panel>
          ) : null}
        </aside>
      </div>

      {module.kind === "ideas" ? <IdeaIntake /> : null}
    </>
  );
}

function ModuleHeader({
  module,
  onChange,
}: {
  module: ProjectModule;
  onChange: (r: (m: ProjectModule) => ProjectModule) => void;
}) {
  const [name, setName] = useState(module.name);
  const [error, setError] = useState("");
  useEffect(() => setName(module.name), [module.name]);
  const dirty = name.trim() !== module.name;

  const saveName = () => {
    const trimmed = name.trim();
    if (trimmed.length === 0) return setError("The name cannot be empty.");
    if (blockedForSensitive(trimmed)) return;
    setError("");
    onChange((m) => ({ ...m, name: trimmed }));
    toast.success("Module name updated.");
  };

  return (
    <div className="surface p-4">
      <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_auto] md:items-end">
        <form
          className="min-w-0"
          onSubmit={(e) => {
            e.preventDefault();
            saveName();
          }}
        >
          <FieldRow label="Current module name" htmlFor="module-name" error={error || undefined}>
            <div className="flex gap-2">
              <Input
                id="module-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={80}
                className="h-10 text-xl font-semibold tracking-[-0.02em] md:text-xl"
              />
              <Button type="submit" variant="outline" className="h-10 shrink-0" disabled={!dirty}>
                Rename
              </Button>
            </div>
          </FieldRow>
        </form>
        <div className="flex flex-wrap items-end gap-4">
          <div className="grid gap-1.5">
            <Label htmlFor="module-status">Status</Label>
            <Select
              value={module.status}
              onValueChange={(v) => {
                const status = oneOf(WORK_STATUSES, v);
                if (status) onChange((m) => ({ ...m, status }));
              }}
            >
              <SelectTrigger id="module-status" className="h-10 w-44">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {WORK_STATUSES.filter((s) => s !== "Verified").map((s) => (
                  <SelectItem key={s} value={s}>
                    {s}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex h-10 items-center gap-2">
            <Switch
              id="rename-pending"
              checked={module.renamePending}
              onCheckedChange={(checked) => onChange((m) => ({ ...m, renamePending: checked }))}
            />
            <Label htmlFor="rename-pending" className="font-normal">
              Rename pending
            </Label>
          </div>
        </div>
      </div>
      <p className="mt-3 text-sm text-muted-foreground">
        {module.description || "No description supplied."}
        {module.renamePending ? " This is a working name; no future name is assumed." : ""}
      </p>
    </div>
  );
}

function FieldSection({
  module,
  sectionKey,
  onChange,
  staleDays,
}: {
  module: ProjectModule;
  sectionKey: FieldSectionKey;
  onChange: (r: (m: ProjectModule) => ProjectModule) => void;
  staleDays: number;
}) {
  const [editing, setEditing] = useState<ModuleField | null>(null);
  const [open, setOpen] = useState(false);
  const fields = module.sections[sectionKey];
  const note = SECTION_NOTES[sectionKey];

  const save = (field: ModuleField) =>
    onChange((m) => {
      const list = m.sections[sectionKey];
      const exists = list.some((f) => f.id === field.id);
      return {
        ...m,
        sections: {
          ...m.sections,
          [sectionKey]: exists
            ? list.map((f) => (f.id === field.id ? field : f))
            : [...list, field],
        },
      };
    });

  return (
    <div className="grid gap-3">
      {note ? <Notice tone="warning">{note}</Notice> : null}
      <div className="surface">
        {fields.length === 0 ? (
          <div className="p-4">
            <EmptyState title="No fields in this section" />
          </div>
        ) : (
          <dl className="divide-y">
            {fields.map((field) => {
              const age = field.checkedDate ? daysSince(field.checkedDate) : null;
              const stale = age !== null && age > staleDays;
              return (
                <div
                  key={field.id}
                  className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-1 px-4 py-3"
                >
                  <div className="min-w-0">
                    <dt className="text-xs font-medium text-muted-foreground">{field.label}</dt>
                    <dd className="mt-0.5 text-sm break-words whitespace-pre-wrap">
                      {field.value ? field.value : <NotVerified />}
                    </dd>
                    <dd className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                      <StatusBadge status={field.status} />
                      {field.sourceUrl && isHttpUrl(field.sourceUrl) ? (
                        <a
                          href={field.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer nofollow"
                          className="inline-flex items-center gap-1 text-primary-ink underline-offset-4 hover:underline"
                        >
                          Source <ExternalLink className="size-3" />
                        </a>
                      ) : (
                        <span>No source</span>
                      )}
                      <span>
                        {field.checkedDate
                          ? `Checked ${formatDate(field.checkedDate)}`
                          : "Not checked"}
                      </span>
                      {stale ? (
                        <span className="font-medium text-warning">Recheck — {age} days old</span>
                      ) : null}
                      {field.volatile ? (
                        <span className="font-medium text-warning">
                          Can change — verify current value
                        </span>
                      ) : null}
                    </dd>
                  </div>
                  <div className="flex items-start gap-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-8"
                      aria-label={`Edit ${field.label}`}
                      onClick={() => {
                        setEditing(field);
                        setOpen(true);
                      }}
                    >
                      <Pencil className="size-4" />
                    </Button>
                    <ConfirmButton
                      title={`Remove “${field.label}”?`}
                      description="The field and its value are removed from this module."
                      confirmLabel="Remove field"
                      onConfirm={() =>
                        onChange((m) => ({
                          ...m,
                          sections: {
                            ...m.sections,
                            [sectionKey]: m.sections[sectionKey].filter((f) => f.id !== field.id),
                          },
                        }))
                      }
                      trigger={
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-8"
                          aria-label={`Remove ${field.label}`}
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      }
                    />
                  </div>
                </div>
              );
            })}
          </dl>
        )}
      </div>
      <div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            setEditing(null);
            setOpen(true);
          }}
        >
          <Plus className="size-4" /> Add field
        </Button>
      </div>
      <FieldEditor open={open} field={editing} onClose={() => setOpen(false)} onSave={save} />
    </div>
  );
}

function WeeklyNumbers({
  module,
  onChange,
}: {
  module: ProjectModule;
  onChange: (r: (m: ProjectModule) => ProjectModule) => void;
}) {
  const [weekOf, setWeekOf] = useState(todayIso());
  const [metric, setMetric] = useState("");
  const [value, setValue] = useState("");
  const [source, setSource] = useState("");
  const [error, setError] = useState("");

  const add = () => {
    if (!weekOf || !metric.trim() || !value.trim() || !source.trim()) {
      return setError("Fill in the week, what was measured, the number and where it came from.");
    }
    if (blockedForSensitive(metric, value, source)) return;
    setError("");
    onChange((m) => ({
      ...m,
      weeklyNumbers: [
        { id: newId(), weekOf, metric: metric.trim(), value: value.trim(), source: source.trim() },
        ...m.weeklyNumbers,
      ],
    }));
    setMetric("");
    setValue("");
    setSource("");
  };

  return (
    <div className="grid gap-3">
      <Notice>
        Nothing is tracked automatically. Only numbers you enter, with where they came from, appear
        here.
      </Notice>
      <div className="surface">
        {module.weeklyNumbers.length === 0 ? (
          <div className="p-4">
            <EmptyState title="No numbers recorded">
              No sales, visitors or other figures have been entered for this module.
            </EmptyState>
          </div>
        ) : (
          <ul className="divide-y">
            {module.weeklyNumbers.map((row) => (
              <li
                key={row.id}
                className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3 px-4 py-3"
              >
                <div className="min-w-0">
                  <p className="text-sm">
                    <span className="font-medium">{row.metric}:</span>{" "}
                    <span className="font-mono">{row.value}</span>
                  </p>
                  <p className="mt-0.5 text-xs break-words text-muted-foreground">
                    Week of {formatDate(row.weekOf)} · Source: {row.source}
                  </p>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-8"
                  aria-label={`Remove ${row.metric}`}
                  onClick={() =>
                    onChange((m) => ({
                      ...m,
                      weeklyNumbers: m.weeklyNumbers.filter((n) => n.id !== row.id),
                    }))
                  }
                >
                  <Trash2 className="size-4" />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <form
        className="grid gap-3 surface p-4 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
      >
        <FieldRow label="Week of" htmlFor="wn-week">
          <Input
            id="wn-week"
            type="date"
            value={weekOf}
            onChange={(e) => setWeekOf(e.target.value)}
          />
        </FieldRow>
        <FieldRow label="What was measured" htmlFor="wn-metric">
          <Input
            id="wn-metric"
            value={metric}
            onChange={(e) => setMetric(e.target.value)}
            maxLength={200}
          />
        </FieldRow>
        <FieldRow label="Number" htmlFor="wn-value">
          <Input
            id="wn-value"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            maxLength={200}
          />
        </FieldRow>
        <FieldRow label="Where it came from" htmlFor="wn-source">
          <Input
            id="wn-source"
            value={source}
            onChange={(e) => setSource(e.target.value)}
            maxLength={2000}
          />
        </FieldRow>
        <div className="sm:col-span-2">
          {error ? (
            <p role="alert" className="mb-2 text-xs font-medium text-destructive">
              {error}
            </p>
          ) : null}
          <Button type="submit" size="sm">
            Add number
          </Button>
        </div>
      </form>
    </div>
  );
}

function ModuleDecisions({ module }: { module: ProjectModule }) {
  const { state } = useStore();
  const [open, setOpen] = useState(false);
  const decisions = state.decisions.filter((d) => d.moduleId === module.id);
  return (
    <div className="grid gap-3">
      <div className="surface">
        {decisions.length === 0 ? (
          <div className="p-4">
            <EmptyState title="No decisions recorded for this module" />
          </div>
        ) : (
          <ul className="divide-y">
            {decisions.map((d) => (
              <li key={d.id} className="px-4 py-3">
                <p className="text-sm font-medium break-words">{d.decision}</p>
                <p className="mt-1 text-sm break-words text-muted-foreground">{d.rationale}</p>
                <p className="mt-1 text-xs break-words text-muted-foreground">
                  {formatDate(d.date)} · Source: {d.source || "Not supplied"}
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div>
        <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
          <Plus className="size-4" /> Record a decision
        </Button>
      </div>
      <DecisionDialog open={open} onClose={() => setOpen(false)} fixedModuleId={module.id} />
    </div>
  );
}

function IdeaIntake() {
  const { state, update } = useStore();
  const [title, setTitle] = useState("");
  const [problem, setProblem] = useState("");
  const [audience, setAudience] = useState("");
  const [error, setError] = useState("");

  const add = () => {
    if (!title.trim() || !problem.trim())
      return setError("Give the idea a name and the problem it solves.");
    if (blockedForSensitive(title, problem, audience)) return;
    setError("");
    update((s) => ({
      ...s,
      ideas: [
        {
          id: newId(),
          title: title.trim(),
          problem: problem.trim(),
          audience: audience.trim(),
          status: "Not Verified",
          createdAt: new Date().toISOString(),
        },
        ...s.ideas,
      ],
    }));
    setTitle("");
    setProblem("");
    setAudience("");
  };

  return (
    <Panel
      title="Idea intake"
      description="New ideas start as Not Verified until you have evidence."
      className="mt-5"
    >
      {state.ideas.length === 0 ? (
        <EmptyState title="No ideas captured yet" />
      ) : (
        <ul className="divide-y">
          {state.ideas.map((idea) => (
            <li
              key={idea.id}
              className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3 py-3 first:pt-0"
            >
              <div className="min-w-0">
                <p className="text-sm font-medium break-words">{idea.title}</p>
                <p className="mt-0.5 text-sm break-words text-muted-foreground">{idea.problem}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Audience: {idea.audience || "Not verified"} · Added {formatDate(idea.createdAt)}
                </p>
              </div>
              <div className="flex items-center gap-1">
                <Select
                  value={idea.status}
                  onValueChange={(v) => {
                    const status = oneOf(WORK_STATUSES, v);
                    if (!status) return;
                    update((s) => ({
                      ...s,
                      ideas: s.ideas.map((i) => (i.id === idea.id ? { ...i, status } : i)),
                    }));
                  }}
                >
                  <SelectTrigger
                    className="h-8 w-40 text-xs"
                    aria-label={`Validation status of ${idea.title}`}
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {WORK_STATUSES.filter((s) => s !== "Verified").map((s) => (
                      <SelectItem key={s} value={s}>
                        {s}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-8"
                  aria-label={`Remove ${idea.title}`}
                  onClick={() =>
                    update((s) => ({ ...s, ideas: s.ideas.filter((i) => i.id !== idea.id) }))
                  }
                >
                  <Trash2 className="size-4" />
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <form
        className="mt-4 grid gap-3 border-t pt-4 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
      >
        <FieldRow label="Idea" htmlFor="idea-title">
          <Input
            id="idea-title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={200}
          />
        </FieldRow>
        <FieldRow label="Who it is for" htmlFor="idea-audience" hint="Optional.">
          <Input
            id="idea-audience"
            value={audience}
            onChange={(e) => setAudience(e.target.value)}
            maxLength={500}
          />
        </FieldRow>
        <div className="sm:col-span-2">
          <FieldRow label="Problem it solves" htmlFor="idea-problem" error={error || undefined}>
            <Input
              id="idea-problem"
              value={problem}
              onChange={(e) => setProblem(e.target.value)}
              maxLength={1000}
            />
          </FieldRow>
        </div>
        <div className="sm:col-span-2">
          <Button type="submit" size="sm">
            Add idea
          </Button>
        </div>
      </form>
    </Panel>
  );
}