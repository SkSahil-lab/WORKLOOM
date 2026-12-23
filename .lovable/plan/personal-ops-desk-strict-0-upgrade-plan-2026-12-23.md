# Personal Ops Desk: strict ₹0 upgrade plan

Nothing in this plan costs money, calls an outside service, asks for a secret, or publishes the app. Publishing appears only as an optional step you would do yourself.

## What I checked first

- All records are one validated object saved in this browser under `poa.state.v1`; unreadable saves are set aside under `poa.state.v1.unreadable.*`, never overwritten.
- Every change passes through one validated `update`/`replace` path; two open tabs already converge.
- Import refuses secrets, duplicate IDs and Executed/Failed records, and resets Approved to Awaiting Approval.
- No install file, icons, offline worker, IndexedDB use or browser notification code exists yet. `public/` holds only fonts, favicon and robots.
- Publish settings: unpublished, audience private (invite only, nobody invited).
- Lovable docs: publishing from the Publish dialog costs no credits, hosting is free, and the Free plan allows an invite-only site. Asking me in chat to publish does use credits.

## Honest limits that shape the plan

1. **Install and offline need a published address.** The preview sits behind a Lovable sign-in inside the editor, and the offline worker is deliberately never switched on there (it would serve stale pages). So "add to home screen with offline use" becomes real only if you publish, invite-only, yourself.
2. **Each address and each device has its own storage.** Records made in the preview will not appear at the published address, on your phone, or in another browser. Nothing syncs by itself without a server. Moving data means exporting a backup file and importing it.
3. **Reminders only fire while the app is open.** A closed browser cannot run timers. Background alerts need a push server, which is out of scope. On Android, system notifications also need the installed, published app.
4. **Not verified:** whether the installed app opens offline behind the invite-only sign-in. This must be tested after any publish, and the plan does not promise it.
5. **No local AI.** Nothing here claims a model can run on an 8 GB, no-GPU laptop. All "draft preparation" stays template-based, as it is today.

## Phase A: build now at ₹0 (no human setup)

### A1. Safer local storage (additive, reversible)
- Keep `poa.state.v1` in browser storage as the main copy. No move, no key rename.
- Add a second, automatic copy in IndexedDB: a rolling set of dated snapshots (latest 10, at most one per hour, plus one before every import, restore, clear and rule run).
- If the main copy is missing or unreadable on load, offer the newest snapshot instead of starting empty. Never restore silently.
- Ask the browser to keep the data ("persistent storage") and show whether it agreed, plus space used.
- Settings → Local data: snapshot list with Download / Restore, last backup date, and a gentle "back up" nudge after 7 days without an export.
- Import gains a preview step: counts of what the file holds versus what is here now, and which side changed more recently, before anything is replaced.

### A2. Tasks, recurring templates and reviews
- New records: tasks (title, project, due date, done), recurring templates (daily / weekly / monthly), review sessions.
- Daily review and weekly review pages: a fixed checklist built from real state (overdue tasks, pending approvals, blockers, sources past the recheck age, weekly numbers not entered). Completing one writes to the Action Log and feeds the session footer.
- Project health check: per project, counts of unfilled and unverified fields, blockers, stale sources, missing next action. Counts only; no score is invented.
- Draft preparation: a rule can open the existing LinkedIn workflow with the next format in rotation and list which sources are fresh enough. It never writes a post for you and never posts.

### A3. Automation centre (new sidebar item)
- A fixed catalogue of rules, each with: on/off switch, schedule, last run, next run, last result, "Dry run" and "Run now".
- Dry run shows exactly which records would be created and changes nothing.
- A rule may only create or flag things inside the app: tasks, review prompts, reminders, health findings, and proposals in **Draft**.
- A rule can never submit, approve, execute, send, post, pay, delete or edit anything live. Approval stays the exact typed `approve [numbers]`, and "Execution integrations not connected" stays as is.
- Missed runs (app was closed) collapse into one catch-up run, labelled as late.
- Automation audit log: time, rule, trigger (schedule / manual / dry run), what was created, with CSV/JSON export.
- All rules ship switched off, so nothing changes in your records until you turn one on.

### A4. Reminders
- In-app reminder strip and a count in the sidebar: always available.
- Optional system notifications, only after you press "Enable reminders" and the browser allows it. Wording on screen states they work only while the app is open.

### A5. Install groundwork
- App manifest, icons (drawn from the existing logo mark, stored in the project), theme colours, home-screen tags.
- Offline shell prepared with the standard guarded setup: it refuses to switch on in the preview or editor, and has a `?sw=off` off-switch.
- An "Install & devices" page in Settings explaining the limits above in plain words, with the current state shown truthfully (Not installed / Installed, Offline ready / Not available here).

### A6. Integrations page
- Stays "Not Connected" for everything. Adds a "Manual for now" note per service and a "Future research" entry for local AI marked not viable on this laptop.

## Phase B: optional, free, needs you

| Step | Who | Cost | Notes |
| --- | --- | --- | --- |
| Publish invite-only from the Publish dialog | You | ₹0, no credits | Needed for real install + offline. Reverses the current "never publish" rule, so I will not do it or suggest it again unless you say so. Only you (plus project collaborators and workspace owners) can open it, after Lovable sign-in. |
| Move records to the published address | You | ₹0 | Export backup in preview, import at the new address. Preview copy stays untouched. |
| Install on Android (Chrome → menu → Add to Home screen / Install app) and laptop (Chrome/Edge → install icon in the address bar) | You | ₹0 | Phone and laptop still hold separate data. |
| Keep devices aligned | You | ₹0 | Pick one "main" device; carry a backup file to the other (USB, your own drive). The app adds no storage service. |
| Free-tier cloud sync | Ask first | Not confirmed as ₹0 | Would need Lovable Cloud and sign-in. Usage limits and credit effects are not verified, so it is not planned. I will ask before provisioning anything. |

## Phase C: not recommended on this laptop

- **n8n Community, Activepieces:** self-hosted workflow servers. They need an always-on machine and server upkeep, and their value is in calling outside services, which is banned here. Ideas borrowed: trigger → action rules, run history, test run before enabling.
- **Open WebUI:** a front end for a model you must run or pay for. No model runtime is viable or planned here.
- **Nod:** I have not verified what it needs, so I am not recommending or building on it. Tell me which project you mean and I will assess it.
- **Local AI connector (Ollama etc.):** future research only, stays "Not Connected".
- **Background push reminders, automatic multi-device sync:** both need a server.

## Data-loss risks and how each is covered

| Risk | Cover |
| --- | --- |
| New record types make old saves unreadable | Version stays 1; every new field has a default, so old saves and old backups load unchanged. Tested with a real pre-upgrade save. |
| A bug in a rule floods or corrupts records | Snapshot before every run, per-run cap on created items, rules off by default, dry run. |
| Import replaces newer data | Preview step plus automatic snapshot before replacing. |
| Browser clears storage | Persistent-storage request, second copy, backup nudge. Still not a guarantee; exports remain the real backup. |
| Offline worker serves an old version | Standard guarded setup, network-first pages, off-switch. |
| Preview vs published confusion | Settings shows which address you are on and when this copy last changed. |

Rollback: every part is additive. Removing the feature leaves `poa.state.v1` readable by today's version (extra fields are ignored).

## Tests to add

- Old save and old backup load with no changes and no data dropped.
- Snapshots: cap, hourly limit, pre-import snapshot, restore refuses a damaged copy.
- Schedule maths: next run for daily/weekly/monthly, month ends, missed runs collapse to one.
- Rules: dry run changes nothing; a rule can create only Draft proposals; no rule output can reach Approved/Executed; per-run cap; disabled rule never runs.
- Secrets and injection guards apply to task, template and rule text, and to imported automation records.
- Health check counts match hand-counted fixtures.
- Offline registration is refused on preview addresses and with `?sw=off`.
- Browser check: automation centre, dry run, reminders strip, 375 px layouts, reload persistence, existing 13 checks still pass.

## Technical details

- `schema.ts`: add `tasks`, `templates`, `rules`, `automationLog`, `reviews` and new settings fields, all with `.default(...)`; extend the settings-recovery branch in `parseStored` and the checks in `parseImport`.
- New pure modules in `src/lib/poa/`: `automation.ts` (catalogue, `nextRun`, `dueRuns`, `planRun` returning a diff, `applyRun`), `health.ts`, `snapshots.ts` (IndexedDB, no new dependency), `reminders.ts`.
- `store.tsx`: one scheduler effect (on load, on tab focus, once a minute) calling `dueRuns` → `applyRun` through the existing validated `update`.
- `approval.ts` untouched; rules call `createProposal` only.
- Routes: `automation.tsx`, `review.tsx`; additions to `settings.tsx`, sidebar and overview.
- Install: `public/manifest.webmanifest`, icons, head tags; `vite-plugin-pwa` (free, open source) with `generateSW`, `outDir: "dist/client"`, `navigateFallback: null`, registration only from one guarded wrapper.
- `AGENTS.md`: record the "rules never approve or execute" and "localStorage stays primary, IndexedDB is a copy" decisions.

## Decisions I need from you

1. Build all of Phase A, or leave out the offline shell until you decide about publishing?
2. Is invite-only publishing ever acceptable? If no, install/offline stays groundwork only.