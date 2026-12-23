/**
 * The dashboard composer. There is no AI here: `suggest` is plain keyword matching that only
 * proposes which of two buttons fits, and the owner presses the button. Captured text can only
 * become a task; it can never approve, submit, run or send anything, however it is worded and
 * whether it was typed or spoken.
 */
import { sensitiveMessage } from "./guards";
import type { AppState } from "./schema";
import { addTask } from "./tasks";

export const CAPTURE_MAX = 300;

const TASK_LEAD =
  /^(?:please\s+)?(?:add (?:a )?task(?: to)?|new task|task|todo|to-do|remind me to|remember to|note)\s*[:,-]?\s+/i;
const ASK_LEAD =
  /^(?:ask|research|draft|summari[sz]e|plan|review|explain|compare|brainstorm|write)\b/i;
const CONSEQUENTIAL =
  /\b(?:send|sending|email|e-mail|post|posting|publish|publishing|pay|paying|payment|charge|refund|delete|deleting|remove|deploy|go live|launch|transfer|submit|buy|purchase|cancel)\b/i;

export type Suggestion = {
  kind: "task" | "workbench";
  /** The text with a leading "add task" or similar removed. */
  text: string;
  needsApproval: boolean;
  reason: string;
};

/** Local keyword matching only. It reads the words; it does not understand them. */
export function suggest(input: string): Suggestion | null {
  const raw = input.replace(/\s+/g, " ").trim();
  if (raw.length === 0) return null;
  const consequential = CONSEQUENTIAL.test(raw);
  if (TASK_LEAD.test(raw)) {
    return {
      kind: "task",
      text: raw.replace(TASK_LEAD, "").trim() || raw,
      needsApproval: consequential,
      reason: "starts like a task",
    };
  }
  if (ASK_LEAD.test(raw) || raw.endsWith("?")) {
    return {
      kind: "workbench",
      text: raw,
      needsApproval: false,
      reason: raw.endsWith("?") ? "reads like a question" : "starts like a request for an AI",
    };
  }
  return {
    kind: "task",
    text: raw,
    needsApproval: consequential,
    reason: consequential ? "mentions sending, posting, paying or deleting" : "no keyword matched",
  };
}

type Clock = { now: string; newId: () => string };
export type CaptureResult = { ok: true; state: AppState } | { ok: false; error: string };

/**
 * Adds one task from captured text. Nothing else in the records changes: no proposal is
 * created, moved or approved. A task marked "needs approval" cannot be completed until a
 * proposal the owner writes has their typed approval.
 */
export function captureTask(
  state: AppState,
  input: { text: string; needsApproval: boolean },
  clock: Clock,
): CaptureResult {
  const title = input.text.replace(/\s+/g, " ").trim().slice(0, CAPTURE_MAX);
  if (title.length === 0) return { ok: false, error: "Type or dictate something first." };
  const sensitive = sensitiveMessage([title]);
  if (sensitive) return { ok: false, error: sensitive };
  return {
    ok: true,
    state: addTask(
      state,
      { title, moduleId: "", dueDate: "", needsApproval: input.needsApproval },
      clock,
    ),
  };
}