/**
 * A second copy of the records, kept in this browser's IndexedDB. The main copy stays where it
 * always was; snapshots are only ever read when the owner chooses to restore one.
 */

export const SNAPSHOT_LIMIT = 10;
export const SNAPSHOT_INTERVAL_MS = 60 * 60 * 1000;

const DB_NAME = "poa-snapshots";
const STORE = "snapshots";

export type Snapshot = { at: number; reason: string; raw: string };

/** An automatic snapshot is taken at most once an hour; a forced one (before a risky step) always. */
export function shouldSnapshot(lastAt: number | null, now: number, force: boolean): boolean {
  return force || lastAt === null || now - lastAt >= SNAPSHOT_INTERVAL_MS;
}

/** Which snapshot times to delete so that only the newest `limit` remain. */
export function snapshotsToPrune(times: number[], limit: number = SNAPSHOT_LIMIT): number[] {
  return [...times].sort((a, b) => b - a).slice(limit);
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") return reject(new Error("IndexedDB is not available"));
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE)) {
        request.result.createObjectStore(STORE, { keyPath: "at" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Could not open IndexedDB"));
    request.onblocked = () => reject(new Error("IndexedDB is blocked"));
  });
}

function done(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("IndexedDB write failed"));
    tx.onabort = () => reject(tx.error ?? new Error("IndexedDB write aborted"));
  });
}

function isSnapshot(value: unknown): value is Snapshot {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v["at"] === "number" && typeof v["reason"] === "string" && typeof v["raw"] === "string"
  );
}

/** Newest first. Returns an empty list when IndexedDB cannot be used. */
export async function listSnapshots(): Promise<Snapshot[]> {
  try {
    const db = await openDb();
    try {
      const tx = db.transaction(STORE, "readonly");
      const request = tx.objectStore(STORE).getAll();
      const all = await new Promise<unknown[]>((resolve, reject) => {
        request.onsuccess = () => resolve(request.result as unknown[]);
        request.onerror = () => reject(request.error ?? new Error("IndexedDB read failed"));
      });
      return all.filter(isSnapshot).sort((a, b) => b.at - a.at);
    } finally {
      db.close();
    }
  } catch {
    return [];
  }
}

/** Saves a copy when one is due (or forced) and trims the list. Returns whether a copy was saved. */
export async function saveSnapshot(raw: string, reason: string, force = false): Promise<boolean> {
  try {
    const existing = await listSnapshots();
    const newest = existing[0];
    const now = Date.now();
    if (!shouldSnapshot(newest ? newest.at : null, now, force)) return false;
    // Nothing changed since the newest copy: keep the list for copies that differ.
    if (newest && newest.raw === raw) return false;
    const db = await openDb();
    try {
      const tx = db.transaction(STORE, "readwrite");
      const store = tx.objectStore(STORE);
      store.put({ at: now, reason, raw } satisfies Snapshot);
      for (const at of snapshotsToPrune([now, ...existing.map((s) => s.at)])) store.delete(at);
      await done(tx);
      return true;
    } finally {
      db.close();
    }
  } catch {
    return false;
  }
}

export type StorageStatus = {
  supported: boolean;
  persisted: boolean | null;
  usedBytes: number | null;
  quotaBytes: number | null;
};

export async function storageStatus(): Promise<StorageStatus> {
  const none = { supported: false, persisted: null, usedBytes: null, quotaBytes: null };
  try {
    if (typeof navigator === "undefined" || !navigator.storage) return none;
    const persisted = navigator.storage.persisted ? await navigator.storage.persisted() : null;
    const estimate = navigator.storage.estimate ? await navigator.storage.estimate() : null;
    return {
      supported: true,
      persisted,
      usedBytes: estimate?.usage ?? null,
      quotaBytes: estimate?.quota ?? null,
    };
  } catch {
    return none;
  }
}

/** Asks the browser not to clear this site's data by itself. The browser may refuse. */
export async function requestPersistence(): Promise<boolean> {
  try {
    if (!navigator.storage?.persist) return false;
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}