import { useEffect, useState, type ReactNode } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";

import { Notice, PageHeader, Panel, StatusBadge } from "@/components/poa/ui-bits";
import { Button } from "@/components/ui/button";
import { pageHead } from "@/lib/poa/head";
import { formatDateTime, lastChanged } from "@/lib/poa/storage";
import { addressKind, type AddressKind } from "@/lib/pwa/register";
import { useStore } from "@/state/store";

export const Route = createFileRoute("/phone")({
  head: () =>
    pageHead(
      "Phone workflows",
      "How to use this desk from Android Chrome: what works, what does not, and step-by-step workflows you run yourself.",
    ),
  component: PhonePage,
});

const ADDRESS_NOTE: Record<AddressKind, string> = {
  local: "a development copy on this computer",
  preview: "the private Lovable preview (needs internet and your Lovable sign-in)",
  published: "a published address",
};

type Device = {
  host: string;
  kind: AddressKind;
  installed: boolean;
  offline: boolean;
  clipboard: boolean;
  notifications: string;
};

function PhonePage() {
  return (
    <>
      <PageHeader
        eyebrow="Device"
        title="Phone workflows"
        description="This desk is a web page. On Android it runs in Chrome, in your hands, while it is open. These are the workflows that genuinely work that way, and the limits you should know before you travel."
      />
      <div className="grid gap-6">
        <ThisDevice />
        <BeforeYouLeave />
        <Boundaries />
        <section aria-labelledby="workflows-title">
          <h2 id="workflows-title" className="mb-1 text-lg">
            Workflows
          </h2>
          <p className="mb-3 text-sm text-muted-foreground">
            Each one is attended: you do every step, and nothing runs by itself. They use Chrome and
            apps Android already has, at no cost. Menu names differ between Android versions and
            phone makers, and none of this was tested on your phone.
          </p>
          <div className="grid gap-4">
            <Workflow
              title="Capture a task"
              steps={[
                "Open the desk. The first box on Today is “Capture or ask”.",
                "Type it, or long-press the box and tap Paste to drop in text you copied from another app.",
                "Or tap the microphone, speak, tap Stop, then check and edit the words. Voice only fills the box.",
                "Tap Add as task. It is saved on this phone straight away.",
                "For a due date, a project or “Needs approval”, use the full form on the Tasks page.",
              ]}
              note="Sharing text straight from another app into the desk needs the desk installed as an app, which is not available yet (see below). Until then: copy, switch app, paste."
              action={<LinkButton to="/tasks">Open Tasks</LinkButton>}
            />
            <Workflow
              title="Hand a task to your AI app"
              steps={[
                "Open AI Workbench, pick the project and the kind of task, and write your request.",
                "Tap Copy prompt. If Chrome blocks copying, the prompt is selected for you to copy by hand.",
                "Tap the Open button for ChatGPT, Claude or Gemini. Android may open the app if you have it, or a Chrome tab if not.",
                "Long-press the message box there, tap Paste, and send it yourself.",
              ]}
              note="The AI sees only what you paste. It cannot read this desk, your files or your phone. Free limits are set by each provider and can change."
              action={<LinkButton to="/workbench">Open AI Workbench</LinkButton>}
            />
            <Workflow
              title="Turn a copied AI answer into a draft"
              steps={[
                "In the AI app, long-press the answer and tap Copy (or use its copy button).",
                "Come back to the desk: recent-apps button, then Chrome.",
                "AI Workbench → step 3 → long-press the response box → Paste.",
                "Tap Check response and read the preview and any warnings.",
                "Tap Save as draft, or Create review task. It is stored as unverified until you review it.",
              ]}
              note="Pasted text is never followed as instructions. Anything that looks like one is logged as a warning."
              action={<LinkButton to="/workbench">Open AI Workbench</LinkButton>}
            />
            <Workflow
              title="Daily review reminder"
              steps={[
                "The desk cannot alert you while it is closed. Use Android’s own Clock app instead.",
                "Clock → Alarm → add an alarm at the time you want → set it to repeat on the days you choose → label it “Ops desk review”.",
                "When it rings, open the desk and go to Tasks → Daily review.",
                "Work through the checklist and tap to record the review.",
              ]}
              note="Google Calendar works the same way: a repeating event with a notification. Both are free and already on most Android phones. The reminder strip inside the desk only shows while the desk is open."
              action={
                <LinkButton to="/tasks" search={{ tab: "daily" }}>
                  Open Daily review
                </LinkButton>
              }
            />
            <Workflow
              title="Approve before you send, post or pay"
              steps={[
                "Before doing anything that sends, posts, publishes, pays or deletes, open Approval Queue → New proposal and write what, where and how you would undo it.",
                "Submit it, read it back, then type the exact approval shown for its number.",
                "Only then switch to the other app and do the action yourself.",
                "Come back and record what happened in the Action Log.",
              ]}
              note="An approval here is a record of your decision. The desk never performs the action, and it cannot stop another app from doing one."
              action={
                <LinkButton to="/approvals" search={{ compose: "1" }}>
                  New proposal
                </LinkButton>
              }
            />
          </div>
        </section>
        <Panel title="Home-screen icon and offline use">
          <div className="grid gap-3 text-sm leading-relaxed">
            <p>
              <strong className="font-medium">A shortcut, today.</strong> In Chrome, open the ⋮ menu
              and choose “Add to Home screen”. Chrome can do this for any web page. The icon opens
              this private preview, so it still needs internet and your Lovable sign-in.{" "}
              <StatusBadge status="Not tested" className="align-middle" />
            </p>
            <p>
              <strong className="font-medium">A full install with offline use, not yet.</strong> The
              app’s icon, name and offline page are built in, but the offline part is deliberately
              switched off on preview addresses, where it would show you out-of-date pages. It only
              switches on at a published address, and this app is unpublished by your choice.
            </p>
            <p className="text-sm text-muted-foreground">
              Checked: on a development copy, Chrome’s own installability test found no fault with
              the app’s name-and-icon file. Not checked: installing on an Android phone, the preview
              address, sharing text into the app, or opening without internet.
            </p>
          </div>
        </Panel>
      </div>
    </>
  );
}

function ThisDevice() {
  const { state } = useStore();
  const [device, setDevice] = useState<Device | null>(null);
  useEffect(() => {
    let cancelled = false;
    const base: Device = {
      host: window.location.host,
      kind: addressKind(window.location.hostname),
      installed: window.matchMedia("(display-mode: standalone)").matches,
      offline: false,
      clipboard: typeof navigator.clipboard?.writeText === "function",
      notifications: "Notification" in window ? Notification.permission : "unsupported",
    };
    setDevice(base);
    if ("serviceWorker" in navigator) {
      void navigator.serviceWorker.getRegistration().then((registration) => {
        if (!cancelled) setDevice({ ...base, offline: registration?.active != null });
      });
    }
    return () => {
      cancelled = true;
    };
  }, []);
  const changed = lastChanged(state);
  const rows: [string, ReactNode][] =
    device === null
      ? []
      : [
          ["Address", `${device.host} — ${ADDRESS_NOTE[device.kind]}`],
          [
            "Opened as an installed app",
            <StatusBadge key="i" status={device.installed ? "Installed" : "Not installed"} />,
          ],
          [
            "Opens without internet",
            <StatusBadge
              key="o"
              status={device.offline ? "Offline ready" : "Not available here"}
            />,
          ],
          [
            "One-tap copy",
            device.clipboard
              ? "Available. If Chrome still blocks it, the text is selected for a hand copy."
              : "Not available in this browser. Text is selected for you to copy by hand.",
          ],
          [
            "System notifications",
            device.notifications === "granted"
              ? "Allowed, but only while the desk is open."
              : device.notifications === "denied"
                ? "Blocked in this browser’s settings."
                : device.notifications === "unsupported"
                  ? "Not supported in this browser."
                  : "Not switched on. Even when on, they only appear while the desk is open.",
          ],
          [
            "Records on this device last changed",
            changed ? formatDateTime(changed) : "No records yet",
          ],
        ];
  return (
    <Panel title="This device, right now" description="Read from the browser you are using.">
      {device === null ? (
        <p className="text-sm text-muted-foreground">Checking…</p>
      ) : (
        <dl className="grid gap-3 text-sm">
          {rows.map(([label, value]) => (
            <div key={label} className="grid gap-0.5 sm:grid-cols-[14rem_minmax(0,1fr)] sm:gap-4">
              <dt className="text-sm text-muted-foreground">{label}</dt>
              <dd className="min-w-0">{value}</dd>
            </div>
          ))}
        </dl>
      )}
    </Panel>
  );
}

function BeforeYouLeave() {
  return (
    <Panel
      title="Before you leave"
      description="Your phone starts with an empty desk. Records do not travel by themselves."
    >
      <ol className="grid list-decimal gap-2.5 pl-5 text-sm leading-relaxed">
        <li>
          On the laptop: Settings → Local data → Export all data. Keep the file; it is your backup.
        </li>
        <li>
          Move that file to the phone in a way you trust, such as a USB cable. It holds your
          records, so treat it as private.
        </li>
        <li>
          On the phone: open this same preview address in Chrome and sign in to Lovable. It needs
          internet each time.
        </li>
        <li>
          Settings → Local data → Import, choose the file, and check the counts shown before you
          confirm.
        </li>
        <li>
          While away, treat the phone as the main copy. When you are back, export on the phone and
          import on the laptop. Importing replaces what is there.
        </li>
      </ol>
      <div className="mt-4 grid gap-2 sm:flex">
        <Button asChild>
          <Link to="/settings" search={{ tab: "data" }}>
            Open Local data
          </Link>
        </Button>
      </div>
      <p className="mt-3 text-sm text-muted-foreground">
        Phone and laptop never sync: that needs a server, and none is connected. If Chrome’s site
        data for this address is cleared on the phone, the records on it are gone, so export a
        backup there too.
      </p>
    </Panel>
  );
}

function Boundaries() {
  const groups: { status: string; title: string; items: string[] }[] = [
    {
      status: "Works here",
      title: "While the desk is open in Chrome",
      items: [
        "Add, complete and review tasks, proposals, drafts and logs.",
        "Run a rule yourself, or a dry run, on the Automation page.",
        "Copy a prompt or context pack when you tap, and download text files.",
        "Open ChatGPT, Claude or Gemini from a button you tap.",
      ],
    },
    {
      status: "Not possible",
      title: "A web page cannot do these on Android",
      items: [
        "Run rules, reminders or anything else while the desk is closed.",
        "Open, control or read other apps, or tap things in them for you.",
        "Read your notifications, messages, contacts or files.",
        "Send, post, publish or pay. Nothing is connected that could.",
        "Keep phone and laptop in step automatically.",
      ],
    },
  ];
  return (
    <section aria-labelledby="limits-title">
      <h2 id="limits-title" className="mb-3 text-lg">
        What it can and cannot do
      </h2>
      <div className="grid gap-4 md:grid-cols-2">
        {groups.map((group) => (
          <div key={group.title} className="surface p-4 sm:p-5">
            <StatusBadge status={group.status} />
            <h3 className="mt-2.5 text-[15px] font-semibold">{group.title}</h3>
            <ul className="mt-2 grid list-disc gap-1.5 pl-4 text-sm leading-relaxed text-muted-foreground">
              {group.items.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <Notice className="mt-4">
        Real phone automation would need a packaged Android app with its own permissions, or a
        separate automation app. Neither has been built or connected here.
      </Notice>
    </section>
  );
}

function Workflow({
  title,
  steps,
  note,
  action,
}: {
  title: string;
  steps: string[];
  note: string;
  action: ReactNode;
}) {
  return (
    <article className="surface p-4 sm:p-5">
      <h3 className="text-base font-semibold tracking-[-0.01em]">{title}</h3>
      <ol className="mt-3 grid gap-2.5">
        {steps.map((step, index) => (
          <li key={step} className="grid grid-cols-[1.5rem_minmax(0,1fr)] text-sm leading-relaxed">
            <span aria-hidden className="label-mono pt-0.5 text-primary-ink">
              {index + 1}
            </span>
            <span>{step}</span>
          </li>
        ))}
      </ol>
      <p className="mt-3 border-t pt-3 text-sm leading-relaxed text-muted-foreground">{note}</p>
      <div className="mt-3 grid sm:flex">{action}</div>
    </article>
  );
}

function LinkButton({
  to,
  search,
  children,
}: {
  to: "/tasks" | "/workbench" | "/approvals";
  search?: { tab?: string; compose?: string };
  children: ReactNode;
}) {
  return (
    <Button asChild variant="outline">
      <Link to={to} {...(search ? { search } : {})}>
        {children}
      </Link>
    </Button>
  );
}