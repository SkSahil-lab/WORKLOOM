import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { ClientOnly, createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, Download } from "lucide-react";

import { Chip } from "@/components/loom/bits";
import type { DiagramEditorHandle, SaveStatus } from "@/components/loom/diagram-editor";
import { EmptyState } from "@/components/poa/ui-bits";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { DIAGRAM_KIND_LABEL, renameDiagram } from "@/lib/loom/diagrams";
import { pageHead } from "@/lib/poa/head";
import { useStore } from "@/state/store";

const DiagramEditor = lazy(() => import("@/components/loom/diagram-editor"));

export const Route = createFileRoute("/diagrams/$diagramId")({
  head: () =>
    pageHead("Diagram", "Draw and export a diagram with the open-source Excalidraw editor."),
  component: DiagramPage,
});

function DiagramPage() {
  const { diagramId } = Route.useParams();
  const { state, update, hydrated } = useStore();
  const diagram = state.diagrams.find((d) => d.id === diagramId);
  const editor = useRef<DiagramEditorHandle>(null);
  const [status, setStatus] = useState<SaveStatus | null>(null);
  const [title, setTitle] = useState(diagram?.title ?? "");
  useEffect(() => {
    if (diagram) setTitle(diagram.title);
  }, [diagram?.title]); // eslint-disable-line react-hooks/exhaustive-deps

  // A drawing that has not been saved yet asks before the tab is closed.
  const dirty = status?.kind === "unsaved" || status?.kind === "error";
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  if (!hydrated) return null;
  if (!diagram) {
    return (
      <EmptyState title="That diagram is not in this browser">
        It may have been deleted, or made on another device.{" "}
        <Link
          to="/diagrams"
          className="font-medium text-primary-ink underline-offset-4 hover:underline"
        >
          Back to the Visual Workspace
        </Link>
        .
      </EmptyState>
    );
  }

  const saved = status?.kind === "saved" ? status.at : diagram.updatedAt;
  return (
    <div className="grid gap-3">
      <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2">
        <Button asChild variant="ghost" size="icon" aria-label="Back to all diagrams">
          <Link to="/diagrams">
            <ArrowLeft />
          </Link>
        </Button>
        <Input
          aria-label="Diagram name"
          value={title}
          maxLength={120}
          onChange={(e) => setTitle(e.target.value)}
          onBlur={() =>
            update((s) => renameDiagram(s, diagram.id, title, new Date().toISOString()))
          }
          className="font-display text-base font-semibold md:text-[15px]"
        />
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" aria-label="Export">
              <Download /> <span className="hidden sm:inline">Export</span>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="min-w-52">
            <DropdownMenuItem
              className="min-h-11 md:min-h-0"
              onSelect={() => void editor.current?.exportFile("excalidraw")}
            >
              .excalidraw file (editable)
            </DropdownMenuItem>
            <DropdownMenuItem
              className="min-h-11 md:min-h-0"
              onSelect={() => void editor.current?.exportFile("png")}
            >
              PNG image
            </DropdownMenuItem>
            <DropdownMenuItem
              className="min-h-11 md:min-h-0"
              onSelect={() => void editor.current?.exportFile("svg")}
            >
              SVG image
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <div className="flex flex-wrap items-center gap-1.5" aria-live="polite">
        {status?.kind === "unsaved" ? (
          <Chip tone="wait">Unsaved changes…</Chip>
        ) : status?.kind === "error" ? (
          <Chip tone="bad">Not saved</Chip>
        ) : (
          <Chip tone="good">
            Saved in this browser ·{" "}
            {new Date(saved).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}
          </Chip>
        )}
        <Chip tone="brand" dot={false}>
          {DIAGRAM_KIND_LABEL[diagram.kind]}
        </Chip>
        {diagram.linkType === "workflow" ? (
          <Link
            to="/studio"
            search={{ edit: diagram.linkId }}
            className="text-xs font-medium text-primary-ink underline-offset-4 hover:underline"
          >
            Workflow: {diagram.linkLabel}
          </Link>
        ) : diagram.linkType !== "none" ? (
          <Chip dot={false}>
            {diagram.linkType}: {diagram.linkLabel}
          </Chip>
        ) : null}
      </div>
      {status?.kind === "error" ? (
        <p role="alert" className="text-sm font-medium text-destructive">
          {status.message} Use Export to keep this drawing.
        </p>
      ) : null}
      {diagram.linkType === "workflow" ? (
        <p className="text-xs leading-relaxed text-muted-foreground">
          A picture only: it does not run, and changing it does not change the workflow. The steps
          set in the Studio are what run.
        </p>
      ) : null}

      {/* contain: the editor's fixed-position layers are sized to this box, not to the page, so nothing spills sideways on a phone. */}
      <div className="-mx-5 h-[calc(100dvh-17rem)] min-h-[26rem] overflow-hidden border-y bg-card [contain:layout_paint] sm:mx-0 sm:rounded-xl sm:border md:h-[calc(100dvh-14.5rem)]">
        <ClientOnly fallback={<Skeleton className="h-full w-full rounded-none" />}>
          <Suspense fallback={<Skeleton className="h-full w-full rounded-none" />}>
            <DiagramEditor
              key={diagram.id}
              diagramId={diagram.id}
              onStatus={setStatus}
              handle={editor}
            />
          </Suspense>
        </ClientOnly>
      </div>
      <p className="text-xs text-muted-foreground">
        Saves by itself a moment after each change. Excalidraw is open-source software under the MIT
        licence.
      </p>
    </div>
  );
}