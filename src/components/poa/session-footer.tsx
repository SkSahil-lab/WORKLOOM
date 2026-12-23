import { NoteList } from "@/components/poa/ui-bits";
import type { AppState, SessionKey } from "@/lib/poa/schema";
import { evidenceFlags } from "@/lib/poa/linkedin";
import { reminders } from "@/lib/poa/tasks";
import { newId, useStore } from "@/state/store";

/** Lines worked out from the records themselves, so the footer never depends on memory. */
export function derivedSession(state: AppState): { waiting: string[]; risks: string[] } {
  const waiting: string[] = [];
  const risks: string[] = [];
  const awaiting = state.proposals.filter((p) => p.status === "Awaiting Approval");
  if (awaiting.length > 0) {
    waiting.push(
      `${awaiting.length} proposal${awaiting.length === 1 ? "" : "s"} awaiting your typed approval (${awaiting
        .map((p) => p.id)
        .sort((a, b) => a - b)
        .join(", ")})`,
    );
  }
  const due = reminders(state, new Date());
  if (due.total > 0) {
    waiting.push(
      `${due.total} task${due.total === 1 ? "" : "s"} due or overdue (${due.overdue.length} overdue)`,
    );
  }
  if (state.modules.some((m) => m.kind === "jobs") && state.masterResume === null) {
    waiting.push("Master resume not supplied — job applications cannot be prepared");
  }
  for (const m of state.modules) {
    if (m.renamePending) waiting.push(`${m.name}: working name, rename pending`);
    for (const blocker of m.blockers) risks.push(`${m.name}: ${blocker.text}`);
  }
  const flaggedDrafts = state.drafts.filter((d) => evidenceFlags(d.evidence).flagged > 0).length;
  if (flaggedDrafts > 0) {
    risks.push(
      `${flaggedDrafts} draft${flaggedDrafts === 1 ? " has" : "s have"} weak, conflicting or unsupported claims`,
    );
  }
  return { waiting, risks };
}

const COLUMNS: {
  key: SessionKey;
  title: string;
  placeholder: string;
  empty: string;
  max?: number;
}[] = [
  {
    key: "done",
    title: "Done",
    placeholder: "Add something finished",
    empty: "Nothing recorded as done.",
  },
  {
    key: "next",
    title: "Next three actions",
    placeholder: "Add a next action",
    empty: "No next actions set.",
    max: 3,
  },
  {
    key: "waiting",
    title: "Waiting on me",
    placeholder: "Add something you owe",
    empty: "Nothing is waiting on you.",
  },
  {
    key: "risks",
    title: "Open risks",
    placeholder: "Add a risk",
    empty: "No open risks recorded.",
  },
];

export function SessionFooter() {
  const { state, update } = useStore();
  const derived = derivedSession(state);
  return (
    <footer aria-labelledby="session-summary-title" className="mt-10 border-t pt-6">
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="session-summary-title" className="text-[15px] leading-snug">
          Session summary
        </h2>
        <p className="text-xs text-muted-foreground">Kept in this browser only.</p>
      </div>
      <div className="grid gap-x-6 gap-y-6 sm:grid-cols-2 xl:grid-cols-4">
        {COLUMNS.map((column) => (
          <div key={column.key} className="min-w-0">
            <h3 className="mb-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">
              {column.title}
            </h3>
            <NoteList
              label={column.title}
              items={state.session[column.key]}
              autoItems={
                column.key === "waiting"
                  ? derived.waiting
                  : column.key === "risks"
                    ? derived.risks
                    : []
              }
              placeholder={column.placeholder}
              emptyText={column.empty}
              {...(column.max !== undefined ? { max: column.max } : {})}
              onAdd={(text) =>
                update((s) => ({
                  ...s,
                  session: {
                    ...s.session,
                    [column.key]: [...s.session[column.key], { id: newId(), text }],
                  },
                }))
              }
              onRemove={(id) =>
                update((s) => ({
                  ...s,
                  session: {
                    ...s.session,
                    [column.key]: s.session[column.key].filter((n) => n.id !== id),
                  },
                }))
              }
            />
          </div>
        ))}
      </div>
    </footer>
  );
}