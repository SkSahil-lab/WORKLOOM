import { Link, useNavigate } from "@tanstack/react-router";
import { PenLine } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  createDiagram,
  diagramsFor,
  type DiagramKind,
  type DiagramLinkType,
} from "@/lib/loom/diagrams";
import { clock, useStore } from "@/state/store";

/** The diagrams attached to one project, workflow or workstream, with a button to start another. */
export function LinkedDiagrams({
  linkType,
  linkId,
  label,
  kind,
  compact = false,
}: {
  linkType: Exclude<DiagramLinkType, "none">;
  linkId: string;
  label: string;
  kind: DiagramKind;
  compact?: boolean;
}) {
  const { state, replace } = useStore();
  const navigate = useNavigate();
  const linked = diagramsFor(state, linkType, linkId);
  const create = () => {
    const result = createDiagram(
      state,
      {
        title: `${label} · ${kind === "workflow" ? "sketch" : "diagram"}`,
        kind,
        linkType,
        linkId,
        linkLabel: label,
      },
      clock(),
    );
    if (!result.ok) return void toast.error(result.error);
    replace(result.state);
    void navigate({ to: "/diagrams/$diagramId", params: { diagramId: result.id } });
  };
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
      {linked.map((d) => (
        <Link
          key={d.id}
          to="/diagrams/$diagramId"
          params={{ diagramId: d.id }}
          className="inline-flex min-h-9 items-center gap-1.5 text-sm font-medium text-primary-ink underline-offset-4 hover:underline md:min-h-0"
        >
          <PenLine aria-hidden className="size-3.5" /> {d.title}
        </Link>
      ))}
      <Button
        size="sm"
        variant={compact ? "ghost" : "outline"}
        onClick={create}
        aria-label={`New diagram for ${label}`}
      >
        <PenLine />{" "}
        {linked.length === 0 ? (kind === "workflow" ? "Sketch it" : "Add diagram") : "New"}
      </Button>
    </div>
  );
}