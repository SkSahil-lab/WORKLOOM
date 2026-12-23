export type CopyOutcome = "copied" | "manual";

/**
 * Copies text for the owner to paste elsewhere. Tries the clipboard, then the older selection
 * method, and otherwise reports "manual" so the page can select the text for a hand copy.
 */
export async function copyText(value: string): Promise<CopyOutcome> {
  try {
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value);
      return "copied";
    }
  } catch {
    // Blocked by the browser or a permission: fall through to the older method.
  }
  const area = document.createElement("textarea");
  try {
    area.value = value;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    if (document.execCommand("copy")) return "copied";
  } catch {
    // Not supported here.
  } finally {
    area.remove();
  }
  return "manual";
}