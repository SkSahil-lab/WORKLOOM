/**
 * The only place the offline worker is switched on. It is refused in development, inside the
 * editor's preview frame and on every Lovable preview address, because a worker there would keep
 * serving old pages. Add ?sw=off to any address to switch it off again.
 */

const SW_URL = "/sw.js";
const PREVIEW_LABEL = /^(?:id-preview|preview)(?:-[a-z0-9]+)?--.+$/;
const PREVIEW_DOMAINS = [".lovable.app", ".gpt-eng.com", ".gptengineer.run"];
const DEV_LABEL = /^project--.+-dev$/;

export type AddressKind = "local" | "preview" | "published";

export function addressKind(hostname: string): AddressKind {
  const host = hostname.toLowerCase();
  if (host === "localhost" || host === "127.0.0.1" || host === "[::1]") return "local";
  const label = host.split(".")[0] ?? "";
  for (const domain of PREVIEW_DOMAINS) {
    if (host.endsWith(domain) && (PREVIEW_LABEL.test(label) || DEV_LABEL.test(label))) {
      return "preview";
    }
  }
  for (const domain of ["lovableproject.com", "lovableproject-dev.com", "beta.lovable.dev"]) {
    if (host === domain || host.endsWith(`.${domain}`)) return "preview";
  }
  return "published";
}

export function offlineAllowed(input: {
  hostname: string;
  search: string;
  production: boolean;
  framed: boolean;
}): boolean {
  if (!input.production || input.framed) return false;
  if (new URLSearchParams(input.search).get("sw") === "off") return false;
  return addressKind(input.hostname) === "published";
}

async function unregisterAppWorkers(): Promise<void> {
  const registrations = await navigator.serviceWorker.getRegistrations();
  await Promise.all(
    registrations
      .filter((r) => {
        const url = r.active?.scriptURL ?? r.waiting?.scriptURL ?? r.installing?.scriptURL ?? "";
        return url.endsWith(SW_URL);
      })
      .map((r) => r.unregister()),
  );
}

function isFramed(): boolean {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export type OfflineState = "unsupported" | "off-here" | "ready" | "failed";

export async function registerOffline(): Promise<OfflineState> {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return "unsupported";
  const allowed = offlineAllowed({
    hostname: window.location.hostname,
    search: window.location.search,
    production: import.meta.env.PROD,
    framed: isFramed(),
  });
  try {
    if (!allowed) {
      await unregisterAppWorkers();
      return "off-here";
    }
    const registration = await navigator.serviceWorker.register(SW_URL, { scope: "/" });
    try {
      // The worker only keeps pages opened after it took control, so add the current one.
      const cache = await caches.open(`workbox-runtime-${registration.scope}`);
      if (!(await cache.match(window.location.pathname))) {
        await cache.add(window.location.pathname);
      }
    } catch {
      // The page still works online; it is just not kept for offline use yet.
    }
    return "ready";
  } catch {
    return "failed";
  }
}