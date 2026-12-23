import { useRef, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { FileUp, PenLine, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { ago, Chip, useNow } from "@/components/loom/bits";
import {
  ConfirmButton,
  EmptyState,
  FieldRow,
  Notice,
  PageHeader,
  Panel,
} from "@/components/poa/ui-bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  createDiagram,
  deleteDiagram,
  DIAGRAM_KIND_LABEL,
  DIAGRAM_KINDS,
  parseExcalidrawFile,
  type DiagramKind,
  type DiagramLinkType,
} from "@/lib/loom/diagrams";
import { pageHead } from "@/lib/poa/head";
import { oneOf } from "@/lib/poa/schema";
import { clock, useStore, withInjectionWarnings } from "@/state/store";

export const Route = createFileRoute("/diagrams/")({
  head: () =>
    pageHead(
      "Visual Workspace",
      "Diagrams for architecture, process maps, data flows, decisions and workflow sketches, drawn with the open-source Excalidraw editor.",
    ),
  component: DiagramsPage,
});

function DiagramsPage() {
  const { state, replace, update, snapshot } = useStore();
  const navigate = Route.useNavigate();
  const now = useNow();
  const fileRef = useRef<HTMLInputElement>(null);
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState<DiagramKind>("process");
  const [link, setLink] = useState("none:");
  const [error, setError] = useState("");

  const targets: { value: string; label: string; type: DiagramLinkType; id: string }[] = [
    { value: "none:", label: "Not linked", type: "none", id: "" },
    ...state.modules.map((m) => ({
      value: `project:${m.id}`,
      label: `Project · ${m.name}`,
      type: "project" as const,
      id: m.id,
    })),
    ...state.loom.workflows.map((w) => ({
      value: `workflow:${w.id}`,
      label: `Workflow · ${w.name}`,
      type: "workflow" as const,
      id: w.id,
    })),
  ];
  const target = targets.find((t) => t.value === link) ?? targets[0];

  const create = (scene?: string, name?: string) => {
    const result = createDiagram(
      state,
      {
        title: name ?? title,
        kind,
        linkType: target?.type ?? "none",
        linkId: target?.id ?? "",
        linkLabel: (target?.label ?? "").replace(/^(Project|Workflow) · /, ""),
        ...(scene !== undefined ? { scene } : {}),
      },
      clock(),
    );
    if (!result.ok) return setError(result.error);
    setError("");
    replace(result.state);
    return result.id;
  };

  const onFile = async (file: File | undefined) => {
    if (fileRef.current) fileRef.current.value = "";
    if (!file) return;
    const parsed = parseExcalidrawFile(await file.text());
    if (!parsed.ok) return setError(parsed.error);
    const id = create(
      parsed.scene,
      title.trim() || file.name.replace(/\.excalidraw$/i, "").slice(0, 120),
    );
    if (!id) return;
    // Text in an imported drawing is data. Anything that reads like an instruction is logged, never followed.
    let warnings = 0;
    update((s) => {
      const checked = withInjectionWarnings(
        s,
        parsed.texts.join("\n"),
        `Imported diagram: ${file.name}`.slice(0, 300),
      );
      warnings = checked.count;
      return checked.state;
    });
    toast.success(
      `Imported as a new diagram.${parsed.dropped > 0 ? ` ${parsed.dropped} image, embed or link item${parsed.dropped === 1 ? " was" : "s were"} removed.` : ""}${warnings > 0 ? " Instruction-like text was logged as a warning." : ""}`,
      { duration: 8000 },
    );
    void navigate({ to: "/diagrams/$diagramId", params: { diagramId: id } });
  };

  return (
    <>
      <PageHeader
        eyebrow="Build"
        title="Visual Workspace"
        description="Sketch architecture, process maps, data flows, decision maps and workflows. A diagram is a picture for thinking: it never runs anything."
      />
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0">
          {state.diagrams.length === 0 ? (
            <EmptyState title="No diagrams yet" icon={PenLine}>
              Create one, import a .excalidraw file, or press “Sketch it” on a workflow in the
              Studio.
            </EmptyState>
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2">
              {state.diagrams.map((d) => (
                <li key={d.id} className="surface surface-interactive relative min-w-0 p-4">
                  <Link
                    to="/diagrams/$diagramId"
                    params={{ diagramId: d.id }}
                    className="block after:absolute after:inset-0 after:rounded-xl"
                  >
                    <h2 className="text-[15px] leading-snug font-semibold">{d.title}</h2>
                  </Link>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <Chip tone="brand" dot={false}>
                      {DIAGRAM_KIND_LABEL[d.kind]}
                    </Chip>
                    {d.linkType !== "none" ? (
                      <Chip dot={false}>
                        {d.linkType}: {d.linkLabel}
                      </Chip>
                    ) : (
                      <Chip dot={false}>Not linked</Chip>
                    )}
                  </div>
                  <div className="mt-3 flex items-center justify-between gap-2">
                    <p className="text-xs text-muted-foreground">
                      Saved {now ? ago(d.updatedAt, now) : "…"}
                    </p>
                    <div className="relative z-10">
                      <ConfirmButton
                        trigger={
                          <Button
                            size="icon-sm"
                            variant="ghost"
                            aria-label={`Delete diagram ${d.title}`}
                          >
                            <Trash2 />
                          </Button>
                        }
                        title={`Delete “${d.title}”?`}
                        description="The drawing is removed from this browser. Export it first if you want to keep it. A copy of your records is kept under Settings → Privacy & data."
                        confirmLabel="Delete diagram"
                        onConfirm={() => {
                          snapshot("Before deleting a diagram");
                          update((s) => deleteDiagram(s, d.id));
                          toast.success("Diagram deleted.");
                        }}
                      />
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <aside className="grid content-start gap-5">
          <Panel title="New diagram">
            <form
              className="grid gap-4"
              onSubmit={(e) => {
                e.preventDefault();
                const id = create();
                if (id) void navigate({ to: "/diagrams/$diagramId", params: { diagramId: id } });
              }}
            >
              <FieldRow label="Name" htmlFor="dg-title" error={error || undefined}>
                <Input
                  id="dg-title"
                  value={title}
                  maxLength={120}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    setError("");
                  }}
                  placeholder="Order process map"
                />
              </FieldRow>
              <FieldRow label="Kind" htmlFor="dg-kind">
                <Select
                  value={kind}
                  onValueChange={(v) => {
                    const k = oneOf(DIAGRAM_KINDS, v);
                    if (k) setKind(k);
                  }}
                >
                  <SelectTrigger id="dg-kind">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {DIAGRAM_KINDS.map((k) => (
                      <SelectItem key={k} value={k}>
                        {DIAGRAM_KIND_LABEL[k]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FieldRow>
              <FieldRow label="Belongs to" htmlFor="dg-link">
                <Select value={target?.value ?? "none:"} onValueChange={setLink}>
                  <SelectTrigger id="dg-link">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {targets.map((t) => (
                      <SelectItem key={t.value} value={t.value}>
                        {t.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FieldRow>
              <Button type="submit">
                <PenLine /> Create and open
              </Button>
              <Button type="button" variant="outline" onClick={() => fileRef.current?.click()}>
                <FileUp /> Import .excalidraw file
              </Button>
              <input
                ref={fileRef}
                type="file"
                accept=".excalidraw,application/json"
                className="sr-only"
                aria-label="Choose a .excalidraw file to import"
                tabIndex={-1}
                onChange={(e) => void onFile(e.target.files?.[0])}
              />
              <p className="text-xs text-muted-foreground">
                An import always becomes a new diagram, so it can never overwrite one you have.
              </p>
            </form>
          </Panel>
          <Notice title="Saved in this browser only">
            Diagrams live with your other records on this device: no account, no sync, no shared
            editing. Images and embedded web pages are not kept, and each drawing is limited to
            about 300 KB. Export a file to keep a copy elsewhere.
          </Notice>
          <p className="text-xs leading-relaxed text-muted-foreground">
            Drawing uses the free, open-source Excalidraw editor (MIT licence), bundled with this
            app. No Excalidraw account or Excalidraw+ feature is used. See{" "}
            <Link
              to="/about"
              className="font-medium text-primary-ink underline-offset-4 hover:underline"
            >
              About
            </Link>{" "}
            for the licence notice.
          </p>
        </aside>
      </div>
    </>
  );
}