import {
  PROPOSAL_TEXT_FIELDS,
  type ActionLogEntry,
  type AppState,
  type Proposal,
  type ProposalInput,
  type ProposalStatus,
} from "./schema";

/**
 * No execution integration exists in this prototype. This is a constant, not a setting:
 * nothing in the app can move a proposal to Executed or Failed.
 */
export const EXECUTION_INTEGRATIONS_CONNECTED = false;

export type ParseResult = { ok: true; ids: number[] } | { ok: false; error: string };

const APPROVAL_PATTERN = /^approve [1-9]\d*(?:(?:, ?| )[1-9]\d*)*$/;

/** Accepts only the exact form `approve 3` or `approve 3 5` / `approve 3, 5`. Everything else is rejected. */
export function parseApprovalCommand(input: string): ParseResult {
  if (!APPROVAL_PATTERN.test(input)) {
    return {
      ok: false,
      error:
        "Not an approval. Type exactly: approve followed by the proposal numbers, for example “approve 3”.",
    };
  }
  const ids = input
    .slice("approve ".length)
    .split(/[, ]+/)
    .map((part) => Number(part));
  if (new Set(ids).size !== ids.length) {
    return { ok: false, error: "A proposal number is repeated. Type each number once." };
  }
  return { ok: true, ids };
}

/** The exact text the owner must type for a given selection. */
export function expectedApprovalCommand(ids: number[]): string {
  return `approve ${[...ids].sort((a, b) => a - b).join(" ")}`;
}

export function validateApproval(
  input: string,
  selectedIds: number[],
  proposals: Proposal[],
): ParseResult {
  if (selectedIds.length === 0) {
    return { ok: false, error: "Select at least one proposal that is awaiting approval." };
  }
  const parsed = parseApprovalCommand(input);
  if (!parsed.ok) return parsed;
  const typed = new Set(parsed.ids);
  const selected = new Set(selectedIds);
  const missing = selectedIds.filter((id) => !typed.has(id));
  const extra = parsed.ids.filter((id) => !selected.has(id));
  if (missing.length > 0 || extra.length > 0) {
    return {
      ok: false,
      error:
        "The numbers you typed do not match the selected proposals exactly. Nothing was approved.",
    };
  }
  for (const id of parsed.ids) {
    const proposal = proposals.find((p) => p.id === id);
    if (!proposal) return { ok: false, error: `Proposal ${id} does not exist.` };
    if (proposal.status !== "Awaiting Approval") {
      return { ok: false, error: `Proposal ${id} is ${proposal.status}, not Awaiting Approval.` };
    }
  }
  return { ok: true, ids: [...parsed.ids].sort((a, b) => a - b) };
}

const TRANSITIONS: Record<ProposalStatus, readonly ProposalStatus[]> = {
  Draft: ["Awaiting Approval", "Cancelled"],
  "Awaiting Approval": ["Approved", "Rejected", "Cancelled", "Draft"],
  Approved: ["Executed", "Failed", "Cancelled"],
  Rejected: ["Draft"],
  Executed: [],
  Failed: [],
  Cancelled: [],
};

export type TransitionCheck = { ok: true } | { ok: false; error: string };

export function missingProposalFields(proposal: ProposalInput): string[] {
  return PROPOSAL_TEXT_FIELDS.filter((f) => proposal[f.key].trim().length === 0).map(
    (f) => f.label,
  );
}

/**
 * Whether a status change is allowed at all. There is deliberately no option a caller can pass
 * to unlock Executed or Failed: that depends only on the constant above.
 */
export function checkTransition(proposal: Proposal, to: ProposalStatus): TransitionCheck {
  if (to === "Executed" || to === "Failed") {
    if (!EXECUTION_INTEGRATIONS_CONNECTED) {
      return {
        ok: false,
        error: "Execution integrations are not connected. Nothing can be executed.",
      };
    }
  }
  if (!TRANSITIONS[proposal.status].includes(to)) {
    return { ok: false, error: `A ${proposal.status} proposal cannot become ${to}.` };
  }
  if (to === "Awaiting Approval") {
    const missing = missingProposalFields(proposal);
    if (missing.length > 0) {
      return {
        ok: false,
        error: `Complete these before asking for approval: ${missing.join(", ")}.`,
      };
    }
  }
  return { ok: true };
}

type Clock = { now: string; newId: () => string };
export type StateResult = { ok: true; state: AppState } | { ok: false; error: string };

function logEntry(
  clock: Clock,
  proposal: Proposal,
  action: string,
  status: string,
): ActionLogEntry {
  return {
    id: clock.newId(),
    date: clock.now,
    moduleId: proposal.moduleId,
    action,
    status,
    approvalRef: `Proposal ${proposal.id}`,
  };
}

export function createProposal(
  state: AppState,
  input: ProposalInput,
  clock: Clock,
): { state: AppState; id: number } {
  const id = state.nextProposalId;
  const proposal: Proposal = {
    ...input,
    id,
    status: "Draft",
    createdAt: clock.now,
    updatedAt: clock.now,
    history: [{ at: clock.now, from: null, to: "Draft", note: "Proposal drafted." }],
  };
  return {
    id,
    state: {
      ...state,
      nextProposalId: id + 1,
      proposals: [proposal, ...state.proposals],
      actionLog: [
        logEntry(clock, proposal, `Drafted proposal: ${input.action || "Untitled"}`, "Draft"),
        ...state.actionLog,
      ],
    },
  };
}

/** Only drafts can be edited, so an approval always refers to the text that was shown. */
export function editProposal(
  state: AppState,
  id: number,
  input: ProposalInput,
  clock: Clock,
): StateResult {
  const current = state.proposals.find((p) => p.id === id);
  if (!current) return { ok: false, error: `Proposal ${id} does not exist.` };
  if (current.status !== "Draft") {
    return { ok: false, error: "Only drafts can be edited. Move it back to Draft first." };
  }
  return {
    ok: true,
    state: {
      ...state,
      proposals: state.proposals.map((p) =>
        p.id === id ? { ...p, ...input, updatedAt: clock.now } : p,
      ),
    },
  };
}

function applyTransition(
  state: AppState,
  id: number,
  to: ProposalStatus,
  clock: Clock,
  note: string,
): StateResult {
  const current = state.proposals.find((p) => p.id === id);
  if (!current) return { ok: false, error: `Proposal ${id} does not exist.` };
  const check = checkTransition(current, to);
  if (!check.ok) return check;
  const updated: Proposal = {
    ...current,
    status: to,
    updatedAt: clock.now,
    history: [...current.history, { at: clock.now, from: current.status, to, note }],
  };
  const action =
    to === "Approved"
      ? `Approval recorded for “${current.action}”. No external action was performed.`
      : `Proposal “${current.action}” moved from ${current.status} to ${to}.`;
  return {
    ok: true,
    state: {
      ...state,
      proposals: state.proposals.map((p) => (p.id === id ? updated : p)),
      actionLog: [
        logEntry(clock, updated, action, to === "Approved" ? "Approved — not executed" : to),
        ...state.actionLog,
      ],
    },
  };
}

/**
 * Moves a proposal between statuses. It can never approve: approval exists only through
 * approveProposals, which checks the owner's exact typed confirmation.
 */
export function transitionProposal(
  state: AppState,
  id: number,
  to: ProposalStatus,
  clock: Clock,
  note: string,
): StateResult {
  if (to === "Approved") {
    return { ok: false, error: "Approval needs the exact typed confirmation." };
  }
  return applyTransition(state, id, to, clock, note);
}

/** Records approval for exactly the selected proposals, and only on an exact typed match. */
export function approveProposals(
  state: AppState,
  input: string,
  selectedIds: number[],
  clock: Clock,
): { ok: true; state: AppState; ids: number[] } | { ok: false; error: string } {
  const validation = validateApproval(input, selectedIds, state.proposals);
  if (!validation.ok) return validation;
  let next = state;
  for (const id of validation.ids) {
    const result = applyTransition(next, id, "Approved", clock, `Owner typed “${input}”.`);
    if (!result.ok) return result;
    next = result.state;
  }
  return { ok: true, state: next, ids: validation.ids };
}