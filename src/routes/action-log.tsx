import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Download, Plus } from "lucide-react";
import { toast } from "sonner";

import {
  ConfirmButton,
  EmptyState,
  FieldRow,
  ModuleSelect,
  Notice,
  PageHeader,
  StatusBadge,
} from "@/components/poa/ui-bits";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { pageHead } from "@/lib/poa/head";
import { WORK_STATUSES } from "@/lib/poa/schema";
import { downloadText, formatDate, toCsv, todayIso } from "@/lib/poa/storage";
import { blockedForSensitive, moduleName, newId, useStore } from "@/state/store";

export const Route = createFileRoute("/action-log")({
  head: () =>
    pageHead(
      "Action Log",
      "Local record of actions with date, module, status and approval reference.",
    ),
  component: ActionLogPage,
});

function ActionLogPage() {
  const { state, update } = useStore();
  const [open, setOpen] = useState(false);
  const entries = state.actionLog;

  const exportJson = () =>
    downloadText(
      `action-log-${todayIso()}.json`,
      JSON.stringify(entries, null, 2),
      "application/json",
    );
  const exportCsv = () =>
    downloadText(
      `action-log-${todayIso()}.csv`,
      toCsv(entries, [
        { header: "Date", value: (e) => e.date },
        { header: "Module", value: (e) => moduleName(state, e.moduleId) },
        { header: "Action", value: (e) => e.action },
        { header: "Status", value: (e) => e.status },
        { header: "Approval reference", value: (e) => e.approvalRef },
      ]),
      "text/csv;charset=utf-8",
    );

  return (
    <>
      <PageHeader
        title="Action Log"
        description="What was recorded in this dashboard. Entries describe records, not actions performed elsewhere."
        actions={
          <>
            <Button
              size="sm"
              variant="outline"
              onClick={exportJson}
              disabled={entries.length === 0}
            >
              <Download className="size-4" /> JSON
            </Button>
            <Button size="sm" variant="outline" onClick={exportCsv} disabled={entries.length === 0}>
              <Download className="size-4" /> CSV
            </Button>
            <Button size="sm" onClick={() => setOpen(true)}>
              <Plus className="size-4" /> Add entry
            </Button>
          </>
        }
      />
      <Notice className="mb-5">
        Stored only in this browser. It is never synced, and it will be lost if browser storage is
        cleared — export a copy if you need to keep it.
      </Notice>

      {entries.length === 0 ? (
        <EmptyState title="No actions recorded">
          Entries are added when a proposal is drafted, sent, approved, rejected or cancelled, or
          when you add one yourself.
        </EmptyState>
      ) : (
        <div className="overflow-x-auto surface">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-28">Date</TableHead>
                <TableHead className="w-40">Module</TableHead>
                <TableHead className="min-w-64">Action</TableHead>
                <TableHead className="w-44">Status</TableHead>
                <TableHead className="w-36">Approval reference</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {entries.map((e) => (
                <TableRow key={e.id}>
                  <TableCell className="text-sm whitespace-nowrap">{formatDate(e.date)}</TableCell>
                  <TableCell className="text-sm">{moduleName(state, e.moduleId)}</TableCell>
                  <TableCell className="text-sm break-words">{e.action}</TableCell>
                  <TableCell>
                    <StatusBadge status={e.status} />
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {e.approvalRef || "None"}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {entries.length > 0 ? (
        <div className="mt-4">
          <ConfirmButton
            title="Clear the action log?"
            description={`All ${entries.length} entries are deleted from this browser. This cannot be undone. Export a copy first if you need one.`}
            confirmLabel="Clear action log"
            requireText="clear action log"
            onConfirm={() => {
              update((s) => ({ ...s, actionLog: [] }));
              toast.success("Action log cleared.");
            }}
            trigger={
              <Button size="sm" variant="ghost" className="text-destructive hover:text-destructive">
                Clear action log
              </Button>
            }
          />
        </div>
      ) : null}

      <AddEntryDialog open={open} onClose={() => setOpen(false)} />
    </>
  );
}

function AddEntryDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { state, update } = useStore();
  const [date, setDate] = useState("");
  const [moduleId, setModuleId] = useState("");
  const [action, setAction] = useState("");
  const [status, setStatus] = useState<string>("Completed");
  const [approvalRef, setApprovalRef] = useState("none");
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!open) return;
    setDate(todayIso());
    setModuleId("");
    setAction("");
    setStatus("Completed");
    setApprovalRef("none");
    setErrors({});
  }, [open]);

  const save = () => {
    const next: Record<string, string> = {};
    if (!date) next["date"] = "Choose a date.";
    if (action.trim().length === 0) next["action"] = "Describe what was done.";
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    if (blockedForSensitive(action)) return;
    update((s) => ({
      ...s,
      actionLog: [
        {
          id: newId(),
          date,
          moduleId,
          action: action.trim(),
          status,
          approvalRef: approvalRef === "none" ? "" : approvalRef,
        },
        ...s.actionLog,
      ],
    }));
    onClose();
  };

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? undefined : onClose())}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Add a log entry</DialogTitle>
          <DialogDescription>
            Record something you did yourself. This dashboard did not perform it.
          </DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <FieldRow label="Date" htmlFor="al-date" error={errors["date"]}>
              <Input
                id="al-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </FieldRow>
            <FieldRow label="Module" htmlFor="al-module">
              <ModuleSelect id="al-module" value={moduleId} onChange={setModuleId} />
            </FieldRow>
          </div>
          <FieldRow label="Action" htmlFor="al-action" error={errors["action"]}>
            <Textarea
              id="al-action"
              rows={2}
              value={action}
              onChange={(e) => setAction(e.target.value)}
              maxLength={1000}
            />
          </FieldRow>
          <div className="grid gap-4 sm:grid-cols-2">
            <FieldRow label="Status" htmlFor="al-status">
              <Select
                value={status}
                onValueChange={(v) => setStatus((current) => (v === "" ? current : v))}
              >
                <SelectTrigger id="al-status">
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
            </FieldRow>
            <FieldRow label="Approval reference" htmlFor="al-ref">
              <Select
                value={approvalRef}
                onValueChange={(v) => setApprovalRef(v === "" ? "none" : v)}
              >
                <SelectTrigger id="al-ref">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">None</SelectItem>
                  {state.proposals.map((p) => (
                    <SelectItem key={p.id} value={`Proposal ${p.id}`}>
                      Proposal {p.id} ({p.status})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FieldRow>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit">Save entry</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}