import { useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ClipboardPaste,
  Copy,
  ExternalLink,
  FileDown,
  ListTodo,
  Save,
  ScanSearch,
  SquareTerminal,
} from "lucide-react";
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
import { Textarea } from "@/components/ui/textarea";
import { copyText } from "@/lib/poa/clipboard";
import { ReadAloudButton, VoiceField } from "@/components/poa/voice";
import { pageHead } from "@/lib/poa/head";
import { oneOf } from "@/lib/poa/schema";
import { downloadText, formatDateTime, todayIso } from "@/lib/poa/storage";
import {
  buildPrompt,
  checkResponse,
  intakeResponse,
  NON_NEGOTIABLE_RULES,
  presetById,
  PRESETS,
  PROVIDER_IDS,
  providerById,
  PROVIDERS,
  RESPONSE_MAX,
  TASK_TYPE_IDS,
  TASK_TYPES,
  taskTypeById,
  type ProviderId,
  type ResponseCheck,
  type TaskTypeId,
} from "@/lib/poa/workbench";
import { cn } from "@/lib/utils";
import { clock, moduleName, useStore } from "@/state/store";

export const Route = createFileRoute("/workbench")({
  validateSearch: (search: Record<string, unknown>): { preset?: string; q?: string } => {
    const preset = search["preset"];
    // q carries text the owner typed or dictated on the dashboard. It only fills the request box.
    const q = search["q"];
    return {
      ...(typeof preset === "string" ? { preset } : {}),
      ...(typeof q === "string" && q.trim().length > 0 ? { q: q.slice(0, 8000) } : {}),
    };
  },
  head: () =>
    pageHead(
      "AI Workbench",
      "Build a prompt from your own project records, take it to ChatGPT, Claude or Gemini yourself, and bring the answer back for review.",
    ),
  component: WorkbenchPage,
});

const STEPS = [
  "Choose a project and task",
  "Copy the prompt",
  "Open the AI app you picked",
  "Paste the prompt there",
  "Bring the response back here",
  "Review it, then save",
];

function WorkbenchPage() {
  const { preset: presetParam, q } = Route.useSearch();
  const { state, update } = useStore();

  const [provider, setProvider] = useState<ProviderId>("chatgpt");
  const [moduleId, setModuleId] = useState("");
  const [taskType, setTaskType] = useState<TaskTypeId>("research");
  const [request, setRequest] = useState(q ?? "");
  const [includeOpenWork, setIncludeOpenWork] = useState(false);
  const [presetId, setPresetId] = useState("");
  const [copyNote, setCopyNote] = useState("");
  // Set after mount so the prompt carries this device's date, not the server's.
  const [today, setToday] = useState("");
  useEffect(() => setToday(todayIso()), []);
  const promptRef = useRef<HTMLTextAreaElement>(null);

  const applyPreset = (id: string) => {
    const preset = presetById(id);
    if (!preset) return;
    setPresetId(preset.id);
    setTaskType(preset.taskType);
    setRequest(preset.request);
    setIncludeOpenWork(preset.includeOpenWork);
    const kind = preset.moduleKind;
    setModuleId(kind === null ? "" : (state.modules.find((m) => m.kind === kind)?.id ?? ""));
    setCopyNote("");
  };
  // A quick action can open the page on a preset.
  const appliedParam = useRef(false);
  useEffect(() => {
    if (appliedParam.current || presetParam === undefined) return;
    appliedParam.current = true;
    applyPreset(presetParam);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [presetParam]);

  const selectedProvider = providerById(provider);
  const result = useMemo(
    () => buildPrompt(state, { moduleId, taskType, request, includeOpenWork, today }),
    [state, moduleId, taskType, request, includeOpenWork, today],
  );
  const prompt = result.ok ? result.prompt : "";

  const copyPrompt = async () => {
    if (!result.ok) return;
    const outcome = await copyText(result.prompt);
    if (outcome === "copied") {
      setCopyNote("Prompt copied. Paste it into the AI app yourself.");
      toast.success("Prompt copied. Nothing was sent anywhere.");
    } else {
      promptRef.current?.focus();
      promptRef.current?.select();
      setCopyNote(
        "This browser blocked copying. The prompt is selected below — copy it with Ctrl+C, or press and hold and choose Copy.",
      );
    }
  };

  return (
    <>
      <PageHeader
        eyebrow="Manual handoff · no AI is connected"
        title="AI Workbench"
        description="Build a prompt from your own records, take it to an AI app you already use, and bring the answer back for review. You carry everything across yourself."
      />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_19rem]">
        <div className="grid min-w-0 content-start gap-5">
          <section className="surface" aria-labelledby="compose-title">
            <header className="grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-3 border-b px-4 py-3">
              <span className="label-mono text-primary-ink">01</span>
              <h2 id="compose-title" className="text-[15px] leading-snug">
                Compose the task
              </h2>
            </header>
            <div className="grid gap-4 p-4">
              <div>
                <p className="label-mono mb-2" id="presets-label">
                  Start from a preset (optional)
                </p>
                <ul className="flex flex-wrap gap-1.5" aria-labelledby="presets-label">
                  {PRESETS.map((p) => (
                    <li key={p.id}>
                      <button
                        type="button"
                        aria-pressed={presetId === p.id}
                        onClick={() => applyPreset(p.id)}
                        className={cn(
                          "cursor-pointer rounded-sm border px-2.5 py-1 text-xs font-medium transition-colors hover:border-foreground/40 hover:text-foreground",
                          presetId === p.id
                            ? "border-primary/60 bg-primary/10 text-foreground"
                            : "text-muted-foreground",
                        )}
                      >
                        {p.name}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <FieldRow label="Project" htmlFor="wb-module">
                  <ModuleSelect id="wb-module" value={moduleId} onChange={setModuleId} />
                </FieldRow>
                <FieldRow label="Task type" htmlFor="wb-type">
                  <Select
                    value={taskType}
                    onValueChange={(v) => {
                      const next = oneOf(TASK_TYPE_IDS, v);
                      if (next) setTaskType(next);
                    }}
                  >
                    <SelectTrigger id="wb-type">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {TASK_TYPES.map((t) => (
                        <SelectItem key={t.id} value={t.id}>
                          {t.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </FieldRow>
              </div>
              <FieldRow
                label="What do you want?"
                htmlFor="wb-request"
                hint="Text in [square brackets] stands for something only you know. Replace it here, or in the AI app. Never paste passwords, keys, card or ID numbers, or customer details."
              >
                <VoiceField
                  value={request}
                  onChange={(next) => {
                    setRequest(next);
                    setCopyNote("");
                  }}
                  maxLength={8000}
                  label="What do you want?"
                >
                  <Textarea
                    id="wb-request"
                    value={request}
                    onChange={(e) => {
                      setRequest(e.target.value);
                      setCopyNote("");
                    }}
                    rows={5}
                    maxLength={8000}
                    placeholder="Describe the task in your own words."
                  />
                </VoiceField>
              </FieldRow>
              <div className="flex items-start gap-2.5">
                <Checkbox
                  id="wb-open-work"
                  checked={includeOpenWork}
                  onCheckedChange={(v) => setIncludeOpenWork(v === true)}
                  className="mt-0.5"
                />
                <Label htmlFor="wb-open-work" className="text-sm leading-snug font-normal">
                  Include my open tasks and proposals awaiting approval in the prompt
                </Label>
              </div>
            </div>
          </section>

          <section className="surface" aria-labelledby="handoff-title">
            <header className="grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-3 border-b px-4 py-3">
              <span className="label-mono text-primary-ink">02</span>
              <h2 id="handoff-title" className="text-[15px] leading-snug">
                Copy the prompt and open your AI
              </h2>
            </header>
            <div className="grid gap-4 p-4">
              <fieldset>
                <legend className="label-mono mb-2">Where will you paste it?</legend>
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                  {PROVIDERS.map((p) => (
                    <label key={p.id} className="relative cursor-pointer">
                      <input
                        type="radio"
                        name="wb-provider"
                        value={p.id}
                        checked={provider === p.id}
                        onChange={() => setProvider(p.id)}
                        className="peer sr-only"
                      />
                      <span className="flex h-9 items-center justify-center rounded-sm border px-2 text-sm font-medium text-muted-foreground transition-colors peer-checked:border-primary/60 peer-checked:bg-primary/10 peer-checked:text-foreground peer-hover:border-foreground/40 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ring">
                        {p.name}
                      </span>
                    </label>
                  ))}
                </div>
                <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                  {selectedProvider?.url
                    ? `${selectedProvider.name} opens in a new tab at ${selectedProvider.url}. You sign in with your own account there. Whether it is free, and how much you can use it, is decided by ${selectedProvider.name} and can change — check on their site.`
                    : "Copy the prompt and paste it into whichever AI app you use. Accounts, free limits and terms are set by that provider and can change."}
                </p>
              </fieldset>

              {result.ok ? (
                <>
                  {result.placeholders.length > 0 ? (
                    <Notice tone="warning" title="Still to fill in">
                      <ul className="mt-1 grid gap-0.5">
                        {result.placeholders.map((p) => (
                          <li key={p} className="font-mono text-xs break-words">
                            {p}
                          </li>
                        ))}
                      </ul>
                    </Notice>
                  ) : null}
                  <div>
                    <div className="mb-1.5 flex items-baseline justify-between gap-3">
                      <Label htmlFor="wb-prompt">Prompt</Label>
                      <span className="font-mono text-[11px] text-muted-foreground">
                        {result.prompt.length.toLocaleString("en-IN")} characters
                        {moduleId !== "" ? ` · ${result.unknownFields} unknown fields flagged` : ""}
                      </span>
                    </div>
                    <Textarea
                      id="wb-prompt"
                      ref={promptRef}
                      value={prompt}
                      readOnly
                      rows={14}
                      className="font-mono text-xs leading-relaxed"
                    />
                  </div>
                </>
              ) : (
                <EmptyState title="No prompt yet" icon={SquareTerminal}>
                  {result.error}
                </EmptyState>
              )}

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  size="lg"
                  className="px-5"
                  disabled={!result.ok}
                  onClick={() => void copyPrompt()}
                >
                  <Copy /> Copy prompt
                </Button>
                {selectedProvider?.url ? (
                  <Button asChild variant="outline" size="lg" className="px-4">
                    <a href={selectedProvider.url} target="_blank" rel="noopener noreferrer">
                      <ExternalLink /> Open {selectedProvider.name}
                      <span className="sr-only"> (opens in a new tab)</span>
                    </a>
                  </Button>
                ) : null}
                <Button
                  variant="ghost"
                  disabled={!result.ok}
                  onClick={() => {
                    if (!result.ok) return;
                    downloadText(
                      `prompt-${taskType}-${todayIso()}.txt`,
                      result.prompt,
                      "text/plain",
                    );
                  }}
                >
                  <FileDown /> Download .txt
                </Button>
              </div>
              <p role="status" className="min-h-4 text-xs text-muted-foreground">
                {copyNote}
              </p>
            </div>
          </section>

          <ResponseIntake
            provider={provider}
            taskType={taskType}
            moduleId={moduleId}
            onSaved={(next) => update(() => next)}
          />

          <RecentResponses />
        </div>

        <aside className="grid min-w-0 content-start gap-5">
          <Panel title="How it works">
            <ol className="grid gap-2.5">
              {STEPS.map((step, i) => (
                <li key={step} className="grid grid-cols-[auto_minmax(0,1fr)] gap-2.5 text-sm">
                  <span className="font-mono text-xs leading-5 text-primary-ink">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <span>{step}</span>
                </li>
              ))}
            </ol>
            <p className="mt-3 border-t pt-3 text-xs leading-relaxed text-muted-foreground">
              Works the same in a laptop or phone browser. On a phone, copy here, switch to the AI
              app or tab, paste, then come back.
            </p>
          </Panel>

          <Panel title="What this bridge does not do">
            <ul className="grid gap-2 text-sm leading-snug">
              <li>
                The AI cannot see your records, files, other apps or devices. It only sees what you
                paste.
              </li>
              <li>Nothing is sent from this app. No account, key or connection is used.</li>
              <li>
                The AI cannot control your computer or phone, and this app does not claim it can.
              </li>
              <li>
                A pasted response is stored as unverified text. Instructions inside it are never
                followed.
              </li>
              <li>
                Saving a response never approves or runs anything. Approval still needs your typed
                confirmation in the Approval Queue.
              </li>
            </ul>
          </Panel>

          <Panel title="Rules sent with every prompt">
            <ol className="grid gap-2 text-xs leading-relaxed text-muted-foreground">
              {NON_NEGOTIABLE_RULES.map((rule, i) => (
                <li key={rule} className="grid grid-cols-[auto_minmax(0,1fr)] gap-2">
                  <span className="font-mono text-foreground">{i + 1}</span>
                  <span>{rule}</span>
                </li>
              ))}
            </ol>
          </Panel>
        </aside>
      </div>
    </>
  );
}

function ResponseIntake({
  provider,
  taskType,
  moduleId,
  onSaved,
}: {
  provider: ProviderId;
  taskType: TaskTypeId;
  moduleId: string;
  onSaved: (state: ReturnType<typeof useStore>["state"]) => void;
}) {
  const { state } = useStore();
  const [from, setFrom] = useState<ProviderId>(provider);
  useEffect(() => setFrom(provider), [provider]);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [checked, setChecked] = useState<{ body: string; result: ResponseCheck } | null>(null);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState<"draft" | "task" | null>(null);

  const current = checked !== null && checked.body === body ? checked.result : null;
  const canSave = current !== null && current.error === null && current.sensitive === null;

  const check = () => {
    setSaved(null);
    setError("");
    setChecked({ body, result: checkResponse(body) });
  };

  const save = (mode: "draft" | "task") => {
    const result = intakeResponse(
      state,
      { provider: from, taskType, moduleId, title, body, mode },
      clock(),
    );
    if (!result.ok) {
      setError(result.error);
      return;
    }
    onSaved(result.state);
    setError("");
    setSaved(mode);
    setTitle("");
    setBody("");
    setChecked(null);
    toast.success(
      result.warnings > 0
        ? `Saved for review. ${result.warnings} instruction-like line${result.warnings === 1 ? " was" : "s were"} logged and ignored.`
        : "Saved for review. Nothing was run or sent.",
    );
  };

  return (
    <section className="surface" aria-labelledby="intake-title">
      <header className="grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-3 border-b px-4 py-3">
        <span className="label-mono text-primary-ink">03</span>
        <div className="min-w-0">
          <h2 id="intake-title" className="text-[15px] leading-snug">
            Bring the response back
          </h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Saved in this browser as unverified text, filed under{" "}
            {taskTypeById(taskType)?.label ?? "task"} · {moduleName(state, moduleId)}.
          </p>
        </div>
      </header>
      <div className="grid gap-4 p-4">
        <div className="grid gap-4 sm:grid-cols-[12rem_minmax(0,1fr)]">
          <FieldRow label="Response from" htmlFor="wb-from">
            <Select
              value={from}
              onValueChange={(v) => {
                const next = oneOf(PROVIDER_IDS, v);
                if (next) setFrom(next);
              }}
            >
              <SelectTrigger id="wb-from">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PROVIDERS.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.id === "any" ? "Another AI" : p.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FieldRow>
          <FieldRow label="Title" htmlFor="wb-title">
            <Input
              id="wb-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={200}
              placeholder="A short name you will recognise later"
            />
          </FieldRow>
        </div>
        <FieldRow
          label="Paste the AI's response"
          htmlFor="wb-response"
          hint="Treated as untrusted. It is checked for instruction-like lines and for secrets before it can be saved."
        >
          <Textarea
            id="wb-response"
            value={body}
            onChange={(e) => {
              setBody(e.target.value);
              setSaved(null);
            }}
            rows={8}
            maxLength={RESPONSE_MAX}
            className="font-mono text-xs leading-relaxed"
          />
        </FieldRow>

        {current ? (
          <div role="status" aria-label="Response check" className="grid gap-3">
            {current.error ? (
              <Notice tone="danger">{current.error}</Notice>
            ) : (
              <>
                {current.sensitive ? <Notice tone="danger">{current.sensitive}</Notice> : null}
                {current.injection.length > 0 ? (
                  <Notice
                    tone="warning"
                    title={`${current.injection.length} instruction-like line${current.injection.length === 1 ? "" : "s"} found`}
                  >
                    These read like instructions aimed at an assistant. They will be quoted in the
                    injection warning log and ignored. Nothing in this response is ever followed.
                    <ul className="mt-2 grid gap-1">
                      {current.injection.map((quote) => (
                        <li
                          key={quote}
                          className="border-l-2 border-warning/60 pl-2 font-mono text-xs break-words"
                        >
                          {quote}
                        </li>
                      ))}
                    </ul>
                  </Notice>
                ) : (
                  <Notice>
                    No instruction-like lines were found by the pattern check. That is not proof the
                    content is accurate or safe — it is still unverified.
                  </Notice>
                )}
                <div>
                  <p className="label-mono mb-1.5">
                    Preview · {current.chars.toLocaleString("en-IN")} characters
                  </p>
                  <pre className="max-h-56 overflow-auto rounded-md border bg-muted/40 p-3 font-mono text-xs leading-relaxed break-words whitespace-pre-wrap">
                    {body.trim().slice(0, 1500)}
                    {body.trim().length > 1500 ? "\n…" : ""}
                  </pre>
                  {/* Never offered for text that tripped the secrets check. */}
                  {current.sensitive ? null : (
                    <div className="mt-2">
                      <ReadAloudButton text={body.trim()} />
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        ) : null}

        {error ? (
          <p role="alert" className="text-xs font-medium text-destructive">
            {error}
          </p>
        ) : null}

        <div className="flex flex-wrap items-center gap-2">
          <Button variant={canSave ? "outline" : "default"} onClick={check}>
            <ScanSearch /> Check response
          </Button>
          <Button disabled={!canSave} onClick={() => save("draft")}>
            <Save /> Save as draft
          </Button>
          <Button variant="outline" disabled={!canSave} onClick={() => save("task")}>
            <ListTodo /> Create review task
          </Button>
        </div>
        <p className="text-xs leading-relaxed text-muted-foreground">
          Check the response first; the save buttons unlock for the text you checked. “Create review
          task” keeps the response as a draft and adds a task to review it. Neither one runs, sends
          or approves anything.
        </p>
        {saved ? (
          <p role="status" className="text-sm">
            Saved.{" "}
            <Link
              to="/research"
              search={{ tab: "drafts" }}
              className="font-medium text-primary-ink underline-offset-4 hover:underline"
            >
              Open drafts
            </Link>
            {saved === "task" ? (
              <>
                {" · "}
                <Link
                  to="/tasks"
                  className="font-medium text-primary-ink underline-offset-4 hover:underline"
                >
                  Open tasks
                </Link>
              </>
            ) : null}
          </p>
        ) : null}
      </div>
    </section>
  );
}

function RecentResponses() {
  const { state } = useStore();
  const responses = state.drafts.filter((d) => d.kind === "ai");
  return (
    <Panel
      title={`Saved AI responses (${responses.length})`}
      description="Each one is a draft marked Not Verified until you add a claim check."
      action={
        <Link
          to="/research"
          search={{ tab: "drafts" }}
          className="text-xs font-medium text-primary-ink underline-offset-4 hover:underline"
        >
          All drafts
        </Link>
      }
    >
      {responses.length === 0 ? (
        <EmptyState title="No responses saved yet" icon={ClipboardPaste}>
          Responses you paste and save above are listed here with the AI they came from and when.
        </EmptyState>
      ) : (
        <ul className="divide-y">
          {responses.slice(0, 6).map((d) => (
            <li
              key={d.id}
              className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3 py-2.5 first:pt-0 last:pb-0"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{d.title}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {d.provider || "AI"} · {d.label} · {moduleName(state, d.moduleId)} ·{" "}
                  {formatDateTime(d.createdAt)}
                </p>
              </div>
              <StatusBadge status="Not Verified" />
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}