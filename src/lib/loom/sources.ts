/** Linking, syncing and unlinking sources. Demo sources only: no credentials are asked for or kept. */
import type { AppState } from "@/lib/poa/schema";

import { sourceConn, sourceDef, sourceName, SOURCES } from "./adapters";
import { runWorkflow } from "./engine";
import type { SourceConn, SourceState } from "./schema";
import { withAudit, type Clock, type LoomResult } from "./workflows";

function put(state: AppState, conn: SourceConn): AppState["loom"] {
  const others = state.loom.sources.filter((s) => s.id !== conn.id);
  return { ...state.loom, sources: [...others, conn] };
}

/** Links a demo source with the scopes the owner ticked. Read scopes are always included. */
export function connectDemo(
  state: AppState,
  id: string,
  scopes: string[],
  clock: Clock,
): LoomResult {
  const def = sourceDef(id);
  if (!def || def.kind !== "demo")
    return { ok: false, error: "Only the demo sources can be linked in this build." };
  const allowed = def.scopes
    .filter((s) => s.access === "read" || scopes.includes(s.id))
    .map((s) => s.id);
  const loom = withAudit(
    put(state, { id, state: "demo", scopes: allowed, lastSync: clock.now }),
    clock,
    "source.linked",
    `${def.name} linked with demo data. Scopes: ${allowed.join(", ")}. No account was contacted.`,
    id,
  );
  return { ok: true, state: { ...state, loom } };
}

/** Links every sample source that is not linked yet, with read access only. */
export function linkSamples(state: AppState, clock: Clock): LoomResult {
  let next = state;
  for (const def of SOURCES) {
    if (def.kind !== "demo" || sourceConn(next, def.id).state !== "not_connected") continue;
    const result = connectDemo(next, def.id, [], clock);
    if (!result.ok) return result;
    next = result.state;
  }
  return { ok: true, state: next };
}

/** Adds one permission to a linked sample source, keeping the ones it already has. */
export function grantScope(state: AppState, id: string, scope: string, clock: Clock): LoomResult {
  const def = sourceDef(id);
  if (!def || !def.scopes.some((s) => s.id === scope))
    return { ok: false, error: "That permission does not exist for this source." };
  return connectDemo(state, id, [...sourceConn(state, id).scopes, scope], clock);
}

export function setSourceState(
  state: AppState,
  id: string,
  next: SourceState,
  clock: Clock,
): LoomResult {
  const def = sourceDef(id);
  if (!def || def.kind !== "demo") return { ok: false, error: "That source cannot be changed." };
  if (next === "connected")
    return { ok: false, error: "A real connection is not available in this build." };
  const conn = sourceConn(state, id);
  const words: Record<SourceState, string> = {
    not_connected: "unlinked. Its demo records are no longer used",
    demo: "linked again with demo data",
    connected: "",
    error: "set to a simulated sync error",
    revoked: "set to simulated “permission revoked”",
  };
  const loom = withAudit(
    put(state, {
      ...conn,
      state: next,
      scopes: next === "not_connected" || next === "revoked" ? [] : conn.scopes,
    }),
    clock,
    `source.${next}`,
    `${def.name} ${words[next]}.`,
    id,
  );
  return { ok: true, state: { ...state, loom } };
}

/** Refreshes a demo source and starts the active workflows that wait for its sync. */
export function syncSource(state: AppState, id: string, clock: Clock): LoomResult {
  const conn = sourceConn(state, id);
  if (conn.state !== "demo" && conn.state !== "connected")
    return { ok: false, error: `${sourceName(id)} cannot sync while it is not linked.` };
  let next: AppState = {
    ...state,
    loom: withAudit(
      put(state, { ...conn, lastSync: clock.now }),
      clock,
      "source.synced",
      `${sourceName(id)} synced${conn.state === "demo" ? " (demo records, nothing was contacted)" : ""}.`,
      id,
    ),
  };
  for (const wf of state.loom.workflows) {
    if (wf.status !== "active" || wf.trigger.type !== "source_event" || wf.trigger.sourceId !== id)
      continue;
    const result = runWorkflow(next, wf.id, "source_event", clock);
    if (result.ok) next = result.state;
  }
  return { ok: true, state: next };
}

/** Unlinks every demo source and hides the demo run history. The owner's own records are untouched. */
export function removeDemoData(state: AppState, clock: Clock): AppState {
  const sources = state.loom.sources.map((s) =>
    s.id === "local" ? s : { ...s, state: "not_connected" as const, scopes: [] },
  );
  const loom = withAudit(
    { ...state.loom, sources, prefs: { ...state.loom.prefs, showDemo: false } },
    clock,
    "demo.removed",
    "Demo sources unlinked and demo run history hidden.",
    "",
  );
  return { ...state, loom };
}