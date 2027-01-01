import { scopedStorageGet, scopedStorageRemove, scopedStorageSet } from "./account-switcher";

export const RECENT_SEARCHES_KEY = "bibliosaurus:recent-searches:v1";
export const MAX_RECENT_SEARCHES = 5;
const MAX_QUERY_LENGTH = 120;

export function normalizeRecentSearchQuery(raw: string): string {
  return raw.trim().slice(0, MAX_QUERY_LENGTH).trim();
}

/**
 * Pure helper that inserts an intentional search at the front, removes
 * case-insensitive duplicates, ignores blank input, and caps the list at 5.
 */
export function mergeRecentSearch(current: readonly string[], rawQuery: string): string[] {
  const cleaned = normalizeRecentSearchQuery(rawQuery);
  if (!cleaned) return [...current].slice(0, MAX_RECENT_SEARCHES);

  const key = cleaned.toLocaleLowerCase();
  const deduped = current.filter((item) => {
    const normalized = normalizeRecentSearchQuery(item);
    return normalized.length > 0 && normalized.toLocaleLowerCase() !== key;
  });

  return [cleaned, ...deduped].slice(0, MAX_RECENT_SEARCHES);
}

function sanitizeStoredList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== "string") continue;
    const cleaned = normalizeRecentSearchQuery(item);
    if (!cleaned) continue;
    const key = cleaned.toLocaleLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(cleaned);
    if (out.length >= MAX_RECENT_SEARCHES) break;
  }
  return out;
}

export function getRecentSearches(explicitScopeId?: string): string[] {
  try {
    const raw = scopedStorageGet(RECENT_SEARCHES_KEY, explicitScopeId);
    if (!raw) return [];
    return sanitizeStoredList(JSON.parse(raw));
  } catch {
    return [];
  }
}

export function saveRecentSearch(rawQuery: string, explicitScopeId?: string): string[] {
  const current = getRecentSearches(explicitScopeId);
  const cleaned = normalizeRecentSearchQuery(rawQuery);
  if (!cleaned) return current;

  const next = mergeRecentSearch(current, cleaned);
  try {
    scopedStorageSet(RECENT_SEARCHES_KEY, JSON.stringify(next), explicitScopeId);
  } catch {
    /* Storage is optional; searching continues normally if unavailable. */
  }
  return next;
}

export function removeRecentSearch(query: string, explicitScopeId?: string): string[] {
  const key = normalizeRecentSearchQuery(query).toLocaleLowerCase();
  const next = getRecentSearches(explicitScopeId).filter(
    (item) => normalizeRecentSearchQuery(item).toLocaleLowerCase() !== key,
  );
  try {
    if (next.length === 0) {
      scopedStorageRemove(RECENT_SEARCHES_KEY, explicitScopeId);
    } else {
      scopedStorageSet(RECENT_SEARCHES_KEY, JSON.stringify(next), explicitScopeId);
    }
  } catch {
    /* Ignore storage errors. */
  }
  return next;
}

export function clearRecentSearches(explicitScopeId?: string): string[] {
  try {
    scopedStorageRemove(RECENT_SEARCHES_KEY, explicitScopeId);
  } catch {
    /* Ignore storage errors. */
  }
  return [];
}
