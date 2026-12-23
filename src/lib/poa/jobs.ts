import type { EvidenceItem } from "./schema";

const STOPWORDS = new Set(
  "a an and are as at be by for from has have in is it its of on or that the to was were will with you your our we they their this these those who what which when where how why not no yes can could should would may might must able about above across after all also any been being both but each either etc have having he her him his i if into more most much new nor only other over own per same she so some such than then there through under until up very via while within without work working role team teams join looking including include includes strong plus etc experience experienced years year required requirements preferred responsibilities ability skills skill knowledge using use used well good great excellent help build building ensure within based like need needs want us job position candidate candidates company opportunity day days high level time full part".split(
    " ",
  ),
);

function tokens(value: string): string[] {
  return value.toLowerCase().match(/[a-z][a-z0-9+#./-]*[a-z0-9+#]|[a-z]/g) ?? [];
}

/** Most frequent meaningful words in the job description. */
export function extractKeywords(jobDescription: string, limit = 24): string[] {
  const counts = new Map<string, number>();
  for (const token of tokens(jobDescription)) {
    if (token.length < 3 || STOPWORDS.has(token)) continue;
    counts.set(token, (counts.get(token) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([word]) => word);
}

export function matchKeywords(
  keywords: string[],
  resume: string,
): { matched: string[]; gaps: string[] } {
  const present = new Set(tokens(resume));
  const matched: string[] = [];
  const gaps: string[] = [];
  for (const keyword of keywords) (present.has(keyword) ? matched : gaps).push(keyword);
  return { matched, gaps };
}

const HEADINGS = [
  "summary",
  "profile",
  "objective",
  "experience",
  "work experience",
  "professional experience",
  "employment",
  "education",
  "skills",
  "technical skills",
  "projects",
  "certifications",
  "publications",
  "awards",
  "languages",
  "contact",
];

/**
 * Reformats the master resume as one plain column: no tables, no columns, plain headings.
 * It only re-lays out the owner's text — nothing is added, reworded or removed.
 */
export function toAtsResume(resume: string): string {
  const lines = resume
    .replace(/\r/g, "")
    .split("\n")
    .flatMap((line) => line.split(/\s*\|\s*|\t+/))
    .map((line) =>
      line
        .trim()
        .replace(/^[•●▪■◦·*–-]\s*/, "- ")
        .replace(/\s{2,}/g, " "),
    );
  const out: string[] = [];
  for (const line of lines) {
    if (line.length === 0) {
      if (out[out.length - 1] !== "") out.push("");
      continue;
    }
    const bare = line.replace(/[:\s]+$/, "").toLowerCase();
    if (HEADINGS.includes(bare)) {
      if (out.length > 0 && out[out.length - 1] !== "") out.push("");
      out.push(bare.toUpperCase());
    } else {
      out.push(line);
    }
  }
  return out.join("\n").trim();
}

export type JobApplication = {
  keywords: string[];
  matched: string[];
  gaps: string[];
  atsResume: string;
  coverLetter: string;
};

export function buildApplication(input: {
  resume: string;
  jobTitle: string;
  company: string;
  jobDescription: string;
}): JobApplication | { error: string } {
  if (input.resume.trim().length < 80) {
    return { error: "Add your master resume first. Applications are built only from it." };
  }
  const keywords = extractKeywords(input.jobDescription);
  const { matched, gaps } = matchKeywords(keywords, input.resume);
  const role = input.jobTitle.trim();
  const company = input.company.trim();
  const overlap =
    matched.length > 0
      ? `My resume shows work involving ${matched.slice(0, 6).join(", ")}.`
      : "[Your resume does not share keywords with this description. Decide whether this role is a fit before applying.]";
  const coverLetter = [
    "Dear Hiring Team,",
    `I am applying for the ${role} role${company ? ` at ${company}` : ""}. ${overlap}`,
    "[Add one specific example from your master resume here, in your own words. Do not add anything the resume does not show.]",
    "I would welcome the chance to discuss how my background fits this role.",
    "Kind regards,\n[Your name]",
  ].join("\n\n");
  return { keywords, matched, gaps, atsResume: toAtsResume(input.resume), coverLetter };
}

export function buildJobEvidence(app: JobApplication, newId: () => string): EvidenceItem[] {
  return [
    ...app.matched.map((keyword) => ({
      id: newId(),
      claim: `Resume mentions “${keyword}”.`,
      source: "Owner-supplied master resume",
      checkedDate: "",
      strength: "Moderate" as const,
      note: "Word match only. Confirm the resume really shows this experience.",
    })),
    ...app.gaps.map((keyword) => ({
      id: newId(),
      claim: `Job description asks for “${keyword}”.`,
      source: "Not found in master resume",
      checkedDate: "",
      strength: "Unsupported" as const,
      note: "Honest gap. Do not claim this unless you add it to your master resume truthfully.",
    })),
  ];
}