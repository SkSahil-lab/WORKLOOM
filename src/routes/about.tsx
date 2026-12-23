import { createFileRoute, Link } from "@tanstack/react-router";

import { Notice, PageHeader, Panel, StatusBadge } from "@/components/poa/ui-bits";
import { APP_NAME, APP_TAGLINE, pageHead } from "@/lib/poa/head";

export const Route = createFileRoute("/about")({
  head: () =>
    pageHead(
      "About & readiness",
      "What WORKLOOM is today, where its boundaries are, and what would have to exist before it could be offered as a service.",
    ),
  component: AboutPage,
});

const TODAY: { title: string; detail: string }[] = [
  {
    title: "The automation loop, end to end",
    detail:
      "Link a source, see its records, get ranked suggestions with evidence, build a workflow, approve an exact payload, run it and read the result in the monitor and reports.",
  },
  {
    title: "Workflow builder and schedule",
    detail:
      "Trigger, conditions, steps, destination, expected outcome and baseline. Schedules run while the app is open, once per period.",
  },
  {
    title: "Approval tied to the payload",
    detail:
      "A step outside the app waits for a typed approval of one payload and one workflow version. Change either and the approval is cancelled.",
  },
  {
    title: "Honest reporting",
    detail:
      "Measured time is only what you record against a run. Estimates and demo samples are labelled and never added to it.",
  },
  {
    title: "Your own workspace as a real source",
    detail:
      "Projects, tasks, decisions and activity you keep here feed Work Intelligence and workflows as real records.",
  },
  {
    title: "Diagrams with the open-source Excalidraw editor",
    detail:
      "A Visual Workspace for process maps and workflow sketches, saved in this browser, with .excalidraw, PNG and SVG export.",
  },
  {
    title: "Everything from before",
    detail:
      "Projects, tasks and reviews, typed proposals, built-in rules, the copy-and-paste AI Workbench, Project Memory, voice input, backups.",
  },
];

const NEEDED: { title: string; detail: string }[] = [
  {
    title: "Accounts and sign-in",
    detail: "There are no users. Anyone who can open this browser profile can read the records.",
  },
  {
    title: "Tenant isolation",
    detail:
      "Nothing separates one customer’s data from another’s, because there is only one owner and one device.",
  },
  {
    title: "Server-side authorisation",
    detail:
      "Every rule, including the approval gate, runs in the browser. A real service must enforce them on a server.",
  },
  {
    title: "Encrypted cloud storage and sync",
    detail: "There is no database and no sync. Phone and laptop hold separate records.",
  },
  {
    title: "Privacy policy, data export and deletion",
    detail:
      "Export exists for one local owner. Policies, consent, retention and account deletion do not.",
  },
  {
    title: "Monitoring and incident response",
    detail: "No error tracking, uptime checks, audit trail on a server, or on-call process.",
  },
  {
    title: "Abuse controls",
    detail:
      "No sign-up protection, usage limits or content controls, because nothing is exposed to the public.",
  },
  {
    title: "Cost model",
    detail:
      "Running cost is zero today. Hosting, storage, AI and support costs per customer have not been worked out.",
  },
  {
    title: "Billing",
    detail: "No plans, payments, invoices or tax handling. Nothing here takes money.",
  },
  {
    title: "Real source connections",
    detail:
      "Notion, GitHub and the local folder are demo adapters with sample records. Real ones need a server-side sign-in per source and a reviewed permission model.",
  },
  {
    title: "Bring your own AI key",
    detail:
      "Only the provider preference exists. Entering a key needs sign-in, a server-side encrypted vault and server-made AI calls.",
  },
  {
    title: "Live actions outside the app",
    detail:
      "Every outside step is simulated. Real writes need a server that re-checks the approval and payload before acting.",
  },
  {
    title: "Background runs and cross-device sync",
    detail:
      "Workflows run only while this tab is open, and each device keeps its own records. Both need a shared backend.",
  },
];

function AboutPage() {
  return (
    <>
      <PageHeader
        eyebrow="Product"
        title={`About ${APP_NAME}`}
        description={`${APP_TAGLINE}. A private, local-first demo for one owner.`}
        actions={
          <div>
            <StatusBadge status="Prototype" />
          </div>
        }
      />
      <div className="grid gap-5">
        <Panel title="Positioning">
          <p className="max-w-3xl text-sm leading-relaxed">
            {APP_NAME} connects the places work already lives, understands projects and activity,
            spots repetitive work, recommends automations with the evidence behind them, prepares
            the workflow, runs only what you approve, and reports what it measurably changed. Daily
            automation is the point; weekly and monthly reports keep it accountable. This build is a
            private demo of that loop: your own workspace is real, the other sources are samples,
            and actions outside the app are simulated.
          </p>
        </Panel>

        <Notice tone="warning" title="Not launched, and not production-ready">
          {APP_NAME} is unpublished and private. It has no accounts, server, billing or customers,
          and it should not be described as a finished service. The second list below is what would
          have to be built and tested first.
        </Notice>

        <div className="grid gap-5 lg:grid-cols-2">
          <Panel title="Works today" description="Implemented in this browser, at no running cost.">
            <ReadinessList items={TODAY} status="Implemented" />
          </Panel>
          <Panel
            title="Needed before it could be a service"
            description="None of this exists yet. Listed so the gap is clear."
          >
            <ReadinessList items={NEEDED} status="Not built" />
          </Panel>
        </div>

        <Panel title="Third-party software">
          <p className="text-sm leading-relaxed">
            The Visual Workspace uses <span className="font-semibold">Excalidraw</span>, the free
            open-source editor (package @excalidraw/excalidraw, version 0.18.1), under the MIT
            licence. Only the open-source library is used: no Excalidraw+ subscription, hosted
            workspace, collaboration, AI or account.
          </p>
          <pre className="mt-3 max-h-56 overflow-auto rounded-lg border bg-muted/50 p-3 font-mono text-[11.5px] leading-relaxed whitespace-pre-wrap">{`MIT License

Copyright (c) 2020 Excalidraw

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.`}</pre>
          <p className="mt-3 text-sm text-muted-foreground">
            Source: github.com/excalidraw/excalidraw. The editor’s fonts (Excalifont, Virgil,
            Nunito, Cascadia, Comic Shanns, Lilita One, Liberation Sans, Assistant) are served from
            this app under their own open licences; the large CJK handwriting font is not included.
          </p>
        </Panel>

        <Panel title="Boundaries">
          <ul className="grid list-disc gap-1.5 pl-4 text-sm leading-relaxed text-muted-foreground">
            <li>
              It cannot send, post, publish, pay, delete or change anything outside this browser.
              Steps that would are simulated and say so.
            </li>
            <li>It does not run while closed, sync between devices or control other apps.</li>
            <li>
              No AI is connected. Patterns, suggestions and reports are counting rules, and no
              provider key can be entered.
            </li>
            <li>
              Records marked DEMO are built-in samples. Time saved is an estimate unless you
              recorded it yourself against a run.
            </li>
            <li>
              A diagram is a drawing. It never runs anything; the structured workflow is what runs.
            </li>
            <li>
              Voice input depends on your browser’s speech service, which may use the internet. It
              is not claimed to be private or to work offline.
            </li>
          </ul>
          <p className="mt-3 text-sm text-muted-foreground">
            See{" "}
            <Link
              to="/automation"
              search={{ tab: "roadmap" }}
              className="font-medium text-primary-ink underline-offset-4 hover:underline"
            >
              the integration roadmap
            </Link>{" "}
            and{" "}
            <Link
              to="/phone"
              className="font-medium text-primary-ink underline-offset-4 hover:underline"
            >
              Phone workflows
            </Link>{" "}
            for the detail.
          </p>
        </Panel>
      </div>
    </>
  );
}

function ReadinessList({
  items,
  status,
}: {
  items: { title: string; detail: string }[];
  status: string;
}) {
  return (
    <ul className="-my-2 divide-y">
      {items.map((item) => (
        <li key={item.title} className="py-3">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
            <h3 className="text-sm font-semibold">{item.title}</h3>
            <StatusBadge status={status} />
          </div>
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{item.detail}</p>
        </li>
      ))}
    </ul>
  );
}