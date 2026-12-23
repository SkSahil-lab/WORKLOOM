import { useEffect, useRef, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Download, Upload } from "lucide-react";
import { toast } from "sonner";

import {
  ConfirmButton,
  FieldRow,
  Notice,
  PageHeader,
  Panel,
  StatusBadge,
} from "@/components/poa/ui-bits";
import {
  InstallPanel,
  RemindersPanel,
  VoicePanel,
  SnapshotsPanel,
  StoragePanel,
} from "@/components/poa/settings-extra";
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
import {
  ByokPanel,
  NotificationsPanel,
  PrivacyPanel,
  ProfilePanel,
} from "@/components/loom/settings-panels";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { pageHead } from "@/lib/poa/head";
import { oneOf, THEMES, type AppState, type ProjectModule } from "@/lib/poa/schema";
import { createSeedState } from "@/lib/poa/seed";
import {
  downloadText,
  formatDateTime,
  lastChanged,
  listSetAside,
  parseImport,
  todayIso,
  type SetAsideCopy,
} from "@/lib/poa/storage";
import { automationText } from "@/lib/poa/tasks";
import { blockedForSensitive, updateModule, useStore, withInjectionWarnings } from "@/state/store";

const TABS = ["general", "ai", "notifications", "data", "install", "integrations"] as const;

export const Route = createFileRoute("/settings")({
  validateSearch: (search: Record<string, unknown>): { tab?: string } => {
    const tab = search["tab"];
    return typeof tab === "string" ? { tab } : {};
  },
  head: () =>
    pageHead(
      "Settings",
      "Module names, preferences, local data export and import, and integration status.",
    ),
  component: SettingsPage,
});

function SettingsPage() {
  const { tab } = Route.useSearch();
  const navigate = Route.useNavigate();
  const active = TABS.find((t) => t === tab) ?? "general";
  return (
    <>
      <PageHeader
        title="Settings"
        description="Profile, theme, AI provider preference, notices, privacy and data. No secret is asked for or kept, and nothing on this page connects to a service."
      />
      <Tabs value={active} onValueChange={(value) => navigate({ to: ".", search: { tab: value } })}>
        <TabsList>
          <TabsTrigger value="general">Profile and preferences</TabsTrigger>
          <TabsTrigger value="ai">AI provider</TabsTrigger>
          <TabsTrigger value="notifications">Notifications</TabsTrigger>
          <TabsTrigger value="data">Privacy &amp; data</TabsTrigger>
          <TabsTrigger value="install">Install & devices</TabsTrigger>
          <TabsTrigger value="integrations">Connected sources</TabsTrigger>
        </TabsList>
        <TabsContent value="general" className="mt-4 grid gap-5">
          <ProfilePanel />
          <ModuleNames />
          <Preferences />
          <VoicePanel />
        </TabsContent>
        <TabsContent value="ai" className="mt-4">
          <ByokPanel />
        </TabsContent>
        <TabsContent value="notifications" className="mt-4 grid gap-5">
          <NotificationsPanel />
          <RemindersPanel />
        </TabsContent>
        <TabsContent value="data" className="mt-4 grid gap-5">
          <PrivacyPanel />
          <LocalData />
        </TabsContent>
        <TabsContent value="install" className="mt-4">
          <InstallPanel />
        </TabsContent>
        <TabsContent value="integrations" className="mt-4 grid gap-5">
          <Notice tone="info" title="Sources are managed in Integrations">
            Link, sync or unlink the demo sources in the{" "}
            <Link to="/integrations" className="font-medium underline underline-offset-4">
              Integrations Hub
            </Link>
            . The list below is the older record of services that are not connected.
          </Notice>
          <Integrations />
        </TabsContent>
      </Tabs>
    </>
  );
}

function ModuleNames() {
  const { state } = useStore();
  return (
    <Panel
      title="Module names"
      description="Current names only. Change them whenever a brand name changes."
    >
      <ul className="grid gap-4">
        {state.modules.map((m) => (
          <li key={m.id}>
            <ModuleNameRow module={m} />
          </li>
        ))}
      </ul>
    </Panel>
  );
}

function ModuleNameRow({ module }: { module: ProjectModule }) {
  const { state, update } = useStore();
  const [name, setName] = useState(module.name);
  const [error, setError] = useState("");
  useEffect(() => setName(module.name), [module.name]);
  const dirty = name.trim() !== module.name;

  const save = () => {
    const trimmed = name.trim();
    if (trimmed.length === 0) return setError("The name cannot be empty.");
    if (
      state.modules.some(
        (m) => m.id !== module.id && m.name.toLowerCase() === trimmed.toLowerCase(),
      )
    ) {
      return setError("Another module already has this name.");
    }
    if (blockedForSensitive(trimmed)) return;
    setError("");
    update((s) => updateModule(s, module.id, (m) => ({ ...m, name: trimmed })));
    toast.success("Module name updated.");
  };

  return (
    <form
      className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <div className="grid gap-1.5">
        <label htmlFor={`name-${module.id}`} className="sr-only">
          Name of module {module.name}
        </label>
        <div className="flex gap-2">
          <Input
            id={`name-${module.id}`}
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={80}
          />
          <Button type="submit" variant="outline" disabled={!dirty} className="shrink-0">
            Save
          </Button>
        </div>
        {error ? (
          <p role="alert" className="text-xs font-medium text-destructive">
            {error}
          </p>
        ) : null}
      </div>
      <div className="flex h-9 items-center gap-3">
        <div className="flex items-center gap-2">
          <Switch
            id={`pending-${module.id}`}
            checked={module.renamePending}
            onCheckedChange={(checked) =>
              update((s) => updateModule(s, module.id, (m) => ({ ...m, renamePending: checked })))
            }
          />
          <Label htmlFor={`pending-${module.id}`} className="font-normal whitespace-nowrap">
            Rename pending
          </Label>
        </div>
        <ConfirmButton
          title={`Remove “${module.name}”?`}
          description="The module and its fields, blockers, next actions and numbers are deleted from this browser. Log entries that mention it are kept."
          confirmLabel="Remove module"
          requireText="remove module"
          onConfirm={() =>
            update((s) => ({ ...s, modules: s.modules.filter((m) => m.id !== module.id) }))
          }
          trigger={
            <Button type="button" size="sm" variant="ghost" className="text-muted-foreground">
              Remove
            </Button>
          }
        />
      </div>
    </form>
  );
}

function Preferences() {
  const { state, update } = useStore();
  const settings = state.settings;
  const [staleDays, setStaleDays] = useState(String(settings.staleDays));
  const [topics, setTopics] = useState(settings.linkedinTopics);
  const [error, setError] = useState("");
  useEffect(() => {
    setStaleDays(String(settings.staleDays));
    setTopics(settings.linkedinTopics);
  }, [settings.staleDays, settings.linkedinTopics]);

  const save = () => {
    const days = Number(staleDays);
    if (!Number.isInteger(days) || days < 1 || days > 365)
      return setError("Enter a whole number of days from 1 to 365.");
    if (blockedForSensitive(topics)) return;
    setError("");
    update((s) => ({
      ...s,
      settings: { ...s.settings, staleDays: days, linkedinTopics: topics.trim() },
    }));
    toast.success("Preferences saved.");
  };

  return (
    <Panel title="Preferences">
      <form
        className="grid max-w-xl gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <FieldRow label="Theme" htmlFor="pref-theme">
          <Select
            value={settings.theme}
            onValueChange={(v) => {
              const theme = oneOf(THEMES, v);
              if (theme) update((s) => ({ ...s, settings: { ...s.settings, theme } }));
            }}
          >
            <SelectTrigger id="pref-theme" className="w-48">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="system">Match my device</SelectItem>
              <SelectItem value="light">Light</SelectItem>
              <SelectItem value="dark">Dark</SelectItem>
            </SelectContent>
          </Select>
        </FieldRow>
        <FieldRow
          label="Flag sources for a recheck after (days)"
          htmlFor="pref-stale"
          error={error || undefined}
          hint="Sources and fields checked longer ago than this are marked for a recheck."
        >
          <Input
            id="pref-stale"
            type="number"
            min={1}
            max={365}
            value={staleDays}
            onChange={(e) => setStaleDays(e.target.value)}
            className="w-32"
          />
        </FieldRow>
        <FieldRow
          label="LinkedIn focus topics"
          htmlFor="pref-topics"
          hint="Shown above your sources when preparing a post."
        >
          <Input
            id="pref-topics"
            value={topics}
            onChange={(e) => setTopics(e.target.value)}
            maxLength={500}
          />
        </FieldRow>
        <div>
          <Button type="submit" size="sm">
            Save preferences
          </Button>
        </div>
      </form>
    </Panel>
  );
}

function summary(state: AppState): string {
  return `${state.modules.length} modules, ${state.proposals.length} proposals, ${state.tasks.length} tasks, ${state.actionLog.length} log entries, ${state.decisions.length} decisions, ${state.sources.length} sources, ${state.drafts.length} drafts`;
}

function changedText(state: AppState): string {
  const value = lastChanged(state);
  return value ? formatDateTime(value) : "no dated records";
}

function newerHere(here: AppState, file: AppState): boolean {
  const a = lastChanged(here);
  const b = lastChanged(file);
  if (!a) return false;
  return !b || new Date(a).getTime() > new Date(b).getTime();
}

function LocalData() {
  const { state, replace, update, snapshot } = useStore();
  const fileRef = useRef<HTMLInputElement>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [pending, setPending] = useState<{
    state: AppState;
    notes: string[];
    fileName: string;
  } | null>(null);

  const exportAll = () => {
    downloadText(
      `personal-operations-agent-${todayIso()}.json`,
      JSON.stringify(state, null, 2),
      "application/json",
    );
    update((s) => ({ ...s, settings: { ...s.settings, lastExportAt: new Date().toISOString() } }));
    toast.success("Backup downloaded to this device.");
  };

  const readFile = async (file: File) => {
    setPending(null);
    if (file.size > 5_000_000) return setErrors(["The file is larger than 5 MB and was not read."]);
    const result = parseImport(await file.text());
    if (!result.ok) return setErrors(result.errors);
    setErrors([]);
    setPending({ state: result.state, notes: result.notes, fileName: file.name });
  };

  const reset = () => {
    setPending(null);
    setErrors([]);
    if (fileRef.current) fileRef.current.value = "";
  };

  return (
    <div className="grid gap-5">
      <Notice title="Where your records live">
        Everything is stored only in this browser on this device. It is never sent or synced
        anywhere. It can be lost if browser storage is cleared, in private browsing, or on another
        device — export a backup to keep it.
      </Notice>

      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title="Export" description={`Currently: ${summary(state)}.`}>
          <p className="text-sm text-muted-foreground">
            Downloads one JSON file with everything, including your master resume if you saved one.
            Keep it somewhere private.
          </p>
          <p className="mt-2 text-xs text-muted-foreground">
            Last backup exported from this browser:{" "}
            {state.settings.lastExportAt === ""
              ? "never"
              : formatDateTime(state.settings.lastExportAt)}
            .
          </p>
          <Button size="sm" className="mt-3" onClick={exportAll}>
            <Download className="size-4" /> Export all data
          </Button>
        </Panel>

        <Panel title="Import" description="Replaces what is in this browser with a backup file.">
          <FieldRow label="Backup file (.json)" htmlFor="import-file">
            <Input
              id="import-file"
              ref={fileRef}
              type="file"
              accept=".json,application/json"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void readFile(file);
              }}
            />
          </FieldRow>
          <p className="mt-2 text-xs text-muted-foreground">
            The file is checked before anything changes. Approvals are never imported: approved
            proposals come back as Awaiting Approval.
          </p>
          {errors.length > 0 ? (
            <div
              role="alert"
              className="mt-3 rounded-md border border-destructive/40 bg-danger-soft px-3 py-2.5"
            >
              <p className="text-sm font-semibold">Not imported</p>
              <ul className="mt-1 grid gap-0.5 text-xs">
                {errors.map((e) => (
                  <li key={e} className="break-words">
                    {e}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {pending ? (
            <div className="mt-3 rounded-md border px-3 py-2.5">
              <p className="text-sm font-semibold break-words">
                “{pending.fileName}” passed the checks
              </p>
              <dl className="mt-1.5 grid gap-1.5 text-xs">
                <div>
                  <dt className="font-medium">In the file</dt>
                  <dd className="break-words text-muted-foreground">
                    {summary(pending.state)}. Last changed: {changedText(pending.state)}.
                  </dd>
                </div>
                <div>
                  <dt className="font-medium">In this browser now</dt>
                  <dd className="break-words text-muted-foreground">
                    {summary(state)}. Last changed: {changedText(state)}.
                  </dd>
                </div>
              </dl>
              {newerHere(state, pending.state) ? (
                <p className="mt-1.5 text-xs font-medium text-warning">
                  The records in this browser changed more recently than the file.
                </p>
              ) : null}
              {pending.notes.map((n) => (
                <p key={n} className="mt-1 text-xs text-warning">
                  {n}
                </p>
              ))}
              <div className="mt-2.5 flex gap-2">
                <ConfirmButton
                  title="Replace the records in this browser?"
                  description={`Your current records (${summary(state)}) are replaced by the file. A copy of the current records is kept under Automatic copies first, if this browser allows it.`}
                  confirmLabel="Replace with import"
                  onConfirm={() => {
                    snapshot("Before import");
                    // Task and automation text in a file is untrusted: quote anything
                    // instruction-like into the warning log. It is never followed.
                    replace(
                      withInjectionWarnings(
                        pending.state,
                        automationText(pending.state),
                        `Imported backup: ${pending.fileName}`,
                      ).state,
                    );
                    reset();
                    toast.success("Backup imported.");
                  }}
                  trigger={
                    <Button size="sm">
                      <Upload className="size-4" /> Import and replace
                    </Button>
                  }
                />
                <Button size="sm" variant="outline" onClick={reset}>
                  Discard
                </Button>
              </div>
            </div>
          ) : null}
        </Panel>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <SnapshotsPanel summary={summary} />
        <StoragePanel />
      </div>

      <SetAside />

      <Panel title="Clear local records" description="Starts again with only the seeded modules.">
        <p className="text-sm text-muted-foreground">
          Deletes every proposal, task, log entry, decision, source, draft, warning, idea, the
          master resume, automation settings and all edits to modules from this browser.
        </p>
        <ConfirmButton
          title="Clear all local records?"
          description="Everything in this browser is deleted and the dashboard returns to its starting state. This cannot be undone. Export a backup first if you need one."
          confirmLabel="Clear everything"
          requireText="clear local records"
          onConfirm={() => {
            snapshot("Before clearing records");
            replace(createSeedState());
            toast.success("Local records cleared.");
          }}
          trigger={
            <Button
              size="sm"
              variant="outline"
              className="mt-3 border-destructive/40 text-destructive hover:text-destructive"
            >
              Clear all local records
            </Button>
          }
        />
      </Panel>
    </div>
  );
}

function SetAside() {
  const { state, replace, snapshot } = useStore();
  const [copies, setCopies] = useState<SetAsideCopy[]>([]);
  useEffect(() => setCopies(listSetAside()), []);
  if (copies.length === 0) return null;
  return (
    <Panel
      title="Set-aside copies"
      description="Earlier records that could not be read at the time were kept here instead of being deleted."
    >
      <ul className="divide-y">
        {copies.map((copy) => (
          <li
            key={copy.key}
            className="grid gap-2 py-3 first:pt-0 last:pb-0 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center"
          >
            <div className="min-w-0">
              <p className="text-sm font-medium">
                {copy.savedAt
                  ? `Set aside ${formatDateTime(new Date(copy.savedAt).toISOString())}`
                  : "Set aside earlier"}
              </p>
              <p className="mt-0.5 text-xs break-words text-muted-foreground">
                {copy.state
                  ? `Readable now: ${summary(copy.state)}.`
                  : "Still not readable. You can download it to inspect."}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  downloadText(
                    `set-aside-${copy.savedAt ?? "copy"}.json`,
                    copy.raw,
                    "application/json",
                  )
                }
              >
                <Download className="size-4" /> Download
              </Button>
              {copy.state ? (
                <ConfirmButton
                  title="Restore this copy?"
                  description={`Your current records (${summary(state)}) are replaced by this copy. Export first if you want to keep them. The copy itself is kept.`}
                  confirmLabel="Restore copy"
                  onConfirm={() => {
                    if (!copy.state) return;
                    snapshot("Before restoring a copy");
                    replace(copy.state);
                    toast.success("Copy restored.");
                  }}
                  trigger={<Button size="sm">Restore</Button>}
                />
              ) : null}
            </div>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

const INTEGRATIONS = [
  {
    name: "Notion",
    purpose: "Reading or writing pages and databases.",
    manual: "Manual for now: copy text between Notion and this app yourself.",
  },
  {
    name: "GitHub",
    purpose: "Reading repositories, pushing or merging code.",
    manual: "Manual for now: push and merge in GitHub yourself, then record it in the Action Log.",
  },
  {
    name: "Research APIs",
    purpose: "Searching or fetching sources automatically.",
    manual: "Manual for now: add each source with its link and checked date in Research & Drafts.",
  },
  {
    name: "Local AI (Ollama and similar)",
    purpose: "Running an AI model on your own computer to write drafts.",
    manual:
      "Future research only. Not shown to be workable on an 8 GB laptop without a graphics card, so nothing is built for it.",
  },
  {
    name: "External automation (n8n, Activepieces and similar)",
    purpose: "Scheduled or triggered runs on a server, without you present.",
    manual:
      "Not planned: these need an always-on server. The Automation page runs built-in rules inside this browser only.",
  },
  {
    name: "Sync between devices",
    purpose: "Keeping phone and laptop records the same automatically.",
    manual: "Manual for now: export a backup on one device and import it on the other.",
  },
  {
    name: "Execution of approved proposals",
    purpose: "Publishing, sending, charging, deploying or any other external action.",
    manual: "Manual for now: you carry out an approved action yourself, outside this app.",
  },
];

function Integrations() {
  return (
    <div className="grid gap-5">
      <Notice>
        Nothing is connected. Using a service elsewhere does not connect it here: a connection would
        only show once a real connector is configured, and none exists in this prototype.
      </Notice>
      <Panel title="Integration status">
        <ul className="divide-y">
          {INTEGRATIONS.map((item) => (
            <li
              key={item.name}
              className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-3 first:pt-0 last:pb-0"
            >
              <div className="min-w-0">
                <p className="text-sm font-medium">{item.name}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">{item.purpose}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">{item.manual}</p>
              </div>
              <StatusBadge status="Not Connected" />
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}