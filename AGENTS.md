<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `get_connector_setup_url` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules

- Local-only prototype: all records live in one zod-validated object in `localStorage` (`src/lib/poa/storage.ts`, `src/state/store.tsx`). No server functions, database, connectors or secrets. Why: the owner requires nothing external until they say otherwise.
- Domain rules (approval parsing, status transitions, secrets/injection guards, import validation) are pure functions in `src/lib/poa/` with tests in `src/test/`; components only call them. Why: the approval gate must be testable and impossible to bypass from UI code.
- `transitionProposal` can never approve or execute; approval exists only through `approveProposals`. Do not add a parameter that unlocks either. Why: approval needs the exact typed confirmation and no execution integration exists.
- Fonts are self-hosted in `public/fonts` (and `public/excalidraw`); no third-party font or script hosts. Why: the app must make no external requests.
- Every state change goes through `update`/`replace` in `src/state/store.tsx`, which refuse a state that fails the zod schema; dropdown values are narrowed with `oneOf` before saving, never cast. Why: an unvalidated dropdown value once made saved records unreadable.
- Visual system lives in `src/styles.css` (tokens, `surface*`, `label-mono`, `weave`, `bar-track`, `animate-*`); all motion stays covered by the `prefers-reduced-motion` block. Theme is light, dark or "match device" (`settings.theme`), default device. The four palette colours are tokens (`--midnight`, `--slate`, `--electric`, `--amber`). `--primary` is a fill only, with `--primary-foreground` on it; blue text on a surface uses `text-primary-ink`, never `text-primary`. Navigation is midnight in both themes and re-points page tokens inside `[data-sidebar="sidebar"]`. `--primary-2`/`--thread` (amber) is reserved for things waiting on a person, warnings and DEMO labels. The canvas is blue-grey, never green or pure white. No glow, blur, glass or large gradients; `bg-brand`/`text-gradient`/`shadow-glow` are kept only as flat aliases. Headings use the self-hosted display face. Why: the brand fill fails 4.5:1 as text, and the owner rejected the ivory editorial, graphite violet/cyan and green-and-white looks.
- The product name is "WORKLOOM"; it comes from `APP_NAME`/`APP_TAGLINE` in `src/lib/poa/head.ts`. Storage keys (`poa.*`), folder names and the backup format keep their old names. Why: renaming them would orphan saved records.
- WORKLOOM rules (approvals, simulated execution, demo sources, report figures, diagrams) are in `src/lib/loom/AGENTS.md`; read it before changing that folder or its screens. Why: they guard what the demo may claim or do.
- Voice lives in `src/lib/voice/speech.ts` and `src/components/poa/voice.tsx`, using only the browser's SpeechRecognition and speechSynthesis. A voice session may only hand words to an editable field: no callback may submit, save, approve or navigate. No always-on listening, no audio upload from app code, no speech or AI service. Reading aloud starts only from a button press and is off by default. Why: the owner requires that voice never executes anything and adds no service or cost.
- The dashboard composer (`src/lib/poa/assistant.ts`) is keyword matching labelled as such; `captureTask` may only add one task. Why: no AI is connected and captured text must never reach the approval gate.
- Layout is phone-first: controls in `src/components/ui` are thumb-sized by default and shrink from `md:` up; never pin a fixed small height on a control without an `md:` prefix. Why: the owner operates the app from Android Chrome.
- Project Memory (`src/lib/poa/memory.ts`) builds its drafts and the context pack only from saved records and only reads state; `saveMemoryFile` may change nothing but `memoryFiles`. No sync, upload or AI call may be added there. Why: the files must never contain invented facts or leave the browser by themselves.
- Browser `localStorage` stays the primary copy; IndexedDB (`src/lib/poa/snapshots.ts`) only holds rolling copies that the owner restores by choice. Never read a copy silently or move the primary. Why: a storage migration could lose records.
- New saved fields get a zod `.default(...)` and `version` stays 1. Why: saves and backups made before the field existed must still load.
- Automation rules are a fixed catalogue in `src/lib/poa/automation.ts`; a rule may only add tasks and call `createProposal` (Draft). No rule may call `transitionProposal` or `approveProposals`, and imports switch every rule off. Why: automation must never reach the approval gate or act outside the app.
- The offline worker is generated by `vite-plugin-pwa` and registered only in `src/lib/pwa/register.ts`, which refuses previews, frames and development. Never hand-write a worker or register one elsewhere. Why: a worker in the preview serves stale pages.
- `dryRun` returns a plan and must not return or write state, not even a log line. Why: the owner requires a dry run to change nothing.
- AI Workbench (`src/lib/poa/workbench.ts`) is a copy-and-paste bridge: `buildPrompt` only reads state, provider links come from the fixed `PROVIDERS` list, and `intakeResponse` may only add an unverified `ai` draft, a review task, injection warnings and a log line. No model or API call, key, or proposal change may be added there. Why: the owner allows no AI connection and pasted AI output is untrusted.