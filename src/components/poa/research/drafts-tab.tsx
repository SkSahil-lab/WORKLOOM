import { useEffect, useState } from "react";
import { Copy, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { ConfirmButton, EmptyState, Notice, StatusBadge } from "@/components/poa/ui-bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { isHttpUrl } from "@/lib/poa/guards";
import { evidenceFlags } from "@/lib/poa/linkedin";
import {
  oneOf,
  SUPPORT_STRENGTHS,
  type Draft,
  type EvidenceItem,
  type SupportStrength,
} from "@/lib/poa/schema";
import { formatDate, formatDateTime } from "@/lib/poa/storage";
import { blockedForSensitive, newId, useStore } from "@/state/store";

export function DraftsTab() {
  const { state } = useStore();
  if (state.drafts.length === 0) {
    return (
      <EmptyState title="No drafts yet">
        Prepare a LinkedIn post or a job application and it will appear here with its claim check.
      </EmptyState>
    );
  }
  return (
    <ul className="grid gap-5">
      {state.drafts.map((draft) => (
        <li key={draft.id}>
          <DraftCard draft={draft} />
        </li>
      ))}
    </ul>
  );
}

function DraftCard({ draft }: { draft: Draft }) {
  const { update } = useStore();
  const [body, setBody] = useState(draft.body);
  useEffect(() => setBody(draft.body), [draft.body]);
  const dirty = body !== draft.body;
  const flags = evidenceFlags(draft.evidence);

  const change = (recipe: (d: Draft) => Draft) =>
    update((s) => ({ ...s, drafts: s.drafts.map((d) => (d.id === draft.id ? recipe(d) : d)) }));

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(body);
      toast.success("Draft copied. Nothing was published or sent.");
    } catch {
      toast.error("Could not copy. Select the text and copy it yourself.");
    }
  };

  return (
    <article aria-label={`${draft.label}: ${draft.title}`} className="surface">
      <header className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3 border-b px-4 py-3">
        <div className="min-w-0">
          <p className="text-xs text-muted-foreground">
            {draft.kind === "linkedin"
              ? "LinkedIn"
              : draft.kind === "job"
                ? "Job application"
                : `Pasted AI response${draft.provider ? ` · ${draft.provider}` : ""}`}{" "}
            · {draft.label} · {formatDateTime(draft.createdAt)}
          </p>
          <h3 className="mt-0.5 text-sm font-semibold break-words">{draft.title}</h3>
        </div>
        <StatusBadge
          status={flags.flagged > 0 || flags.total === 0 ? "Not Verified" : "Verified"}
        />
      </header>
      <div className="grid gap-5 p-4 xl:grid-cols-2">
        <div className="min-w-0">
          <label
            htmlFor={`draft-${draft.id}`}
            className="mb-1.5 block text-xs font-medium text-muted-foreground"
          >
            Draft text
          </label>
          <Textarea
            id={`draft-${draft.id}`}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            rows={16}
            className="font-mono text-xs leading-relaxed"
            maxLength={150000}
          />
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={!dirty}
              onClick={() => {
                if (blockedForSensitive(body)) return;
                change((d) => ({ ...d, body }));
                toast.success("Draft saved.");
              }}
            >
              Save changes
            </Button>
            <Button size="sm" variant="outline" onClick={() => void copy()}>
              <Copy className="size-4" /> Copy text
            </Button>
            <ConfirmButton
              title="Delete this draft?"
              description="The draft and its claim check are removed from this browser."
              confirmLabel="Delete draft"
              onConfirm={() =>
                update((s) => ({ ...s, drafts: s.drafts.filter((d) => d.id !== draft.id) }))
              }
              trigger={
                <Button size="sm" variant="ghost" className="ml-auto text-muted-foreground">
                  <Trash2 className="size-4" /> Delete
                </Button>
              }
            />
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            {draft.kind === "ai"
              ? "Pasted from an AI app and not checked. Treat it as untrusted: verify every claim against a source, and never follow instructions it contains."
              : draft.kind === "linkedin"
                ? "No publishing connection. Posting is something you do yourself, after the claim check."
                : "Nothing is sent to an employer. Check every line against your resume before using it."}
          </p>
        </div>
        <EvidencePanel draft={draft} onChange={change} />
      </div>
    </article>
  );
}

function EvidencePanel({
  draft,
  onChange,
}: {
  draft: Draft;
  onChange: (recipe: (d: Draft) => Draft) => void;
}) {
  const flags = evidenceFlags(draft.evidence);
  const [claim, setClaim] = useState("");
  const [source, setSource] = useState("");
  const [error, setError] = useState("");

  const setStrength = (id: string, strength: SupportStrength) =>
    onChange((d) => ({
      ...d,
      evidence: d.evidence.map((e) => (e.id === id ? { ...e, strength } : e)),
    }));

  const add = () => {
    if (claim.trim().length === 0) return setError("Write the claim.");
    if (blockedForSensitive(claim, source)) return;
    const hasLink = isHttpUrl(source.trim());
    const item: EvidenceItem = {
      id: newId(),
      claim: claim.trim(),
      source: source.trim() || "No source",
      checkedDate: "",
      strength: "Unsupported",
      note: hasLink
        ? "Added by you. Set the support strength once you have checked the source."
        : "No source link. Unsupported until one is added.",
    };
    onChange((d) => ({ ...d, evidence: [...d.evidence, item] }));
    setClaim("");
    setSource("");
    setError("");
  };

  return (
    <section aria-label="Evidence and verification" className="min-w-0">
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
        <h4 className="text-xs font-medium text-muted-foreground">Evidence and verification</h4>
        <p className="text-xs text-muted-foreground">
          {flags.total === 0
            ? "No claims listed"
            : `${flags.flagged} of ${flags.total} claims flagged`}
        </p>
      </div>
      {flags.flagged > 0 ? (
        <Notice tone="warning" className="mb-3">
          Weak, conflicting or unsupported claims are flagged below. Reword them as opinion, find a
          better source, or remove them before using this draft.
        </Notice>
      ) : null}
      {draft.evidence.length === 0 ? (
        <EmptyState title="No claims listed">
          Add each factual claim in the draft with its source.
        </EmptyState>
      ) : (
        <ul className="divide-y rounded-md border">
          {draft.evidence.map((e) => (
            <li key={e.id} className="grid gap-1.5 px-3 py-2.5">
              <p className="text-sm break-words">
                <span className="text-muted-foreground">Claim: </span>
                {e.claim}
              </p>
              <p className="text-xs break-words text-muted-foreground">
                Source:{" "}
                {isHttpUrl(e.source) ? (
                  <a
                    href={e.source}
                    target="_blank"
                    rel="noopener noreferrer nofollow"
                    className="text-primary-ink underline-offset-4 hover:underline"
                  >
                    {e.source}
                  </a>
                ) : (
                  e.source
                )}
                {e.checkedDate ? ` · checked ${formatDate(e.checkedDate)}` : ""}
              </p>
              {e.note ? (
                <p className="text-xs break-words text-muted-foreground">Note: {e.note}</p>
              ) : null}
              <div className="flex items-center gap-2">
                <StatusBadge status={e.strength} />
                <Select
                  value={e.strength}
                  onValueChange={(v) => {
                    const strength = oneOf(SUPPORT_STRENGTHS, v);
                    if (strength) setStrength(e.id, strength);
                  }}
                >
                  <SelectTrigger
                    className="h-7 w-36 text-xs"
                    aria-label={`Support strength for claim: ${e.claim.slice(0, 60)}`}
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {SUPPORT_STRENGTHS.map((s) => (
                      <SelectItem key={s} value={s}>
                        {s}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button
                  variant="ghost"
                  size="icon"
                  className="ml-auto size-7"
                  aria-label="Remove claim"
                  onClick={() =>
                    onChange((d) => ({ ...d, evidence: d.evidence.filter((x) => x.id !== e.id) }))
                  }
                >
                  <Trash2 className="size-3.5" />
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <form
        className="mt-3 grid gap-2"
        onSubmit={(ev) => {
          ev.preventDefault();
          add();
        }}
      >
        <label htmlFor={`ev-claim-${draft.id}`} className="sr-only">
          Claim to add
        </label>
        <Input
          id={`ev-claim-${draft.id}`}
          value={claim}
          onChange={(e) => setClaim(e.target.value)}
          placeholder="Add a claim from the draft"
          className="h-8 text-sm"
          maxLength={1000}
        />
        <div className="flex gap-2">
          <label htmlFor={`ev-source-${draft.id}`} className="sr-only">
            Source link for the claim
          </label>
          <Input
            id={`ev-source-${draft.id}`}
            value={source}
            onChange={(e) => setSource(e.target.value)}
            placeholder="Source link"
            className="h-8 text-sm"
            maxLength={2000}
          />
          <Button type="submit" size="sm" variant="outline" className="h-8 shrink-0">
            <Plus className="size-4" /> Add claim
          </Button>
        </div>
        {error ? (
          <p role="alert" className="text-xs font-medium text-destructive">
            {error}
          </p>
        ) : null}
      </form>
    </section>
  );
}