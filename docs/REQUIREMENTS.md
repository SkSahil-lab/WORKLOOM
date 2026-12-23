# WORKLOOM — product requirements

Status key: **Implemented** (works in this build), **Demo** (works, on sample data or simulated), **Planned** (not built).

## 1. Product

WORKLOOM is an AI work-intelligence and daily automation platform. Promise: connect authorised
work sources, understand projects and activity, identify repetitive work, recommend automations,
prepare workflows, execute only approved actions, and report measured impact. Daily automation is
the primary value; weekly and monthly reporting is the accountability layer.

This repository holds a private, unpublished, local-first demo for one owner. It has no server,
database, sign-in, billing or paid service.

## 2. The loop

| Step | Status |
| --- | --- |
| Connect sources | **Implemented** for the owner's own workspace; **Demo** for Notion, GitHub, Obsidian/local folder (sample records, no credentials); **Planned** for real connections and for Calendar, Slack, Email, Linear |
| Ingest permitted data | **Demo** adapters return fixed records; scopes are recorded and enforced for write steps |
| Organise projects, tasks, decisions, activity | **Implemented** (normalised records with source, provenance, verification, confidence) |
| Detect patterns and bottlenecks | **Implemented** as deterministic counting rules; no AI |
| Recommend automations with evidence and confidence | **Implemented** |
| Prepare trigger, conditions, actions | **Implemented** (Automation Studio, 7 templates) |
| Approval gate | **Implemented**: typed phrase, tied to workflow version and payload fingerprint |
| Execute | **Implemented** for in-app steps; **Demo** (simulated) for every step outside the app |
| Audit outcome | **Implemented** (run history, step detail, audit trail) |
| Weekly / monthly review | **Implemented** (daily, weekly, monthly reports) |

## 3. Areas

1. Home (was "Command Centre") — welcome with one next step, five-step guide, first-run "Connect your work" path, Today's focus, Needs your approval, What WORKLOOM noticed, Next useful automation, capture, and a folded "More detail" (sources, workflows, week figures, activity). **Implemented**; see section 7
2. Integrations Hub — states (not connected, demo, connected, error, permission revoked), scopes, last sync. **Demo**
3. Work Intelligence — workstreams, tasks, decisions, timeline, provenance, confidence, verification. **Implemented**
4. Automation Studio — plain-language workflow and template cards, guided three-step preview before anything is set up, builder with trigger, conditions, actions, schedule, permissions, destination, expected outcome, baseline (finer settings folded). **Implemented**
5. Approval Centre — plain sentence for the action, destination, affected records, risk, whether it can be undone, exact wording, then permission and exact payload on request; approval invalidated when payload or version changes. **Implemented**; execution **Demo**
6. Automation Monitor — scheduled, success, failed, waiting, paused; run detail; retry guidance; audit trail. **Implemented**
7. Reports — runs, success/failure, manual vs automated, measured vs estimated time, top automations, bottlenecks, opportunities. **Implemented**
8. Future Opportunities — ranked, with evidence, frequency, effort, risk, expected value, confidence. **Implemented**
9. Settings — profile, theme (light/dark/device), privacy and data controls, sources, notices, AI provider preference, export/delete. **Implemented**; key entry **Planned**
10. Visual Workspace — see section 6. **Implemented**

## 4. Rules that must hold

- Never claim a task is complete or time saved without evidence. Measured time is only what the owner records against a run; estimates and demo samples are labelled and never added to it.
- Sample data carries a DEMO label everywhere it appears.
- Consequential, external-write, public, financial, destructive and permission-changing actions need explicit approval of the exact payload. This build never performs a real external write.
- Every workflow shows whether it is simulated or in-app and which permissions it needs.
- No provider key, token or password is collected or stored. BYOK is a preference only until a server-side encrypted vault and per-user authorisation exist.
- No AI call is made. Intelligence is rule-based.
- Schedules run only while the app is open. No cross-device sync is claimed.
- Private and unpublished.

## 5. Needed for a real service (all Planned)

Sign-in and per-user authorisation; server-side connectors with encrypted tokens; server-side
re-check of approval and payload before any live write; encrypted vault for BYOK keys with
server-made AI calls and spending limits; shared backend for sync and background runs; privacy
policy, export and deletion on a server; monitoring; billing.

## 6. Excalidraw — optional visual planning (free and open source only)

**Licensing.** Only the MIT-licensed open-source editor is used: npm package
`@excalidraw/excalidraw`, pinned at release 0.18.1 (no `@next`). Source:
https://github.com/excalidraw/excalidraw. The MIT notice is shown on the About page and in
`THIRD_PARTY_NOTICES.md`.

**Excluded, permanently.** Excalidraw+ and anything needing its subscription or trial; hosted
team workspaces; live or paid collaboration; Excalidraw AI / text-to-diagram; paid MCP or API;
any Excalidraw account; the public library browser as a dependency; shareable-link upload.

| Requirement | Status |
| --- | --- |
| Visual Workspace for architecture, process maps, data-flow/integration diagrams, decision maps, workflow sketches | **Implemented** (`/diagrams`) |
| Open or create a workflow sketch from Automation Studio; a starting sketch is drawn from the trigger, conditions, approval gates and steps | **Implemented** |
| A diagram never executes and never changes a workflow; the structured workflow is the source of truth | **Implemented** (no code reads a diagram to configure or run anything) |
| Diagrams attached to a project, workflow or workstream; shown on project pages and Work Intelligence workstreams | **Implemented** |
| Import `.excalidraw`; export `.excalidraw`, PNG, SVG | **Implemented** |
| Clear save status; autosave; pending changes saved on leaving; warning before closing with unsaved work; import always creates a new diagram | **Implemented** |
| Phone layout: full-width canvas, Excalidraw's compact phone toolbar, compact header | **Implemented**. The 16 px sideways overflow found on 2026-12-23 is fixed (the editor's fixed layers are now contained in the canvas box); drawing, saving and export re-checked at 360 and 390 px in a desktop browser's phone mode only, not on a real phone |
| Storage: this browser only, inside the app's backup; about 300 KB per diagram, 30 diagrams; no sync or collaboration claimed | **Implemented** |
| Imported diagrams are untrusted: images, embedded web pages, links and custom data are removed; instruction-like text is logged as a warning and never followed; links in a drawing are not opened | **Implemented** |
| Editor fonts served from this app | **Implemented** for the Latin fonts; the 14 MB CJK handwriting font is not bundled, so CJK hand-drawn text falls back to a system font |
| Images inside diagrams | **Planned** (disabled, because of browser storage limits) |
| AI reading of a diagram | **Planned**; if ever added it must be read-only and go through the Approval Centre |
| Diagram-level bottleneck overlays generated from records | **Planned** |

## 7. Experience principles (decision, 2026-12-23)

The owner found the first WORKLOOM interface too tight, dense and not self-explaining. Direction
from that date: spacious, calm and approachable; plain language; essentials first and advanced
settings only on request; a work companion, not an admin dashboard. The brand name and the
functional architecture stay.

Colour decision, 2026-12-23 (later the same day, owner-approved): the green-and-white styling is
replaced everywhere by Midnight Blue `#17243A`, Slate Blue `#263B59`, Electric Blue `#4387F5` and
Warm Amber `#F2AD55` on a soft blue-grey background and surface. Electric blue marks primary
actions and active states; amber is used sparingly for warnings, things waiting on a person and
DEMO labels. **Implemented** in light and dark themes, including navigation, charts, status
colours, forms, dialogs, app icons and the toolbars around the Excalidraw canvas. Two accessibility
adjustments: text on electric-blue buttons is deep navy (white would be 3.5:1), and blue text on a
surface uses a darker or lighter shade of the same blue to keep 4.5:1. The drawing paper inside a
diagram keeps its own colour so exports are unchanged; in the dark theme Excalidraw shows that
paper as near-black.

| Requirement | Status |
| --- | --- |
| Home explains the product in one sentence and offers one primary next step, chosen from where the workspace stands | **Implemented** |
| Five-step explanation (Connect work, Understand it, Recommend automation, Approve actions, Review results); each step opens to what it means and where this workspace stands, counted from saved records | **Implemented** |
| First run: a brand-new workspace starts with no sample source linked and shows a "Connect your work" path saying why each source matters; samples link read-only and are labelled; nothing is shown as connected | **Implemented** (sample sources only; real connections **Planned**) |
| Four large home sections with a plain meaning line and one obvious action each; detail folded under "More detail" | **Implemented** |
| Empty states say what will appear and why; no invented activity or savings | **Implemented** |
| Templates and workflows described in plain words: when it runs, what it looks at, what each step does and touches, what needs approval, whether it can be undone, expected outcome | **Implemented** (`src/lib/loom/guide.ts`) |
| Guided preview before configuring; adds the workflow switched off, or opens the builder | **Implemented** |
| Builder shows a live plain-language summary; conditions, destination/wording and outcome/baseline are folded | **Implemented** |
| Approval requests lead with a plain sentence and show destination, affected records, risk and undo availability before the technical payload | **Implemented** |
| A missing source link or permission is named in the preview, with a one-press fix for sample sources | **Implemented** |
| Phone: single-column sections, guide opens under the tapped step, bottom navigation, no sideways scroll at 360 and 390 px | **Implemented**, checked in a desktop browser's phone mode only |
| Larger type and spacing across the other pages | **Implemented** through shared page pieces; Monitor, Reports, Work Intelligence, Settings and the older workspace pages have not been individually re-laid-out (**Planned**) |
| Keyboard focus, labels, reduced motion, touch targets | **Implemented** for the new pieces; no full accessibility audit was run |

Unchanged by the redesign: typed approval tied to one payload and version, simulated outside
actions, BYOK as a preference only, browser-only storage, no cross-device sync, schedules only
while the app is open, private and unpublished.

## 8. Evaluations and decisions log

Each entry is an evaluation of an option, not a decision to adopt it. Nothing below is installed,
configured, connected or run in this project. Figures are quoted from the linked official pages
as read on the date given and can change.

### 8.1 AWS Amplify — evaluated 2026-12-23, not selected, not integrated

Sources read on 2026-12-23: pricing https://aws.amazon.com/amplify/pricing/ ; documentation
https://docs.amplify.aws/ ; backend guide
https://docs.aws.amazon.com/amplify/latest/userguide/deploy-backend.html

**What it could be used for.**

- Hosting and CI/CD: deploy from a terminal or from Git; changes can be checked in a preview
  first; per-branch environments.
- Managed authentication: sign-in with email and password, a social provider, or an Amazon
  Cognito user pool.
- PostgreSQL backend with a generated data API, and access rules written as row-level security.
- File storage and other AWS services alongside it (for example Amazon S3), billed separately.
- Environment separation: the guide describes production and preview environments by default,
  with others such as staging addable, each with its own database and auth.

**Where it could help WORKLOOM later.** The items in section 5 that need a server: accounts and
per-user authorisation (roles), secure shared storage for cross-device sync, project / workflow /
approval / audit records in a database, server-side functions for connectors and for re-checking
an approval before a live write, and preview environments per change.

**Status and cautions.**

- An option only. Not selected, no AWS account created, no resources provisioned, no credentials
  requested or stored.
- WORKLOOM today runs as a Lovable preview with browser-only storage and no server. Lovable's own
  backend option exists for the same needs. Any move must be compared against both before
  adoption, to avoid a premature migration or lock-in.
- The documentation site is in transition: on the date read, docs.amplify.aws said it covers
  "Amplify Gen 2" and recommends a newer "Amplify Gen 3" for new web apps, which is what the
  backend guide and the pricing page describe. Which generation applies must be confirmed before
  any design work.
- Pricing as read on 2026-12-23: a Basic plan at $0 a month with bounded allowances (up to 25
  apps and 2 backends; 5 vCPU-hours and 400 GB-hours of hosting compute; 100 backend
  compute-unit hours and 1 GB of database storage per backend; 100 GB data transfer and 1 million
  requests), and paid Pro ($20 a month) and Pro Plus ($45 a month) plans. The page says a
  resource pauses when its allowance is used up, and the backend guide says a free-plan backend
  unused for 7 days is paused until resumed by hand.
- The pricing page states that plan prices cover Amplify only and that other AWS services an app
  uses, such as Amazon S3 or Amazon Bedrock, bill at their own rates.
- Free or basic allowances are bounded, not unlimited, and can change. A free tier is not a
  guarantee that every WORKLOOM workload is free; a paused site or backend is itself a failure
  mode for scheduled automation.
- The owner's ₹0 rule stands until the owner says otherwise.

**Required before any adoption (none done).** A cost model for WORKLOOM's expected usage; a
service architecture comparison (Amplify, Lovable's backend, the current browser-only build); a
data-residency and security review; a migration plan with rollback; then the owner's explicit
approval.

### 8.2 RedAmon — evaluated 2026-12-23, not installed, not configured, not run

Sources read on 2026-12-23: project site https://www.redamon.org/ ; source
https://github.com/samugit83/redamon

**What it is.** RedAmon (that spelling) describes itself as an open-source, self-hosted platform
for AI-driven penetration testing: a reconnaissance pipeline, an attack-surface graph, an AI
agent that moves through informational, exploitation and post-exploitation phases, tooling that
runs in containers, and human approval gates with Rules-of-Engagement enforcement. Its
repository states an MIT licence, with bundled third-party tools under their own licences. It is
an offensive security framework, not a UI test runner.

**Possible use for WORKLOOM.** An authorised security assessment of WORKLOOM's own staging or
demo deployment and, where appropriate, a white-box review of this source. It would be one layer
alongside unit, integration, end-to-end and accessibility tests, dependency checks, and static
and dynamic analysis. It replaces none of them.

**Scope rules if it is ever used.**

- Only WORKLOOM systems and assets the owner owns or has explicit written permission to test.
  The project's own notice says never to scan or attack systems without ownership or explicit
  written permission.
- Prefer an isolated staging or demo target, written Rules of Engagement, rate limits, test
  accounts and synthetic data.
- Start with passive, informational reconnaissance. No exploitation, post-exploitation,
  destructive testing, persistence, scanning of third-party hosts or production testing without
  a separate explicit approval for each.
- Keep its human approval gates switched on. Verify every finding by hand and record the
  evidence; a claim made by an AI agent is not proof.
- Keep keys and tokens out of logs, prompts and this repository.

**Resource and cost cautions.**

- It needs Docker. The owner's brief recorded "at least 4 GB memory, 8 GB recommended with
  GVM/OpenVAS"; on the date read, the repository gives those two figures as the Docker Desktop
  memory setting on macOS, and its "Minimum System Requirements" table is higher: 2 cores, 7 GB
  RAM and 80 GB free disk without OpenVAS; 4 cores, 10 GB RAM (16 GB recommended) and 110 GB free
  disk with it. It also says the start script refuses to start when Docker's memory is below its
  floor.
- The owner's laptop has 8 GB RAM and no GPU and runs Windows (Docker Desktop with WSL2 there).
  Do not assume it can run the stack comfortably, or at all, next to normal use.
- A lighter mode or a remote isolated environment may be investigated only after a cost and
  privacy review. Nothing is to be provisioned now.
- It can use local models or external providers (the repository lists OpenAI, Anthropic,
  OpenRouter, AWS Bedrock and OpenAI-compatible endpoints). External provider use can cost money,
  and local models are not workable on the owner's laptop.

**Status.** Evaluated only. Not installed, not configured, not run. No scan of any kind has been
authorised by the owner. This entry is not an endorsement and not a security result: WORKLOOM has
no penetration-test evidence, and nothing here may be read as "tested" or "secure".

## 9. Customer-first journey and information architecture (approved target)

The sidebar must follow the order in which a customer understands and uses WORKLOOM, rather than grouping screens by internal implementation feature. This is the approved documentation target; it does not assert that the navigation redesign is already implemented.

### 9.1 Primary journey and sidebar order

1. **Connect Workspace** — optional AI provider/BYOK preference plus authorised work-tool connections. Show connection state, requested permissions, scope and last sync. Real key entry remains **Planned** until a secure server-side encrypted vault and per-user authorisation exist.
2. **Import Work** — import selected files, notes, tasks, decisions, meeting notes and workflow records. File import must remain possible without integrations. Show source, provenance, progress and errors. Imported content is untrusted and must not be treated as instructions.
3. **Organise & Understand** — group by project; link tasks, decisions and dependencies; identify missing/conflicting information; detect possible repetition and bottlenecks with evidence, confidence and source links. Similar task names alone are insufficient evidence of repeated work.
4. **Daily Action Plan** — explain today's priorities, next actions, blockers, waiting decisions, urgent work and what can wait. Show why an item is prioritised and its source.
5. **Automation Planner** — project-scoped plain-language instruction box (“What would you like WORKLOOM to automate in this project?”). Convert the request into a structured draft: trigger, conditions, inputs, steps, permissions, destination, expected result, risks and uncertainty. Drafting never authorises execution.
6. **Approvals** — inspect, edit or reject exact actions. Bind approval to exact payload, destination and version; invalidate on change. Require stronger confirmation for public, destructive, financial and permission-changing actions.
7. **Monitor & Reports** — show workflow states, failures, retries, approvals and audit history; produce daily operational summaries and weekly/monthly reviews. Separate measured time saved from estimates and include review/correction effort.

### 9.2 Secondary workspace tools

- Projects & Tasks
- Visual Workspace
- AI Workbench
- Research & Drafts
- Decisions & Action History
- Settings & Device Access

These tools support the primary journey and should not displace the seven-step sequence in the main navigation.

### 9.3 First-run guidance

A new workspace should lead with one clear next action: connect an authorised source. Then guide the user to import selected work, review the organised context, inspect the Daily Action Plan and only then create a project-specific automation request. Provide clear empty states, progress and error feedback. Do not require duplicate manual record keeping as a prerequisite. Advanced configuration should be progressively disclosed.

### 9.4 Device access and sync boundary

**Planned:** secure sign-in, per-user/tenant isolation, shared backend, synchronisation of projects/tasks/approvals/workflow state across desktop and mobile, conflict handling and revocation controls. **Current limitation:** browser-local prototype storage; responsive mobile navigation is not cross-device sync. Do not describe laptop-to-phone continuity as available until the complete backend and security path is implemented and verified.

### 9.5 Journey-level acceptance criteria

- A first-time user can identify the next step without a walkthrough.
- The main navigation follows the seven primary journey stages in order.
- Users can import supported files without first connecting an integration.
- Every imported item preserves source/provenance and is treated as untrusted input.
- Organised insights show evidence and confidence; uncertain patterns are labelled as such.
- The automation instruction box is scoped to the selected project and creates a draft only.
- No action runs without approval bound to the exact payload and destination.
- Monitoring distinguishes demo/simulated actions from real external actions.
- Daily, weekly and monthly reports distinguish measured outcomes from estimates.
- Cross-device sync is labelled Planned until authentication, shared backend and sync are tested end-to-end.
