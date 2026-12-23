import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Download, Plus } from "lucide-react";
import { toast } from "sonner";

import { DecisionDialog } from "@/components/poa/decision-dialog";
import { ConfirmButton, EmptyState, Notice, PageHeader } from "@/components/poa/ui-bits";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { pageHead } from "@/lib/poa/head";
import { downloadText, formatDate, toCsv, todayIso } from "@/lib/poa/storage";
import { moduleName, useStore } from "@/state/store";

export const Route = createFileRoute("/decisions")({
  head: () =>
    pageHead("Decisions Log", "Local record of decisions with date, module, rationale and source."),
  component: DecisionsPage,
});

function DecisionsPage() {
  const { state, update } = useStore();
  const [open, setOpen] = useState(false);
  const entries = state.decisions;

  const exportJson = () =>
    downloadText(
      `decisions-log-${todayIso()}.json`,
      JSON.stringify(entries, null, 2),
      "application/json",
    );
  const exportCsv = () =>
    downloadText(
      `decisions-log-${todayIso()}.csv`,
      toCsv(entries, [
        { header: "Date", value: (e) => e.date },
        { header: "Module", value: (e) => moduleName(state, e.moduleId) },
        { header: "Decision", value: (e) => e.decision },
        { header: "Rationale", value: (e) => e.rationale },
        { header: "Source", value: (e) => e.source },
      ]),
      "text/csv;charset=utf-8",
    );

  return (
    <>
      <PageHeader
        title="Decisions Log"
        description="What you decided, why, and what it was based on."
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
              <Plus className="size-4" /> Record decision
            </Button>
          </>
        }
      />
      <Notice className="mb-5">
        Stored only in this browser. It is never synced, and it will be lost if browser storage is
        cleared — export a copy if you need to keep it.
      </Notice>

      {entries.length === 0 ? (
        <EmptyState title="No decisions recorded">
          Record a decision here or from a module’s Decisions Log tab.
        </EmptyState>
      ) : (
        <div className="overflow-x-auto surface">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-28">Date</TableHead>
                <TableHead className="w-40">Module</TableHead>
                <TableHead className="min-w-56">Decision</TableHead>
                <TableHead className="min-w-56">Rationale</TableHead>
                <TableHead className="min-w-40">Source</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {entries.map((e) => (
                <TableRow key={e.id}>
                  <TableCell className="align-top text-sm whitespace-nowrap">
                    {formatDate(e.date)}
                  </TableCell>
                  <TableCell className="align-top text-sm">
                    {moduleName(state, e.moduleId)}
                  </TableCell>
                  <TableCell className="align-top text-sm break-words">{e.decision}</TableCell>
                  <TableCell className="align-top text-sm break-words text-muted-foreground">
                    {e.rationale}
                  </TableCell>
                  <TableCell className="align-top text-sm break-words text-muted-foreground">
                    {e.source || "Not supplied"}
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
            title="Clear the decisions log?"
            description={`All ${entries.length} decisions are deleted from this browser. This cannot be undone. Export a copy first if you need one.`}
            confirmLabel="Clear decisions log"
            requireText="clear decisions log"
            onConfirm={() => {
              update((s) => ({ ...s, decisions: [] }));
              toast.success("Decisions log cleared.");
            }}
            trigger={
              <Button size="sm" variant="ghost" className="text-destructive hover:text-destructive">
                Clear decisions log
              </Button>
            }
          />
        </div>
      ) : null}

      <DecisionDialog open={open} onClose={() => setOpen(false)} />
    </>
  );
}