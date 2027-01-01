import type { AnyRouter } from "@tanstack/react-router";

const STORAGE_KEY = "bibliosaurus:history-paths:v1";
const MAX_STORED_ENTRIES = 60;

const UNSAFE_BACK_PREFIXES = ["/auth", "/child-login", "/reset-password", "/welcome"];

export const FALLBACK_BACK_PATH = "/explore";

export type HistoryPathMap = Record<number, string>;

let memoryPaths: HistoryPathMap = {};
let memoryHydrated = false;

function normalizePathname(pathname: string): string {
  if (!pathname) return "/";
  const trimmed = pathname.split("?")[0]?.split("#")[0] ?? "/";
  if (trimmed.length > 1 && trimmed.endsWith("/")) {
    return trimmed.slice(0, -1);
  }
  return trimmed || "/";
}

function readStorage(): HistoryPathMap {
  if (memoryHydrated) return memoryPaths;
  memoryHydrated = true;
  if (typeof window === "undefined") return memoryPaths;
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return memoryPaths;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== "object") return memoryPaths;
    const next: HistoryPathMap = {};
    for (const [k, v] of Object.entries(parsed)) {
      const idx = Number(k);
      if (Number.isInteger(idx) && idx >= 0 && typeof v === "string" && v.startsWith("/")) {
        next[idx] = normalizePathname(v);
      }
    }
    memoryPaths = next;
  } catch {
    // Ignore storage access or parse failures (e.g. private browsing restrictions).
  }
  return memoryPaths;
}

function writeStorage(map: HistoryPathMap): void {
  memoryPaths = map;
  memoryHydrated = true;
  if (typeof window === "undefined") return;
  try {
    const keys = Object.keys(map)
      .map(Number)
      .filter((k) => Number.isInteger(k) && k >= 0)
      .sort((a, b) => a - b);
    const trimmed: HistoryPathMap = {};
    const slice =
      keys.length > MAX_STORED_ENTRIES ? keys.slice(keys.length - MAX_STORED_ENTRIES) : keys;
    for (const k of slice) {
      const val = map[k];
      if (val) trimmed[k] = val;
    }
    memoryPaths = trimmed;
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    // Ignore storage quota or access errors.
  }
}

export function clearRecordedHistoryPaths(): void {
  memoryPaths = {};
  memoryHydrated = true;
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore.
  }
}

export function getHistoryIndex(
  state: unknown = typeof window !== "undefined" ? window.history.state : undefined,
): number {
  if (!state || typeof state !== "object") return 0;
  const idx = (state as { __TSR_index?: unknown }).__TSR_index;
  return typeof idx === "number" && Number.isInteger(idx) && idx >= 0 ? idx : 0;
}

export function isSafeInAppBackPath(pathname?: string | null): boolean {
  if (!pathname || !pathname.startsWith("/")) return false;
  const clean = normalizePathname(pathname);
  return !UNSAFE_BACK_PREFIXES.some((prefix) => clean === prefix || clean.startsWith(`${prefix}/`));
}

export function getBackLabelForPath(pathname?: string | null): string {
  if (!pathname) return "Back";
  const clean = normalizePathname(pathname);
  if (clean === "/explore") return "Explore Library";
  if (clean === "/shelf") return "My Library";
  if (clean === "/dashboard") return "Dashboard";
  if (clean === "/read") return "Read";
  if (clean.startsWith("/book/")) return "Book details";
  if (clean.startsWith("/read/")) return "Reader";
  if (clean === "/world") return "Dinosaur World";
  if (clean === "/lex") return "Ask Lex";
  if (clean === "/achievements") return "Achievements";
  if (clean === "/settings") return "Settings";
  return "Back";
}

export function recordHistoryPath(index: number, pathname: string): void {
  if (!Number.isInteger(index) || index < 0 || !pathname.startsWith("/")) return;
  const map = { ...readStorage() };
  map[index] = normalizePathname(pathname);
  writeStorage(map);
}

export function getRecordedHistoryPath(index: number): string | undefined {
  if (!Number.isInteger(index) || index < 0) return undefined;
  return readStorage()[index];
}

export type BackTarget = {
  /** True when clicking Back should pop the real browser/router history stack. */
  shouldGoBack: boolean;
  /** Safe fallback route when there is no previous in-app history entry. */
  fallbackPath: typeof FALLBACK_BACK_PATH;
  /** Human-readable destination label for buttons, tooltips, and screen readers. */
  label: string;
  /** Recorded previous pathname, if available. */
  previousPathname?: string;
};

export function resolveBackTarget(params: {
  historyIndex: number;
  canGoBack: boolean;
  previousPathname?: string | undefined;
}): BackTarget {
  const { historyIndex, canGoBack, previousPathname } = params;
  if (!canGoBack || historyIndex <= 0) {
    return {
      shouldGoBack: false,
      fallbackPath: FALLBACK_BACK_PATH,
      label: getBackLabelForPath(FALLBACK_BACK_PATH),
    };
  }
  if (previousPathname && !isSafeInAppBackPath(previousPathname)) {
    return {
      shouldGoBack: false,
      fallbackPath: FALLBACK_BACK_PATH,
      label: getBackLabelForPath(FALLBACK_BACK_PATH),
      previousPathname,
    };
  }
  return {
    shouldGoBack: true,
    fallbackPath: FALLBACK_BACK_PATH,
    label: getBackLabelForPath(previousPathname),
    ...(previousPathname ? { previousPathname } : {}),
  };
}

export function getCurrentBackTarget(router: {
  history: { canGoBack: () => boolean };
}): BackTarget {
  const historyIndex = getHistoryIndex();
  const previousPathname = historyIndex > 0 ? getRecordedHistoryPath(historyIndex - 1) : undefined;
  return resolveBackTarget({
    historyIndex,
    canGoBack: router.history.canGoBack(),
    previousPathname,
  });
}

export function executeBackNavigation(router: {
  history: { canGoBack: () => boolean; back: () => void };
  navigate: (opts: { to: typeof FALLBACK_BACK_PATH }) => unknown;
}): BackTarget {
  const target = getCurrentBackTarget(router);
  if (target.shouldGoBack) {
    router.history.back();
  } else {
    void router.navigate({ to: target.fallbackPath });
  }
  return target;
}

/**
 * Passively tracks pathname labels by TanStack Router history index so back
 * buttons can show accurate context and avoid returning to auth routes.
 * Navigation itself always uses the native router history stack.
 */
export function attachBackNavigationTracker(router: AnyRouter): () => void {
  if (typeof window === "undefined") return () => undefined;

  const initialState = router.state.location;
  recordHistoryPath(getHistoryIndex(initialState.state), initialState.pathname);

  return router.subscribe("onResolved", ({ fromLocation, toLocation }) => {
    if (fromLocation) {
      recordHistoryPath(getHistoryIndex(fromLocation.state), fromLocation.pathname);
    }
    recordHistoryPath(getHistoryIndex(toLocation.state), toLocation.pathname);
  });
}
