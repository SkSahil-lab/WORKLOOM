# WORKLOOM

**Turn scattered project information and repetitive work into organised, actionable workflows.**

WORKLOOM is an AI-powered work-intelligence and daily-automation platform in active prototype development. It is being designed to help individuals, founders, freelancers and teams understand their work, spot repetitive processes, prepare useful automations and measure the results—with the user in control.

> **Current state:** Private Lovable prototype. The latest visual-theme build is ready and its reported automated checks pass. This is a working demo/prototype, not yet a production-ready automation service.

---

## Contents

- [Why we are building WORKLOOM](#why-we-are-building-workloom)
- [The problems we want to solve](#the-problems-we-want-to-solve)
- [How WORKLOOM solves them](#how-workloom-solves-them)
- [The WORKLOOM workflow](#the-workloom-workflow)
- [Why choose WORKLOOM](#why-choose-workloom)
- [Product principles and safety](#product-principles-and-safety)
- [What exists today](#what-exists-today)
- [Current build and test status](#current-build-and-test-status)
- [What is not connected yet](#what-is-not-connected-yet)
- [Roadmap](#roadmap)
- [Technology and design decisions](#technology-and-design-decisions)
- [Project links](#project-links)

---

## Why we are building WORKLOOM

Work is spread across project boards, documents, diagrams, messages, calendars and disconnected applications. People spend a surprising amount of time finding context, repeating updates, chasing information and deciding what to do next.

Most tools help manage one part of that work. WORKLOOM is being built around a broader question:

**Can one work companion understand the user's authorised work context, identify where time and attention are being wasted, and safely help improve the way that work gets done?**

The goal is not to add another task list or chatbot. The goal is to make daily work easier to understand and operate—then make recurring work progressively less manual.

We are building the demo first, validating it against real workflows, and prioritising automation opportunities based on evidence rather than assumptions.

## The problems we want to solve

| Problem | What it costs people |
|---|---|
| Scattered project information | Time lost searching for decisions, files, deadlines and context |
| Repetitive daily work | People repeatedly perform the same updates, summaries and hand-offs |
| Disconnected tools | Work has to be copied between applications and records become inconsistent |
| Unclear priorities | Important work gets buried under incoming requests and routine tasks |
| Hidden bottlenecks | Delays, dependencies and missing information are noticed too late |
| Automation is difficult to trust | Users may not know exactly what an automation will change or where it will act |
| Progress is hard to measure | Teams cannot easily distinguish completed work from actual time saved |

These are the problems WORKLOOM is intended to address. The prototype must be validated with real user workflows before we claim measurable outcomes.

## How WORKLOOM solves them

WORKLOOM is designed as a connected work-intelligence loop:

1. **Capture and connect** — bring in project information from sources the user chooses and authorises.
2. **Understand** — organise tasks, notes, decisions, deadlines and relationships into useful context.
3. **Prioritise** — make current work, blockers and next actions easier to see.
4. **Discover** — identify possible repetition, bottlenecks, missing context and workflow risks.
5. **Recommend** — explain an improvement and show the evidence behind it.
6. **Prepare** — draft an automation with its trigger, conditions, steps, permissions and destination.
7. **Approve** — show the exact proposed action and ask the user before consequential execution.
8. **Execute** — run only permitted, allowlisted actions through a controlled execution layer.
9. **Record and review** — retain an activity record and report what happened, what needs attention and what could be improved.

The long-term priority is **daily automation**. Weekly and monthly reviews should then summarise completed work, successful automations, measured time saved and the next opportunities to automate.

## The WORKLOOM workflow

```mermaid
flowchart TD
    A[Authorised project information] --> B[Understand and organise]
    B --> C[Prioritise today's work]
    C --> D[Discover repetition and bottlenecks]
    D --> E[Recommend an improvement]
    E --> F[Prepare an automation]
    F --> G{User approval}
    G -- Approved --> H[Controlled execution]
    G -- Rejected or edited --> E
    H --> I[Audit record and outcome]
    I --> J[Daily, weekly and monthly reviews]
    J --> D
```

## Why choose WORKLOOM

WORKLOOM is being designed around several product choices that matter:

- **Work context, not just chat.** The aim is to connect projects, decisions, tasks, diagrams and workflow history rather than make users repeatedly explain their work to a chatbot.
- **Automation with user control.** Recommendations and prepared actions are separate from permission to execute them.
- **Evidence before claims.** Repeated work should be identified from meaningful activity evidence—not just similar task names. Time saved should be measured, not invented.
- **AI is optional to core operation.** Rule-based organisation and permitted non-AI workflows should remain useful even when no AI provider key is configured.
- **Bring Your Own Key (BYOK) as an option.** The intended model lets users choose and supply their own supported AI provider credentials through a secure backend. BYOK is not currently connected, and provider usage may still cost the user.
- **Visual thinking built in.** The free, open-source Excalidraw editor is used for diagrams and workflow planning where a visual representation helps.
- **Designed for more than one kind of user.** The longer-term audience includes individuals, founders, freelancers, small businesses and teams.
- **A measurable improvement loop.** The product should show what it did, what changed, what still needs attention and whether the workflow actually saved time.

These are the product's intended differentiators. They are not a claim that every capability is already live.

## Product principles and safety

WORKLOOM is being developed with an approval-first model:

- AI models may recommend and prepare actions; they must not authorise themselves.
- Approval must apply to the exact action, payload, destination and relevant version. If the action changes, approval must be requested again.
- External writes require explicit approval. Destructive, financial, public or permission-changing actions require stronger confirmation.
- Execution should be restricted to allowlisted actions. Models must not receive unrestricted shell, SQL, browser or HTTP access.
- Keep an audit trail of approvals, execution attempts and outcomes.
- Treat imported documents, web pages, messages, diagrams and model outputs as untrusted input; defend against prompt injection.
- Do not perform covert computer monitoring or collect data from sources the user has not authorised.
- Show source links, provenance, confidence and uncertainty where available.
- Separate **measured time saved** from **estimated potential savings**. Include review and correction time when calculating actual savings.
- Do not claim perfect security, guaranteed savings or production readiness without evidence.

## What exists today

The current Lovable project contains a private, interactive prototype with these areas and capabilities:

- **Command Centre / Work views** for navigating the work experience.
- **Projects and work modules** to organise areas of work.
- **Studio and automation-oriented screens** for exploring and preparing workflow ideas.
- **Approvals and activity/decision-oriented views** that support the approval-first product direction.
- **Reports** and related work-intelligence screens.
- **Visual Workspace** with the free Excalidraw editor for creating and editing diagrams.
- **Diagram import/export** for the open `.excalidraw` format and PNG/SVG export.
- **Local autosave and project/workstream association** for diagrams in the current prototype.
- **Responsive navigation** for desktop and mobile layouts.
- **Light and dark themes** using the approved WORKLOOM palette.

Some screens demonstrate product flows with local or demo data. A visible screen or working interaction does not mean a production integration, cloud service or real automation connector is active.

## Current build and test status

**Status checked: 24 December 2026**

| Area | Current result |
|---|---|
| Lovable agent | Latest theme task completed; project reports `ready` |
| Latest theme commit in Lovable | `ea3b09285df21197e73e726f7ca3eb0a071c4f48` |
| Automated tests | 174 / 174 passed |
| Production build | Passed |
| Type check | Passed |
| Lint | 0 errors; 18 warnings remain |
| Responsive browser checks | 20 pages plus the diagram editor checked in light and dark at 1280, 390 and 360 px |
| Horizontal overflow | No overflow in the final successful checks |
| Full prototype walkthrough | Reported passed for the tested first-run, guide, preview, approval and builder flows |
| Publishing | Not published |
| GitHub source upload | 167 source, configuration, test and documentation files committed; 34 binary font/image assets are not included in this transfer |

**Known verification qualifications**

- One responsive check failed once immediately after a production build; the subsequent run passed. The cause of that one failure was not established.
- Browser checks used viewport emulation, not a physical phone.
- A full accessibility audit and every individual hover/pressed state have not yet been verified.
- The Excalidraw drawing paper keeps its own canvas colours so exported diagrams are not recoloured; in dark mode it appears near-black.

## What is not connected yet

The following are important boundaries of the current demo:

- **Production cloud backend and multi-device sync:** not yet provisioned or verified.
- **Production authentication and secure server-side authorisation:** not yet verified as a complete production system.
- **Real third-party work integrations:** do not assume a connector is live merely because an integrations screen exists.
- **Live AI provider / BYOK:** not connected. Do not enter real provider keys into the current demo.
- **Production automation execution:** not yet established. Demo actions and local interactions must not be mistaken for live external writes.
- **Measured business impact:** no verified customer time-savings figures are available yet.

AWS Amplify has been considered only as a possible future hosting/backend option. RedAmon has been considered only as a possible future security-testing tool for explicitly authorised targets. **Neither is a WORKLOOM feature, integration or dependency today.** No AWS resources have been provisioned and RedAmon has not been installed or run.

## Roadmap

The order below reflects the product's current direction; it is not a claim that these items are already delivered.

### 1. Validate the demo with real work
- Walk through the prototype as a first-time user.
- Connect or enter only safe, authorised project data using supported paths.
- Identify the actual daily tasks, repeated steps and bottlenecks.
- Record where the product is useful, confusing or missing essential context.

### 2. Build the secure foundation
- Decide and validate authentication, user isolation, database and storage architecture.
- Design secure server-side secrets handling before enabling BYOK.
- Define connector permissions, data retention and deletion behaviour.
- Establish an auditable, allowlisted execution service.

### 3. Deliver dependable daily automation
- Start with a small set of useful, low-risk workflows.
- Make triggers, conditions, inputs, destinations and expected outcomes visible.
- Add approval, cancellation, retry and failure handling.
- Record every execution and its result.

### 4. Make impact measurable
- Generate daily operational summaries.
- Add weekly and monthly reports.
- Track completed work, automation outcomes, review/correction effort and measured time saved.
- Surface new automation opportunities with evidence and confidence.

### 5. Prepare for controlled pilots
- Test security, privacy, accessibility, reliability and recovery.
- Define a clear pilot scope, support process and customer terms.
- Validate willingness to pay before committing to paid infrastructure or wider launch.

## Technology and design decisions

- **Current app workspace:** Lovable project, currently private and unpublished.
- **Visual diagrams:** free, MIT-licensed Excalidraw integration; Excalidraw+ paid services are excluded.
- **BYOK:** intended as an optional provider choice after secure backend support exists. No live key collection in the current demo.
- **Hosting/backend:** not finalised. AWS Amplify is an option to evaluate separately, not an active dependency.
- **Security testing:** RedAmon is an option to evaluate separately for authorised testing, not an active dependency.
- **Design palette:** Midnight Blue `#17243A`, Slate Blue `#263B59`, Electric Blue `#4387F5`, Warm Amber `#F2AD55`, with soft blue-grey surfaces.
- **Cost discipline:** keep the demo and validation work within free tiers where possible. Do not introduce paid services or usage without reviewing the cost and obtaining approval.

## Project links

- **Private GitHub repository:** https://github.com/SkSahil-lab/WORKLOOM
- **Lovable editor:** https://lovable.dev/projects/9066fcc8-1eb6-4200-b2a8-16471acb43f7
- **Lovable preview:** https://id-preview--9066fcc8-1eb6-4200-b2a8-16471acb43f7.lovable.app

---

## Project status in one sentence

**WORKLOOM has a working, privately hosted prototype with its approved visual redesign and passing reported build/tests; the next major step is to validate it against real authorised workflows, then build the secure integrations and execution foundation needed for dependable daily automation.**


## First-time user journey and navigation

The intended navigation is organised around the customer's problem-solving journey—not around internal feature names. A first-time user should be able to see what to do first, what WORKLOOM will do with their information, and where they can safely configure automation.

### The customer journey

1. **Connect Workspace** — choose the AI provider (optional BYOK) and connect the work tools the user authorises. Each source must show whether it is disconnected, demo-only or genuinely connected, what permissions it requests and when it last synced. Do not collect real provider keys until secure server-side storage and per-user authorisation exist.
2. **Import Work** — bring in selected project files, notes, tasks, decisions, meeting notes and existing workflow information. Users must be able to start with supported file imports even if no integration is connected. Show import progress, source and provenance; imported content is untrusted.
3. **Organise & Understand** — group information by project, link tasks, decisions and dependencies, identify missing or conflicting context, and surface possible repeated work or bottlenecks with evidence and confidence. Similar titles alone are not proof of a repeated workflow.
4. **Daily Action Plan** — summarise what needs attention today, what to focus on first, blocked or waiting work, urgent deadlines and what can wait. Explain why each item is prioritised and link back to its source.
5. **Automation Planner** — provide a plain-language instruction box scoped to a selected project: “What would you like WORKLOOM to automate in this project?” Turn the request into a proposed workflow with trigger, conditions, inputs, steps, destination, permissions, expected result and uncertainty. Preparing a workflow is not permission to run it.
6. **Approvals** — let the user inspect, edit or reject the exact proposed action. Approval is bound to the exact payload, destination and version; any material change invalidates it. Public, destructive, financial, permission-changing and other consequential actions require stronger confirmation.
7. **Monitor & Reports** — show waiting, running, completed, failed and paused workflows; provide an audit trail and daily operational summaries, then weekly/monthly reviews of completed work, outcomes, review effort, measured time saved and future opportunities. Estimated savings must remain separate from measured savings.

### Target sidebar order

**Your work journey**

1. Connect Workspace
2. Import Work
3. Organise & Understand
4. Daily Action Plan
5. Automation Planner
6. Approvals
7. Monitor & Reports

**Workspace tools**

- Projects & Tasks
- Visual Workspace
- AI Workbench
- Research & Drafts
- Decisions & Action History
- Settings & Device Access

These labels and ordering are the approved documentation target. They describe the intended customer journey; they must not be read as proof that the corresponding navigation redesign or every underlying capability is already implemented.

### Laptop and mobile access

The experience should be usable on both desktop and mobile, with the same projects, tasks, approvals and workflow status after secure sign-in and shared-backend sync are implemented. The current prototype is browser-local and does **not** provide verified cross-device synchronisation. Do not promise that a user can start on a laptop and continue on a phone until authentication, tenant isolation, shared storage, sync conflict handling and security controls are built and tested.

### First-run experience

A new user should be guided through Connect Workspace, then Import Work, then a first Organise & Understand review, then the Daily Action Plan. The Automation Planner should offer a project-specific instruction box only after the user has enough context to describe the desired result. Keep the initial screens spacious and plain-language, show one clear next step, and progressively reveal advanced settings. Users should not have to manually maintain duplicate project records just to get started.
