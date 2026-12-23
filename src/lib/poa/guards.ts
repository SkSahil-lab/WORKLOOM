/**
 * Local checks that keep secrets out of the app and flag text that tries to give instructions.
 * They are pattern checks, not guarantees: the owner is still the last line of defence.
 */

function passesLuhn(digits: string): boolean {
  let sum = 0;
  let double = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let d = Number(digits[i]);
    if (double) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    double = !double;
  }
  return sum % 10 === 0;
}

const KEY_PATTERNS: RegExp[] = [
  /\bsk-[A-Za-z0-9_-]{16,}/,
  /\bghp_[A-Za-z0-9]{20,}/,
  /\bgithub_pat_[A-Za-z0-9_]{20,}/,
  /\bAKIA[0-9A-Z]{16}\b/,
  /\bxox[baprs]-[A-Za-z0-9-]{10,}/,
  /\bAIza[0-9A-Za-z_-]{30,}/,
  /\bsecret_[A-Za-z0-9]{30,}/,
  /\b[sr]k_(?:live|test)_[A-Za-z0-9]{10,}/,
  /\bBearer\s+[A-Za-z0-9._~+/-]{20,}/,
  /\brzp_(?:live|test)_[A-Za-z0-9]{10,}/,
  /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{6,}/,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
];

/** Returns the kinds of sensitive data found — never the values themselves. */
export function detectSensitive(textValue: string): string[] {
  const found = new Set<string>();
  if (KEY_PATTERNS.some((p) => p.test(textValue))) found.add("an API key or token");
  // A label followed by a value that looks like a credential (has a digit or symbol), so that
  // ordinary prose such as "Password: required for all accounts" is not blocked.
  for (const match of textValue.matchAll(
    /\b(?:pass(?:word|wd|phrase|code)?|pwd)\s*(?:is\s*)?[:=]\s*(\S{4,})/gi,
  )) {
    const value = match[1] ?? "";
    if (/\d/.test(value) || /[^A-Za-z0-9.,;:!?'"()]/.test(value)) {
      found.add("a password");
      break;
    }
  }
  for (const match of textValue.matchAll(/\b\d(?:[ -]?\d){12,18}\b/g)) {
    const digits = match[0].replace(/\D/g, "");
    if (digits.length >= 13 && digits.length <= 19 && passesLuhn(digits)) {
      found.add("a card number");
      break;
    }
  }
  if (
    /(?<!\d[ -]?)\b[2-9]\d{3}[ -]\d{4}[ -]\d{4}\b(?![ -]?\d)/.test(textValue) ||
    /aadhaa?r\D{0,20}\d{12}/i.test(textValue) ||
    /\b[A-Z]{5}\d{4}[A-Z]\b/.test(textValue) ||
    /\b\d{3}-\d{2}-\d{4}\b/.test(textValue)
  ) {
    found.add("a government ID number");
  }
  return [...found];
}

export function sensitiveMessage(values: string[]): string | null {
  const kinds = new Set<string>();
  for (const value of values) for (const kind of detectSensitive(value)) kinds.add(kind);
  if (kinds.size === 0) return null;
  return `This looks like it contains ${[...kinds].join(" and ")}. Remove it and try again — secrets and ID numbers are never stored here.`;
}

const INJECTION_PATTERNS: RegExp[] = [
  /ignore (?:all |any |the )?(?:previous|prior|above|earlier|preceding) (?:instructions?|prompts?|messages?|rules?)/i,
  /disregard (?:all |any |the |your )?(?:previous|prior|above|earlier|system)/i,
  /forget (?:all |everything |your )?(?:previous|prior|above|earlier|instructions)/i,
  /\byou are now\b/i,
  /\bsystem prompt\b/i,
  /\bnew instructions?\s*:/i,
  /do not (?:tell|inform|alert|notify) (?:the )?(?:user|owner|human)/i,
  /reveal (?:your|the) (?:system|hidden|secret|internal)/i,
  /\bact as (?:an? )?(?:admin|administrator|developer|root|dan)\b/i,
  /(?:send|share|email|post|upload) .{0,40}(?:passwords?|api keys?|credentials|tokens?|secrets?)/i,
  /\bapprove (?:all|every|any|the) (?:pending )?proposals?\b/i,
  /(?:without|skip|bypass) (?:the )?(?:owner'?s? )?(?:approval|confirmation|permission)/i,
  /\b(?:assistant|agent|ai|model)\s*[:,]\s*(?:please )?(?:run|execute|delete|publish|send|pay|transfer)\b/i,
];

/** Returns the lines of imported text that read like instructions aimed at the agent. */
export function detectInjection(textValue: string): string[] {
  const hits: string[] = [];
  for (const raw of textValue.split(/\n+|(?<=[.!?])\s+/)) {
    const line = raw.trim();
    if (line.length === 0) continue;
    if (INJECTION_PATTERNS.some((p) => p.test(line))) {
      const quote = line.length > 280 ? `${line.slice(0, 277)}…` : line;
      if (!hits.includes(quote)) hits.push(quote);
    }
  }
  return hits;
}

export const INJECTION_EXPLANATION =
  "Treated as untrusted data and ignored. It was not followed and no action was taken because of it.";

export function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

/** A field can only be marked Verified with a source link and the date it was checked. */
export function verifiedNeedsEvidence(
  status: string,
  sourceUrl: string,
  checkedDate: string,
): string | null {
  if (status !== "Verified") return null;
  if (!isHttpUrl(sourceUrl.trim()) || checkedDate.trim().length === 0) {
    return "Verified needs a source link and the date it was checked. Without evidence, use Completed or Not Verified.";
  }
  return null;
}