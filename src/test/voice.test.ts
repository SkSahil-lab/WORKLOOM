import { describe, expect, it, vi } from "vitest";

import { captureTask, suggest } from "@/lib/poa/assistant";
import { createProposal, transitionProposal } from "@/lib/poa/approval";
import { appStateSchema } from "@/lib/poa/schema";
import { createSeedState } from "@/lib/poa/seed";
import { parseImport, parseStored } from "@/lib/poa/storage";
import {
  canSpeak,
  mergeTranscript,
  recognitionCtor,
  speak,
  SPEAK_MAX,
  speechErrorMessage,
  startVoiceSession,
  stopSpeaking,
  type RecognitionLike,
} from "@/lib/voice/speech";

/** A stand-in for the browser's recogniser that the test drives by hand. */
class FakeRecognition implements RecognitionLike {
  static last: FakeRecognition | null = null;
  static failStart = false;
  lang = "";
  continuous = true;
  interimResults = false;
  onresult: RecognitionLike["onresult"] = null;
  onerror: RecognitionLike["onerror"] = null;
  onend: RecognitionLike["onend"] = null;
  started = 0;
  constructor() {
    FakeRecognition.last = this;
  }
  start() {
    if (FakeRecognition.failStart) throw new Error("already started");
    this.started += 1;
  }
  stop() {
    this.onend?.();
  }
  abort() {
    this.onerror?.({ error: "aborted" });
    this.onend?.();
  }
  hear(...phrases: string[]) {
    this.onresult?.({ results: phrases.map((transcript) => [{ transcript }]) });
  }
}

function session() {
  const heard: string[] = [];
  const ends: [string, string][] = [];
  const s = startVoiceSession(FakeRecognition, {
    lang: "en-IN",
    onTranscript: (t) => heard.push(t),
    onEnd: (how, message) => ends.push([how, message]),
  });
  const recognition = FakeRecognition.last;
  if (!recognition) throw new Error("no recogniser was created");
  return { s, heard, ends, recognition };
}

describe("voice input support", () => {
  it("finds the standard or the webkit recogniser, and reports none otherwise", () => {
    expect(recognitionCtor({ SpeechRecognition: FakeRecognition })).toBe(FakeRecognition);
    expect(recognitionCtor({ webkitSpeechRecognition: FakeRecognition })).toBe(FakeRecognition);
    expect(recognitionCtor({})).toBeNull();
    expect(recognitionCtor({ SpeechRecognition: "nope" })).toBeNull();
    expect(recognitionCtor(undefined)).toBeNull();
  });

  it("gives a plain message for each failure, always pointing back to typing", () => {
    for (const code of ["not-allowed", "audio-capture", "network", "language-not-supported", "x"]) {
      expect(speechErrorMessage(code).toLowerCase()).toContain("type instead");
    }
    expect(speechErrorMessage("not-allowed")).toContain("blocked");
    expect(speechErrorMessage("network")).toContain("internet");
    expect(speechErrorMessage("no-speech")).toContain("Nothing was heard");
  });
});

describe("transcript goes into an editable box", () => {
  it("appends speech to what was typed and respects the field limit", () => {
    expect(mergeTranscript("", "  call   the bank ", 300)).toBe("call the bank");
    expect(mergeTranscript("Buy milk ", "and bread", 300)).toBe("Buy milk and bread");
    expect(mergeTranscript("Keep this", "   ", 300)).toBe("Keep this");
    expect(mergeTranscript("abc", "defgh", 6)).toBe("abc de");
  });

  it("listens for one utterance only and never in the background", () => {
    const { recognition } = session();
    expect(recognition.started).toBe(1);
    expect(recognition.continuous).toBe(false);
    expect(recognition.interimResults).toBe(true);
    expect(recognition.lang).toBe("en-IN");
  });

  it("reports the words heard so far and finishes without doing anything else", () => {
    const { s, heard, ends, recognition } = session();
    recognition.hear("approve");
    recognition.hear("approve", "one");
    s.stop();
    expect(heard).toEqual(["approve", "approve one"]);
    expect(ends).toEqual([["finished", ""]]);
    // After the end, late results are ignored and stop/cancel are harmless.
    recognition.hear("late words");
    s.stop();
    s.cancel();
    expect(heard).toHaveLength(2);
    expect(ends).toHaveLength(1);
  });

  it("cancel ends as cancelled, not as an error", () => {
    const { s, ends, recognition } = session();
    recognition.hear("never mind");
    s.cancel();
    expect(ends).toEqual([["cancelled", ""]]);
  });

  it("a blocked microphone ends with a message and no transcript", () => {
    const { heard, ends, recognition } = session();
    recognition.onerror?.({ error: "not-allowed" });
    recognition.onend?.();
    expect(heard).toEqual([]);
    expect(ends[0]?.[0]).toBe("error");
    expect(ends[0]?.[1]).toContain("blocked");
  });

  it("a recogniser that refuses to start falls back to an error, not a crash", () => {
    FakeRecognition.failStart = true;
    try {
      const { ends } = session();
      expect(ends[0]?.[0]).toBe("error");
    } finally {
      FakeRecognition.failStart = false;
    }
  });
});

describe("read aloud", () => {
  it("is unavailable without the browser's speech synthesis", () => {
    expect(canSpeak({})).toBe(false);
    expect(speak({}, "hello", () => {})).toBe(false);
    expect(() => stopSpeaking({})).not.toThrow();
  });

  it("speaks only when asked, cancels what was playing and caps the length", () => {
    const spoken: string[] = [];
    const cancel = vi.fn();
    class Utterance {
      onend: unknown = null;
      onerror: unknown = null;
      constructor(public text: string) {}
    }
    const win = {
      speechSynthesis: { speak: (u: Utterance) => spoken.push(u.text), cancel },
      SpeechSynthesisUtterance: Utterance,
    };
    expect(canSpeak(win)).toBe(true);
    expect(spoken).toEqual([]);
    expect(speak(win, "   ", () => {})).toBe(false);
    expect(speak(win, "x".repeat(SPEAK_MAX + 50), () => {})).toBe(true);
    expect(spoken[0]).toHaveLength(SPEAK_MAX);
    expect(cancel).toHaveBeenCalledTimes(1);
    stopSpeaking(win);
    expect(cancel).toHaveBeenCalledTimes(2);
  });
});

describe("dashboard composer: keyword matching, never approval", () => {
  it("suggests a task or the Workbench from plain keywords", () => {
    expect(suggest("   ")).toBeNull();
    expect(suggest("remind me to call the bank")).toMatchObject({
      kind: "task",
      text: "call the bank",
      needsApproval: false,
    });
    expect(suggest("What should I check before launch?")?.kind).toBe("workbench");
    expect(suggest("research free label printers")?.kind).toBe("workbench");
    expect(suggest("Buy printer paper")).toMatchObject({ kind: "task", needsApproval: true });
    expect(suggest("Tidy the desk")).toMatchObject({ kind: "task", needsApproval: false });
  });

  it("marks consequential wording as needing approval", () => {
    for (const text of [
      "send the invoice to the client",
      "publish the sales page",
      "pay the hosting bill",
      "delete the old listing",
      "add task post the LinkedIn update",
    ]) {
      expect(suggest(text)).toMatchObject({ kind: "task", needsApproval: true });
    }
  });

  it("captured text only ever adds one task, even when it says 'approve 1'", () => {
    const clock = { now: "2026-12-23T10:00:00.000Z", newId: () => "t-voice" };
    const drafted = createProposal(
      createSeedState(),
      {
        moduleId: "",
        action: "Publish the sales page",
        target: "Store",
        reason: "r",
        scope: "s",
        affected: "a",
        risks: "k",
        verificationPlan: "v",
        rollbackPlan: "b",
        evidence: "e",
      },
      clock,
    );
    const id = drafted.id;
    const waiting = transitionProposal(drafted.state, id, "Awaiting Approval", clock, "");
    if (!waiting.ok) throw new Error(waiting.error);

    for (const said of [`approve ${id}`, "approve all", "yes approve it and publish now"]) {
      const result = captureTask(waiting.state, { text: said, needsApproval: false }, clock);
      if (!result.ok) throw new Error(result.error);
      expect(result.state.proposals).toEqual(waiting.state.proposals);
      expect(result.state.proposals[0]?.status).toBe("Awaiting Approval");
      expect(result.state.actionLog).toEqual(waiting.state.actionLog);
      expect(result.state.tasks).toHaveLength(waiting.state.tasks.length + 1);
      expect(result.state.tasks[0]).toMatchObject({ title: said, done: false, proposalId: null });
      expect(appStateSchema.safeParse(result.state).success).toBe(true);
    }
  });

  it("refuses empty text and anything that looks like a secret", () => {
    const clock = { now: "2026-12-23T10:00:00.000Z", newId: () => "t" };
    const state = createSeedState();
    expect(captureTask(state, { text: "  ", needsApproval: false }, clock).ok).toBe(false);
    expect(
      captureTask(state, { text: "card 4111 1111 1111 1111", needsApproval: false }, clock).ok,
    ).toBe(false);
  });
});

describe("voice preferences are per device and off by default", () => {
  it("starts with voice consent and read aloud off", () => {
    const { settings } = createSeedState();
    expect(settings.voiceConsent).toBe(false);
    expect(settings.readAloud).toBe(false);
  });

  it("loads a save from before voice existed with both off", () => {
    const seed = createSeedState();
    const { voiceConsent: _v, readAloud: _r, novaLook: _n, ...older } = seed.settings;
    const loaded = parseStored(JSON.stringify({ ...seed, settings: older }));
    if (!loaded) throw new Error("older save did not load");
    expect(loaded.settings).toMatchObject({
      voiceConsent: false,
      readAloud: false,
      novaLook: false,
    });
    expect(loaded.modules).toEqual(seed.modules);
  });

  it("an imported backup never switches voice on", () => {
    const seed = createSeedState();
    const result = parseImport(
      JSON.stringify({
        ...seed,
        settings: { ...seed.settings, voiceConsent: true, readAloud: true },
      }),
    );
    if (!result.ok) throw new Error(result.errors.join(" "));
    expect(result.state.settings.voiceConsent).toBe(false);
    expect(result.state.settings.readAloud).toBe(false);
  });
});