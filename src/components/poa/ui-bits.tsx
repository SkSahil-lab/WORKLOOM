import { useId, useState, type ReactNode } from "react";
import { ChevronDown, Inbox, Plus, X, type LucideIcon } from "lucide-react";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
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
import type { NoteItem } from "@/lib/poa/schema";
import { cn } from "@/lib/utils";
import { blockedForSensitive, useStore } from "@/state/store";

type Tone = "success" | "info" | "warning" | "danger" | "neutral" | "accent" | "unverified";

const TONE_CLASS: Record<Tone, string> = {
  success: "border-success/30 bg-success-soft text-success",
  info: "border-info/30 bg-info-soft text-info",
  warning: "border-warning/30 bg-warning-soft text-warning",
  danger: "border-destructive/30 bg-danger-soft text-destructive",
  neutral: "border-border bg-muted text-muted-foreground",
  accent: "border-primary/35 bg-primary/10 text-primary-ink",
  unverified: "border-dashed border-warning/60 bg-transparent text-warning",
};

const STATUS_TONE: Record<string, Tone> = {
  Verified: "success",
  Completed: "info",
  "In Progress": "accent",
  Planned: "neutral",
  Blocked: "danger",
  "Not Verified": "unverified",
  "Requires Approval": "warning",
  Draft: "neutral",
  "Awaiting Approval": "warning",
  Approved: "info",
  "Approved — not executed": "info",
  Rejected: "danger",
  Executed: "success",
  Failed: "danger",
  Cancelled: "neutral",
  "Not Connected": "neutral",
  "Rename pending": "warning",
  Strong: "success",
  Moderate: "info",
  Weak: "warning",
  Conflicting: "danger",
  Unsupported: "unverified",
  On: "success",
  Off: "neutral",
  Schedule: "info",
  "Catch-up": "warning",
  Manual: "accent",
  "Dry run": "neutral",
  Installed: "success",
  "Not installed": "neutral",
  "Offline ready": "success",
  "Not available here": "neutral",
  "In-app only": "success",
  "Copy and paste": "accent",
  "Not recommended": "warning",
  Confirmed: "success",
  "User-provided": "info",
  Unverified: "unverified",
  "Works here": "success",
  Implemented: "success",
  "Not built": "neutral",
  Prototype: "accent",
  "Not tested": "unverified",
  "Not possible": "neutral",
};

export function StatusBadge({ status, className }: { status: string; className?: string }) {
  const tone = STATUS_TONE[status] ?? "neutral";
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs leading-5 font-medium whitespace-nowrap",
        TONE_CLASS[tone],
        className,
      )}
    >
      <span aria-hidden className="size-1.5 rounded-full bg-current opacity-80" />
      {status}
    </span>
  );
}

export function PageHeader({
  title,
  description,
  actions,
  eyebrow,
}: {
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
  eyebrow?: string;
}) {
  return (
    <div className="animate-rise mb-8 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between lg:mb-10">
      <div className="min-w-0">
        {eyebrow ? <p className="label-mono mb-2.5 text-primary-ink">{eyebrow}</p> : null}
        <h1 className="text-[1.9rem] leading-[1.1] text-balance text-foreground sm:text-[2.35rem]">
          {title}
        </h1>
        {description ? (
          <p className="mt-3 max-w-2xl text-[15px] leading-relaxed text-muted-foreground sm:text-base">
            {description}
          </p>
        ) : null}
      </div>
      {actions ? (
        <div className="grid shrink-0 gap-2 sm:flex sm:flex-wrap sm:items-center">{actions}</div>
      ) : null}
    </div>
  );
}

export function Panel({
  title,
  description,
  action,
  children,
  className,
}: {
  title?: string;
  description?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("surface", className)}>
      {title ? (
        <header className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3 px-5 pt-5 sm:px-7 sm:pt-6">
          <div className="min-w-0">
            <h2 className="text-[1.125rem] leading-snug text-foreground">{title}</h2>
            {description ? (
              <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{description}</p>
            ) : null}
          </div>
          {action ? <div className="shrink-0">{action}</div> : null}
        </header>
      ) : null}
      <div className="p-5 sm:p-7 sm:pt-5">{children}</div>
    </section>
  );
}

/** A section that starts closed: its title and a one-line summary show, the detail opens on request. */
export function Fold({
  title,
  summary,
  children,
  defaultOpen = false,
  className,
}: {
  title: string;
  summary?: ReactNode;
  children: ReactNode;
  defaultOpen?: boolean;
  className?: string;
}) {
  return (
    <Collapsible defaultOpen={defaultOpen} className={cn("surface", className)}>
      <CollapsibleTrigger className="group grid min-h-16 w-full cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-center gap-4 rounded-[inherit] px-5 py-4 text-left transition-colors hover:bg-accent/40 sm:px-7">
        <span className="min-w-0">
          <span className="title-serif block text-[1.0625rem] leading-snug text-foreground">
            {title}
          </span>
          {summary ? (
            <span className="mt-1 block text-sm leading-relaxed text-muted-foreground">
              {summary}
            </span>
          ) : null}
        </span>
        <span className="flex items-center gap-2 text-sm font-medium text-primary-ink">
          <span className="hidden group-data-[state=closed]:sm:inline">Show</span>
          <span className="hidden group-data-[state=open]:sm:inline">Hide</span>
          <ChevronDown
            aria-hidden
            className="size-5 transition-transform group-data-[state=open]:rotate-180"
          />
        </span>
      </CollapsibleTrigger>
      <CollapsibleContent>
        <div className="border-t px-5 py-5 sm:px-7 sm:py-6">{children}</div>
      </CollapsibleContent>
    </Collapsible>
  );
}

export function EmptyState({
  title,
  children,
  icon: Icon = Inbox,
}: {
  title: string;
  children?: ReactNode;
  icon?: LucideIcon;
}) {
  return (
    <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-4 rounded-xl border border-dashed bg-muted/30 px-5 py-5">
      <span
        aria-hidden
        className="flex size-10 items-center justify-center rounded-lg border bg-card text-muted-foreground"
      >
        <Icon className="size-5" />
      </span>
      <div className="min-w-0 self-center">
        <p className="text-[15px] font-medium text-foreground">{title}</p>
        {children ? (
          <p className="mt-1 max-w-xl text-sm leading-relaxed text-muted-foreground">{children}</p>
        ) : null}
      </div>
    </div>
  );
}

export function NotVerified() {
  return <span className="text-sm text-muted-foreground italic">Not verified</span>;
}

export function Notice({
  tone = "neutral",
  title,
  children,
  className,
}: {
  tone?: "neutral" | "warning" | "danger" | "info";
  title?: string;
  children: ReactNode;
  className?: string;
}) {
  const toneClass = {
    neutral: "border-border border-l-muted-foreground/50 bg-muted/40 text-foreground",
    warning: "border-warning/30 border-l-warning bg-warning-soft/60 text-foreground",
    danger: "border-destructive/30 border-l-destructive bg-danger-soft/60 text-foreground",
    info: "border-border border-l-primary bg-muted/40 text-foreground",
  }[tone];
  return (
    <div
      role="note"
      className={cn("rounded-md border border-l-[3px] px-3.5 py-3 text-sm", toneClass, className)}
    >
      {title ? <p className="font-semibold">{title}</p> : null}
      <div className={cn("text-sm leading-relaxed", title ? "mt-0.5" : "")}>{children}</div>
    </div>
  );
}

export function FieldRow({
  label,
  error,
  hint,
  children,
  htmlFor,
}: {
  label: string;
  error?: string | undefined;
  hint?: string;
  children: ReactNode;
  htmlFor: string;
}) {
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {hint && !error ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
      {error ? (
        <p role="alert" className="text-xs font-medium text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function ModuleSelect({
  id,
  value,
  onChange,
  allowGeneral = true,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  allowGeneral?: boolean;
}) {
  const { state } = useStore();
  return (
    <Select
      value={value === "" ? "__general" : value}
      onValueChange={(v) => onChange(v === "__general" ? "" : v)}
    >
      <SelectTrigger id={id}>
        <SelectValue placeholder="Choose a module" />
      </SelectTrigger>
      <SelectContent>
        {allowGeneral ? <SelectItem value="__general">General</SelectItem> : null}
        {state.modules.map((m) => (
          <SelectItem key={m.id} value={m.id}>
            {m.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function ConfirmButton({
  trigger,
  title,
  description,
  confirmLabel,
  onConfirm,
  requireText,
}: {
  trigger: ReactNode;
  title: string;
  description: ReactNode;
  confirmLabel: string;
  onConfirm: () => void;
  /** When set, the owner must type this text before the action is allowed. */
  requireText?: string;
}) {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const inputId = useId();
  const allowed = requireText === undefined || typed === requireText;
  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setTyped("");
      }}
    >
      <AlertDialogTrigger asChild>{trigger}</AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="text-sm text-muted-foreground">{description}</div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        {requireText !== undefined ? (
          <div className="grid gap-1.5">
            <Label htmlFor={inputId}>
              Type <span className="font-mono">{requireText}</span> to confirm
            </Label>
            <Input
              id={inputId}
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
            />
          </div>
        ) : null}
        <AlertDialogFooter>
          <AlertDialogCancel>Keep</AlertDialogCancel>
          <AlertDialogAction
            disabled={!allowed}
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            onClick={() => {
              if (allowed) onConfirm();
            }}
          >
            {confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function NoteList({
  label,
  items,
  autoItems = [],
  onAdd,
  onRemove,
  max,
  placeholder,
  emptyText,
}: {
  label: string;
  items: NoteItem[];
  /** Read-only lines worked out from the records, shown above the owner's own. */
  autoItems?: string[];
  onAdd: (text: string) => void;
  onRemove: (id: string) => void;
  max?: number;
  placeholder: string;
  emptyText: string;
}) {
  const [draft, setDraft] = useState("");
  const inputId = useId();
  const full = max !== undefined && items.length >= max;
  const submit = () => {
    const value = draft.trim();
    if (value.length === 0 || full) return;
    if (blockedForSensitive(value)) return;
    onAdd(value.slice(0, 1000));
    setDraft("");
  };
  return (
    <div className="min-w-0">
      {items.length === 0 && autoItems.length === 0 ? (
        <p className="text-sm text-muted-foreground">{emptyText}</p>
      ) : (
        <ul className="grid gap-1.5">
          {autoItems.map((item) => (
            <li key={item} className="flex items-start gap-2 text-sm leading-snug">
              <span aria-hidden className="mt-1.5 size-1.5 shrink-0 rounded-full bg-primary/60" />
              <span className="min-w-0 break-words">{item}</span>
            </li>
          ))}
          {items.map((item) => (
            <li key={item.id} className="group flex items-start gap-2 text-sm leading-snug">
              <span
                aria-hidden
                className="mt-1.5 size-1.5 shrink-0 rounded-full bg-muted-foreground/50"
              />
              <span className="min-w-0 flex-1 break-words">{item.text}</span>
              <button
                type="button"
                onClick={() => onRemove(item.id)}
                className="-my-1.5 flex size-9 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground md:my-0 md:size-6"
                aria-label={`Remove “${item.text}” from ${label}`}
              >
                <X className="size-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {full ? (
        <p className="mt-2 text-xs text-muted-foreground">
          Limit of {max} reached. Remove one to add another.
        </p>
      ) : (
        <form
          className="mt-2.5 flex gap-1.5"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <label htmlFor={inputId} className="sr-only">
            Add to {label}
          </label>
          <Input
            id={inputId}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={placeholder}
            className="md:h-8 md:text-sm"
            maxLength={1000}
          />
          <Button
            type="submit"
            size="sm"
            variant="outline"
            className="shrink-0 px-3 md:px-2"
            aria-label={`Add to ${label}`}
          >
            <Plus className="size-4" />
          </Button>
        </form>
      )}
    </div>
  );
}