import { useMemo, useState, type ReactNode } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
  ArrowRight,
  CheckCircle2,
  FolderOpen,
  Github,
  HelpCircle,
  NotebookText,
  Plug,
  Plus,
  ShieldCheck,
  Sparkles,
  type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";

import { ago, DemoBadge, EstimateBadge, SourceStateChip, useNow } from "@/components/loom/bits";
import { JourneyGuide } from "@/components/loom/journey-guide";
import { EmptyState, Fold } from "@/components/poa/ui-bits";
import { VoiceField } from "@/components/poa/voice";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { collectRecords, sourceConn, sourceName, SOURCES } from "@/lib/loom/adapters";
import { isoDate } from "@/lib/loom/dates";
import { nextDueText } from "@/lib/loom/engine";
import { explainApproval, explainWorkflow, journey, type Journey } from "@/lib/loom/guide";
import { findBottlenecks, findOpportunities, type Opportunity } from "@/lib/loom/patterns";
import { aggregate, minutesText } from "@/lib/loom/reports";
import { connectDemo, linkSamples } from "@/lib/loom/sources";
import { fromTemplate } from "@/lib/loom/workflows";
import { captureTask, CAPTURE_MAX, suggest } from "@/lib/poa/assistant";
import { APP_NAME, APP_TAGLINE } from "@/lib/poa/head";
import { cn } from "@/lib/utils";
import { clock, useStore, withInjectionWarnings } from "@/state/store";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: `Home — ${APP_NAME}` },
      {
        name: "description",
        content: `${APP_TAGLINE}. WORKLOOM brings project work together, shows what needs attention, suggests chores to automate, asks before acting and reports what happened.`,
      },
      { property: "og:title", content: `Home — ${APP_NAME}` },
      {
        property: "og:description",
        content: `${APP_TAGLINE}. A private demo with sample sources and simulated outside actions.`,
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: HomePage,
});

function greeting(hour: number): string {
  return hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
}

const SOURCE_ICON: Record<string, LucideIcon> = {
  notion: NotebookText,
  github: Github,
  obsidian: FolderOpen,
};

/** One of the few large sections on the home page: what it is, what it means, one obvious action. */
function HomeCard({
  id,
  title,
  meaning,
  children,
  action,
  waiting = false,
}: {
  id: string;
  title: string;
  meaning: string;
  children: ReactNode;
  action: ReactNode;
  waiting?: boolean;
}) {
  return (
    <section
      aria-labelledby={id}
      className={cn("surface flex min-w-0 flex-col p-6 sm:p-8", waiting && "weave")}
    >
      <h2 id={id} className="text-[1.3rem] leading-tight">
        {title}
      </h2>
      <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground sm:text-[15px]">
        {meaning}
      </p>
      <div className="mt-6 flex-1">{children}</div>
      <div className="mt-7 grid gap-2 sm:flex sm:flex-wrap">{action}</div>
    </section>
  );
}

function HomePage() {
  const { state, update, replace } = useStore();
  const now = useNow();
  const data = useMemo(() => {
    if (!now) return null;
    const records = collectRecords(state, now);
    const today = isoDate(now);
    const tomorrow = isoDate(new Date(now.getTime() + 86_400_000));
    const focus = records
      .filter(
        (r) =>
          r.kind === "task" &&
          (r.status === "open" || r.status === "blocked") &&
          r.due !== "" &&
          r.due <= tomorrow,
      )
      .sort((a, b) => Number(a.demo) - Number(b.demo) || a.due.localeCompare(b.due));
    return {
      today,
      focus,
      feed: records
        .filter((r) => r.kind === "activity" && r.at !== "")
        .sort((a, b) => b.at.localeCompare(a.at))
        .slice(0, 5),
      report: aggregate(state, "week", now),
      noticed: findBottlenecks(state, now),
      next: findOpportunities(state, now).find((o) => !o.exists),
      journey: journey(state, now),
    };
  }, [state, now]);

  const pending = state.loom.approvals.filter((a) => a.status === "pending");
  const approved = state.loom.approvals.filter((a) => a.status === "approved");
  const proposals = state.proposals.filter((p) => p.status === "Awaiting Approval");
  const waiting = pending.length + proposals.length;
  const name = state.loom.prefs.displayName.trim();
  const guideHidden = state.loom.prefs.guideHidden;
  const setGuideHidden = (hidden: boolean) =>
    update((s) => ({
      ...s,
      loom: { ...s.loom, prefs: { ...s.loom.prefs, guideHidden: hidden } },
    }));

  const linkAll = () => {
    const result = linkSamples(state, clock());
    if (!result.ok) return void toast.error(result.error);
    replace(result.state);
    toast.success(
      "Sample sources linked. Their records are labelled DEMO; no account was contacted.",
    );
  };

  return (
    <div className="grid gap-8 lg:gap-10">
      <header className="animate-rise">
        <p className="label-mono">
          {now
            ? now.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })
            : "\u00a0"}
        </p>
        <h1 className="mt-2.5 text-[2.1rem] leading-[1.08] text-balance sm:text-[2.75rem]">
          {now ? greeting(now.getHours()) : "Welcome"}
          {name ? `, ${name}` : ""}.
        </h1>
        <p className="mt-4 max-w-2xl text-base leading-relaxed text-foreground/85 sm:text-lg">
          WORKLOOM brings your project work together, shows what needs attention, suggests the
          chores it could take over, asks before it does anything, and reports what happened.
        </p>
        {data ? (
          <NextStep
            journey={data.journey}
            waiting={waiting}
            next={data.next}
            onLinkSamples={linkAll}
          />
        ) : null}
        <p className="mt-5 max-w-2xl text-sm leading-relaxed text-muted-foreground">
          This is a private demo. Your own records are real; Notion, GitHub and the notes folder are
          sample sources labelled DEMO, and anything outside this app is only simulated.
        </p>
      </header>

      {data && !guideHidden ? (
        <JourneyGuide journey={data.journey} onHide={() => setGuideHidden(true)} />
      ) : null}
      {guideHidden ? (
        <div>
          <Button variant="outline" onClick={() => setGuideHidden(false)}>
            <HelpCircle /> How WORKLOOM works
          </Button>
        </div>
      ) : null}

      {data && data.journey.sampleLinked === 0 ? <ConnectWork onLinkAll={linkAll} /> : null}

      <div className="grid gap-6 lg:grid-cols-2 lg:gap-8">
        <HomeCard
          id="focus-title"
          title="Today’s focus"
          meaning="Open tasks that are overdue or due by tomorrow, from everything you have linked."
          action={
            <Button asChild variant="outline">
              <Link to="/work">
                See all your work <ArrowRight />
              </Link>
            </Button>
          }
        >
          {!data ? null : data.focus.length === 0 ? (
            <EmptyState title="Nothing is due" icon={CheckCircle2}>
              No open task is overdue or due by tomorrow. Tasks with a due date show up here.
            </EmptyState>
          ) : (
            <>
              <ul className="grid gap-5">
                {data.focus.slice(0, 3).map((r) => {
                  const late = r.due < data.today;
                  return (
                    <li key={r.id} className="grid grid-cols-[auto_minmax(0,1fr)] gap-3.5">
                      <span
                        aria-hidden
                        className={cn(
                          "mt-2 size-2.5 rounded-full",
                          late ? "bg-destructive" : "bg-thread",
                        )}
                      />
                      <div className="min-w-0">
                        <p className="text-base leading-snug">{r.title}</p>
                        <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
                          <span className={cn("font-medium", late && "text-destructive")}>
                            {late ? "Overdue" : r.due === data.today ? "Due today" : "Due tomorrow"}
                          </span>
                          <span>
                            {r.workstream} · {sourceName(r.sourceId)}
                          </span>
                          {r.demo ? <DemoBadge /> : null}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ul>
              {data.focus.length > 3 ? (
                <p className="mt-5 text-sm text-muted-foreground">
                  And {data.focus.length - 3} more due by tomorrow.
                </p>
              ) : null}
            </>
          )}
        </HomeCard>

        <HomeCard
          id="approval-title"
          title="Needs your approval"
          meaning="Steps that would act outside WORKLOOM. They wait here until you say yes or no."
          waiting={waiting > 0}
          action={
            <Button asChild variant={waiting > 0 ? "default" : "outline"}>
              <Link to="/approvals">
                {waiting > 0 ? "Review and decide" : "Open the Approval Centre"} <ArrowRight />
              </Link>
            </Button>
          }
        >
          {waiting + approved.length === 0 ? (
            <EmptyState title="Nothing is waiting on you" icon={ShieldCheck}>
              When a workflow wants to write somewhere else, message someone or remove something, it
              stops and shows you the exact wording here first.
            </EmptyState>
          ) : (
            <ul className="grid gap-5">
              {[...pending, ...approved].slice(0, 3).map((a) => {
                const plain = explainApproval(a);
                return (
                  <li key={a.id} className="min-w-0">
                    <p className="text-base leading-snug">
                      {plain.action}{" "}
                      <span className="font-mono text-sm text-muted-foreground">W{a.number}</span>
                    </p>
                    <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                      Would go to {plain.where}. {plain.riskLine}.{" "}
                      {a.status === "approved" ? "Approved, not run yet." : ""}
                    </p>
                  </li>
                );
              })}
              {proposals.slice(0, 2).map((p) => (
                <li key={p.id} className="min-w-0">
                  <p className="text-base leading-snug">
                    {p.action}{" "}
                    <span className="font-mono text-sm text-muted-foreground">Proposal {p.id}</span>
                  </p>
                  <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{p.target}</p>
                </li>
              ))}
            </ul>
          )}
        </HomeCard>

        <HomeCard
          id="noticed-title"
          title="What WORKLOOM noticed"
          meaning="Places where work looks stuck, counted from your records. Rules, not AI."
          action={
            <Button asChild variant="outline">
              <Link to="/reports">
                Open reports <ArrowRight />
              </Link>
            </Button>
          }
        >
          {!data ? null : data.noticed.length === 0 ? (
            <EmptyState title="Nothing looks stuck" icon={CheckCircle2}>
              No overdue pile, failed run or broken source was found. This fills in as work and runs
              build up.
            </EmptyState>
          ) : (
            <ul className="grid gap-5">
              {data.noticed.slice(0, 3).map((b) => (
                <li key={b.id} className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2 text-base leading-snug">
                    {b.title} {b.demo ? <DemoBadge /> : null}
                  </p>
                  <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{b.detail}</p>
                  <Link
                    to={b.to}
                    className="mt-1.5 inline-flex min-h-9 items-center gap-1 text-sm font-medium text-primary-ink underline-offset-4 hover:underline"
                  >
                    Take a look <ArrowRight aria-hidden className="size-3.5" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </HomeCard>

        <NextAutomation next={data?.next} ready={data !== null} />
      </div>

      <Composer />

      <Fold
        title="More detail"
        summary="Sources, your workflows, this week’s numbers and recent activity."
      >
        <div className="grid gap-10 md:grid-cols-2">
          <div className="min-w-0">
            <h3 className="title-serif text-[15px]">Sources</h3>
            <ul className="mt-3 grid gap-3">
              {SOURCES.filter((s) => s.kind !== "planned").map((s) => (
                <li
                  key={s.id}
                  className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 text-sm"
                >
                  <span className="min-w-0">{s.name}</span>
                  <SourceStateChip state={sourceConn(state, s.id).state} />
                </li>
              ))}
            </ul>
            <Link
              to="/integrations"
              className="mt-3 inline-flex min-h-9 items-center text-sm font-medium text-primary-ink underline-offset-4 hover:underline"
            >
              Manage sources
            </Link>
          </div>
          <div className="min-w-0">
            <h3 className="title-serif text-[15px]">Your workflows</h3>
            {state.loom.workflows.length === 0 ? (
              <p className="mt-3 text-sm text-muted-foreground">None yet.</p>
            ) : (
              <ul className="mt-3 grid gap-3">
                {state.loom.workflows.slice(0, 5).map((wf) => (
                  <li key={wf.id} className="text-sm">
                    <span className="block">{wf.name}</span>
                    <span className="text-muted-foreground">
                      {wf.status === "active" ? "Scheduled" : "Switched off"}
                      {now ? ` · ${nextDueText(wf, now)}` : ""}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <Link
              to="/monitor"
              className="mt-3 inline-flex min-h-9 items-center text-sm font-medium text-primary-ink underline-offset-4 hover:underline"
            >
              Open the monitor
            </Link>
          </div>
          <div className="min-w-0">
            <h3 className="title-serif text-[15px]">This week</h3>
            {data ? (
              <dl className="mt-3 grid gap-3 text-sm">
                <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3">
                  <dt className="text-muted-foreground">Runs · failed</dt>
                  <dd className="tabular-nums">
                    {data.report.real.total} · {data.report.real.failed}
                  </dd>
                </div>
                <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
                  <dt className="flex flex-wrap items-center gap-2 text-muted-foreground">
                    Time saved <EstimateBadge />
                  </dt>
                  <dd className="tabular-nums">{minutesText(data.report.real.estimatedMinutes)}</dd>
                </div>
                <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3">
                  <dt className="text-muted-foreground">Time you recorded (measured)</dt>
                  <dd className="tabular-nums">
                    {data.report.measuredRuns > 0
                      ? minutesText(data.report.measuredMinutes)
                      : "Nothing yet"}
                  </dd>
                </div>
              </dl>
            ) : null}
          </div>
          <div className="min-w-0">
            <h3 className="title-serif text-[15px]">Recent activity</h3>
            {!data || !now || data.feed.length === 0 ? (
              <p className="mt-3 text-sm text-muted-foreground">Nothing recorded yet.</p>
            ) : (
              <ol className="mt-3 grid gap-3">
                {data.feed.map((r) => (
                  <li key={r.id} className="text-sm">
                    <span className="block leading-snug">{r.title}</span>
                    <span className="flex flex-wrap items-center gap-2 text-muted-foreground">
                      {sourceName(r.sourceId)} · {ago(r.at, now)} {r.demo ? <DemoBadge /> : null}
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </div>
      </Fold>
    </div>
  );
}

/** The one thing to do next, chosen from where the workspace stands in the five steps. */
function NextStep({
  journey: j,
  waiting,
  next,
  onLinkSamples,
}: {
  journey: Journey;
  waiting: number;
  next: Opportunity | undefined;
  onLinkSamples: () => void;
}) {
  const stepNumber = j.next ? j.steps.findIndex((s) => s.id === j.next) + 1 : 0;
  const stepTitle = j.steps[stepNumber - 1]?.title ?? "";
  let hint = stepNumber > 0 ? `Step ${stepNumber} of 5 · ${stepTitle}` : "All five steps tried";
  let primary: ReactNode;
  let secondary: ReactNode = null;
  if (waiting > 0) {
    hint = `${waiting} thing${waiting === 1 ? " is" : "s are"} waiting for your decision`;
    primary = (
      <Button asChild size="lg">
        <Link to="/approvals">
          Review {waiting === 1 ? "the request" : `${waiting} requests`} <ArrowRight />
        </Link>
      </Button>
    );
  } else if (j.next === "connect") {
    primary = (
      <Button size="lg" onClick={onLinkSamples}>
        <Sparkles /> Explore with sample data
      </Button>
    );
    secondary = (
      <Button asChild size="lg" variant="outline">
        <Link to="/integrations">Choose sources myself</Link>
      </Button>
    );
  } else if (j.next === "understand") {
    primary = (
      <Button asChild size="lg">
        <Link to="/work">
          See your work in one place <ArrowRight />
        </Link>
      </Button>
    );
  } else if (j.next === "recommend") {
    primary = next ? (
      <Button asChild size="lg">
        <Link to="/studio" search={{ template: next.templateId }}>
          Preview a suggested automation <ArrowRight />
        </Link>
      </Button>
    ) : (
      <Button asChild size="lg">
        <Link to="/studio">
          Pick an automation to try <ArrowRight />
        </Link>
      </Button>
    );
    secondary = (
      <Button asChild size="lg" variant="outline">
        <Link to="/work">See your work</Link>
      </Button>
    );
  } else if (j.next === "approve") {
    primary = (
      <Button asChild size="lg">
        <Link to="/studio" search={{ template: "notion-update" }}>
          Try a step that asks you first <ArrowRight />
        </Link>
      </Button>
    );
  } else if (j.next === "review") {
    primary = (
      <Button asChild size="lg">
        <Link to="/studio">
          Run a workflow to get a result <ArrowRight />
        </Link>
      </Button>
    );
  } else {
    primary = (
      <Button asChild size="lg">
        <Link to="/reports">
          See what ran this week <ArrowRight />
        </Link>
      </Button>
    );
  }
  return (
    <div className="mt-7">
      <p className="label-mono mb-3 text-primary-ink">Next · {hint}</p>
      <div className="grid gap-2.5 sm:flex sm:flex-wrap">
        {primary}
        {secondary}
      </div>
    </div>
  );
}

/** First-run path: nothing but the owner's own workspace is linked yet. */
function ConnectWork({ onLinkAll }: { onLinkAll: () => void }) {
  const { state, replace } = useStore();
  return (
    <section aria-labelledby="connect-title" className="surface weave p-6 sm:p-8">
      <p className="label-mono text-primary-ink">Start here</p>
      <h2 id="connect-title" className="mt-2 text-[1.35rem] leading-tight sm:text-[1.6rem]">
        Connect your work
      </h2>
      <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground sm:text-[15px]">
        Right now WORKLOOM only sees the projects and tasks you keep here. Real sign-ins to other
        services are not available in this demo, so each source below comes with sample records
        instead. They are labelled DEMO, and you can unlink them at any time.
      </p>
      <ul className="mt-6 grid gap-4 md:grid-cols-3">
        {SOURCES.filter((s) => s.kind === "demo").map((s) => {
          const Icon = SOURCE_ICON[s.id] ?? Plug;
          return (
            <li key={s.id} className="flex min-w-0 flex-col rounded-xl border bg-card p-5">
              <span
                aria-hidden
                className="flex size-11 items-center justify-center rounded-xl bg-muted text-foreground"
              >
                <Icon className="size-5" />
              </span>
              <h3 className="title-serif mt-4 flex flex-wrap items-center gap-2 text-[1.0625rem]">
                {s.name} <DemoBadge label="Sample" />
              </h3>
              <p className="mt-2 flex-1 text-sm leading-relaxed text-muted-foreground">{s.why}</p>
              <Button
                variant="outline"
                className="mt-5"
                aria-label={`Link the ${s.name} sample`}
                onClick={() => {
                  const result = connectDemo(state, s.id, [], clock());
                  if (!result.ok) return void toast.error(result.error);
                  replace(result.state);
                  toast.success(`${s.name} sample linked, read-only. No account was contacted.`);
                }}
              >
                <Plus /> Link this sample
              </Button>
            </li>
          );
        })}
      </ul>
      <div className="mt-6 grid gap-2.5 sm:flex sm:flex-wrap sm:items-center">
        <Button onClick={onLinkAll}>
          <Sparkles /> Link all three samples
        </Button>
        <Button asChild variant="ghost">
          <Link to="/integrations">What each source can read</Link>
        </Button>
      </div>
    </section>
  );
}

function NextAutomation({ next, ready }: { next: Opportunity | undefined; ready: boolean }) {
  const wf = next ? fromTemplate(next.templateId, () => "preview", "") : null;
  const plain = wf ? explainWorkflow(wf) : null;
  return (
    <HomeCard
      id="next-title"
      title="Next useful automation"
      meaning="The repeated chore WORKLOOM thinks is most worth handing over, with what it counted."
      action={
        next ? (
          <>
            <Button asChild>
              <Link to="/studio" search={{ template: next.templateId }}>
                Preview it <ArrowRight />
              </Link>
            </Button>
            <Button asChild variant="ghost">
              <Link to="/opportunities">All suggestions</Link>
            </Button>
          </>
        ) : (
          <Button asChild variant="outline">
            <Link to="/studio">
              Browse automations <ArrowRight />
            </Link>
          </Button>
        )
      }
    >
      {!ready ? null : !next || !plain ? (
        <EmptyState title="No new suggestion right now" icon={Sparkles}>
          Every pattern found so far already has a workflow. New suggestions appear as your records
          change.
        </EmptyState>
      ) : (
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2 text-[1.0625rem] leading-snug font-medium">
            {next.title} {next.demoEvidence ? <DemoBadge label="Sample evidence" /> : null}
          </p>
          <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{next.summary}</p>
          <dl className="mt-5 grid gap-3 text-sm leading-relaxed">
            <div>
              <dt className="font-medium">Why it came up</dt>
              <dd className="text-muted-foreground">{next.evidence[0]}</dd>
            </div>
            <div>
              <dt className="font-medium">When it would run</dt>
              <dd className="text-muted-foreground">{plain.when}</dd>
            </div>
            <div>
              <dt className="font-medium">What needs your approval</dt>
              <dd className="text-muted-foreground">{plain.approval}</dd>
            </div>
            <div>
              <dt className="flex flex-wrap items-center gap-2 font-medium">
                Could save <EstimateBadge />
              </dt>
              <dd className="text-muted-foreground">
                About {minutesText(next.estMinutesPerWeek)} a week, from a starting guess. Not
                measured.
              </dd>
            </div>
          </dl>
        </div>
      )}
    </HomeCard>
  );
}

/**
 * Quick capture and the way in to the AI Workbench. Typed or dictated text sits in the box
 * until the owner presses one of the two buttons; the hint underneath is keyword matching.
 */
function Composer() {
  const { state, update } = useStore();
  const navigate = useNavigate();
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const hint = suggest(text);

  const addAsTask = () => {
    const input = {
      text: hint?.kind === "task" ? hint.text : text,
      needsApproval: hint?.needsApproval ?? false,
    };
    const result = captureTask(state, input, clock());
    if (!result.ok) return setError(result.error);
    setError("");
    // Captured text is data: instruction-like wording is logged as a warning and never followed.
    update((s) => {
      const again = captureTask(s, input, clock());
      return again.ok ? withInjectionWarnings(again.state, input.text, "Task title").state : s;
    });
    setText("");
    toast.success(
      input.needsApproval
        ? "Task added, marked “needs approval”. Nothing was sent or done."
        : "Task added to your list.",
    );
  };

  const handOff = () => {
    const request = text.trim();
    if (request.length === 0) return setError("Type or dictate something first.");
    setError("");
    void navigate({ to: "/workbench", search: { q: request } });
  };

  return (
    <section aria-labelledby="composer-title" className="surface p-6 sm:p-8">
      <h2 id="composer-title" className="text-[1.3rem] leading-tight">
        Jot something down
      </h2>
      <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground sm:text-[15px]">
        Add a task for later, or write a question to take to your own AI app. Typing here never runs
        or approves anything.
      </p>
      <form
        className="mt-5 grid gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (hint?.kind === "workbench") handOff();
          else addAsTask();
        }}
      >
        <label htmlFor="composer-text" className="sr-only">
          Capture a task or write a request for an AI
        </label>
        <VoiceField value={text} onChange={setText} maxLength={CAPTURE_MAX} label="Capture or ask">
          <Textarea
            id="composer-text"
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setError("");
            }}
            rows={2}
            maxLength={CAPTURE_MAX}
            enterKeyHint="done"
            placeholder="Note a task, or write a question for your AI app…"
            className="min-h-12 resize-none"
          />
        </VoiceField>
        {error ? (
          <p role="alert" className="text-xs font-medium text-destructive">
            {error}
          </p>
        ) : null}
        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
          <Button
            type="button"
            variant={hint?.kind === "workbench" ? "outline" : "default"}
            onClick={addAsTask}
          >
            <Plus /> Add as task
          </Button>
          <Button
            type="button"
            variant={hint?.kind === "workbench" ? "default" : "outline"}
            onClick={handOff}
          >
            Open in Workbench <ArrowRight />
          </Button>
          <p className="col-span-2 text-xs leading-snug text-muted-foreground sm:w-full">
            {hint
              ? hint.kind === "workbench"
                ? `Suggested: Workbench (${hint.reason}).`
                : hint.needsApproval
                  ? `Suggested: task marked “needs approval” (${hint.reason}).`
                  : `Suggested: task (${hint.reason}).`
              : "You choose the button."}{" "}
            Keyword matching on this device, not AI. No AI is connected: the Workbench is copy and
            paste.
          </p>
        </div>
      </form>
    </section>
  );
}