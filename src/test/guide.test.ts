import { beforeEach, describe, expect, it } from "vitest";

import { firstRunLoom } from "@/lib/loom/defaults";
import { runWorkflow } from "@/lib/loom/engine";
import { accessGaps, explainApproval, explainWorkflow, journey } from "@/lib/loom/guide";
import { ACTION_TYPES } from "@/lib/loom/schema";
import { grantScope, linkSamples } from "@/lib/loom/sources";
import { ACTIONS, fromTemplate, requiresApproval, TEMPLATES } from "@/lib/loom/workflows";
import type { AppState } from "@/lib/poa/schema";
import { createSeedState } from "@/lib/poa/seed";
import { loadState, STORAGE_KEY } from "@/lib/poa/storage";

const NOW = "2026-03-10T09:00:00.000Z";
let n = 0;
const clock = () => ({ now: NOW, newId: () => `id-${n++}` });
const firstRun = (): AppState => ({ ...createSeedState(), loom: firstRunLoom() });

function template(id: string) {
  const wf = fromTemplate(id, () => `t-${n++}`, NOW);
  if (!wf) throw new Error("missing template");
  return wf;
}

describe("first run", () => {
  beforeEach(() => window.localStorage.clear());

  it("starts a brand-new workspace with no sample source linked", () => {
    expect(window.localStorage.getItem(STORAGE_KEY)).toBeNull();
    const loaded = loadState();
    expect(loaded.missing).toBe(true);
    const states = loaded.state.loom.sources.filter((s) => s.id !== "local").map((s) => s.state);
    expect(states).toEqual(["not_connected", "not_connected", "not_connected"]);
  });

  it("makes connecting the next step, then moves on once samples are linked read-only", () => {
    const fresh = journey(firstRun(), new Date(NOW));
    expect(fresh.next).toBe("connect");
    expect(fresh.sampleLinked).toBe(0);
    expect(fresh.steps.map((s) => s.done)).toEqual([false, false, false, false, false]);

    const linked = linkSamples(firstRun(), clock());
    if (!linked.ok) throw new Error(linked.error);
    for (const s of linked.state.loom.sources.filter((x) => x.id !== "local")) {
      expect(s.state).toBe("demo");
      expect(s.scopes.some((scope) => scope.includes("write"))).toBe(false);
    }
    const after = journey(linked.state, new Date(NOW));
    expect(after.sampleLinked).toBe(3);
    expect(after.next).toBe("recommend");
  });

  it("does not count approving or reviewing as tried before it happened", () => {
    const state = createSeedState();
    const ran = runWorkflow(state, "seed-notion-update", "manual", clock());
    if (!ran.ok) throw new Error(ran.error);
    const j = journey(ran.state, new Date(NOW));
    expect(j.steps.find((s) => s.id === "approve")?.done).toBe(false);
    expect(j.steps.find((s) => s.id === "review")?.done).toBe(false);
    expect(j.next).toBe("approve");
  });
});

describe("plain-language explanations", () => {
  it("says a template with only in-app steps needs no approval", () => {
    const plain = explainWorkflow(template("daily-digest"));
    expect(plain.approval).toBe("Nothing. Every step stays inside WORKLOOM.");
    expect(plain.steps.every((s) => !s.asksFirst)).toBe(true);
    expect(plain.looksAt).toBe("Every record that is still open.");
  });

  it("names every outside step as needing approval and as simulated", () => {
    for (const t of TEMPLATES) {
      const wf = template(t.id);
      const plain = explainWorkflow(wf);
      wf.actions.forEach((a, i) => {
        const outside = requiresApproval(ACTIONS[a.type].riskClass);
        expect(plain.steps[i]?.asksFirst).toBe(outside);
        if (outside) expect(plain.steps[i]?.boundary).toContain("only simulated");
      });
    }
    expect(explainWorkflow(template("follow-up")).approval).toContain(
      "send a message to another person",
    );
  });

  it("never calls an outside step undoable from the app, and never a sent message", () => {
    for (const type of ACTION_TYPES) {
      const def = ACTIONS[type];
      if (requiresApproval(def.riskClass)) expect(["manual", "no"]).toContain(def.undoable);
      expect(def.undo.length).toBeGreaterThan(0);
    }
    expect(ACTIONS["message.send"].undoable).toBe("no");
  });

  it("reports the missing link, then the missing permission, then nothing", () => {
    const wf = template("notion-update");
    const unlinked = accessGaps(firstRun(), wf);
    expect(unlinked.map((g) => g.kind)).toEqual(["not_linked"]);

    const linked = linkSamples(firstRun(), clock());
    if (!linked.ok) throw new Error(linked.error);
    const gaps = accessGaps(linked.state, wf);
    expect(gaps).toHaveLength(1);
    expect(gaps[0]?.kind).toBe("permission");
    expect(gaps[0]?.scope).toBe("notion.write.pages");

    const granted = grantScope(linked.state, "notion", "notion.write.pages", clock());
    if (!granted.ok) throw new Error(granted.error);
    expect(accessGaps(granted.state, wf)).toEqual([]);
    expect(grantScope(linked.state, "notion", "github.read", clock()).ok).toBe(false);
  });

  it("describes an approval request by action, place, records, risk and undo", () => {
    const ran = runWorkflow(createSeedState(), "seed-notion-update", "manual", clock());
    if (!ran.ok) throw new Error(ran.error);
    const approval = ran.state.loom.approvals[0];
    if (!approval) throw new Error("no approval was created");
    const plain = explainApproval(approval);
    expect(plain.action).toBe("Update a page in Notion");
    expect(plain.where).toBe(approval.destination);
    expect(plain.affected).toBe(
      `${approval.affected.length} record${approval.affected.length === 1 ? "" : "s"}`,
    );
    expect(plain.riskLine).toBe("Medium risk · writes outside this app");
    expect(plain.undoable).toBe("manual");
    expect(plain.demo).toContain("simulation");
    expect(plain.demo).toContain("nothing reaches Notion");
  });
});