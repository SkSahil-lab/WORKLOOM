import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Mic, Square, Volume2, VolumeX, X } from "lucide-react";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  canSpeak,
  mergeTranscript,
  recognitionCtor,
  speak,
  startVoiceSession,
  stopSpeaking,
  type VoiceSession,
} from "@/lib/voice/speech";
import { cn } from "@/lib/utils";
import { useStore } from "@/state/store";

export const VOICE_NOTICE =
  "Your browser turns speech into text, not WORKLOOM. In Chrome and many other browsers the audio goes to the browser maker’s speech service, so it may need internet and is not private to this device. WORKLOOM does not record, keep or send audio.";

/**
 * A text box with a microphone beside it. Speech only fills the box: the words stay editable
 * and nothing is submitted until the owner presses the form's own button.
 */
export function VoiceField({
  value,
  onChange,
  maxLength,
  label,
  children,
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  maxLength: number;
  /** What the box is for, used in the button's spoken name. */
  label: string;
  children: ReactNode;
  className?: string;
}) {
  const { state, update } = useStore();
  const [supported, setSupported] = useState<boolean | null>(null);
  const [listening, setListening] = useState(false);
  const [message, setMessage] = useState("");
  const [asking, setAsking] = useState(false);
  const session = useRef<VoiceSession | null>(null);
  const base = useRef("");
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  useEffect(() => {
    setSupported(recognitionCtor(window) !== null);
    return () => session.current?.cancel();
  }, []);

  const begin = useCallback(() => {
    const Ctor = recognitionCtor(window);
    if (!Ctor) {
      setMessage("Voice input is not available in this browser. Type instead.");
      return;
    }
    base.current = value;
    setMessage("");
    setListening(true);
    session.current = startVoiceSession(Ctor, {
      lang: navigator.language || "en-IN",
      onTranscript: (spoken) =>
        onChangeRef.current(mergeTranscript(base.current, spoken, maxLength)),
      onEnd: (how, problem) => {
        session.current = null;
        setListening(false);
        if (how === "cancelled") {
          onChangeRef.current(base.current);
          setMessage("Cancelled. The box is as it was.");
        } else if (how === "error") {
          setMessage(problem);
        } else {
          setMessage("Check the words, edit if needed, then press the button yourself.");
        }
      },
    });
  }, [value, maxLength]);

  const press = () => {
    if (listening) return void session.current?.stop();
    if (supported === false) {
      setMessage("Voice input is not available in this browser. Type instead.");
      return;
    }
    if (!state.settings.voiceConsent) return setAsking(true);
    begin();
  };

  return (
    <div className={cn("grid gap-1.5", className)}>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
        {children}
        <div className="flex shrink-0 gap-1.5">
          <Button
            type="button"
            size="icon"
            variant={listening ? "default" : "outline"}
            aria-pressed={listening}
            aria-label={listening ? `Stop dictating: ${label}` : `Dictate: ${label}`}
            title={listening ? "Stop" : "Dictate"}
            onClick={press}
            className={cn("size-12 md:size-10", listening && "animate-beacon shadow-glow")}
          >
            {listening ? <Square /> : <Mic />}
          </Button>
          {listening ? (
            <Button
              type="button"
              size="icon"
              variant="ghost"
              aria-label={`Cancel dictation: ${label}`}
              title="Cancel"
              onClick={() => session.current?.cancel()}
              className="size-12 md:size-10"
            >
              <X />
            </Button>
          ) : null}
        </div>
      </div>
      <p
        role="status"
        className={cn(
          "text-xs leading-snug empty:hidden",
          listening ? "font-medium text-primary-ink" : "text-muted-foreground",
        )}
      >
        {listening
          ? "Listening… speak, then tap Stop. Nothing is sent or saved until you press the button."
          : message}
      </p>
      <AlertDialog open={asking} onOpenChange={setAsking}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Use the microphone?</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="grid gap-2 text-sm text-muted-foreground">
                <p>{VOICE_NOTICE}</p>
                <p>
                  The words appear in the box for you to check and edit. Voice never submits,
                  approves or runs anything. You can switch this off again in Settings.
                </p>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Not now</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                update((s) => ({ ...s, settings: { ...s.settings, voiceConsent: true } }));
                begin();
              }}
            >
              Use voice
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

/** Shown only when the owner switched it on in Settings and the browser can speak. */
export function ReadAloudButton({ text }: { text: string }) {
  const { state } = useStore();
  const [able, setAble] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  useEffect(() => {
    setAble(canSpeak(window));
    return () => stopSpeaking(window);
  }, []);
  // A changed text stops the old reading rather than carrying on with something no longer shown.
  useEffect(() => {
    stopSpeaking(window);
    setSpeaking(false);
  }, [text]);
  if (!state.settings.readAloud || !able || text.trim().length === 0) return null;
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      aria-pressed={speaking}
      onClick={() => {
        if (speaking) {
          stopSpeaking(window);
          setSpeaking(false);
          return;
        }
        setSpeaking(speak(window, text, () => setSpeaking(false)));
      }}
    >
      {speaking ? <VolumeX /> : <Volume2 />}
      {speaking ? "Stop reading" : "Read aloud"}
    </Button>
  );
}