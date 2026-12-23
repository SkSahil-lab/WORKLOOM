# Roadmap

- [x] Verification and repair pass (approval transitions, import/export, secrets guard, storage, mobile, accessibility)
- [x] Command-centre redesign: dark-first theme, overview hero, live counts, project cards, quick actions, motion with reduced-motion support
- [x] Fix Settings dropdown bug that made saved records unreadable; add recovery of set-aside copies
- [x] ₹0 upgrade, Phase A: automatic copies and recovery, tasks/recurring/reviews/health, automation centre with dry run and run log, reminders, install groundwork
- [ ] Waiting on owner: decide whether to ever publish invite-only (needed for real install and offline use); then test offline behind the sign-in
- [x] Phase A re-check: dry run now records nothing; task and imported automation text goes through the injection warning log
- [x] Premium command-centre identity (graphite, warm off-white, one cyan accent, phone bottom navigation) across every screen
- [x] AI Workbench: prompt builder, ChatGPT/Claude/Gemini handoff, response intake as unverified draft or review task
- [x] Automation: capability boundaries panel and integration roadmap (nothing connected)
- [x] Editorial desk redesign (ivory paper, ink-navy type, rust accent, serif headings), phone-first controls and navigation on every screen
- [x] Phone workflows guide with capability limits and a before-you-leave checklist; quick task capture on Today
- [x] Project Memory: six editable context files built from records, copy/download, compact context pack
- [ ] Not tested on a real Android phone: home-screen shortcut, sharing text into the app, install and offline (the last two need a published address)
- [x] NOVA Desk: rename, midnight violet/cyan design system, search (Ctrl K), dashboard with counts, tasks, project health, approvals and capture
- [x] Voice: push-to-talk into editable boxes (dashboard, task form, Workbench request), optional Read aloud (off by default), Settings panel
- [x] About & readiness page: positioning, boundaries, what works today vs what a real service would need
- [ ] Not tested on a real phone or with a real microphone: voice input and read aloud were exercised with a stand-in for the browser's speech features
- [x] WORKLOOM demo: Command Centre, Integrations Hub (demo sources), Work Intelligence, Automation Studio, Approval Centre (payload-tied typed approval, simulated execution), Automation Monitor, Reports, Opportunities, Settings (profile, theme, AI provider preference with key entry locked, notices, privacy and demo-data controls)
- [x] Excalidraw (free MIT package 0.18.1 only): Visual Workspace, workflow sketches from the Studio, diagrams on projects and workstreams, .excalidraw import, .excalidraw/PNG/SVG export, autosave with status, phone layout, licence notice; requirements in docs/REQUIREMENTS.md
- [ ] Planned, needs a backend the owner has not approved: real Notion/GitHub/folder connections, entering an AI key (server-side vault and sign-in), live external actions, background runs, cross-device sync
- [ ] Planned for diagrams: images inside diagrams, record-driven bottleneck overlays
- [ ] Not tested on a real phone: WORKLOOM pages and the diagram canvas were checked at 390 and 360 px in a desktop browser only
- [x] UX redesign (2026-12-23): roomier home with one next step, five-step guide, first-run "Connect your work" path, four plain sections; plain-language workflow cards and guided template preview; readable approval requests with undo information; folded advanced settings; diagram canvas no longer overflows at 360 px; requirements in docs/REQUIREMENTS.md section 7
- [ ] Planned: re-lay-out Monitor, Reports, Work Intelligence, Settings and the older workspace pages one by one to the same roomier standard (they only received the shared type and spacing changes)
- [x] Theme change (2026-12-23): midnight, slate, electric blue and amber palette on blue-grey surfaces in light and dark, replacing green and white; checked on 20 pages and the diagram editor at 1280, 390 and 360 px

## Evaluated only (not tasks, not features, nothing to implement)

- Evaluated 2026-12-23, not adopted (docs/REQUIREMENTS.md 8.1): AWS Amplify as a possible host, sign-in, PostgreSQL backend and preview environments. Before adoption: cost model, architecture comparison, data-residency/security review, migration plan, owner approval
- Evaluated 2026-12-23, not installed or run (docs/REQUIREMENTS.md 8.2): RedAmon for an authorised security assessment of WORKLOOM's own staging/demo. No scan is authorised; needs written scope and a machine that meets its requirements

## Customer-journey navigation and onboarding (approved documentation target)

- [ ] Reorder the main navigation around the seven-stage customer journey: Connect Workspace → Import Work → Organise & Understand → Daily Action Plan → Automation Planner → Approvals → Monitor & Reports. This is a target for the app, not a claim that the new sidebar is already implemented.
- [ ] Add first-run guidance that explains why each step matters and presents one clear next action.
- [ ] Ensure supported file import can be used before integrations are connected; show source, provenance, progress and errors.
- [ ] Add/verify a project-scoped plain-language automation instruction box that creates a draft workflow only.
- [ ] Keep secondary tools under Workspace Tools: Projects & Tasks, Visual Workspace, AI Workbench, Research & Drafts, Decisions & Action History, Settings & Device Access.
- [ ] Build secure authentication, tenant isolation, shared backend, sync and conflict handling before claiming laptop/mobile continuity. Current browser-local storage is not cross-device sync.
- [ ] Verify the full journey with first-time users and test desktop/mobile navigation, empty states, keyboard access and screen-reader labels.

Detailed requirements and acceptance criteria: docs/REQUIREMENTS.md, section 9. Keep all integration, BYOK, approval and execution capabilities labelled according to their actual implementation state.
