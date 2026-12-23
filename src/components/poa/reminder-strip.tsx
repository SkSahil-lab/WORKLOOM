import { useEffect, useRef } from "react";
import { Link } from "@tanstack/react-router";
import { BellRing } from "lucide-react";
import { toast } from "sonner";

import { Notice } from "@/components/poa/ui-bits";
import { Button } from "@/components/ui/button";
import { formatDateTime } from "@/lib/poa/storage";
import { reminders } from "@/lib/poa/tasks";
import { registerOffline } from "@/lib/pwa/register";
import { useStore } from "@/state/store";

/** Shows a system notification where the browser allows it. Fails quietly everywhere else. */
async function notify(title: string, body: string): Promise<void> {
  try {
    if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
    try {
      new Notification(title, { body, tag: "poa-reminder" });
    } catch {
      // Phones only allow notifications through an installed app's worker.
      const registration = await navigator.serviceWorker?.getRegistration();
      await registration?.showNotification(title, { body, tag: "poa-reminder" });
    }
  } catch {
    // The in-app strip still shows the reminder.
  }
}

export function RecoveryBanner() {
  const { recovery, replace, dismissRecovery } = useStore();
  if (!recovery) return null;
  return (
    <Notice tone="warning" title="An earlier copy of your records was found" className="mb-5">
      <p>
        This browser’s main records are missing or could not be read. A copy saved{" "}
        {formatDateTime(new Date(recovery.at).toISOString())} is available. Nothing has been
        restored yet.
      </p>
      <div className="mt-2.5 flex flex-wrap gap-2">
        <Button
          size="sm"
          onClick={() => {
            replace(recovery.state);
            dismissRecovery();
            toast.success("Earlier copy restored.");
          }}
        >
          Restore that copy
        </Button>
        <Button size="sm" variant="outline" onClick={dismissRecovery}>
          Start fresh instead
        </Button>
      </div>
    </Notice>
  );
}

export function ReminderStrip() {
  const { state, hydrated } = useStore();
  const notified = useRef(new Set<string>());
  const due = reminders(state, new Date());
  const enabled = state.settings.systemReminders;

  useEffect(() => {
    void registerOffline();
  }, []);

  useEffect(() => {
    if (!hydrated || !enabled) return;
    const fresh = [...due.overdue, ...due.today].filter((t) => !notified.current.has(t.id));
    if (fresh.length === 0) return;
    for (const t of fresh) notified.current.add(t.id);
    const first = fresh[0];
    void notify(
      fresh.length === 1 ? "Task due" : `${fresh.length} tasks due`,
      fresh.length === 1 && first ? first.title : "Open Tasks & Reviews to see them.",
    );
  }, [due.overdue, due.today, enabled, hydrated]);

  if (due.total === 0 && !due.backup) return null;
  const parts: string[] = [];
  if (due.overdue.length > 0) parts.push(`${due.overdue.length} overdue`);
  if (due.today.length > 0) parts.push(`${due.today.length} due today`);
  return (
    <aside
      aria-label="Reminders"
      className="mb-6 grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3 rounded-md border border-l-[3px] border-warning/30 border-l-warning bg-warning-soft/60 px-3.5 py-1 text-sm"
    >
      <BellRing aria-hidden className="size-4 shrink-0 text-warning" />
      <p className="min-w-0 break-words">
        {parts.length > 0 ? (
          <>
            <Link
              to="/tasks"
              className="inline-block py-2.5 font-medium underline underline-offset-4"
            >
              Tasks: {parts.join(", ")}
            </Link>
            {due.backup ? " · " : null}
          </>
        ) : null}
        {due.backup ? (
          <Link
            to="/settings"
            search={{ tab: "data" }}
            className="inline-block py-2.5 font-medium underline underline-offset-4"
          >
            No backup exported in the last 7 days
          </Link>
        ) : null}
      </p>
    </aside>
  );
}