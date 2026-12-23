import { describe, expect, it } from "vitest";

import {
  approveProposals,
  checkTransition,
  createProposal,
  EXECUTION_INTEGRATIONS_CONNECTED,
  parseApprovalCommand,
  transitionProposal,
  validateApproval,
} from "@/lib/poa/approval";
import type { AppState, ProposalInput } from "@/lib/poa/schema";
import { createSeedState } from "@/lib/poa/seed";

let counter = 0;
const clock = () => ({ now: "2026-12-23T10:00:00.000Z", newId: () => `id-${counter++}` });

const complete: ProposalInput = {
  moduleId: "sukoon-together",
  action: "Publish the sales page",
  target: "Payhip store",
  reason: "First real sales objective",
  scope: "One product page only",
  affected: "Payhip product page",
  risks: "Wrong price shown",
  verificationPlan: "Open the page and check the price",
  rollbackPlan: "Unpublish the page",
  evidence: "https://example.com/checklist",
};

function awaiting(count: number): AppState {
  let state = createSeedState();
  for (let i = 0; i < count; i++) {
    const created = createProposal(state, complete, clock());
    const sent = transitionProposal(
      created.state,
      created.id,
      "Awaiting Approval",
      clock(),
      "sent",
    );
    if (!sent.ok) throw new Error(sent.error);
    state = sent.state;
  }
  return state;
}

describe("approval command parsing", () => {
  it("accepts the exact form approve [numbers]", () => {
    expect(parseApprovalCommand("approve 3")).toEqual({ ok: true, ids: [3] });
    expect(parseApprovalCommand("approve 3 5")).toEqual({ ok: true, ids: [3, 5] });
    expect(parseApprovalCommand("approve 3, 5")).toEqual({ ok: true, ids: [3, 5] });
  });

  it.each([
    "",
    " ",
    "maybe",
    "yes",
    "ok",
    "approve",
    "approve ",
    "approved 3",
    "Approve 3",
    "APPROVE 3",
    "approve all",
    "approve 3 please",
    "please approve 3",
    "approve #3",
    "approve 0",
    "approve 03",
    "approve 3.",
    " approve 3",
    "approve 3 ",
    "approve  3",
    "approve 3 3",
    "sure, approve 3",
    "i think approve 3 is fine",
  ])("rejects %j", (input) => {
    expect(parseApprovalCommand(input).ok).toBe(false);
  });
});

describe("approval gate", () => {
  it("approves only when the typed numbers match the selection exactly", () => {
    const state = awaiting(3);
    expect(validateApproval("approve 1 2", [1, 2], state.proposals)).toEqual({
      ok: true,
      ids: [1, 2],
    });
    expect(validateApproval("approve 2 1", [1, 2], state.proposals)).toEqual({
      ok: true,
      ids: [1, 2],
    });
    expect(validateApproval("approve 1", [1, 2], state.proposals).ok).toBe(false);
    expect(validateApproval("approve 1 2 3", [1, 2], state.proposals).ok).toBe(false);
    expect(validateApproval("approve 3", [1], state.proposals).ok).toBe(false);
    expect(validateApproval("approve 1", [], state.proposals).ok).toBe(false);
    expect(validateApproval("approve 9", [9], state.proposals).ok).toBe(false);
  });

  it("leaves everything untouched when the confirmation is wrong", () => {
    const state = awaiting(2);
    for (const input of ["maybe", "", "yes approve", "approve 2"]) {
      const result = approveProposals(state, input, [1], clock());
      expect(result.ok).toBe(false);
    }
    expect(state.proposals.every((p) => p.status === "Awaiting Approval")).toBe(true);
  });

  it("records approval for the selected proposal only and logs that nothing was executed", () => {
    const state = awaiting(2);
    const result = approveProposals(state, "approve 1", [1], clock());
    if (!result.ok) throw new Error(result.error);
    expect(result.state.proposals.find((p) => p.id === 1)?.status).toBe("Approved");
    expect(result.state.proposals.find((p) => p.id === 2)?.status).toBe("Awaiting Approval");
    const entry = result.state.actionLog[0];
    expect(entry?.status).toBe("Approved — not executed");
    expect(entry?.approvalRef).toBe("Proposal 1");
    expect(entry?.action).toContain("No external action was performed");
  });

  it("refuses to approve a proposal that is not awaiting approval", () => {
    const created = createProposal(createSeedState(), complete, clock());
    expect(approveProposals(created.state, "approve 1", [1], clock()).ok).toBe(false);
  });
});

describe("status transitions", () => {
  it("numbers proposals in order and starts them as drafts", () => {
    const first = createProposal(createSeedState(), complete, clock());
    const second = createProposal(first.state, complete, clock());
    expect([first.id, second.id]).toEqual([1, 2]);
    expect(second.state.proposals.every((p) => p.status === "Draft")).toBe(true);
  });

  it("will not send an incomplete proposal for approval", () => {
    const created = createProposal(createSeedState(), { ...complete, rollbackPlan: " " }, clock());
    const result = transitionProposal(
      created.state,
      created.id,
      "Awaiting Approval",
      clock(),
      "sent",
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain("Rollback plan");
  });

  it("cannot reach Approved without the typed confirmation, whatever a caller passes", () => {
    const state = awaiting(1);
    expect(transitionProposal(state, 1, "Approved", clock(), "clicked").ok).toBe(false);
    const forced = transitionProposal as unknown as (...args: unknown[]) => { ok: boolean };
    expect(forced(state, 1, "Approved", clock(), "forced", { typedApproval: true }).ok).toBe(false);
    const draft = createProposal(createSeedState(), complete, clock());
    expect(approveProposals(draft.state, "approve 1", [1], clock()).ok).toBe(false);
  });

  it("can never mark a proposal Executed or Failed, even if a caller claims execution is connected", () => {
    expect(EXECUTION_INTEGRATIONS_CONNECTED).toBe(false);
    const state = awaiting(1);
    const approved = approveProposals(state, "approve 1", [1], clock());
    if (!approved.ok) throw new Error(approved.error);
    const forced = transitionProposal as unknown as (...args: unknown[]) => { ok: boolean };
    const forcedCheck = checkTransition as unknown as (...args: unknown[]) => { ok: boolean };
    const proposal = approved.state.proposals[0];
    for (const to of ["Executed", "Failed"] as const) {
      expect(transitionProposal(approved.state, 1, to, clock(), "run").ok).toBe(false);
      expect(
        forced(approved.state, 1, to, clock(), "run", {
          executionConnected: true,
          typedApproval: true,
        }).ok,
      ).toBe(false);
      expect(forcedCheck(proposal, to, { executionConnected: true }).ok).toBe(false);
      expect(transitionProposal(state, 1, to, clock(), "run").ok).toBe(false);
    }
    expect(approved.state.proposals[0]?.status).toBe("Approved");
  });

  it("allows reject, withdraw, revise and cancel, and keeps finished states closed", () => {
    const state = awaiting(1);
    const rejected = transitionProposal(state, 1, "Rejected", clock(), "no");
    if (!rejected.ok) throw new Error(rejected.error);
    const proposal = rejected.state.proposals[0];
    if (!proposal) throw new Error("missing proposal");
    expect(checkTransition(proposal, "Approved").ok).toBe(false);
    expect(checkTransition(proposal, "Draft").ok).toBe(true);
    const cancelled = transitionProposal(state, 1, "Cancelled", clock(), "stop");
    if (!cancelled.ok) throw new Error(cancelled.error);
    for (const to of ["Draft", "Awaiting Approval", "Approved", "Rejected"] as const) {
      expect(transitionProposal(cancelled.state, 1, to, clock(), "x").ok).toBe(false);
    }
  });
});