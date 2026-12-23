import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Plus } from "lucide-react";

import { ModuleCard } from "@/components/poa/module-card";
import { FieldRow, PageHeader } from "@/components/poa/ui-bits";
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
import { pageHead } from "@/lib/poa/head";
import { createModule } from "@/lib/poa/seed";
import { blockedForSensitive, newId, useStore } from "@/state/store";

export const Route = createFileRoute("/projects/")({
  head: () =>
    pageHead(
      "Projects",
      "Project modules with brief, validation, build, security, store, launch and numbers.",
    ),
  component: ProjectsPage,
});

function ProjectsPage() {
  const { state, update } = useStore();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [error, setError] = useState("");

  const add = () => {
    const trimmed = name.trim();
    if (trimmed.length === 0) return setError("Give the module a name.");
    if (state.modules.some((m) => m.name.toLowerCase() === trimmed.toLowerCase())) {
      return setError("A module with this name already exists.");
    }
    if (blockedForSensitive(trimmed)) return;
    update((s) => ({
      ...s,
      modules: [...s.modules, createModule({ id: newId(), name: trimmed })],
    }));
    setOpen(false);
    setName("");
    setError("");
  };

  return (
    <>
      <PageHeader
        title="Projects"
        description="Each module carries the same sections. Names are yours to change at any time."
        actions={
          <Button size="sm" onClick={() => setOpen(true)}>
            <Plus className="size-4" /> Add module
          </Button>
        }
      />
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {state.modules.map((m, index) => (
          <li key={m.id}>
            <ModuleCard module={m} index={index} />
          </li>
        ))}
      </ul>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Add a module</DialogTitle>
            <DialogDescription>
              It starts with the standard sections, all marked Not verified.
            </DialogDescription>
          </DialogHeader>
          <form
            className="grid gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              add();
            }}
          >
            <FieldRow label="Module name" htmlFor="new-module-name" error={error || undefined}>
              <Input
                id="new-module-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={80}
              />
            </FieldRow>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Add module</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}