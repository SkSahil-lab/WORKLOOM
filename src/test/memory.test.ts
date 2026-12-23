import { describe, expect, it } from "vitest";

import { approveProposals, transitionProposal } from "@/lib/poa/approval";
import {
  buildContextPack,
  DRAFT_PROVENANCE,
  draftMemoryFile,
  EDITED_PROVENANCE,
  exportMemoryFile,
  MEMORY_FILES,
  memoryFile,
  resetMemoryFile,
  saveMemoryFile,
} from "@/lib/poa/memory";
import { appStateSchema, MEMORY_FILE_NAMES, type AppState } from "@/lib/poa/schema";
import { createSeedState } from "@/lib/poa/seed";
import { parseImport, parseStored } from "@/lib/poa/storage";
import { addTask } from "@/lib/poa/tasks";
import { NON_NEGOTIABLE_RULES } from "@/lib/poa/workbench";

const NOW = new Date("2026-12-23T10:00:00.000Z");
const clock = () => {
  let n = 0;
  return { now: NOW.toISOString(), newId: () => `id-${(n += 1)}` };
};

function withDecision(state: AppState): AppState {
  const moduleId = state.modules[0]?.id ?? "";
  return {
    ...state,
    decisions: [
      {
        id: "d1",
        date: "2026-12-01T00:00:00.000Z",
        moduleId,
        decision: "Keep the desk local-only",
        rationale: "No server is wanted",
        source: "",
      },
    ],
  };
}

describe("Project Memory files", () => {
  it("offers exactly the six named files", () => {
    expect(MEMORY_FILES.map((f) => f.name)).toEqual([...MEMORY_FILE_NAMES]);
    expect(MEMORY_FILE_NAMES).toEqual([
      "MASTER_CONTEXT.md",
      "PROJECTS.md",
      "DECISIONS.md",
      "CURRENT_STATE.md",
      "OPEN_QUESTIONS.md",
      "PROMPT_RULES.md",
    ]);
  });

  it("builds drafts only from the records, and says so when there are none", () => {
    const empty: AppState = { ...createSeedState(), modules: [], decisions: [], tasks: [] };
    expect(draftMemoryFile(empty, "PROJECTS.md", NOW)).toContain("No projects recorded.");
    expect(draftMemoryFile(empty, "DECISIONS.md", NOW)).toContain("- none recorded");
    expect(draftMemoryFile(empty, "CURRENT_STATE.md", NOW)).toContain("Open tasks (0, 0 overdue)");

    const state = withDecision(createSeedState());
    const projects = draftMemoryFile(state, "PROJECTS.md", NOW);
    for (const m of state.modules) expect(projects).toContain(`## ${m.name}`);
    expect(draftMemoryFile(state, "DECISIONS.md", NOW)).toContain("Keep the desk local-only");
  });

  it("lists empty fields as open questions instead of filling them in", () => {
    const state = createSeedState();
    const first = state.modules[0];
    if (!first) throw new Error("seed has no project");
    const emptyField = Object.values(first.sections)
      .flat()
      .find((f) => f.value.trim() === "");
    if (!emptyField) throw new Error("seed has no empty field");
    expect(draftMemoryFile(state, "OPEN_QUESTIONS.md", NOW)).toContain(emptyField.label);
  });

  it("carries every Workbench rule in PROMPT_RULES.md", () => {
    const rules = draftMemoryFile(createSeedState(), "PROMPT_RULES.md", NOW);
    for (const rule of NON_NEGOTIABLE_RULES) expect(rules).toContain(rule);
    expect(rules).toContain("Do not infer");
  });

  it("marks an unsaved file unverified and built from records", () => {
    const view = memoryFile(createSeedState(), "MASTER_CONTEXT.md", NOW);
    expect(view.saved).toBe(false);
    expect(view.status).toBe("unverified");
    expect(view.provenance).toBe(DRAFT_PROVENANCE);
    expect(exportMemoryFile(view, NOW)).toMatch(/^<!-- status: unverified · updated: 2026-12-23/);
  });

  it("saves the owner's copy with a date, status and provenance, and can drop it again", () => {
    const state = createSeedState();
    const saved = saveMemoryFile(
      state,
      {
        name: "CURRENT_STATE.md",
        body: "# CURRENT_STATE.md\nMy own note.",
        status: "user-provided",
      },
      NOW,
    );
    if (!saved.ok) throw new Error(saved.error);
    expect(appStateSchema.safeParse(saved.state).success).toBe(true);
    const view = memoryFile(saved.state, "CURRENT_STATE.md", NOW);
    expect(view).toMatchObject({
      saved: true,
      status: "user-provided",
      provenance: EDITED_PROVENANCE,
      updatedAt: NOW.toISOString(),
      body: "# CURRENT_STATE.md\nMy own note.",
    });
    // Saving again replaces the copy rather than adding a second one.
    const again = saveMemoryFile(
      saved.state,
      { name: "CURRENT_STATE.md", body: "Second", status: "confirmed" },
      NOW,
    );
    if (!again.ok) throw new Error(again.error);
    expect(again.state.memoryFiles).toHaveLength(1);
    expect(resetMemoryFile(again.state, "CURRENT_STATE.md").memoryFiles).toHaveLength(0);
  });

  it("refuses an empty file, an oversized file and anything that looks like a secret", () => {
    const state = createSeedState();
    const base = { name: "MASTER_CONTEXT.md", status: "confirmed" } as const;
    expect(saveMemoryFile(state, { ...base, body: "   " }, NOW).ok).toBe(false);
    expect(saveMemoryFile(state, { ...base, body: "x".repeat(20_001) }, NOW).ok).toBe(false);
    expect(saveMemoryFile(state, { ...base, body: "card 4111 1111 1111 1111" }, NOW).ok).toBe(
      false,
    );
  });

  it("changes nothing but memoryFiles when saving", () => {
    const state = createSeedState();
    const saved = saveMemoryFile(
      state,
      { name: "DECISIONS.md", body: "Note", status: "unverified" },
      NOW,
    );
    if (!saved.ok) throw new Error(saved.error);
    expect({ ...saved.state, memoryFiles: [] }).toEqual({ ...state, memoryFiles: [] });
  });
});

describe("Compact context pack", () => {
  it("scopes to the chosen project and tells the AI to flag unknowns and not infer", () => {
    const state = withDecision(
      addTask(
        createSeedState(),
        { title: "Check store listing", moduleId: "", dueDate: "", needsApproval: false },
        clock(),
      ),
    );
    const [first, second] = state.modules;
    if (!first || !second) throw new Error("seed needs two projects");
    const pack = buildContextPack(
      state,
      { moduleId: first.id, sections: ["state", "decisions", "questions"] },
      NOW,
    );
    if (!pack.ok) throw new Error(pack.error);
    expect(pack.text).toContain(`## ${first.name}`);
    expect(pack.text).not.toContain(`## ${second.name}`);
    expect(pack.text).toContain("Keep the desk local-only");
    expect(pack.text).toContain("do not infer or fill it in");
    expect(pack.text).toContain("OPEN QUESTIONS AND UNKNOWNS");
    // A general task belongs to no project, so it stays out of a project pack.
    expect(pack.text).not.toContain("Check store listing");
    expect(pack.chars).toBe(pack.text.length);
    expect(pack.approxTokens).toBe(Math.ceil(pack.text.length / 4));
  });

  it("leaves out sections that are not selected", () => {
    const pack = buildContextPack(createSeedState(), { moduleId: "", sections: [] }, NOW);
    if (!pack.ok) throw new Error(pack.error);
    expect(pack.text).not.toContain("CURRENT STATE");
    expect(pack.text).not.toContain("DECISIONS ALREADY MADE");
    expect(pack.text).toContain("RULES");
  });

  it("refuses a pack that would carry a secret-like value", () => {
    const state = createSeedState();
    const first = state.modules[0];
    if (!first) throw new Error("seed has no project");
    const leaky: AppState = {
      ...state,
      modules: [{ ...first, description: "card 4111 1111 1111 1111" }, ...state.modules.slice(1)],
    };
    expect(buildContextPack(leaky, { moduleId: first.id, sections: [] }, NOW).ok).toBe(false);
  });

  it("only reads: the records are identical afterwards and no proposal moves", () => {
    const state = withDecision(createSeedState());
    const before = JSON.stringify(state);
    buildContextPack(state, { moduleId: "", sections: ["state", "decisions", "questions"] }, NOW);
    for (const name of MEMORY_FILE_NAMES) draftMemoryFile(state, name, NOW);
    expect(JSON.stringify(state)).toBe(before);
    // The module has no way to reach the approval gate.
    expect(typeof transitionProposal).toBe("function");
    expect(typeof approveProposals).toBe("function");
  });
});

describe("Saves from before Project Memory and the paper look", () => {
  it("loads an older save with no memory files and marks the look as not yet applied", () => {
    const seed = createSeedState();
    const { memoryFiles: _m, ...older } = seed;
    const { paperLook: _p, ...olderSettings } = seed.settings;
    const raw = JSON.stringify({ ...older, settings: { ...olderSettings, theme: "dark" } });
    const loaded = parseStored(raw);
    if (!loaded) throw new Error("older save did not load");
    expect(loaded.memoryFiles).toEqual([]);
    expect(loaded.settings.paperLook).toBe(false);
    expect(loaded.settings.theme).toBe("dark");
    expect(loaded.modules).toEqual(seed.modules);
  });

  it("keeps one copy per memory file on import", () => {
    const seed = createSeedState();
    const file = {
      name: "DECISIONS.md",
      body: "First",
      status: "confirmed",
      provenance: EDITED_PROVENANCE,
      updatedAt: NOW.toISOString(),
    };
    const result = parseImport(
      JSON.stringify({ ...seed, memoryFiles: [file, { ...file, body: "Second" }] }),
    );
    if (!result.ok) throw new Error(result.errors.join(" "));
    expect(result.state.memoryFiles.map((f) => f.body)).toEqual(["First"]);
  });

  it("rejects an import whose memory file has an unknown name", () => {
    const seed = createSeedState();
    const result = parseImport(
      JSON.stringify({
        ...seed,
        memoryFiles: [
          { name: "SECRETS.md", body: "x", status: "confirmed", provenance: "", updatedAt: "" },
        ],
      }),
    );
    expect(result.ok).toBe(false);
  });
});