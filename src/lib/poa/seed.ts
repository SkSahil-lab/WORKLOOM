import { defaultLoom } from "@/lib/loom/defaults";
import type {
  AppState,
  FieldSectionKey,
  ModuleField,
  ModuleKind,
  ProjectModule,
  WorkStatus,
} from "./schema";

/** Standard fields every module gets. Values stay empty ("Not verified") unless the owner supplied them. */
export const STANDARD_FIELDS: Record<FieldSectionKey, { label: string; volatile?: boolean }[]> = {
  brief: [
    { label: "Current product or focus" },
    { label: "Audience" },
    { label: "Objective" },
    { label: "Market" },
  ],
  validation: [
    { label: "Demand evidence" },
    { label: "Audience feedback" },
    { label: "Comparable products checked" },
  ],
  build: [{ label: "Current build state" }, { label: "Next build step" }],
  securityLegal: [
    { label: "Security test evidence" },
    { label: "Data handling" },
    { label: "Payment readiness" },
    { label: "Legal and tax review", volatile: true },
  ],
  store: [
    { label: "Platform", volatile: true },
    { label: "Price", volatile: true },
    { label: "Platform and payment fees", volatile: true },
  ],
  launch: [{ label: "Launch plan" }, { label: "Channels" }, { label: "Launch date" }],
};

type Known = Partial<
  Record<FieldSectionKey, Record<string, { value: string; status: WorkStatus }>>
>;

function buildSections(moduleId: string, known: Known): ProjectModule["sections"] {
  const make = (key: FieldSectionKey): ModuleField[] =>
    STANDARD_FIELDS[key].map((def, index) => {
      const supplied = known[key]?.[def.label];
      return {
        id: `${moduleId}-${key}-${index}`,
        label: def.label,
        value: supplied?.value ?? "",
        status: supplied?.status ?? "Not Verified",
        sourceUrl: "",
        checkedDate: "",
        volatile: def.volatile ?? false,
      };
    });
  return {
    brief: make("brief"),
    validation: make("validation"),
    build: make("build"),
    securityLegal: make("securityLegal"),
    store: make("store"),
    launch: make("launch"),
  };
}

export function createModule(input: {
  id: string;
  name: string;
  kind?: ModuleKind;
  description?: string;
  renamePending?: boolean;
  status?: WorkStatus;
  known?: Known;
  blockers?: string[];
}): ProjectModule {
  return {
    id: input.id,
    name: input.name,
    renamePending: input.renamePending ?? false,
    kind: input.kind ?? "product",
    description: input.description ?? "",
    status: input.status ?? "Not Verified",
    sections: buildSections(input.id, input.known ?? {}),
    blockers: (input.blockers ?? []).map((text, i) => ({ id: `${input.id}-blocker-${i}`, text })),
    nextActions: [],
    weeklyNumbers: [],
  };
}

/** Only facts the owner supplied are seeded. Everything else is left as "Not verified". */
export function createSeedState(): AppState {
  return {
    version: 1,
    modules: [
      createModule({
        id: "sukoon-together",
        name: "Sukoon Together",
        description: "Current workbook: Closer After Nikah.",
        known: {
          brief: {
            "Current product or focus": {
              value: "Workbook: Closer After Nikah",
              status: "Not Verified",
            },
            Audience: { value: "Adult married couples", status: "Planned" },
            Objective: { value: "First real sales", status: "Planned" },
            Market: { value: "India (planned price is for India)", status: "Planned" },
          },
          store: {
            Platform: { value: "Payhip with Razorpay", status: "Planned" },
            Price: { value: "₹499 (planned India price)", status: "Planned" },
          },
        },
      }),
      createModule({
        id: "pakka-prints",
        name: "Pakka Prints",
        renamePending: true,
        description:
          "Working name. Photo-frame template packs and a private in-browser photo studio.",
        known: {
          brief: {
            "Current product or focus": {
              value: "Photo-frame template packs and a private in-browser photo studio",
              status: "Not Verified",
            },
            Market: { value: "India first, then global", status: "Planned" },
          },
          securityLegal: {
            "Payment readiness": {
              value: "No real payments until database and security issues are fixed",
              status: "Blocked",
            },
          },
        },
        blockers: ["No real payments until database and security issues are fixed."],
      }),
      createModule({
        id: "linkedin",
        name: "LinkedIn",
        kind: "linkedin",
        description: "Daily research and draft workflow.",
        known: {
          brief: {
            "Current product or focus": {
              value:
                "Daily research and drafts on AI security, LLM red teaming and project updates",
              status: "Planned",
            },
          },
        },
      }),
      createModule({
        id: "job-applications",
        name: "Job Applications",
        kind: "jobs",
        description: "Applications built only from the owner-supplied master resume.",
        known: {
          brief: {
            "Current product or focus": {
              value:
                "Applications using only the owner-supplied master resume. No fabricated experience or qualifications.",
              status: "Planned",
            },
          },
        },
      }),
      createModule({
        id: "new-projects",
        name: "New Projects",
        kind: "ideas",
        description: "Idea intake and validation.",
        known: {
          brief: {
            "Current product or focus": { value: "Idea intake and validation", status: "Planned" },
          },
        },
      }),
    ],
    proposals: [],
    nextProposalId: 1,
    actionLog: [],
    decisions: [],
    sources: [],
    drafts: [],
    injectionWarnings: [],
    ideas: [],
    masterResume: null,
    session: { done: [], next: [], waiting: [], risks: [] },
    settings: {
      theme: "system",
      staleDays: 30,
      linkedinRotation: 0,
      linkedinTopics: "AI security, LLM red teaming, project updates",
      lastExportAt: "",
      systemReminders: false,
      paperLook: true,
      novaLook: true,
      voiceConsent: false,
      readAloud: false,
      loomLook: true,
    },
    tasks: [],
    templates: [],
    rules: [],
    automationLog: [],
    reviews: [],
    memoryFiles: [],
    loom: defaultLoom(),
    diagrams: [],
  };
}