import { useEffect, useState } from "react";
import { toast } from "sonner";

import { FieldRow, ModuleSelect, Notice } from "@/components/poa/ui-bits";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { createProposal, editProposal, transitionProposal } from "@/lib/poa/approval";
import {
  PROPOSAL_TEXT_FIELDS,
  type Proposal,
  type ProposalInput,
  type ProposalTextKey,
} from "@/lib/poa/schema";
import { blockedForSensitive, clock, useStore } from "@/state/store";

const EMPTY: ProposalInput = {
  moduleId: "",
  action: "",
  target: "",
  reason: "",
  scope: "",
  affected: "",
  risks: "",
  verificationPlan: "",
  rollbackPlan: "",
  evidence: "",
};

const HINTS: Partial<Record<ProposalTextKey, string>> = {
  action: "One action, stated plainly. For example: publish the sales page.",
  target: "Where it would happen: the site, store, account or repository.",
  scope: "Exactly what would change and what would not.",
  evidence: "Links or notes that support doing this.",
};

const SINGLE_LINE: ProposalTextKey[] = ["action", "target"];

export function ProposalComposer({
  open,
  proposal,
  onClose,
}: {
  open: boolean;
  /** A draft to edit, or null for a new proposal. */
  proposal: Proposal | null;
  onClose: () => void;
}) {
  const { state, replace } = useStore();
  const [form, setForm] = useState<ProposalInput>(EMPTY);
  const [errors, setErrors] = useState<Partial<Record<ProposalTextKey, string>>>({});

  useEffect(() => {
    if (!open) return;
    setErrors({});
    if (proposal) {
      const {
        moduleId,
        action,
        target,
        reason,
        scope,
        affected,
        risks,
        verificationPlan,
        rollbackPlan,
        evidence,
      } = proposal;
      setForm({
        moduleId,
        action,
        target,
        reason,
        scope,
        affected,
        risks,
        verificationPlan,
        rollbackPlan,
        evidence,
      });
    } else {
      setForm(EMPTY);
    }
  }, [open, proposal]);

  const set = (key: ProposalTextKey, value: string) => setForm((f) => ({ ...f, [key]: value }));

  const save = (submit: boolean) => {
    const next: Partial<Record<ProposalTextKey, string>> = {};
    const required: ProposalTextKey[] = submit
      ? PROPOSAL_TEXT_FIELDS.map((f) => f.key)
      : ["action", "target"];
    for (const key of required) {
      if (form[key].trim().length === 0) {
        next[key] = submit
          ? "Needed before this can be sent for approval."
          : "Needed to save a draft.";
      }
    }
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    if (blockedForSensitive(...PROPOSAL_TEXT_FIELDS.map((f) => form[f.key]))) return;

    const cleaned = { ...form };
    for (const f of PROPOSAL_TEXT_FIELDS) cleaned[f.key] = form[f.key].trim();

    let working = state;
    let id: number;
    if (proposal) {
      const edited = editProposal(working, proposal.id, cleaned, clock());
      if (!edited.ok) return void toast.error(edited.error);
      working = edited.state;
      id = proposal.id;
    } else {
      const created = createProposal(working, cleaned, clock());
      working = created.state;
      id = created.id;
    }
    if (submit) {
      const sent = transitionProposal(
        working,
        id,
        "Awaiting Approval",
        clock(),
        "Sent to the owner for approval.",
      );
      if (!sent.ok) return void toast.error(sent.error);
      working = sent.state;
    }
    replace(working);
    toast.success(
      submit ? `Proposal ${id} is awaiting your approval.` : `Proposal ${id} saved as a draft.`,
    );
    onClose();
  };

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? undefined : onClose())}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{proposal ? `Edit proposal ${proposal.id}` : "New proposal"}</DialogTitle>
          <DialogDescription>
            Describe one consequential action. Every part is needed before it can be sent for
            approval.
          </DialogDescription>
        </DialogHeader>
        <Notice>
          Saving or approving a proposal here does not perform the action. Nothing in this prototype
          can publish, send, charge, delete, deploy or change anything outside this browser.
        </Notice>
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            save(true);
          }}
        >
          <FieldRow label="Module" htmlFor="pc-module">
            <ModuleSelect
              id="pc-module"
              value={form.moduleId}
              onChange={(v) => setForm((f) => ({ ...f, moduleId: v }))}
            />
          </FieldRow>
          {PROPOSAL_TEXT_FIELDS.map((field) => {
            const hint = HINTS[field.key];
            return (
              <FieldRow
                key={field.key}
                label={field.label}
                htmlFor={`pc-${field.key}`}
                error={errors[field.key]}
                {...(hint ? { hint } : {})}
              >
                {SINGLE_LINE.includes(field.key) ? (
                  <Input
                    id={`pc-${field.key}`}
                    value={form[field.key]}
                    onChange={(e) => set(field.key, e.target.value)}
                    maxLength={300}
                    aria-invalid={errors[field.key] ? true : undefined}
                  />
                ) : (
                  <Textarea
                    id={`pc-${field.key}`}
                    rows={2}
                    value={form[field.key]}
                    onChange={(e) => set(field.key, e.target.value)}
                    maxLength={2000}
                    aria-invalid={errors[field.key] ? true : undefined}
                  />
                )}
              </FieldRow>
            );
          })}
          <DialogFooter className="gap-2">
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button type="button" variant="outline" onClick={() => save(false)}>
              Save as draft
            </Button>
            <Button type="submit">Send for approval</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}