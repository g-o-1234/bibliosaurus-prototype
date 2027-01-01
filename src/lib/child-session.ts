import type { SafeChildProfile } from "./family-validation";

export type ActiveChildSession = {
  sessionToken: string;
  expiresAt: string;
  profile: SafeChildProfile;
};

// Child session tokens are intentionally held in JS memory only —
// never written to localStorage, sessionStorage, or readable cookies.
let activeSession: ActiveChildSession | null = null;
const listeners = new Set<(session: ActiveChildSession | null) => void>();

export function getActiveChildSession(): ActiveChildSession | null {
  if (!activeSession) return null;
  if (Date.parse(activeSession.expiresAt) <= Date.now()) {
    activeSession = null;
    notify();
    return null;
  }
  return activeSession;
}

export function setActiveChildSession(session: ActiveChildSession | null) {
  activeSession = session;
  notify();
}

export function clearActiveChildSession() {
  activeSession = null;
  notify();
}

export function subscribeChildSession(cb: (session: ActiveChildSession | null) => void) {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

function notify() {
  for (const cb of listeners) cb(activeSession);
}
