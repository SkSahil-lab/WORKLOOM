import { FIELD_SECTION_KEYS, type ProjectModule } from "./schema";

export type ModuleProgress = { total: number; filled: number; verified: number; percent: number };

/** How much of a module the owner has actually filled in. Counted from the fields, never estimated. */
export function moduleProgress(module: ProjectModule): ModuleProgress {
  const fields = FIELD_SECTION_KEYS.flatMap((key) => module.sections[key]);
  const filled = fields.filter((f) => f.value.trim().length > 0).length;
  const verified = fields.filter((f) => f.status === "Verified").length;
  return {
    total: fields.length,
    filled,
    verified,
    percent: fields.length === 0 ? 0 : Math.round((filled / fields.length) * 100),
  };
}

const ACCENTS = ["--module-1", "--module-2", "--module-3", "--module-4", "--module-5"] as const;

/** A stable accent colour per module position, used only for decoration. */
export function moduleAccent(index: number): string {
  return `var(${ACCENTS[index % ACCENTS.length] ?? ACCENTS[0]})`;
}