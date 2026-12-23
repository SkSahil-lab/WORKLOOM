import { useEffect, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ChevronDown, Copy, Download, FileText, RotateCcw } from "lucide-react";
import { toast } from "sonner";

import {
  ConfirmButton,
  FieldRow,
  ModuleSelect,
  Notice,
  PageHeader,
  Panel,
  StatusBadge,
} from "@/components/poa/ui-bits";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
import { pageHead } from "@/lib/poa/head";
import {
  buildContextPack,
  exportMemoryFile,
  MEMORY_BODY_MAX,
  MEMORY_FILES,
  memoryFile,
  PACK_SECTIONS,
  resetMemoryFile,
  saveMemoryFile,
  type PackSectionId,
} from "@/lib/poa/memory";
import { MEMORY_STATUSES, oneOf, type MemoryFileName, type MemoryStatus } from "@/lib/poa/schema";
import { downloadText, formatDate, lastChanged } from "@/lib/poa/storage";
import { useStore, withInjectionWarnings } from "@/state/store";

export const Route = createFileRoute("/memory")({
  head: () =>
    pageHead(
      "Project Memory",
      "Six short, editable text files built from your own records, and a compact context pack to paste into an AI app.",
    ),
  component: MemoryPage,
});

const STATUS_LABEL: Record<MemoryStatus, string> = {
  confirmed: "Confirmed",
  "user-provided": "User-provided",
  unverified: "Unverified",
};

async function copyWithNote(value: string, what: string, fallback?: HTMLTextAreaElement | null) {
  const outcome = await copyText(value);
  if (outcome === "copied") {
    toast.success(`${what} copied. Paste it where you need it.`);
    return;
  }
  fallback?.focus();
  fallback?.select();
  toast.warning("This browser blocked copying. The text is selected: copy it by hand.", {
    duration: 9000,
  });
}

function MemoryPage() {
  // Set after mount so dates come from this device's clock, not the server's.
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => setNow(new Date()), []);
  return (
    <>
      <PageHeader
        eyebrow="Records"
        title="Project Memory"
        description="Six short text files drawn from what you have already recorded here. Copy one, or build a small context pack, instead of explaining your projects to an AI again."
      />
      <div className="grid gap-6">
        {now ? <ContextPack now={now} /> : null}
        {now ? <Files now={now} /> : null}
        <Notice title="What these files do, and do not do">
          <ul className="mt-1 grid list-disc gap-1 pl-4">
            <li>
              They save you retyping the same background, so each chat starts with fewer words.
            </li>
            <li>
              They do not make an AI’s memory or context window any bigger, and they do not stop it
              from getting things wrong. Check what comes back.
            </li>
            <li>
              They stay in this browser with your other records. Nothing is synced or sent; you copy
              or download the text yourself.
            </li>
            <li>
              Keep passwords, keys, card or ID numbers and other people’s personal details out. A
              file containing one is refused.
            </li>
          </ul>
        </Notice>
      </div>
    </>
  );
}

function ContextPack({ now }: { now: Date }) {
  const { state } = useStore();
  const [moduleId, setModuleId] = useState("");
  const [sections, setSections] = useState<PackSectionId[]>(PACK_SECTIONS.map((s) => s.id));
  const [built, setBuilt] = useState("");
  const areaRef = useRef<HTMLTextAreaElement>(null);
  const preview = buildContextPack(state, { moduleId, sections }, now);

  const build = () => {
    if (!preview.ok) return void toast.error(preview.error, { duration: 9000 });
    setBuilt(preview.text);
    // Wait for the text box to appear so a blocked copy can fall back to selecting it.
    window.setTimeout(() => void copyWithNote(preview.text, "Context pack", areaRef.current), 0);
  };

  return (
    <Panel
      title="Compact context pack"
      description="One small prompt: the rules, the project, where things stand, decisions made and what is still unknown. It tells the AI to flag gaps instead of guessing."
    >
      <div className="grid gap-4">
        <FieldRow
          label="Project"
          htmlFor="pack-module"
          hint="“General” lists every project in one line each."
        >
          <ModuleSelect
            id="pack-module"
            value={moduleId}
            onChange={(v) => {
              setModuleId(v);
              setBuilt("");
            }}
          />
        </FieldRow>
        <fieldset className="grid gap-1">
          <legend className="mb-1 text-sm font-medium">Include</legend>
          {PACK_SECTIONS.map((section) => (
            <div key={section.id} className="flex min-h-11 items-center gap-3 md:min-h-8">
              <Checkbox
                id={`pack-${section.id}`}
                checked={sections.includes(section.id)}
                onCheckedChange={(checked) => {
                  setBuilt("");
                  setSections((prev) =>
                    checked === true
                      ? [...prev.filter((id) => id !== section.id), section.id]
                      : prev.filter((id) => id !== section.id),
                  );
                }}
              />
              <Label htmlFor={`pack-${section.id}`} className="font-normal">
                {section.label}
              </Label>
            </div>
          ))}
        </fieldset>
        <div className="grid gap-2 sm:flex sm:flex-wrap sm:items-center">
          <Button onClick={build}>
            <Copy /> Build compact context pack
          </Button>
          {preview.ok ? (
            <p className="text-sm text-muted-foreground">
              {preview.chars.toLocaleString("en")} characters, roughly{" "}
              {preview.approxTokens.toLocaleString("en")} tokens (a rough guide; every AI counts
              differently).
            </p>
          ) : (
            <p role="alert" className="text-sm font-medium text-destructive">
              {preview.error}
            </p>
          )}
        </div>
        {built ? (
          <div className="grid gap-2">
            <Label htmlFor="pack-text">Context pack</Label>
            <Textarea
              id="pack-text"
              ref={areaRef}
              readOnly
              value={built}
              rows={12}
              className="font-mono text-sm leading-relaxed md:text-xs"
            />
            <div className="grid grid-cols-2 gap-2 sm:flex">
              <Button
                variant="outline"
                onClick={() => void copyWithNote(built, "Context pack", areaRef.current)}
              >
                <Copy /> Copy again
              </Button>
              <Button
                variant="outline"
                onClick={() => downloadText("context-pack.txt", built, "text/plain")}
              >
                <Download /> Download .txt
              </Button>
            </div>
            <p className="text-sm text-muted-foreground">
              Paste it into your AI app, then replace the last line with your request. To save the
              answer, bring it back through the AI Workbench.
            </p>
          </div>
        ) : null}
      </div>
    </Panel>
  );
}

function Files({ now }: { now: Date }) {
  const [open, setOpen] = useState<MemoryFileName | null>(null);
  return (
    <section aria-labelledby="memory-files-title">
      <h2 id="memory-files-title" className="mb-1 text-lg">
        Files
      </h2>
      <p className="mb-3 text-sm text-muted-foreground">
        Until you save your own copy, a file follows your records and is marked unverified.
      </p>
      <ul className="surface divide-y">
        {MEMORY_FILES.map((meta) => (
          <li key={meta.name}>
            <FileRow
              name={meta.name}
              purpose={meta.purpose}
              now={now}
              open={open === meta.name}
              onToggle={() => setOpen((prev) => (prev === meta.name ? null : meta.name))}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}

function FileRow({
  name,
  purpose,
  now,
  open,
  onToggle,
}: {
  name: MemoryFileName;
  purpose: string;
  now: Date;
  open: boolean;
  onToggle: () => void;
}) {
  const { state, update } = useStore();
  const file = memoryFile(state, name, now);
  const [body, setBody] = useState(file.body);
  const [status, setStatus] = useState<MemoryStatus>(file.status);
  const [error, setError] = useState("");
  const areaRef = useRef<HTMLTextAreaElement>(null);
  const panelId = `memory-${name}`;

  // Opening a file, or the records changing underneath an unsaved one, shows its current text.
  useEffect(() => {
    if (!open) return;
    setBody(file.body);
    setStatus(file.status);
    setError("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, file.saved, file.updatedAt]);

  const changed = lastChanged(state);
  const behind =
    file.saved &&
    changed !== null &&
    new Date(changed).getTime() > new Date(file.updatedAt).getTime();
  const dirty = body.trim() !== file.body.trim() || status !== file.status;

  const save = () => {
    const result = saveMemoryFile(state, { name, body, status }, new Date());
    if (!result.ok) return setError(result.error);
    setError("");
    update((s) => {
      const again = saveMemoryFile(s, { name, body, status }, new Date());
      return again.ok
        ? withInjectionWarnings(again.state, body, `Project Memory: ${name}`).state
        : s;
    });
    toast.success(`${name} saved in this browser.`);
  };

  const current = { ...file, body, status };
  return (
    <div>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={onToggle}
        className="grid w-full cursor-pointer grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 px-4 py-3.5 text-left transition-colors hover:bg-accent/50 focus-visible:-outline-offset-2 sm:px-5"
      >
        <FileText aria-hidden className="size-4 text-muted-foreground" />
        <span className="min-w-0">
          <span className="block font-mono text-sm font-medium text-foreground">{name}</span>
          <span className="mt-0.5 block text-sm leading-snug text-muted-foreground">{purpose}</span>
          <span className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
            <StatusBadge status={STATUS_LABEL[file.status]} />
            <span>
              {file.saved ? `Saved ${formatDate(file.updatedAt)}` : "Follows your records"}
            </span>
          </span>
        </span>
        <ChevronDown
          aria-hidden
          className={`size-4 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>
      {open ? (
        <div id={panelId} className="grid gap-3 border-t bg-background/60 px-4 py-4 sm:px-5">
          {behind ? (
            <Notice tone="warning">
              Your records have changed since this copy was saved on {formatDate(file.updatedAt)}.
              It may be out of date.
            </Notice>
          ) : null}
          <p className="text-xs text-muted-foreground">Source: {file.provenance}.</p>
          <FieldRow label="Text" htmlFor={`${panelId}-body`} error={error || undefined}>
            <Textarea
              id={`${panelId}-body`}
              ref={areaRef}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              rows={14}
              maxLength={MEMORY_BODY_MAX}
              spellCheck={false}
              className="font-mono text-sm leading-relaxed md:text-xs"
            />
          </FieldRow>
          <FieldRow
            label="How far to trust it"
            htmlFor={`${panelId}-status`}
            hint="Confirmed: you checked it. User-provided: you wrote it. Unverified: built from records, not reviewed."
          >
            <Select
              value={status}
              onValueChange={(value) => {
                const next = oneOf(MEMORY_STATUSES, value);
                if (next) setStatus(next);
              }}
            >
              <SelectTrigger id={`${panelId}-status`}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {MEMORY_STATUSES.map((s) => (
                  <SelectItem key={s} value={s}>
                    {STATUS_LABEL[s]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FieldRow>
          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
            <Button onClick={save} disabled={!dirty && file.saved} className="col-span-2">
              Save my copy
            </Button>
            <Button
              variant="outline"
              onClick={() =>
                void copyWithNote(exportMemoryFile(current, new Date()), name, areaRef.current)
              }
            >
              <Copy /> Copy
            </Button>
            <Button
              variant="outline"
              onClick={() =>
                downloadText(name, exportMemoryFile(current, new Date()), "text/markdown")
              }
            >
              <Download /> Download
            </Button>
            {file.saved ? (
              <ConfirmButton
                trigger={
                  <Button variant="ghost" className="col-span-2">
                    <RotateCcw /> Follow records again
                  </Button>
                }
                title={`Discard your copy of ${name}?`}
                description="Your edited text is removed and the file is rebuilt from your records each time you open it. Your records themselves are not changed."
                confirmLabel="Discard my copy"
                onConfirm={() => {
                  update((s) => resetMemoryFile(s, name));
                  toast.success(`${name} follows your records again.`);
                }}
              />
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}