import {
  LINKEDIN_FORMATS,
  type EvidenceItem,
  type LinkedInFormat,
  type ResearchSource,
} from "./schema";

export function formatForRotation(index: number): LinkedInFormat {
  return LINKEDIN_FORMATS[index % LINKEDIN_FORMATS.length] ?? LINKEDIN_FORMATS[0];
}

export function sourcesRequired(format: LinkedInFormat): boolean {
  return format !== "Project update";
}

type DraftInput = {
  format: LinkedInFormat;
  topic: string;
  notes: string;
  sources: ResearchSource[];
};

const PROMPTS: Record<LinkedInFormat, { a: string[]; b: string[] }> = {
  "News with my take": {
    a: ["What happened", "My take", "What I would check next"],
    b: [
      "The part most people will miss",
      "What happened",
      "What this changes for teams shipping LLM features",
    ],
  },
  "Red-team lesson": {
    a: ["The setup", "What I tried", "What it taught me", "What defenders can do"],
    b: ["The lesson in one line", "How I got there", "A check you can run this week"],
  },
  "Project update": {
    a: ["Where the project stands", "What I changed this week", "What is still not done"],
    b: ["One thing I got wrong", "What I did about it", "What comes next"],
  },
  "Beginner explainer": {
    a: ["The idea in plain words", "A small example", "Why it matters"],
    b: ["A question I get asked", "The short answer", "One thing to read next"],
  },
  "Discussion question": {
    a: ["The question", "Why I am asking", "Where I currently lean"],
    b: ["Two views I keep hearing", "What I have seen myself", "The question"],
  },
};

function sourceLines(sources: ResearchSource[]): string {
  if (sources.length === 0)
    return "Sources: none attached. Treat every factual statement as unsupported.";
  return [
    "Sources:",
    ...sources.map((s) => `- ${s.title} — ${s.url} (checked ${s.checkedDate})`),
  ].join("\n");
}

function compose(headings: string[], input: DraftInput): string {
  const claims = input.sources.map((s) => s.claim.trim()).filter((c) => c.length > 0);
  const blocks = headings.map((heading, index) => {
    if (
      index === 0 &&
      claims.length > 0 &&
      /happened|setup|idea|stands|question I get/i.test(heading)
    ) {
      return `${heading}:\n[Say this in your own words, from your notes on the source: ${claims.join(" / ")}]`;
    }
    if (
      /take|taught|lean|seen myself|got wrong|changed this week|lesson in one line/i.test(heading)
    ) {
      return `${heading}:\n${input.notes.trim()}`;
    }
    return `${heading}:\n[Write this part in your own words.]`;
  });
  return [input.topic.trim(), ...blocks, sourceLines(input.sources)].join("\n\n");
}

/**
 * Assembles two differently structured drafts from the owner's own notes and saved sources.
 * No AI model is connected and nothing is copied from another post: bracketed lines are left
 * for the owner to write.
 */
export function buildLinkedInDrafts(
  input: DraftInput,
): { label: string; title: string; body: string }[] {
  const prompts = PROMPTS[input.format];
  return [
    {
      label: "Draft A",
      title: `${input.format} — ${input.topic.trim()}`,
      body: compose(prompts.a, input),
    },
    {
      label: "Draft B",
      title: `${input.format} — ${input.topic.trim()}`,
      body: compose(prompts.b, input),
    },
  ];
}

/** Claim verification pass: one row per source claim, plus the owner's notes flagged as unsupported opinion. */
export function buildLinkedInEvidence(
  input: DraftInput,
  staleDays: number,
  newId: () => string,
  now: Date = new Date(),
): EvidenceItem[] {
  const items: EvidenceItem[] = input.sources.map((s) => {
    const notes: string[] = [];
    const age = Math.floor(
      (now.getTime() - new Date(`${s.checkedDate}T00:00:00`).getTime()) / 86_400_000,
    );
    if (Number.isFinite(age) && age > staleDays)
      notes.push(`Checked ${age} days ago — recheck before use.`);
    if (s.volatile)
      notes.push("Price, fee, law or platform rule: verify the current value at the source.");
    if (s.strength === "Conflicting") notes.push("Sources conflict. Do not state this as fact.");
    if (s.strength === "Weak")
      notes.push("Weak support. Soften the wording or find a better source.");
    const claim = s.claim.trim();
    return {
      id: newId(),
      claim: claim.length > 0 ? claim : `No claim recorded for “${s.title}”.`,
      source: s.url,
      checkedDate: s.checkedDate,
      strength: claim.length > 0 ? s.strength : "Unsupported",
      note:
        claim.length > 0
          ? notes.join(" ")
          : "Record what this source supports before relying on it.",
    };
  });
  const notesText = input.notes.trim();
  if (notesText.length > 0) {
    items.push({
      id: newId(),
      claim: notesText.length > 300 ? `${notesText.slice(0, 297)}…` : notesText,
      source: "Owner's notes",
      checkedDate: "",
      strength: "Unsupported",
      note: "Your own view or experience. Word it as opinion, or attach a source for any factual part.",
    });
  }
  return items;
}

export function evidenceFlags(evidence: EvidenceItem[]): { flagged: number; total: number } {
  return {
    total: evidence.length,
    flagged: evidence.filter(
      (e) => e.strength === "Weak" || e.strength === "Conflicting" || e.strength === "Unsupported",
    ).length,
  };
}