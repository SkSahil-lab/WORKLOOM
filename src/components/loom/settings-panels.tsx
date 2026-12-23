import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { KeyRound, Lock } from "lucide-react";
import { toast } from "sonner";

import { Chip, DemoBadge, Segmented, SourceStateChip } from "@/components/loom/bits";
import { ConfirmButton, FieldRow, Notice, Panel } from "@/components/poa/ui-bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { sourceConn, SOURCES } from "@/lib/loom/adapters";
import { defaultLoom } from "@/lib/loom/defaults";
import { BYOK_PROVIDERS, type ByokProvider } from "@/lib/loom/schema";
import { removeDemoData } from "@/lib/loom/sources";
import { withAudit } from "@/lib/loom/workflows";
import { oneOf, THEMES } from "@/lib/poa/schema";
import { blockedForSensitive, clock, useStore } from "@/state/store";

const THEME_OPTIONS = [
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
  { value: "system", label: "Match device" },
] as const;

export function ProfilePanel() {
  const { state, update } = useStore();
  const [name, setName] = useState(state.loom.prefs.displayName);
  return (
    <Panel title="Profile and theme" description="Kept in this browser only.">
      <div className="grid max-w-xl gap-4">
        <form
          className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (blockedForSensitive(name)) return;
            update((s) => ({
              ...s,
              loom: {
                ...s.loom,
                prefs: { ...s.loom.prefs, displayName: name.trim().slice(0, 60) },
              },
            }));
            toast.success("Name saved.");
          }}
        >
          <FieldRow
            label="What to call you"
            htmlFor="profile-name"
            hint="Used in the greeting. A first name is enough."
          >
            <Input
              id="profile-name"
              value={name}
              maxLength={60}
              onChange={(e) => setName(e.target.value)}
              autoComplete="given-name"
            />
          </FieldRow>
          <Button type="submit" variant="outline" className="mb-5">
            Save
          </Button>
        </form>
        <div className="grid gap-1.5">
          <p className="text-sm font-medium">Theme</p>
          <Segmented
            label="Theme"
            value={state.settings.theme}
            options={THEME_OPTIONS}
            onChange={(v) => {
              const theme = oneOf(THEMES, v);
              if (theme) update((s) => ({ ...s, settings: { ...s.settings, theme } }));
            }}
          />
          <p className="text-xs text-muted-foreground">
            Your choice is remembered on this device. “Match device” follows your phone or computer
            setting.
          </p>
        </div>
      </div>
    </Panel>
  );
}

const PROVIDERS: Record<ByokProvider, { label: string; models: string[]; note: string }> = {
  none: {
    label: "No AI provider (rule-based only)",
    models: [],
    note: "Everything in this demo works without a key: patterns, suggestions and reports are counting rules.",
  },
  openai: {
    label: "OpenAI",
    models: ["gpt-4o-mini", "gpt-4o", "o4-mini"],
    note: "Would use your own OpenAI key and be billed by OpenAI.",
  },
  anthropic: {
    label: "Anthropic",
    models: ["claude-haiku", "claude-sonnet", "claude-opus"],
    note: "Would use your own Anthropic key and be billed by Anthropic.",
  },
  gemini: {
    label: "Google Gemini",
    models: ["gemini-flash", "gemini-pro"],
    note: "Would use your own Google AI Studio key and be billed by Google.",
  },
  compatible: {
    label: "OpenAI-compatible endpoint",
    models: ["custom"],
    note: "Any service that speaks the same API, with its own key and address.",
  },
};

/** Bring-your-own-key, as a preference only. There is no field, anywhere, that accepts a key. */
export function ByokPanel() {
  const { state, update } = useStore();
  const { provider, model } = state.loom.byok;
  const info = PROVIDERS[provider];
  const set = (next: { provider: ByokProvider; model: string }) =>
    update((s) => ({
      ...s,
      loom: withAudit(
        { ...s.loom, byok: next },
        clock(),
        "byok.preference",
        `AI provider preference set to ${PROVIDERS[next.provider].label}. No key was stored.`,
        "",
      ),
    }));
  return (
    <div className="grid gap-5">
      <Notice tone="warning" title="Demo only: key entry is switched off">
        A provider key must never sit in browser storage, page code, logs or prompts. This project
        has no server-side encrypted vault and no per-user sign-in, so the key box below is locked
        and nothing here can call an AI or cost money. You can still choose a provider and model so
        the preference is ready.
      </Notice>
      <Panel title="AI provider" action={<Chip tone="quiet">Not connected</Chip>}>
        <div className="grid max-w-xl gap-4">
          <FieldRow label="Provider" htmlFor="byok-provider">
            <Select
              value={provider}
              onValueChange={(v) => {
                const p = oneOf(BYOK_PROVIDERS, v);
                if (p) set({ provider: p, model: PROVIDERS[p].models[0] ?? "" });
              }}
            >
              <SelectTrigger id="byok-provider">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {BYOK_PROVIDERS.map((p) => (
                  <SelectItem key={p} value={p}>
                    {PROVIDERS[p].label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FieldRow>
          <p className="-mt-2 text-xs text-muted-foreground">{info.note}</p>
          {provider !== "none" ? (
            <>
              <FieldRow
                label="Model"
                htmlFor="byok-model"
                hint="Illustrative names. The real list would be read from the provider once a key is in a vault."
              >
                <Select
                  value={model || (info.models[0] ?? "")}
                  onValueChange={(m) => set({ provider, model: m })}
                >
                  <SelectTrigger id="byok-model">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {info.models.map((m) => (
                      <SelectItem key={m} value={m}>
                        {m}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FieldRow>
              <FieldRow
                label="API key"
                htmlFor="byok-key"
                hint="Locked. Do not paste a key anywhere in this app."
              >
                <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
                  <Input
                    id="byok-key"
                    disabled
                    readOnly
                    value=""
                    placeholder="Key entry is disabled in this build"
                    aria-describedby="byok-status"
                  />
                  <span
                    aria-hidden
                    className="flex size-11 items-center justify-center rounded-md border text-muted-foreground md:size-9"
                  >
                    <Lock className="size-4" />
                  </span>
                </div>
              </FieldRow>
              <dl id="byok-status" className="grid gap-2 rounded-lg border bg-muted/40 p-3 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-muted-foreground">Key status</dt>
                  <dd>
                    <Chip tone="quiet">No key stored</Chip>
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-muted-foreground">Live AI calls</dt>
                  <dd>
                    <Chip tone="quiet">Off</Chip>
                  </dd>
                </div>
              </dl>
              <div className="grid grid-cols-2 gap-2 sm:flex">
                <Button variant="outline" disabled title="Needs a server-side vault">
                  <KeyRound /> Rotate key
                </Button>
                <Button variant="outline" disabled title="There is no key to remove">
                  Remove key
                </Button>
                <Button
                  variant="ghost"
                  className="col-span-2"
                  onClick={() => {
                    set({ provider: "none", model: "" });
                    toast.success("Provider preference cleared.");
                  }}
                >
                  Clear preference
                </Button>
              </div>
            </>
          ) : null}
        </div>
      </Panel>
      <Panel title="Needed before a key can be entered">
        <ul className="grid list-disc gap-1.5 pl-4 text-sm leading-relaxed text-muted-foreground">
          <li>
            Sign-in, so a key belongs to one person and only they can use, rotate or remove it.
          </li>
          <li>
            A server-side vault that encrypts the key at rest and never returns it to the browser.
          </li>
          <li>
            AI calls made from the server, with the key added there, so it never appears in page
            code, requests you can see, logs or prompts.
          </li>
          <li>Spending limits and a visible usage log, because the provider bills you directly.</li>
          <li>
            AI output treated as untrusted text: it may suggest, but any action still goes through
            the Approval Centre.
          </li>
        </ul>
      </Panel>
    </div>
  );
}

export function NotificationsPanel() {
  const { state, update } = useStore();
  const prefs = state.loom.prefs;
  const rows = [
    {
      key: "notifyApprovals",
      label: "A workflow is waiting for approval",
      hint: "Shown when a scheduled run stops at an approval.",
    },
    {
      key: "notifyFailures",
      label: "A scheduled run failed",
      hint: "With a pointer to the reason in the monitor.",
    },
    {
      key: "notifyDigest",
      label: "A scheduled run finished",
      hint: "For digests and reports you want to read straight away.",
    },
  ] as const;
  return (
    <Panel
      title="Workflow notices"
      description="In-app notices only, shown while this app is open. Nothing is emailed or pushed, because there is no server."
    >
      <ul className="-my-3 max-w-xl divide-y">
        {rows.map((row) => (
          <li key={row.key} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 py-3">
            <label htmlFor={`notify-${row.key}`} className="min-w-0 text-sm">
              {row.label}
              <span className="block text-xs text-muted-foreground">{row.hint}</span>
            </label>
            <Switch
              id={`notify-${row.key}`}
              checked={prefs[row.key]}
              onCheckedChange={(checked) =>
                update((s) => ({
                  ...s,
                  loom: { ...s.loom, prefs: { ...s.loom.prefs, [row.key]: checked } },
                }))
              }
            />
          </li>
        ))}
      </ul>
    </Panel>
  );
}

export function PrivacyPanel() {
  const { state, update, snapshot } = useStore();
  const demoOn = state.loom.prefs.showDemo;
  return (
    <div className="grid gap-5">
      <Panel
        title="Privacy and demo data"
        description="Where WORKLOOM records live and what is sample content."
      >
        <ul className="grid list-disc gap-1.5 pl-4 text-sm leading-relaxed text-muted-foreground">
          <li>
            Everything is saved in this browser on this device. There is no account, no server and
            no sync, so another device shows its own separate records.
          </li>
          <li>
            Records marked <DemoBadge className="mx-0.5 align-middle" /> are built-in samples. They
            are not about you and are never mixed into measured figures.
          </li>
          <li>
            No provider key, password or token is stored. Text that looks like one is refused.
          </li>
          <li>
            The backup file from “Export” above includes workflows, approvals, runs and the audit
            trail. Importing it pauses every workflow and cancels every approval.
          </li>
        </ul>
        <div className="mt-4 grid max-w-xl gap-3 border-t pt-4">
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4">
            <label htmlFor="demo-history" className="text-sm">
              Show demo run history
              <span className="block text-xs text-muted-foreground">
                Sample runs in the monitor and reports.
              </span>
            </label>
            <Switch
              id="demo-history"
              checked={demoOn}
              onCheckedChange={(checked) =>
                update((s) => ({
                  ...s,
                  loom: { ...s.loom, prefs: { ...s.loom.prefs, showDemo: checked } },
                }))
              }
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <ConfirmButton
              trigger={
                <Button variant="outline" size="sm">
                  Remove all demo data
                </Button>
              }
              title="Remove all demo data?"
              description="Unlinks Notion, GitHub and the local folder demo sources and hides the sample run history. Your own records, workflows and runs stay."
              confirmLabel="Remove demo data"
              onConfirm={() => {
                update((s) => removeDemoData(s, clock()));
                toast.success(
                  "Demo data removed. Link a source again in Integrations to bring it back.",
                );
              }}
            />
            <ConfirmButton
              trigger={
                <Button variant="outline" size="sm">
                  Delete WORKLOOM records
                </Button>
              }
              title="Delete workflows, approvals, runs and the audit trail?"
              description="This returns the WORKLOOM part of the app to its starting state. Projects, tasks, decisions and everything else you saved are kept. A copy is kept first under Settings → Local data."
              confirmLabel="Delete WORKLOOM records"
              requireText="delete workloom records"
              onConfirm={() => {
                snapshot("Before deleting WORKLOOM records");
                update((s) => ({ ...s, loom: defaultLoom() }));
                toast.success("WORKLOOM records deleted.");
              }}
            />
          </div>
        </div>
      </Panel>
      <Panel
        title="Connected sources"
        action={
          <Button asChild size="sm" variant="outline">
            <Link to="/integrations">Manage</Link>
          </Button>
        }
      >
        <ul className="-my-2.5 divide-y">
          {SOURCES.filter((s) => s.kind !== "planned").map((s) => (
            <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
              <span className="text-sm font-medium">{s.name}</span>
              <SourceStateChip state={sourceConn(state, s.id).state} />
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}