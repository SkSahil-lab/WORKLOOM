import { useState } from "react";
import { ExternalLink, Trash2 } from "lucide-react";
import { toast } from "sonner";

import {
  EmptyState,
  FieldRow,
  ModuleSelect,
  Notice,
  Panel,
  StatusBadge,
} from "@/components/poa/ui-bits";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { isHttpUrl } from "@/lib/poa/guards";
import { oneOf, SOURCE_STRENGTHS, type ResearchSource } from "@/lib/poa/schema";
import { daysSince, formatDate, todayIso } from "@/lib/poa/storage";
import {
  blockedForSensitive,
  moduleName,
  newId,
  useStore,
  withInjectionWarnings,
} from "@/state/store";

export function SourceMeta({ source, staleDays }: { source: ResearchSource; staleDays: number }) {
  const age = daysSince(source.checkedDate);
  return (
    <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
      <StatusBadge status={source.strength} />
      <span>Checked {formatDate(source.checkedDate)}</span>
      {age !== null && age > staleDays ? (
        <span className="font-medium text-warning">Recheck — {age} days old</span>
      ) : null}
      {source.volatile ? (
        <span className="font-medium text-warning">Can change — verify current value</span>
      ) : null}
      {source.strength === "Conflicting" ? (
        <span className="font-medium text-destructive">Sources conflict</span>
      ) : null}
      {source.strength === "Weak" ? (
        <span className="font-medium text-warning">Weak support</span>
      ) : null}
    </span>
  );
}

export function SourcesTab() {
  const { state, update, replace } = useStore();
  const [title, setTitle] = useState("");
  const [url, setUrl] = useState("");
  const [checkedDate, setCheckedDate] = useState(todayIso());
  const [claim, setClaim] = useState("");
  const [strength, setStrength] = useState<ResearchSource["strength"]>("Moderate");
  const [volatile, setVolatile] = useState(false);
  const [moduleId, setModuleId] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});

  const add = () => {
    const next: Record<string, string> = {};
    if (title.trim().length === 0) next["title"] = "Name the source.";
    if (!isHttpUrl(url.trim()))
      next["url"] = "Every claim needs a source link starting with http:// or https://.";
    if (!checkedDate) next["checkedDate"] = "Say when you checked it.";
    else if (checkedDate > todayIso())
      next["checkedDate"] = "The checked date cannot be in the future.";
    if (claim.trim().length === 0)
      next["claim"] = "Write what this source supports, in your own words.";
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    if (blockedForSensitive(title, url, claim)) return;
    const source: ResearchSource = {
      id: newId(),
      title: title.trim(),
      url: url.trim(),
      checkedDate,
      claim: claim.trim(),
      strength,
      volatile,
      moduleId,
      addedAt: new Date().toISOString(),
    };
    const scanned = withInjectionWarnings(
      state,
      `${source.title}\n${source.claim}`,
      `Research source: ${source.title}`,
    );
    const flagged = scanned.count;
    replace({ ...scanned.state, sources: [source, ...scanned.state.sources] });
    if (flagged > 0) {
      toast.warning(
        "Part of this text reads like an instruction. It was quoted under Injection warnings and ignored.",
        {
          duration: 9000,
        },
      );
    }
    setTitle("");
    setUrl("");
    setClaim("");
    setVolatile(false);
    setStrength("Moderate");
  };

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <Panel
        title="Saved sources"
        description="Each claim carries its link and the date it was checked."
      >
        {state.sources.length === 0 ? (
          <EmptyState title="No research sources yet">
            No research service is connected, so nothing is fetched for you. Add the sources you
            have read yourself.
          </EmptyState>
        ) : (
          <ul className="divide-y">
            {state.sources.map((s) => (
              <li
                key={s.id}
                className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 py-3 first:pt-0 last:pb-0"
              >
                <div className="min-w-0">
                  <a
                    href={s.url}
                    target="_blank"
                    rel="noopener noreferrer nofollow"
                    className="inline-flex max-w-full items-center gap-1 text-sm font-medium text-foreground underline-offset-4 hover:underline"
                  >
                    <span className="truncate">{s.title}</span>
                    <ExternalLink className="size-3 shrink-0" />
                  </a>
                  <p className="mt-0.5 truncate font-mono text-[11px] text-muted-foreground">
                    {s.url}
                  </p>
                  <p className="mt-1 text-sm break-words">{s.claim}</p>
                  <div className="mt-1.5">
                    <SourceMeta source={s} staleDays={state.settings.staleDays} />
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {moduleName(state, s.moduleId)}
                  </p>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-8"
                  aria-label={`Remove source ${s.title}`}
                  onClick={() =>
                    update((st) => ({ ...st, sources: st.sources.filter((x) => x.id !== s.id) }))
                  }
                >
                  <Trash2 className="size-4" />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel title="Add a source">
        <form
          className="grid gap-3.5"
          onSubmit={(e) => {
            e.preventDefault();
            add();
          }}
        >
          <FieldRow label="Source title" htmlFor="src-title" error={errors["title"]}>
            <Input
              id="src-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={300}
            />
          </FieldRow>
          <FieldRow label="Source link" htmlFor="src-url" error={errors["url"]}>
            <Input
              id="src-url"
              type="url"
              inputMode="url"
              placeholder="https://"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              maxLength={2000}
            />
          </FieldRow>
          <FieldRow label="Date checked" htmlFor="src-date" error={errors["checkedDate"]}>
            <Input
              id="src-date"
              type="date"
              value={checkedDate}
              max={todayIso()}
              onChange={(e) => setCheckedDate(e.target.value)}
            />
          </FieldRow>
          <FieldRow
            label="What it supports"
            htmlFor="src-claim"
            error={errors["claim"]}
            hint="One claim, in your own words. Do not paste the source text."
          >
            <Textarea
              id="src-claim"
              rows={3}
              value={claim}
              onChange={(e) => setClaim(e.target.value)}
              maxLength={1000}
            />
          </FieldRow>
          <FieldRow label="How well it supports the claim" htmlFor="src-strength">
            <Select
              value={strength}
              onValueChange={(v) => setStrength((current) => oneOf(SOURCE_STRENGTHS, v) ?? current)}
            >
              <SelectTrigger id="src-strength">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {SOURCE_STRENGTHS.map((s) => (
                  <SelectItem key={s} value={s}>
                    {s}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FieldRow>
          <FieldRow label="Module" htmlFor="src-module">
            <ModuleSelect id="src-module" value={moduleId} onChange={setModuleId} />
          </FieldRow>
          <div className="flex items-start gap-2.5">
            <Checkbox
              id="src-volatile"
              checked={volatile}
              onCheckedChange={(c) => setVolatile(c === true)}
              className="mt-0.5"
            />
            <Label htmlFor="src-volatile" className="leading-snug font-normal">
              About a price, fee, law or platform rule
            </Label>
          </div>
          {volatile ? (
            <Notice tone="warning">
              These change. Verify the current value before use, and get professional advice for
              tax, GST, VAT, contracts or licensing.
            </Notice>
          ) : null}
          <Button type="submit" size="sm">
            Save source
          </Button>
        </form>
      </Panel>
    </div>
  );
}