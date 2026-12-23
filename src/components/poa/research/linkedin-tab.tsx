import { useState } from "react";
import { toast } from "sonner";

import { SourceMeta } from "@/components/poa/research/sources-tab";
import { EmptyState, FieldRow, Notice, Panel } from "@/components/poa/ui-bits";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  buildLinkedInDrafts,
  buildLinkedInEvidence,
  formatForRotation,
  sourcesRequired,
} from "@/lib/poa/linkedin";
import { oneOf, LINKEDIN_FORMATS, type Draft, type LinkedInFormat } from "@/lib/poa/schema";
import { blockedForSensitive, newId, useStore, withInjectionWarnings } from "@/state/store";

export function LinkedInTab({ onPrepared }: { onPrepared: () => void }) {
  const { state, update } = useStore();
  const rotationFormat = formatForRotation(state.settings.linkedinRotation);
  const [override, setOverride] = useState<LinkedInFormat | null>(null);
  const format = override ?? rotationFormat;
  const [topic, setTopic] = useState("");
  const [notes, setNotes] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const recent = [...state.sources]
    .sort((a, b) => b.checkedDate.localeCompare(a.checkedDate))
    .slice(0, 12);
  const linkedinModule = state.modules.find((m) => m.kind === "linkedin");

  const prepare = () => {
    const sources = recent.filter((s) => picked.includes(s.id));
    const next: Record<string, string> = {};
    if (topic.trim().length === 0) next["topic"] = "Say what the post is about.";
    if (notes.trim().length < 20)
      next["notes"] = "Write your own take or notes first. The drafts are built from your words.";
    if (sourcesRequired(format) && sources.length === 0) {
      next["sources"] = "Pick at least one source. This kind of post needs a source link.";
    }
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    if (blockedForSensitive(topic, notes)) return;

    const input = { format, topic, notes, sources };
    const now = new Date().toISOString();
    const drafts: Draft[] = buildLinkedInDrafts(input).map((d) => ({
      id: newId(),
      kind: "linkedin",
      provider: "",
      moduleId: linkedinModule?.id ?? "",
      label: d.label,
      title: d.title,
      body: d.body,
      evidence: buildLinkedInEvidence(input, state.settings.staleDays, newId),
      createdAt: now,
    }));
    update((s) => {
      const scanned = withInjectionWarnings(s, notes, "LinkedIn draft notes");
      return {
        ...scanned.state,
        drafts: [...drafts, ...scanned.state.drafts],
        settings: {
          ...scanned.state.settings,
          linkedinRotation: LINKEDIN_FORMATS.indexOf(format) + 1,
        },
      };
    });
    toast.success("Two drafts prepared with a claim check. Nothing was published.");
    setTopic("");
    setNotes("");
    setPicked([]);
    setOverride(null);
    onPrepared();
  };

  return (
    <div className="grid gap-5">
      <Notice>
        No AI model and no LinkedIn connection exist in this prototype. Drafts are laid out here
        from your own notes and saved sources, with bracketed lines left for you to write. Nothing
        is copied from another post, and nothing can be published from here.
      </Notice>
      <div className="grid gap-5 lg:grid-cols-2">
        <Panel
          title="Recent research sources"
          description={`Focus: ${state.settings.linkedinTopics || "Not set"}`}
        >
          {recent.length === 0 ? (
            <EmptyState title="No sources to draw on">
              Add sources under the Sources tab first.
            </EmptyState>
          ) : (
            <ul className="divide-y">
              {recent.map((s) => (
                <li
                  key={s.id}
                  className="grid grid-cols-[auto_minmax(0,1fr)] gap-3 py-2.5 first:pt-0 last:pb-0"
                >
                  <Checkbox
                    id={`pick-${s.id}`}
                    checked={picked.includes(s.id)}
                    onCheckedChange={(c) =>
                      setPicked((ids) =>
                        c === true ? [...ids, s.id] : ids.filter((id) => id !== s.id),
                      )
                    }
                    className="mt-0.5"
                  />
                  <div className="min-w-0">
                    <label
                      htmlFor={`pick-${s.id}`}
                      className="block text-sm font-medium break-words"
                    >
                      {s.title}
                    </label>
                    <p className="mt-0.5 text-sm break-words text-muted-foreground">{s.claim}</p>
                    <div className="mt-1">
                      <SourceMeta source={s} staleDays={state.settings.staleDays} />
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
          {errors["sources"] ? (
            <p role="alert" className="mt-3 text-xs font-medium text-destructive">
              {errors["sources"]}
            </p>
          ) : null}
        </Panel>

        <Panel title="Prepare a post">
          <form
            className="grid gap-3.5"
            onSubmit={(e) => {
              e.preventDefault();
              prepare();
            }}
          >
            <FieldRow
              label="Post type"
              htmlFor="li-format"
              hint={`Next in rotation: ${rotationFormat}. The rotation is ${LINKEDIN_FORMATS.join(" → ")}.`}
            >
              <Select
                value={format}
                onValueChange={(v) =>
                  setOverride((current) => oneOf(LINKEDIN_FORMATS, v) ?? current)
                }
              >
                <SelectTrigger id="li-format">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {LINKEDIN_FORMATS.map((f) => (
                    <SelectItem key={f} value={f}>
                      {f}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FieldRow>
            <FieldRow label="Topic" htmlFor="li-topic" error={errors["topic"]}>
              <Input
                id="li-topic"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                maxLength={200}
              />
            </FieldRow>
            <FieldRow
              label="My take and notes"
              htmlFor="li-notes"
              error={errors["notes"]}
              hint="Your own words only."
            >
              <Textarea
                id="li-notes"
                rows={6}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                maxLength={4000}
              />
            </FieldRow>
            <Button type="submit" size="sm">
              Prepare two drafts
            </Button>
          </form>
        </Panel>
      </div>
    </div>
  );
}