import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  CircleSlash,
  FolderOpen,
  Github,
  HardDrive,
  NotebookText,
  Plug,
  RefreshCw,
  type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";

import { ago, DemoBadge, SourceStateChip, useNow } from "@/components/loom/bits";
import { Notice, PageHeader } from "@/components/poa/ui-bits";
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
import { collectRecords, sourceConn, SOURCES, type SourceDef } from "@/lib/loom/adapters";
import { connectDemo, setSourceState, syncSource } from "@/lib/loom/sources";
import { neededSources } from "@/lib/loom/workflows";
import { pageHead } from "@/lib/poa/head";
import { clock, useStore } from "@/state/store";

export const Route = createFileRoute("/integrations")({
  head: () =>
    pageHead(
      "Integrations",
      "Link work sources, review what each may read or write, and see when it last synced.",
    ),
  component: IntegrationsPage,
});

const ICON: Record<string, LucideIcon> = {
  local: HardDrive,
  notion: NotebookText,
  github: Github,
  obsidian: FolderOpen,
};

function IntegrationsPage() {
  const { state, replace } = useStore();
  const now = useNow();
  const [linking, setLinking] = useState<SourceDef | null>(null);
  const records = now ? collectRecords(state, now) : [];
  const live = SOURCES.filter((s) => s.kind !== "planned");
  const planned = SOURCES.filter((s) => s.kind === "planned");

  const apply = (
    result: { ok: true; state: typeof state } | { ok: false; error: string },
    message: string,
  ) => {
    if (!result.ok) return void toast.error(result.error);
    replace(result.state);
    toast.success(message);
  };

  return (
    <>
      <PageHeader
        eyebrow="Build"
        title="Integrations"
        description="Sources feed Work Intelligence and workflows. In this demo only your own workspace is real; Notion, GitHub and the local folder use built-in sample records."
      />
      <Notice
        tone="info"
        title="No account is contacted and no credential is asked for"
        className="mb-5"
      >
        Linking a demo source switches on its sample records, nothing more. A real connection needs
        a server-side sign-in and an encrypted store for its token, which this project does not
        have.
      </Notice>

      <ul className="grid gap-6 lg:grid-cols-2">
        {live.map((def) => {
          const conn = sourceConn(state, def.id);
          const Icon = ICON[def.id] ?? Plug;
          const count = records.filter((r) => r.sourceId === def.id).length;
          const usedBy = state.loom.workflows.filter((w) =>
            neededSources(w).includes(def.id),
          ).length;
          return (
            <li key={def.id} className="surface flex min-w-0 flex-col p-6 sm:p-7">
              <div className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-3">
                <span
                  aria-hidden
                  className="flex size-11 items-center justify-center rounded-xl border bg-muted text-foreground"
                >
                  <Icon className="size-5" />
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <h2 className="text-[1.0625rem] leading-tight">{def.name}</h2>
                    {def.kind === "demo" ? <DemoBadge label="Demo connector" /> : null}
                  </div>
                  <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{def.blurb}</p>
                </div>
              </div>

              <p className="mt-4 text-sm leading-relaxed">
                <span className="font-medium">Why link it:</span>{" "}
                <span className="text-muted-foreground">{def.why}</span>
              </p>

              <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 text-sm sm:grid-cols-3">
                <div>
                  <dt className="text-xs text-muted-foreground">State</dt>
                  <dd className="mt-1">
                    <SourceStateChip state={conn.state} />
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Last sync</dt>
                  <dd className="mt-1 font-medium">
                    {def.kind === "local"
                      ? "Live"
                      : conn.state === "not_connected"
                        ? "—"
                        : now
                          ? conn.lastSync === ""
                            ? "Sample snapshot"
                            : ago(conn.lastSync, now)
                          : "…"}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Records · workflows</dt>
                  <dd className="mt-1 font-medium tabular-nums">
                    {count} · {usedBy}
                  </dd>
                </div>
              </dl>

              <div className="mt-4">
                <p className="text-xs text-muted-foreground">Permissions</p>
                <ul className="mt-1.5 grid gap-1">
                  {def.scopes.map((scope) => {
                    const granted = conn.scopes.includes(scope.id);
                    return (
                      <li
                        key={scope.id}
                        className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 text-sm"
                      >
                        <span
                          aria-hidden
                          className={
                            granted
                              ? "size-1.5 rounded-full bg-success"
                              : "size-1.5 rounded-full bg-muted-foreground/40"
                          }
                        />
                        <span className={granted ? "" : "text-muted-foreground"}>
                          {scope.label}
                        </span>
                        <span className="font-mono text-[10.5px] tracking-wide text-muted-foreground uppercase">
                          {scope.access}
                          {granted ? " · granted" : " · not granted"}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>

              {conn.state === "error" ? (
                <Notice tone="danger" className="mt-4">
                  Simulated sync error. Workflows that need this source fail until you reconnect it.
                </Notice>
              ) : null}
              {conn.state === "revoked" ? (
                <Notice tone="danger" className="mt-4">
                  Simulated: access was withdrawn at the source. Review permissions to link it
                  again.
                </Notice>
              ) : null}

              <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
                <span className="font-medium text-foreground">For a real connection:</span>{" "}
                {def.realNeeds}
              </p>

              {def.kind === "demo" ? (
                <div className="mt-4 grid grid-cols-2 gap-2 border-t pt-4 sm:flex sm:flex-wrap">
                  {conn.state === "demo" ? (
                    <>
                      <Button
                        size="sm"
                        onClick={() =>
                          apply(
                            syncSource(state, def.id, clock()),
                            `${def.name} synced (demo records).`,
                          )
                        }
                      >
                        <RefreshCw /> Sync now
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => setLinking(def)}>
                        Permissions
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          apply(
                            setSourceState(state, def.id, "error", clock()),
                            `${def.name} set to a simulated error.`,
                          )
                        }
                      >
                        Simulate error
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          apply(
                            setSourceState(state, def.id, "revoked", clock()),
                            `${def.name} set to simulated “permission revoked”.`,
                          )
                        }
                      >
                        Simulate revoke
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          apply(
                            setSourceState(state, def.id, "not_connected", clock()),
                            `${def.name} unlinked.`,
                          )
                        }
                      >
                        <CircleSlash /> Unlink
                      </Button>
                    </>
                  ) : (
                    <Button size="sm" className="col-span-2" onClick={() => setLinking(def)}>
                      <Plug />{" "}
                      {conn.state === "not_connected"
                        ? "Link demo source"
                        : "Review permissions and reconnect"}
                    </Button>
                  )}
                </div>
              ) : (
                <div className="mt-4 border-t pt-4 text-sm">
                  <Link
                    to="/work"
                    className="font-medium text-primary-ink underline-offset-4 hover:underline"
                  >
                    See these records in Work Intelligence
                  </Link>
                </div>
              )}
            </li>
          );
        })}
      </ul>

      <h2 className="mt-8 mb-3 text-[1.0625rem]">Planned sources</h2>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {planned.map((def) => (
          <li key={def.id} className="rounded-xl border border-dashed p-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold">{def.name}</h3>
              <span className="font-mono text-[10px] tracking-wider text-muted-foreground uppercase">
                Not built
              </span>
            </div>
            <p className="mt-1 text-sm text-muted-foreground">{def.blurb}</p>
            <p className="mt-2 text-xs text-muted-foreground">{def.realNeeds}</p>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-xs text-muted-foreground">
        A new source is one adapter that returns the same normalised records. Nothing else in the
        app changes.
      </p>

      {linking ? (
        <LinkDialog
          key={linking.id}
          def={linking}
          granted={sourceConn(state, linking.id).scopes}
          onClose={() => setLinking(null)}
          onConfirm={(scopes) => {
            apply(
              connectDemo(state, linking.id, scopes, clock()),
              `${linking.name} linked with demo data.`,
            );
            setLinking(null);
          }}
        />
      ) : null}
    </>
  );
}

function LinkDialog({
  def,
  granted,
  onClose,
  onConfirm,
}: {
  def: SourceDef;
  granted: string[];
  onClose: () => void;
  onConfirm: (scopes: string[]) => void;
}) {
  const [write, setWrite] = useState<string[]>(
    def.scopes.filter((s) => s.access === "write" && granted.includes(s.id)).map((s) => s.id),
  );
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Link {def.name} (demo)</DialogTitle>
          <DialogDescription>
            Choose what this source may do. Reading is always included. Nothing here signs in to{" "}
            {def.name} or stores a credential.
          </DialogDescription>
        </DialogHeader>
        <ul className="grid gap-1">
          {def.scopes.map((scope) => {
            const id = `scope-${scope.id}`;
            const read = scope.access === "read";
            return (
              <li
                key={scope.id}
                className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-3 rounded-lg px-1 py-2"
              >
                <Checkbox
                  id={id}
                  checked={read || write.includes(scope.id)}
                  disabled={read}
                  onCheckedChange={(checked) =>
                    setWrite((prev) =>
                      checked === true ? [...prev, scope.id] : prev.filter((s) => s !== scope.id),
                    )
                  }
                  className="mt-0.5"
                />
                <label htmlFor={id} className="min-w-0 text-sm">
                  {scope.label}
                  <span className="block text-xs text-muted-foreground">
                    {read
                      ? "Read only · required"
                      : "Write · optional · every write still waits for your approval and is simulated"}
                  </span>
                </label>
              </li>
            );
          })}
        </ul>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => onConfirm(write)}>Link with demo data</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}