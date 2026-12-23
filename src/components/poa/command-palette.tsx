import { useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { ClipboardCheck, FolderKanban, ListTodo, NotebookPen, Search } from "lucide-react";

import { NAV_GROUPS } from "@/components/poa/app-sidebar";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useStore } from "@/state/store";

/**
 * Search and jump. It looks only through the records in this browser and the app's own pages;
 * choosing a result opens a page and changes nothing.
 */
export function CommandPalette() {
  const [open, setOpen] = useState(false);
  const { state, hydrated } = useStore();
  const navigate = useNavigate();

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() === "k" && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        setOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const go = (action: () => void) => {
    setOpen(false);
    action();
  };
  const openTasks = hydrated ? state.tasks.filter((t) => !t.done).slice(0, 30) : [];
  const proposals = hydrated ? state.proposals.slice(0, 30) : [];
  const decisions = hydrated ? state.decisions.slice(0, 30) : [];

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Search or jump to a page"
        className="flex size-11 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground md:h-8 md:w-full md:max-w-sm md:justify-start md:gap-2 md:border md:bg-card md:px-2.5 md:text-sm"
      >
        <Search aria-hidden className="size-5 md:size-3.5" />
        <span className="hidden md:inline">Search or jump to…</span>
        <kbd className="ml-auto hidden rounded border bg-muted px-1.5 font-mono text-[10px] leading-4 md:inline">
          Ctrl K
        </kbd>
      </button>
      <CommandDialog open={open} onOpenChange={setOpen}>
        <DialogTitle className="sr-only">Search WORKLOOM</DialogTitle>
        <DialogDescription className="sr-only">
          Searches pages and the records saved in this browser.
        </DialogDescription>
        <CommandInput placeholder="Search pages, projects, tasks, proposals…" />
        <CommandList>
          <CommandEmpty>Nothing in your records matches.</CommandEmpty>
          <CommandGroup heading="Pages">
            {NAV_GROUPS.flatMap((group) => group.items).map((item) => (
              <CommandItem
                key={item.url}
                value={`page ${item.title}`}
                onSelect={() => go(() => void navigate({ to: item.url }))}
              >
                <item.icon aria-hidden />
                {item.title}
              </CommandItem>
            ))}
          </CommandGroup>
          {hydrated && state.modules.length > 0 ? (
            <CommandGroup heading="Projects">
              {state.modules.map((m) => (
                <CommandItem
                  key={m.id}
                  value={`project ${m.name} ${m.id}`}
                  onSelect={() =>
                    go(
                      () =>
                        void navigate({ to: "/projects/$moduleId", params: { moduleId: m.id } }),
                    )
                  }
                >
                  <FolderKanban aria-hidden />
                  {m.name}
                </CommandItem>
              ))}
            </CommandGroup>
          ) : null}
          {openTasks.length > 0 ? (
            <CommandGroup heading="Open tasks">
              {openTasks.map((t) => (
                <CommandItem
                  key={t.id}
                  value={`task ${t.title} ${t.id}`}
                  onSelect={() => go(() => void navigate({ to: "/tasks" }))}
                >
                  <ListTodo aria-hidden />
                  <span className="min-w-0 truncate">{t.title}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          ) : null}
          {proposals.length > 0 ? (
            <CommandGroup heading="Proposals">
              {proposals.map((p) => (
                <CommandItem
                  key={p.id}
                  value={`proposal ${p.id} ${p.action} ${p.status}`}
                  onSelect={() =>
                    go(() => void navigate({ to: "/approvals", search: { status: p.status } }))
                  }
                >
                  <ClipboardCheck aria-hidden />
                  <span className="min-w-0 truncate">
                    #{p.id} {p.action}
                  </span>
                  <span className="ml-auto shrink-0 text-xs text-muted-foreground">{p.status}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          ) : null}
          {decisions.length > 0 ? (
            <CommandGroup heading="Decisions">
              {decisions.map((d) => (
                <CommandItem
                  key={d.id}
                  value={`decision ${d.decision} ${d.id}`}
                  onSelect={() => go(() => void navigate({ to: "/decisions" }))}
                >
                  <NotebookPen aria-hidden />
                  <span className="min-w-0 truncate">{d.decision}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          ) : null}
        </CommandList>
      </CommandDialog>
    </>
  );
}