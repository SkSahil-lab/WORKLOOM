import { useCallback, useEffect, useState } from "react";
import { Download } from "lucide-react";
import { toast } from "sonner";

import { ConfirmButton, EmptyState, Notice, Panel, StatusBadge } from "@/components/poa/ui-bits";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import type { AppState } from "@/lib/poa/schema";
import {
  listSnapshots,
  requestPersistence,
  storageStatus,
  type Snapshot,
  type StorageStatus,
} from "@/lib/poa/snapshots";
import { downloadText, formatDateTime, lastChanged, parseStored } from "@/lib/poa/storage";
import { addressKind } from "@/lib/pwa/register";
import { canSpeak, recognitionCtor } from "@/lib/voice/speech";
import { VOICE_NOTICE } from "@/components/poa/voice";
import { useStore } from "@/state/store";

function megabytes(bytes: number): string {
  return bytes < 1_000_000 ? "under 1 MB" : `${(bytes / 1_000_000).toFixed(1)} MB`;
}

export function SnapshotsPanel({ summary }: { summary: (state: AppState) => string }) {
  const { state, replace, snapshot } = useStore();
  const [copies, setCopies] = useState<(Snapshot & { state: AppState | null })[] | null>(null);
  const load = useCallback(() => {
    void listSnapshots().then((list) =>
      setCopies(list.map((s) => ({ ...s, state: parseStored(s.raw) }))),
    );
  }, []);
  useEffect(load, [load]);

  return (
    <Panel
      title="Automatic copies"
      description="A second copy kept in this browser: at most one an hour, plus one before every import, restore, clear and automation run. The newest 10 are kept."
      action={
        <Button size="sm" variant="ghost" onClick={load}>
          Refresh
        </Button>
      }
    >
      {copies === null ? (
        <p className="text-sm text-muted-foreground">Looking for copies…</p>
      ) : copies.length === 0 ? (
        <EmptyState title="No copies yet">
          A copy appears here after your next change, if this browser allows it.
        </EmptyState>
      ) : (
        <ul className="divide-y">
          {copies.map((copy) => (
            <li
              key={copy.at}
              className="grid gap-2 py-3 first:pt-0 last:pb-0 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center"
            >
              <div className="min-w-0">
                <p className="text-sm font-medium">
                  {formatDateTime(new Date(copy.at).toISOString())}
                  <span className="ml-2 text-xs font-normal text-muted-foreground">
                    {copy.reason}
                  </span>
                </p>
                <p className="mt-0.5 text-xs break-words text-muted-foreground">
                  {copy.state
                    ? summary(copy.state)
                    : "This copy cannot be read and is not offered."}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => downloadText(`copy-${copy.at}.json`, copy.raw, "application/json")}
                >
                  <Download className="size-4" /> Download
                </Button>
                {copy.state ? (
                  <ConfirmButton
                    title="Restore this copy?"
                    description={`Your current records (${summary(state)}) are replaced by this copy. A copy of the current records is kept first.`}
                    confirmLabel="Restore copy"
                    onConfirm={() => {
                      if (!copy.state) return;
                      snapshot("Before restoring a copy");
                      replace(copy.state);
                      toast.success("Copy restored.");
                      load();
                    }}
                    trigger={<Button size="sm">Restore</Button>}
                  />
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

export function StoragePanel() {
  const [status, setStatus] = useState<StorageStatus | null>(null);
  useEffect(() => {
    void storageStatus().then(setStatus);
  }, []);
  const ask = async () => {
    const granted = await requestPersistence();
    setStatus(await storageStatus());
    if (granted) toast.success("This browser agreed to keep your records.");
    else toast.warning("This browser did not agree. Keep exporting backups.");
  };
  return (
    <Panel
      title="Browser storage"
      description="Browsers may clear a site’s data when space runs low. You can ask this one not to."
    >
      {status === null ? (
        <p className="text-sm text-muted-foreground">Checking…</p>
      ) : !status.supported ? (
        <p className="text-sm text-muted-foreground">
          This browser does not report its storage settings. Export backups regularly.
        </p>
      ) : (
        <dl className="grid gap-2 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <dt className="text-muted-foreground">Protected from automatic clearing:</dt>
            <dd className="font-medium">
              {status.persisted === null ? "Not reported" : status.persisted ? "Yes" : "No"}
            </dd>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <dt className="text-muted-foreground">Space used by this app:</dt>
            <dd className="font-medium">
              {status.usedBytes === null ? "Not reported" : megabytes(status.usedBytes)}
            </dd>
          </div>
        </dl>
      )}
      {status?.supported && status.persisted !== true ? (
        <Button size="sm" variant="outline" className="mt-3" onClick={() => void ask()}>
          Ask this browser to keep my records
        </Button>
      ) : null}
      <p className="mt-3 text-xs text-muted-foreground">
        Even when protected, clearing site data yourself, uninstalling the browser or private
        browsing still removes everything. An exported backup is the only real safeguard.
      </p>
    </Panel>
  );
}

export function RemindersPanel() {
  const { state, update } = useStore();
  const [permission, setPermission] = useState<string>("unknown");
  useEffect(() => {
    setPermission(typeof Notification === "undefined" ? "unsupported" : Notification.permission);
  }, []);
  const enabled = state.settings.systemReminders;

  const toggle = async (checked: boolean) => {
    if (!checked) {
      update((s) => ({ ...s, settings: { ...s.settings, systemReminders: false } }));
      return;
    }
    if (typeof Notification === "undefined") {
      toast.error("This browser does not support notifications. The in-app strip still works.");
      return;
    }
    const result =
      Notification.permission === "default"
        ? await Notification.requestPermission()
        : Notification.permission;
    setPermission(result);
    if (result !== "granted") {
      toast.error(
        "The browser did not allow notifications. You can change this in the browser’s site settings.",
      );
      return;
    }
    update((s) => ({ ...s, settings: { ...s.settings, systemReminders: true } }));
    toast.success("System reminders switched on.");
  };

  return (
    <Panel
      title="Reminders"
      description="Due and overdue tasks always show in a strip at the top of the app and as a count in the menu."
    >
      <div className="flex items-start gap-3">
        <Switch
          id="system-reminders"
          checked={enabled && permission === "granted"}
          onCheckedChange={(checked) => void toggle(checked)}
        />
        <div className="grid gap-0.5">
          <Label htmlFor="system-reminders" className="font-normal">
            Also show a system notification
          </Label>
          <p className="text-xs text-muted-foreground">
            Works only while this app is open in a browser tab or as an installed app. Nothing can
            remind you when it is closed, because that would need a server. On Android,
            notifications only work from the installed app.
          </p>
          <p className="text-xs text-muted-foreground">
            Browser permission:{" "}
            {permission === "granted"
              ? "allowed"
              : permission === "denied"
                ? "blocked in this browser’s site settings"
                : permission === "unsupported"
                  ? "not supported here"
                  : "not asked yet"}
            .
          </p>
        </div>
      </div>
    </Panel>
  );
}

export function VoicePanel() {
  const { state, update } = useStore();
  const [support, setSupport] = useState<{ input: boolean; output: boolean } | null>(null);
  useEffect(() => {
    setSupport({ input: recognitionCtor(window) !== null, output: canSpeak(window) });
  }, []);
  const set = (key: "voiceConsent" | "readAloud", value: boolean) =>
    update((s) => ({ ...s, settings: { ...s.settings, [key]: value } }));
  return (
    <Panel
      title="Voice"
      description="Optional. Typing always works, and voice can never submit, approve or run anything."
    >
      <div className="grid gap-5">
        <div className="flex items-start gap-3">
          <Switch
            id="voice-input"
            checked={state.settings.voiceConsent}
            onCheckedChange={(checked) => set("voiceConsent", checked)}
          />
          <div className="grid gap-1">
            <Label htmlFor="voice-input" className="font-normal">
              Voice input with the microphone button
            </Label>
            <p className="text-xs leading-relaxed text-muted-foreground">
              Press the microphone beside a box, speak, then press Stop. The words land in the box
              for you to edit; you still press the button yourself. It listens only while you can
              see “Listening…”. When this is off, the microphone button asks first.
            </p>
            <p className="text-xs leading-relaxed text-muted-foreground">{VOICE_NOTICE}</p>
            <p className="text-xs text-muted-foreground">
              This browser:{" "}
              {support === null
                ? "checking…"
                : support.input
                  ? "voice input is available."
                  : "voice input is not available. Type instead."}
            </p>
          </div>
        </div>
        <div className="flex items-start gap-3">
          <Switch
            id="read-aloud"
            checked={state.settings.readAloud}
            onCheckedChange={(checked) => set("readAloud", checked)}
          />
          <div className="grid gap-1">
            <Label htmlFor="read-aloud" className="font-normal">
              Show a “Read aloud” button on checked AI responses
            </Label>
            <p className="text-xs leading-relaxed text-muted-foreground">
              Off by default. Reading starts only when you press the button and stops when you press
              Stop. Nothing is read automatically, and the button is not offered for text that looks
              like it contains a secret. Others nearby can hear it.
            </p>
            <p className="text-xs text-muted-foreground">
              This browser:{" "}
              {support === null
                ? "checking…"
                : support.output
                  ? "reading aloud is available."
                  : "reading aloud is not available."}
            </p>
          </div>
        </div>
      </div>
    </Panel>
  );
}

const ADDRESS_TEXT = {
  preview: "the private preview inside the Lovable editor",
  local: "this computer only (localhost)",
  published: "a published address",
} as const;

export function InstallPanel() {
  const { state } = useStore();
  const [info, setInfo] = useState<{
    host: string;
    kind: keyof typeof ADDRESS_TEXT;
    installed: boolean;
    offline: boolean;
  } | null>(null);

  useEffect(() => {
    let cancelled = false;
    const kind = addressKind(window.location.hostname);
    const installed = window.matchMedia("(display-mode: standalone)").matches;
    const base = { host: window.location.host, kind, installed, offline: false };
    setInfo(base);
    if ("serviceWorker" in navigator) {
      void navigator.serviceWorker.getRegistration().then((registration) => {
        if (!cancelled) setInfo({ ...base, offline: registration?.active != null });
      });
    }
    return () => {
      cancelled = true;
    };
  }, []);

  const changed = lastChanged(state);
  return (
    <div className="grid gap-5">
      <Panel title="This copy" description="What is true for the app as you are using it now.">
        {info === null ? (
          <p className="text-sm text-muted-foreground">Checking…</p>
        ) : (
          <dl className="grid gap-3 text-sm">
            <div>
              <dt className="text-muted-foreground">Address</dt>
              <dd className="mt-0.5 break-all">
                {info.host} — {ADDRESS_TEXT[info.kind]}
              </dd>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <dt className="text-muted-foreground">Installed as an app:</dt>
              <dd>
                <StatusBadge status={info.installed ? "Installed" : "Not installed"} />
              </dd>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <dt className="text-muted-foreground">Opens without internet:</dt>
              <dd>
                <StatusBadge status={info.offline ? "Offline ready" : "Not available here"} />
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Records here last changed</dt>
              <dd className="mt-0.5">{changed ? formatDateTime(changed) : "No records yet"}</dd>
            </div>
          </dl>
        )}
      </Panel>

      <Notice
        tone="warning"
        title="Offline use needs a published address, and this app is not published"
      >
        Offline use is built in but stays switched off in the preview, where an offline copy would
        show you old pages. It only works at a published address. Chrome’s “Add to Home screen” can
        still make a plain shortcut to this preview; see Phone workflows. Publishing is your
        decision and has not been done: the app is unpublished and its audience is set to invite
        only, with nobody invited.
      </Notice>

      <Panel title="If you decide to publish later">
        <ol className="grid list-decimal gap-2 pl-5 text-sm leading-relaxed">
          <li>
            Export a backup here first (Local data → Export all data). The published address starts
            empty: it does not share storage with this preview.
          </li>
          <li>
            In Lovable, open Publish, check “Who can view your site” is Invite only, then publish.
            Publishing from that dialog uses no credits. Only you, project collaborators and
            workspace owners can open it, after signing in to Lovable.
          </li>
          <li>Open the published address and import your backup (Local data → Import).</li>
          <li>
            Android: open the address in Chrome, then menu → “Add to Home screen” or “Install app”.
          </li>
          <li>
            Windows laptop: open the address in Chrome or Edge, then use the install icon in the
            address bar.
          </li>
        </ol>
        <p className="mt-3 text-xs text-muted-foreground">
          Not yet checked: whether the installed app opens without internet behind the Lovable
          sign-in. Test it once after publishing before relying on it.
        </p>
      </Panel>

      <Panel title="Phone and laptop do not sync">
        <p className="text-sm leading-relaxed text-muted-foreground">
          Each device, each browser and each address keeps its own separate records. Nothing syncs
          by itself, because that needs a server and none is connected. To move records, export a
          backup on one device, carry the file across yourself, and import it on the other.
          Importing replaces what is there, so treat one device as the main one and check the “last
          changed” dates shown before you import.
        </p>
      </Panel>
    </div>
  );
}