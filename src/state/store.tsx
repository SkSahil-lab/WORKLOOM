import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { toast } from "sonner";

import { appStateSchema, type AppState, type ProjectModule } from "@/lib/poa/schema";
import { detectInjection, INJECTION_EXPLANATION, sensitiveMessage } from "@/lib/poa/guards";
import { createSeedState } from "@/lib/poa/seed";
import { dueWorkflows, runDueWorkflows } from "@/lib/loom/engine";
import { dueRules, runDue } from "@/lib/poa/automation";
import { listSnapshots, saveSnapshot } from "@/lib/poa/snapshots";
import { loadState, parseStored, saveState, STORAGE_KEY, THEME_KEY } from "@/lib/poa/storage";

type StoreValue = {
  state: AppState;
  /** False until this browser's saved records have been read. */
  hydrated: boolean;
  update: (recipe: (state: AppState) => AppState) => void;
  replace: (state: AppState) => void;
  /** Keeps a copy of the records as they are now, before a step that replaces or adds to them. */
  snapshot: (reason: string) => void;
  /** An earlier copy found when this browser's main records were missing or unreadable. */
  recovery: Recovery | null;
  dismissRecovery: () => void;
};

export type Recovery = { at: number; state: AppState };

const StoreContext = createContext<StoreValue | null>(null);

function accept(previous: AppState, next: AppState): AppState {
  if (appStateSchema.safeParse(next).success) return next;
  toast.error("That change was not saved because it did not fit the expected format.", {
    id: "invalid-change",
  });
  return previous;
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AppState>(createSeedState);
  const [hydrated, setHydrated] = useState(false);
  const warnedRef = useRef(false);
  const [recovery, setRecovery] = useState<Recovery | null>(null);
  // Automatic copies wait until we know whether an earlier copy should be offered back first.
  const [copiesReady, setCopiesReady] = useState(false);
  const stateRef = useRef(state);
  stateRef.current = state;

  useEffect(() => {
    const loaded = loadState();
    setState(loaded.state);
    setHydrated(true);
    if (loaded.issue) toast.warning(loaded.issue, { duration: 12_000 });
    if (!loaded.missing && !loaded.issue) {
      setCopiesReady(true);
      return;
    }
    // Nothing readable in the main storage: look for an earlier copy, and offer it. Never restore silently.
    let cancelled = false;
    void listSnapshots().then((copies) => {
      if (cancelled) return;
      for (const copy of copies) {
        const parsed = parseStored(copy.raw);
        if (parsed) {
          setRecovery({ at: copy.at, state: parsed });
          return;
        }
      }
      setCopiesReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!hydrated || !copiesReady) return;
    void saveSnapshot(JSON.stringify(state), "Automatic copy");
  }, [state, hydrated, copiesReady]);

  // Switching a rule on runs it straight away rather than up to a minute later.
  const enabledRules = state.rules
    .filter((r) => r.enabled)
    .map((r) => r.id)
    .join(",");

  const activeFlows = state.loom.workflows
    .filter((w) => w.status === "active")
    .map((w) => `${w.id}:${w.version}`)
    .join(",");

  // In-app automation runs only while this page is open: on load, when the tab is shown again,
  // and once a minute. Rules that are due add tasks or Draft proposals and nothing else.
  useEffect(() => {
    if (!hydrated || !copiesReady) return;
    const tick = () => {
      if (document.visibilityState === "hidden") return;
      const current = stateRef.current;
      const now = new Date();
      if (dueRules(current, now).length === 0 && dueWorkflows(current, now).length === 0) return;
      void saveSnapshot(JSON.stringify(current), "Before automation run", true);
      const before = current.loom;
      const after = runDueWorkflows(runDue(current, new Date(), newId), new Date(), newId);
      setState((prev) =>
        accept(prev, runDueWorkflows(runDue(prev, new Date(), newId), new Date(), newId)),
      );
      // In-app notices only, and only for the kinds the owner left switched on.
      const prefs = after.loom.prefs;
      const fresh = after.loom.runs.filter((r) => !before.runs.some((b) => b.id === r.id));
      if (prefs.notifyFailures && fresh.some((r) => r.status === "failed"))
        toast.error("A scheduled workflow failed. Open the Automation Monitor for the reason.");
      if (prefs.notifyApprovals && after.loom.approvals.length > before.approvals.length)
        toast.message("A workflow is waiting for your approval.");
      if (prefs.notifyDigest && fresh.some((r) => r.status === "success"))
        toast.success("A scheduled workflow finished. Its output is in the Automation Monitor.");
    };
    tick();
    const timer = window.setInterval(tick, 60_000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [hydrated, copiesReady, enabledRules, activeFlows]);

  useEffect(() => {
    if (!hydrated) return;
    const saved = saveState(state);
    if (!saved && !warnedRef.current) {
      warnedRef.current = true;
      toast.error(
        "Could not save to this browser's storage. Export your data from Settings to keep it.",
      );
    }
  }, [state, hydrated]);

  // Another tab of this dashboard saved: adopt its records so two tabs cannot overwrite each other.
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== STORAGE_KEY || event.newValue === null) return;
      const other = parseStored(event.newValue);
      if (other) setState(other);
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  // One-time: NOVA Desk is built on a dark canvas, so a save from before it is moved to the
  // dark theme once. The theme button still switches to the light version afterwards.
  const novaLook = state.settings.novaLook;
  useEffect(() => {
    if (!hydrated || novaLook) return;
    setState((prev) =>
      accept(prev, {
        ...prev,
        settings: { ...prev.settings, theme: "dark", paperLook: true, novaLook: true },
      }),
    );
  }, [hydrated, novaLook]);

  // One-time: WORKLOOM follows the device's light or dark setting unless the owner picks one.
  const loomLook = state.settings.loomLook;
  useEffect(() => {
    if (!hydrated || !novaLook || loomLook) return;
    setState((prev) =>
      accept(prev, { ...prev, settings: { ...prev.settings, theme: "system", loomLook: true } }),
    );
  }, [hydrated, novaLook, loomLook]);

  const theme = state.settings.theme;
  useEffect(() => {
    if (!hydrated) return;
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      const dark = theme === "dark" || (theme === "system" && media.matches);
      document.documentElement.classList.toggle("dark", dark);
    };
    apply();
    try {
      window.localStorage.setItem(THEME_KEY, theme);
    } catch {
      // Storage unavailable: the theme still applies for this visit.
    }
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, [theme, hydrated]);

  // Last line of defence: a change that would make the saved records unreadable is refused,
  // so the next visit can never fall back to an empty dashboard because of it.
  const update = useCallback(
    (recipe: (state: AppState) => AppState) => setState((prev) => accept(prev, recipe(prev))),
    [],
  );
  const replace = useCallback((next: AppState) => setState((prev) => accept(prev, next)), []);
  const snapshot = useCallback((reason: string) => {
    void saveSnapshot(JSON.stringify(stateRef.current), reason, true);
  }, []);
  const dismissRecovery = useCallback(() => {
    setRecovery(null);
    setCopiesReady(true);
  }, []);
  const value = useMemo(
    () => ({ state, hydrated, update, replace, snapshot, recovery, dismissRecovery }),
    [state, hydrated, update, replace, snapshot, recovery, dismissRecovery],
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore(): StoreValue {
  const value = useContext(StoreContext);
  if (!value) throw new Error("useStore must be used inside StoreProvider");
  return value;
}

export function newId(): string {
  return crypto.randomUUID();
}

export function clock() {
  return { now: new Date().toISOString(), newId };
}

/** Shows an error and returns true when any value looks like a secret, card or ID number. */
export function blockedForSensitive(...values: string[]): boolean {
  const message = sensitiveMessage(values);
  if (!message) return false;
  toast.error(message, { duration: 9000 });
  return true;
}

export function moduleName(state: AppState, moduleId: string): string {
  if (moduleId === "") return "General";
  return state.modules.find((m) => m.id === moduleId)?.name ?? "Removed module";
}

export function updateModule(
  state: AppState,
  moduleId: string,
  recipe: (module: ProjectModule) => ProjectModule,
): AppState {
  return { ...state, modules: state.modules.map((m) => (m.id === moduleId ? recipe(m) : m)) };
}

/** Quotes any instruction-like lines found in imported text into the warning log. They are never followed. */
export function withInjectionWarnings(
  state: AppState,
  textValue: string,
  sourceLabel: string,
): { state: AppState; count: number } {
  const hits = detectInjection(textValue);
  if (hits.length === 0) return { state, count: 0 };
  const now = new Date().toISOString();
  return {
    count: hits.length,
    state: {
      ...state,
      injectionWarnings: [
        ...hits.map((quote) => ({
          id: newId(),
          date: now,
          sourceLabel,
          quote,
          explanation: INJECTION_EXPLANATION,
        })),
        ...state.injectionWarnings,
      ],
    },
  };
}