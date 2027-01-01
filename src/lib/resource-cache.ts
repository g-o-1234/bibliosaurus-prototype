// Only public service results belong here, never account or session data.
type Entry<T> = { at: number; value: T };
const memory = new Map<string, Entry<unknown>>();
const pending = new Map<string, Promise<unknown>>();
const PREFIX = "bibliosaurus:public:v1:";
const MAX_ENTRIES = 80;

export function cachedResource<T>(key: string): Entry<T> | undefined {
  const hit = memory.get(key);
  if (hit) return hit as Entry<T>;
  if (typeof window === "undefined") return;
  try {
    const raw = window.localStorage.getItem(PREFIX + key);
    if (!raw) return;
    const entry = JSON.parse(raw) as Entry<T>;
    if (!entry || !Number.isFinite(entry.at) || !("value" in entry)) return;
    memory.set(key, entry);
    return entry;
  } catch {
    return;
  }
}

export function saveResource<T>(key: string, value: T) {
  const entry = { at: Date.now(), value };
  memory.set(key, entry);
  if (memory.size > MAX_ENTRIES) {
    const oldest = memory.keys().next().value;
    if (oldest) memory.delete(oldest);
  }
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(PREFIX + key, JSON.stringify(entry));
    const keys = Object.keys(window.localStorage).filter((k) => k.startsWith(PREFIX));
    if (keys.length > MAX_ENTRIES) {
      const oldest = keys
        .map((k) => ({
          key: k,
          at: (JSON.parse(window.localStorage.getItem(k) ?? "{}") as { at?: number }).at ?? 0,
        }))
        .sort((a, b) => a.at - b.at)[0];
      if (oldest) window.localStorage.removeItem(oldest.key);
    }
  } catch {
    /* Cache is optional in private browsing or when storage is full. */
  }
}

export function deduplicate<T>(key: string, load: () => Promise<T>): Promise<T> {
  const existing = pending.get(key);
  if (existing) return existing as Promise<T>;
  const promise = load().finally(() => pending.delete(key));
  pending.set(key, promise);
  return promise;
}

export function listCachedResources<T>(keyPrefix: string): T[] {
  const out: T[] = [];
  const seenKeys = new Set<string>();
  for (const [k, entry] of memory.entries()) {
    if (k.startsWith(keyPrefix)) {
      seenKeys.add(k);
      out.push(entry.value as T);
    }
  }
  if (typeof window === "undefined") return out;
  try {
    const fullPrefix = PREFIX + keyPrefix;
    for (let i = 0; i < window.localStorage.length; i++) {
      const storageKey = window.localStorage.key(i);
      if (!storageKey || !storageKey.startsWith(fullPrefix)) continue;
      const logicalKey = storageKey.slice(PREFIX.length);
      if (seenKeys.has(logicalKey)) continue;
      const raw = window.localStorage.getItem(storageKey);
      if (!raw) continue;
      const parsed = JSON.parse(raw) as Entry<T>;
      if (parsed && Number.isFinite(parsed.at) && "value" in parsed) {
        seenKeys.add(logicalKey);
        out.push(parsed.value);
      }
    }
  } catch {
    /* ignore storage errors */
  }
  return out;
}
