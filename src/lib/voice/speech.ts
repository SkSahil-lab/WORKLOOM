/**
 * Voice input, using only what the browser itself provides. This file never sends audio or text
 * anywhere and never submits anything: a session only hands words back to the caller, which puts
 * them in an editable box. The browser's own speech service may use the internet.
 */

export type RecognitionResultEvent = {
  results: ArrayLike<ArrayLike<{ transcript: string }>>;
};

export type RecognitionLike = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: RecognitionResultEvent) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};
export type RecognitionCtor = new () => RecognitionLike;

function isCtor(value: unknown): value is RecognitionCtor {
  return typeof value === "function";
}

/** The browser's speech recogniser, or null when this browser has none. */
export function recognitionCtor(win: unknown): RecognitionCtor | null {
  if (typeof win !== "object" || win === null) return null;
  const bag = win as Record<string, unknown>;
  const found = bag["SpeechRecognition"] ?? bag["webkitSpeechRecognition"];
  return isCtor(found) ? found : null;
}

/** What was already typed, then what was spoken, kept within the field's limit. */
export function mergeTranscript(base: string, spoken: string, max: number): string {
  const said = spoken.replace(/\s+/g, " ").trim();
  if (said.length === 0) return base;
  const head = base.trimEnd();
  return (head.length > 0 ? `${head} ${said}` : said).slice(0, max);
}

export function speechErrorMessage(code: string): string {
  switch (code) {
    case "not-allowed":
    case "service-not-allowed":
      return "The microphone is blocked for this site. Allow it in the browser’s site settings, or type instead.";
    case "no-speech":
      return "Nothing was heard. Tap the microphone and try again, or type instead.";
    case "audio-capture":
      return "No microphone was found. Type instead.";
    case "network":
      return "The browser’s speech service could not be reached. It may need internet. Type instead.";
    case "language-not-supported":
      return "The browser’s speech service does not support this language. Type instead.";
    default:
      return "Voice input stopped unexpectedly. What you typed is unchanged; type instead or try again.";
  }
}

export type VoiceEnd = "finished" | "cancelled" | "error";
export type VoiceSession = { stop: () => void; cancel: () => void };

/**
 * One push-to-talk session. It reports the words heard so far and how it ended, and does
 * nothing else: there is no callback that submits, saves or runs anything.
 */
export function startVoiceSession(
  Ctor: RecognitionCtor,
  handlers: {
    lang: string;
    onTranscript: (spoken: string) => void;
    onEnd: (how: VoiceEnd, message: string) => void;
  },
): VoiceSession {
  const recognition = new Ctor();
  let cancelled = false;
  let failure = "";
  let ended = false;
  recognition.lang = handlers.lang;
  // One utterance per press: listening stops by itself after a pause, never runs in the background.
  recognition.continuous = false;
  recognition.interimResults = true;
  recognition.onresult = (event) => {
    if (cancelled || ended) return;
    const parts: string[] = [];
    for (let i = 0; i < event.results.length; i += 1) {
      const best = event.results[i]?.[0];
      if (best) parts.push(best.transcript);
    }
    handlers.onTranscript(parts.join(" "));
  };
  recognition.onerror = (event) => {
    // "aborted" is our own cancel; it is not a fault.
    if (event.error !== "aborted") failure = speechErrorMessage(event.error);
  };
  recognition.onend = () => {
    if (ended) return;
    ended = true;
    if (cancelled) handlers.onEnd("cancelled", "");
    else if (failure) handlers.onEnd("error", failure);
    else handlers.onEnd("finished", "");
  };
  try {
    recognition.start();
  } catch {
    ended = true;
    handlers.onEnd("error", speechErrorMessage("start-failed"));
  }
  return {
    stop: () => {
      if (!ended) recognition.stop();
    },
    cancel: () => {
      if (ended) return;
      cancelled = true;
      recognition.abort();
    },
  };
}

export const SPEAK_MAX = 4000;

type SynthLike = { speak: (utterance: unknown) => void; cancel: () => void };

function synthParts(win: unknown): {
  synth: SynthLike;
  Utterance: new (text: string) => { onend: unknown; onerror: unknown };
} | null {
  if (typeof win !== "object" || win === null) return null;
  const bag = win as Record<string, unknown>;
  const synth = bag["speechSynthesis"];
  const Utterance = bag["SpeechSynthesisUtterance"];
  if (typeof synth !== "object" || synth === null || typeof Utterance !== "function") return null;
  return {
    synth: synth as SynthLike,
    Utterance: Utterance as new (text: string) => { onend: unknown; onerror: unknown },
  };
}

export function canSpeak(win: unknown): boolean {
  return synthParts(win) !== null;
}

/** Reads text aloud with the browser's own voice. Only ever called from a button press. */
export function speak(win: unknown, text: string, onDone: () => void): boolean {
  const parts = synthParts(win);
  const clean = text.trim().slice(0, SPEAK_MAX);
  if (!parts || clean.length === 0) return false;
  parts.synth.cancel();
  const utterance = new parts.Utterance(clean);
  utterance.onend = onDone;
  utterance.onerror = onDone;
  parts.synth.speak(utterance);
  return true;
}

export function stopSpeaking(win: unknown): void {
  synthParts(win)?.synth.cancel();
}