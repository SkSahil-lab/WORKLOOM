import { useEffect, useState } from "react";

import { FieldRow, ModuleSelect } from "@/components/poa/ui-bits";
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
import { todayIso } from "@/lib/poa/storage";
import { blockedForSensitive, newId, useStore } from "@/state/store";

export function DecisionDialog({
  open,
  onClose,
  fixedModuleId,
}: {
  open: boolean;
  onClose: () => void;
  fixedModuleId?: string;
}) {
  const { update } = useStore();
  const [date, setDate] = useState("");
  const [moduleId, setModuleId] = useState("");
  const [decision, setDecision] = useState("");
  const [rationale, setRationale] = useState("");
  const [source, setSource] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!open) return;
    setDate(todayIso());
    setModuleId(fixedModuleId ?? "");
    setDecision("");
    setRationale("");
    setSource("");
    setErrors({});
  }, [open, fixedModuleId]);

  const save = () => {
    const next: Record<string, string> = {};
    if (!date) next["date"] = "Choose the date of the decision.";
    if (decision.trim().length === 0) next["decision"] = "Write the decision.";
    if (rationale.trim().length === 0) next["rationale"] = "Say why it was decided.";
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    if (blockedForSensitive(decision, rationale, source)) return;
    update((s) => ({
      ...s,
      decisions: [
        {
          id: newId(),
          date,
          moduleId,
          decision: decision.trim(),
          rationale: rationale.trim(),
          source: source.trim(),
        },
        ...s.decisions,
      ],
    }));
    onClose();
  };

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? undefined : onClose())}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Record a decision</DialogTitle>
          <DialogDescription>Saved in this browser only.</DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <FieldRow label="Date" htmlFor="dd-date" error={errors["date"]}>
              <Input
                id="dd-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </FieldRow>
            {fixedModuleId === undefined ? (
              <FieldRow label="Module" htmlFor="dd-module">
                <ModuleSelect id="dd-module" value={moduleId} onChange={setModuleId} />
              </FieldRow>
            ) : null}
          </div>
          <FieldRow label="Decision" htmlFor="dd-decision" error={errors["decision"]}>
            <Textarea
              id="dd-decision"
              rows={2}
              value={decision}
              onChange={(e) => setDecision(e.target.value)}
              maxLength={1000}
            />
          </FieldRow>
          <FieldRow label="Rationale" htmlFor="dd-rationale" error={errors["rationale"]}>
            <Textarea
              id="dd-rationale"
              rows={3}
              value={rationale}
              onChange={(e) => setRationale(e.target.value)}
              maxLength={2000}
            />
          </FieldRow>
          <FieldRow
            label="Source"
            htmlFor="dd-source"
            hint="A link or a short note on what this was based on. Optional."
          >
            <Input
              id="dd-source"
              value={source}
              onChange={(e) => setSource(e.target.value)}
              maxLength={2000}
            />
          </FieldRow>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit">Save decision</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}