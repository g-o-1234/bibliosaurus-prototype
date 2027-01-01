import { clearActiveChildSession } from "./child-session";

export const DEVICE_ACCOUNTS_KEY = "bibliosaurus:device-accounts:v1";
const LOCAL_VERIFIERS_KEY = "bibliosaurus:local-account-verifiers:v1";
const ACTIVE_ACCOUNT_ID_KEY = "bibliosaurus:active-account-id:v1";
const ACCOUNT_PREFIX = "bibliosaurus:acct:";

export const DEFAULT_DEMO_ACCOUNT_ID = "demo-reader";
export const GUEST_PRIVATE_ACCOUNT_ID = "__guest_private__";

export const ACCOUNT_CHANGE_EVENT = "bibliosaurus:account-change";
export const ACCOUNT_SWITCHER_OPEN_EVENT = "bibliosaurus:account-switcher-open";

export type SavedAccountKind = "local_family" | "supabase_parent" | "supabase_child";

/**
 * Safe public metadata stored for the device account picker.
 * NEVER contains plaintext passwords, password hashes, salts, or session tokens.
 */
export type SavedDeviceAccount = {
  id: string;
  username: string;
  displayName: string;
  avatarId: string;
  kind: SavedAccountKind;
  lastUsedAt: string;
  createdAt: string;
};

export type ActiveAccountState = {
  id: string;
  username: string;
  displayName: string;
  avatarId: string;
  kind: SavedAccountKind | "guest_private";
  isGuestPrivate: boolean;
  authenticatedAt: string;
};

type LocalPasswordVerifier = {
  algorithm: "pbkdf2-sha256-v1";
  salt: string;
  hash: string;
  iterations: number;
};

type VerifierStore = Record<string, LocalPasswordVerifier>;

// Ephemeral storage strictly in JS memory for Guest / Private sessions.
// Completely cleared on exit, sign-out, or switching to another account.
const ephemeralGuestMemory = new Map<string, string>();

let activeAccount: ActiveAccountState | null = null;
let signedOutState = false;
const accountListeners = new Set<(state: ActiveAccountState | null) => void>();

export function sanitizeAccountScopeId(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, "")
    .slice(0, 64);
  return cleaned || DEFAULT_DEMO_ACCOUNT_ID;
}

export function normalizeAccountUsername(raw: string): string {
  return raw.trim().toLowerCase();
}

function bytesToBase64Url(bytes: Uint8Array): string {
  if (typeof Buffer !== "undefined") {
    return Buffer.from(bytes).toString("base64url");
  }
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64UrlToBytes(input: string): Uint8Array {
  if (typeof Buffer !== "undefined") {
    return new Uint8Array(Buffer.from(input, "base64url"));
  }
  const padded = input
    .replace(/-/g, "+")
    .replace(/_/g, "/")
    .padEnd(Math.ceil(input.length / 4) * 4, "=");
  const binary = atob(padded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) out[i] = binary.charCodeAt(i);
  return out;
}

function constantTimeEqualBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length || a.length === 0) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= (a[i] ?? 0) ^ (b[i] ?? 0);
  }
  return diff === 0;
}

/**
 * Hashes a local device profile password with PBKDF2-SHA256 + unique random salt.
 * Used only for offline/preview multi-account testing when no backend server is active.
 */
export async function hashLocalPassword(password: string): Promise<LocalPasswordVerifier> {
  const iterations = 100_000;
  const salt = new Uint8Array(16);
  crypto.getRandomValues(salt);

  const enc = new TextEncoder();
  const baseKey = await crypto.subtle.importKey(
    "raw",
    enc.encode(password.normalize("NFKC")),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt, iterations, hash: "SHA-256" },
    baseKey,
    256,
  );
  return {
    algorithm: "pbkdf2-sha256-v1",
    salt: bytesToBase64Url(salt),
    hash: bytesToBase64Url(new Uint8Array(bits)),
    iterations,
  };
}

export async function verifyLocalPassword(
  password: string,
  verifier: LocalPasswordVerifier | undefined,
): Promise<boolean> {
  if (!verifier || verifier.algorithm !== "pbkdf2-sha256-v1" || !password) return false;
  try {
    const salt = base64UrlToBytes(verifier.salt);
    const expected = base64UrlToBytes(verifier.hash);
    if (salt.length < 16 || expected.length < 32) return false;
    const saltBuffer = new ArrayBuffer(salt.byteLength);
    new Uint8Array(saltBuffer).set(salt);
    const enc = new TextEncoder();
    const baseKey = await crypto.subtle.importKey(
      "raw",
      enc.encode(password.normalize("NFKC")),
      "PBKDF2",
      false,
      ["deriveBits"],
    );
    const bits = await crypto.subtle.deriveBits(
      {
        name: "PBKDF2",
        salt: saltBuffer,
        iterations: verifier.iterations,
        hash: "SHA-256",
      },
      baseKey,
      expected.length * 8,
    );
    return constantTimeEqualBytes(new Uint8Array(bits), expected);
  } catch {
    return false;
  }
}

/* ---------- Saved Device Accounts Registry ---------- */

function readVerifiers(): VerifierStore {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(LOCAL_VERIFIERS_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as VerifierStore;
  } catch {
    return {};
  }
}

function writeVerifiers(store: VerifierStore) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(LOCAL_VERIFIERS_KEY, JSON.stringify(store));
  } catch {
    /* ignore quota errors */
  }
}

export function getSavedDeviceAccounts(): SavedDeviceAccount[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(DEVICE_ACCOUNTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is SavedDeviceAccount =>
          Boolean(item) &&
          typeof item === "object" &&
          typeof (item as SavedDeviceAccount).id === "string" &&
          typeof (item as SavedDeviceAccount).username === "string" &&
          typeof (item as SavedDeviceAccount).displayName === "string",
      )
      .map((a) => ({
        id: sanitizeAccountScopeId(a.id),
        username: a.username.trim(),
        displayName: a.displayName.trim(),
        avatarId: typeof a.avatarId === "string" && a.avatarId ? a.avatarId : "sproutling",
        kind: a.kind ?? "local_family",
        lastUsedAt: typeof a.lastUsedAt === "string" ? a.lastUsedAt : new Date().toISOString(),
        createdAt: typeof a.createdAt === "string" ? a.createdAt : new Date().toISOString(),
      }))
      .sort((a, b) => Date.parse(b.lastUsedAt) - Date.parse(a.lastUsedAt));
  } catch {
    return [];
  }
}

function saveDeviceAccountsList(accounts: SavedDeviceAccount[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(DEVICE_ACCOUNTS_KEY, JSON.stringify(accounts));
  } catch {
    /* ignore quota errors */
  }
}

export function saveAccountToDevice(input: {
  id: string;
  username: string;
  displayName: string;
  avatarId?: string;
  kind: SavedAccountKind;
}): SavedDeviceAccount {
  const safeId = sanitizeAccountScopeId(input.id);
  const now = new Date().toISOString();
  const list = getSavedDeviceAccounts();
  const existing = list.find((a) => a.id === safeId);
  const entry: SavedDeviceAccount = {
    id: safeId,
    username: input.username.trim().slice(0, 40),
    displayName: input.displayName.trim().slice(0, 30) || input.username.trim().slice(0, 30),
    avatarId: input.avatarId?.trim() || existing?.avatarId || "sproutling",
    kind: input.kind,
    lastUsedAt: now,
    createdAt: existing?.createdAt ?? now,
  };
  const next = [entry, ...list.filter((a) => a.id !== safeId)];
  saveDeviceAccountsList(next);
  return entry;
}

/**
 * Removes an account entry from this device's saved-account switcher list ONLY.
 * Does NOT delete the user's cloud account, local reading data, or backend profile.
 */
export function removeSavedAccountFromDevice(accountId: string): SavedDeviceAccount[] {
  const safeId = sanitizeAccountScopeId(accountId);
  const next = getSavedDeviceAccounts().filter((a) => a.id !== safeId);
  saveDeviceAccountsList(next);
  if (typeof window !== "undefined") {
    try {
      if (window.localStorage.getItem(ACTIVE_ACCOUNT_ID_KEY) === safeId) {
        window.localStorage.removeItem(ACTIVE_ACCOUNT_ID_KEY);
      }
    } catch {
      /* ignore */
    }
  }
  emitAccountChange();
  return next;
}

export function hasLocalPasswordVerifier(accountId: string): boolean {
  const safeId = sanitizeAccountScopeId(accountId);
  return Boolean(readVerifiers()[safeId]);
}

/* ---------- Active Account & Storage Scoping ---------- */

function emitAccountChange() {
  for (const listener of accountListeners) {
    listener(activeAccount);
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(ACCOUNT_CHANGE_EVENT, { detail: activeAccount }));
  }
}

export function requestOpenAccountSwitcher() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(ACCOUNT_SWITCHER_OPEN_EVENT));
  }
}

export function subscribeActiveAccount(listener: (state: ActiveAccountState | null) => void) {
  accountListeners.add(listener);
  return () => {
    accountListeners.delete(listener);
  };
}

export function getActiveAccount(): ActiveAccountState | null {
  if (activeAccount) return activeAccount;
  if (signedOutState) return null;
  if (typeof window === "undefined") return null;

  try {
    const savedId = window.localStorage.getItem(ACTIVE_ACCOUNT_ID_KEY);
    if (savedId) {
      const found = getSavedDeviceAccounts().find((a) => a.id === sanitizeAccountScopeId(savedId));
      if (found && !hasLocalPasswordVerifier(found.id)) {
        activeAccount = {
          id: found.id,
          username: found.username,
          displayName: found.displayName,
          avatarId: found.avatarId,
          kind: found.kind,
          isGuestPrivate: false,
          authenticatedAt: new Date().toISOString(),
        };
        return activeAccount;
      }
    }
  } catch {
    /* ignore */
  }
  return null;
}

/**
 * Returns the storage namespace scope ID for the currently active reader:
 * - Guest/Private Session -> GUEST_PRIVATE_ACCOUNT_ID (memory-only, zero localStorage)
 * - Authenticated switched account -> sanitized account ID (isolated prefix)
 * - Default preview reader -> DEFAULT_DEMO_ACCOUNT_ID (preserves existing legacy keys)
 */
export function getActiveStorageScopeId(): string {
  const current = getActiveAccount();
  if (!current) return DEFAULT_DEMO_ACCOUNT_ID;
  if (current.isGuestPrivate) return GUEST_PRIVATE_ACCOUNT_ID;
  return sanitizeAccountScopeId(current.id);
}

export function isGuestPrivateSessionActive(): boolean {
  return Boolean(activeAccount?.isGuestPrivate);
}

export function isExplicitlySignedOut(): boolean {
  return signedOutState;
}

export function scopedKey(baseKey: string, explicitScopeId?: string): string {
  const scope = explicitScopeId
    ? sanitizeAccountScopeId(explicitScopeId)
    : getActiveStorageScopeId();
  if (scope === DEFAULT_DEMO_ACCOUNT_ID) return baseKey;
  if (scope === GUEST_PRIVATE_ACCOUNT_ID) return `${ACCOUNT_PREFIX}guest-private:${baseKey}`;
  return `${ACCOUNT_PREFIX}${scope}:${baseKey}`;
}

export function scopedStorageGet(baseKey: string, explicitScopeId?: string): string | null {
  const scope = explicitScopeId
    ? sanitizeAccountScopeId(explicitScopeId)
    : getActiveStorageScopeId();
  if (scope === GUEST_PRIVATE_ACCOUNT_ID) {
    return ephemeralGuestMemory.get(baseKey) ?? null;
  }
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(scopedKey(baseKey, scope));
  } catch {
    return null;
  }
}

export function scopedStorageSet(baseKey: string, value: string, explicitScopeId?: string): void {
  const scope = explicitScopeId
    ? sanitizeAccountScopeId(explicitScopeId)
    : getActiveStorageScopeId();
  if (scope === GUEST_PRIVATE_ACCOUNT_ID) {
    ephemeralGuestMemory.set(baseKey, value);
    return;
  }
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(scopedKey(baseKey, scope), value);
  } catch {
    /* ignore storage quota errors */
  }
}

export function scopedStorageRemove(baseKey: string, explicitScopeId?: string): void {
  const scope = explicitScopeId
    ? sanitizeAccountScopeId(explicitScopeId)
    : getActiveStorageScopeId();
  if (scope === GUEST_PRIVATE_ACCOUNT_ID) {
    ephemeralGuestMemory.delete(baseKey);
    return;
  }
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(scopedKey(baseKey, scope));
  } catch {
    /* ignore */
  }
}

export function clearGuestPrivateMemory() {
  ephemeralGuestMemory.clear();
}

export function setActiveAccountSession(next: ActiveAccountState | null, persistId = false) {
  if (activeAccount?.isGuestPrivate && (!next || !next.isGuestPrivate)) {
    ephemeralGuestMemory.clear();
  }
  activeAccount = next;
  signedOutState = next === null;
  if (typeof window !== "undefined") {
    try {
      if (next && !next.isGuestPrivate && persistId) {
        window.localStorage.setItem(ACTIVE_ACCOUNT_ID_KEY, next.id);
      } else if (!next || next.isGuestPrivate) {
        window.localStorage.removeItem(ACTIVE_ACCOUNT_ID_KEY);
      }
    } catch {
      /* ignore */
    }
  }
  if (next && !next.isGuestPrivate) {
    saveAccountToDevice({
      id: next.id,
      username: next.username,
      displayName: next.displayName,
      avatarId: next.avatarId,
      kind: next.kind === "guest_private" ? "local_family" : next.kind,
    });
  }
  emitAccountChange();
}

/* ---------- Local Family Account Management (preview / device multi-account) ---------- */

export async function createLocalFamilyAccount(input: {
  username: string;
  displayName: string;
  password: string;
  avatarId?: string;
}): Promise<ActiveAccountState> {
  const username = input.username.trim();
  const displayName = input.displayName.trim();
  const password = input.password;

  if (!/^[A-Za-z0-9._-]{3,24}$/.test(username)) {
    throw new Error(
      "Username must be 3–24 characters using letters, numbers, dots, dashes, or underscores.",
    );
  }
  if (!displayName || displayName.length > 30) {
    throw new Error("Display name must be between 1 and 30 characters.");
  }
  if (password.length < 6) {
    throw new Error("Password must be at least 6 characters.");
  }

  const normalized = normalizeAccountUsername(username);
  const existing = getSavedDeviceAccounts().find(
    (a) => normalizeAccountUsername(a.username) === normalized,
  );
  if (existing) {
    throw new Error("An account with that username already exists on this device.");
  }

  const accountId = `acct_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
  const verifier = await hashLocalPassword(password);
  const verifiers = readVerifiers();
  verifiers[accountId] = verifier;
  writeVerifiers(verifiers);

  const saved = saveAccountToDevice({
    id: accountId,
    username,
    displayName,
    avatarId: input.avatarId || "sproutling",
    kind: "local_family",
  });

  const session: ActiveAccountState = {
    id: saved.id,
    username: saved.username,
    displayName: saved.displayName,
    avatarId: saved.avatarId,
    kind: "local_family",
    isGuestPrivate: false,
    authenticatedAt: new Date().toISOString(),
  };
  clearActiveChildSession();
  setActiveAccountSession(session, false);
  return session;
}

export async function switchToLocalFamilyAccount(input: {
  accountId: string;
  password: string;
}): Promise<ActiveAccountState> {
  const safeId = sanitizeAccountScopeId(input.accountId);
  const account = getSavedDeviceAccounts().find((a) => a.id === safeId);
  if (!account) {
    throw new Error("Account not found on this device.");
  }
  const verifier = readVerifiers()[safeId];
  if (!verifier) {
    throw new Error("This account requires online sign-in to switch.");
  }
  const valid = await verifyLocalPassword(input.password, verifier);
  if (!valid) {
    throw new Error("Incorrect password. Please try again.");
  }

  const session: ActiveAccountState = {
    id: account.id,
    username: account.username,
    displayName: account.displayName,
    avatarId: account.avatarId,
    kind: "local_family",
    isGuestPrivate: false,
    authenticatedAt: new Date().toISOString(),
  };
  clearActiveChildSession();
  setActiveAccountSession(session, false);
  return session;
}

/**
 * Starts an ephemeral Guest / Private Session for shared school or library devices.
 * No reading data, highlights, vocabulary, or Lex conversations are saved to localStorage.
 */
export function startGuestPrivateSession(): ActiveAccountState {
  clearActiveChildSession();
  clearGuestPrivateMemory();
  const session: ActiveAccountState = {
    id: GUEST_PRIVATE_ACCOUNT_ID,
    username: "guest",
    displayName: "Guest Reader",
    avatarId: "guest",
    kind: "guest_private",
    isGuestPrivate: true,
    authenticatedAt: new Date().toISOString(),
  };
  setActiveAccountSession(session, false);
  return session;
}

/**
 * Signs out completely from the current session on this device.
 * Clears active tokens and ephemeral Guest/Private memory.
 * NEVER deletes saved accounts, cloud data, or other accounts' reading data.
 */
export function completeDeviceSignOut() {
  clearActiveChildSession();
  clearGuestPrivateMemory();
  setActiveAccountSession(null, false);
}

/**
 * Resets in-memory state for unit tests.
 */
export function _resetAccountSwitcherMemoryForTests() {
  activeAccount = null;
  signedOutState = false;
  ephemeralGuestMemory.clear();
}
