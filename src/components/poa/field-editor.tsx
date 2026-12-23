import { useEffect, useState } from "react";

import { FieldRow, Notice } from "@/components/poa/ui-bits";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import { isHttpUrl, verifiedNeedsEvidence } from "@/lib/poa/guards";
import { oneOf, WORK_STATUSES, type ModuleField, type WorkStatus } from "@/lib/poa/schema";
import { blockedForSensitive, newId } from "@/state/store";

export function FieldEditor({
  open,
  field,
  onClose,
  onSave,
}: {
  open: boolean;
  /** null creates a new field. */
  field: ModuleField | null;
  onClose: () => void;
  onSave: (field: ModuleField) => void;
}) {
  const [label, setLabel] = useState("");
  const [value, setValue] = useState("");
  const [status, setStatus] = useState<WorkStatus>("Not Verified");
  const [sourceUrl, setSourceUrl] = useState("");
  const [checkedDate, setCheckedDate] = useState("");
  const [volatile, setVolatile] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!open) return;
    setLabel(field?.label ?? "");
    setValue(field?.value ?? "");
    setStatus(field?.status ?? "Not Verified");
    setSourceUrl(field?.sourceUrl ?? "");
    setCheckedDate(field?.checkedDate ?? "");
    setVolatile(field?.volatile ?? false);
    setErrors({});
  }, [open, field]);

  const save = () => {
    const next: Record<string, string> = {};
    if (label.trim().length === 0) next["label"] = "Give the field a name.";
    if (sourceUrl.trim().length > 0 && !isHttpUrl(sourceUrl.trim())) {
      next["sourceUrl"] = "Enter a full link starting with http:// or https://.";
    }
    const evidenceError = verifiedNeedsEvidence(status, sourceUrl, checkedDate);
    if (evidenceError) next["status"] = evidenceError;
    if (value.trim().length === 0 && (status === "Verified" || status === "Completed")) {
      next["value"] = "An empty field cannot be Verified or Completed.";
    }
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    if (blockedForSensitive(label, value, sourceUrl)) return;
    onSave({
      id: field?.id ?? newId(),
      label: label.trim(),
      value: value.trim(),
      status,
      sourceUrl: sourceUrl.trim(),
      checkedDate,
      volatile,
    });
    onClose();
  };

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? undefined : onClose())}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{field ? `Edit “${field.label}”` : "Add a field"}</DialogTitle>
          <DialogDescription>
            Leave the value empty if you do not know it. It will show as Not verified rather than a
            guess.
          </DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          {field === null ? (
            <FieldRow label="Field name" htmlFor="fe-label" error={errors["label"]}>
              <Input
                id="fe-label"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                maxLength={120}
              />
            </FieldRow>
          ) : null}
          <FieldRow label="Value" htmlFor="fe-value" error={errors["value"]}>
            <Textarea
              id="fe-value"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              rows={3}
              maxLength={4000}
            />
          </FieldRow>
          <FieldRow label="Status" htmlFor="fe-status" error={errors["status"]}>
            <Select
              value={status}
              onValueChange={(v) => setStatus((current) => oneOf(WORK_STATUSES, v) ?? current)}
            >
              <SelectTrigger id="fe-status">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {WORK_STATUSES.map((s) => (
                  <SelectItem key={s} value={s}>
                    {s}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FieldRow>
          <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_10rem]">
            <FieldRow label="Source link" htmlFor="fe-source" error={errors["sourceUrl"]}>
              <Input
                id="fe-source"
                type="url"
                inputMode="url"
                value={sourceUrl}
                onChange={(e) => setSourceUrl(e.target.value)}
                placeholder="https://"
                maxLength={2000}
              />
            </FieldRow>
            <FieldRow label="Date checked" htmlFor="fe-date">
              <Input
                id="fe-date"
                type="date"
                value={checkedDate}
                onChange={(e) => setCheckedDate(e.target.value)}
              />
            </FieldRow>
          </div>
          <div className="flex items-start gap-2.5">
            <Checkbox
              id="fe-volatile"
              checked={volatile}
              onCheckedChange={(c) => setVolatile(c === true)}
              className="mt-0.5"
            />
            <Label htmlFor="fe-volatile" className="leading-snug font-normal">
              This is a price, fee, law or platform rule that can change
            </Label>
          </div>
          {volatile ? (
            <Notice tone="warning">
              Check the current value at the source before relying on it. For tax, GST, VAT,
              contracts or licensing, get professional advice.
            </Notice>
          ) : null}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit">Save field</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}