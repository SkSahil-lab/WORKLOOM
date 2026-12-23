import type { LoomState, Workflow } from "./schema";
import { fromTemplate } from "./workflows";

/** Starting records: demo sources linked, three starter workflows switched off until the owner starts them. */
export function defaultLoom(): LoomState {
  const starter = (templateId: string): Workflow[] => {
    let n = 0;
    const wf = fromTemplate(templateId, () => `seed-${templateId}-${n++}`, "");
    return wf ? [{ ...wf, id: `seed-${templateId}`, status: "paused" }] : [];
  };
  return {
    sources: [
      { id: "local", state: "connected", scopes: ["local.read"], lastSync: "" },
      {
        id: "notion",
        state: "demo",
        scopes: ["notion.read.pages", "notion.read.databases", "notion.write.pages"],
        lastSync: "",
      },
      { id: "github", state: "demo", scopes: ["github.read"], lastSync: "" },
      { id: "obsidian", state: "demo", scopes: ["obsidian.read"], lastSync: "" },
    ],
    workflows: [
      ...starter("daily-digest"),
      ...starter("deadline-scan"),
      ...starter("notion-update"),
    ],
    approvals: [],
    nextApprovalNumber: 1,
    runs: [],
    audit: [],
    byok: { provider: "none", model: "" },
    prefs: {
      displayName: "",
      notifyApprovals: true,
      notifyFailures: true,
      notifyDigest: false,
      showDemo: true,
      dismissed: [],
      guideHidden: false,
    },
  };
}

/**
 * A brand-new workspace: only the owner's own records are linked. The sample sources wait until
 * the owner chooses to link them, so nothing looks connected that was not asked for.
 */
export function firstRunLoom(): LoomState {
  const loom = defaultLoom();
  return {
    ...loom,
    sources: loom.sources.map((s) =>
      s.id === "local" ? s : { ...s, state: "not_connected" as const, scopes: [] },
    ),
  };
}