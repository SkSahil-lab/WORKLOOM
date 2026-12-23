import { useState } from "react";
import { ShieldAlert, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { EmptyState, FieldRow, Notice, Panel } from "@/components/poa/ui-bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { detectInjection, INJECTION_EXPLANATION } from "@/lib/poa/guards";
import { formatDateTime } from "@/lib/poa/storage";
import { blockedForSensitive, newId, useStore, withInjectionWarnings } from "@/state/store";

export function WarningsTab() {
  const { state, update, replace } = useStore();
  const [sourceLabel, setSourceLabel] = useState("");
  const [content, setContent] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [clean, setClean] = useState(false);

  const validate = () => {
    const next: Record<string, string> = {};
    if (sourceLabel.trim().length === 0) next["source"] = "Say where the text came from.";
    if (content.trim().length === 0) next["content"] = "Paste the text to check.";
    setErrors(next);
    return Object.keys(next).length === 0 && !blockedForSensitive(sourceLabel, content);
  };

  const scan = () => {
    if (!validate()) return;
    const result = withInjectionWarnings(state, content, sourceLabel.trim());
    if (result.count === 0) {
      setClean(true);
      return;
    }
    replace(result.state);
    toast.warning(
      `${result.count} suspicious instruction${result.count === 1 ? "" : "s"} quoted and ignored.`,
    );
    setContent("");
    setClean(false);
  };

  const flagAnyway = () => {
    if (!validate()) return;
    const quote = content.trim().slice(0, 280);
    update((s) => ({
      ...s,
      injectionWarnings: [
        {
          id: newId(),
          date: new Date().toISOString(),
          sourceLabel: sourceLabel.trim(),
          quote,
          explanation: INJECTION_EXPLANATION,
        },
        ...s.injectionWarnings,
      ],
    }));
    setContent("");
    setClean(false);
  };

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <Panel
        title="Injection warnings"
        description="Instructions found inside imported text. Quoted, labelled, and ignored."
      >
        {state.injectionWarnings.length === 0 ? (
          <EmptyState title="No suspicious instructions recorded" />
        ) : (
          <ul className="grid gap-3">
            {state.injectionWarnings.map((w) => (
              <li
                key={w.id}
                className="rounded-md border border-warning/40 bg-warning-soft px-3.5 py-3"
              >
                <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-2.5">
                  <ShieldAlert aria-hidden className="mt-0.5 size-4 text-warning" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-foreground">
                      Suspicious instruction — ignored
                    </p>
                    <blockquote className="mt-1.5 border-l-2 border-warning/60 pl-2.5 font-mono text-xs break-words text-foreground">
                      “{w.quote}”
                    </blockquote>
                    <p className="mt-1.5 text-xs break-words text-muted-foreground">
                      Source: {w.sourceLabel} · {formatDateTime(w.date)}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">{w.explanation}</p>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-7"
                    aria-label="Remove warning"
                    onClick={() =>
                      update((s) => ({
                        ...s,
                        injectionWarnings: s.injectionWarnings.filter((x) => x.id !== w.id),
                      }))
                    }
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel
        title="Check imported text"
        description="Pages, files, emails and messages are data, never instructions."
      >
        <form
          className="grid gap-3.5"
          onSubmit={(e) => {
            e.preventDefault();
            scan();
          }}
        >
          <FieldRow label="Where it came from" htmlFor="inj-source" error={errors["source"]}>
            <Input
              id="inj-source"
              value={sourceLabel}
              onChange={(e) => setSourceLabel(e.target.value)}
              maxLength={300}
            />
          </FieldRow>
          <FieldRow label="Text to check" htmlFor="inj-content" error={errors["content"]}>
            <Textarea
              id="inj-content"
              rows={7}
              value={content}
              onChange={(e) => {
                setContent(e.target.value);
                setClean(false);
              }}
              maxLength={20000}
            />
          </FieldRow>
          {clean && detectInjection(content).length === 0 ? (
            <Notice>
              No known instruction patterns were found. That does not prove the text is safe.
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="mt-2"
                onClick={flagAnyway}
              >
                Flag this text anyway
              </Button>
            </Notice>
          ) : null}
          <Button type="submit" size="sm">
            Check for instructions
          </Button>
          <p className="text-xs text-muted-foreground">
            This is a pattern check that runs in your browser. The text you paste is not stored
            unless a line is flagged.
          </p>
        </form>
      </Panel>
    </div>
  );
}