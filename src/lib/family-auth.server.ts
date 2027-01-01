import {
  generateSessionToken,
  hashPassword,
  hashSessionToken,
  verifyPassword,
  type StoredPasswordHash,
} from "./family-crypto.server";
import {
  childChangePasswordSchema,
  childLoginSchema,
  CONSENT_POLICY_VERSION,
  createChildProfileSchema,
  createFamilyConsentSchema,
  deleteChildProfileSchema,
  deleteFamilyAccountSchema,
  normalizeUsername,
  parentResetChildPasswordSchema,
  saveChildStateSchema,
  updateChildProfileSchema,
  type ChildReadingNamespace,
  type SafeChildProfile,
  type SafeFamilySummary,
} from "./family-validation";

export const CHILD_SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
export const MAX_FAILED_LOGIN_ATTEMPTS = 5;
export const LOGIN_LOCKOUT_MS = 15 * 60 * 1000; // 15 minutes
export const MAX_CHILDREN_PER_FAMILY = 12;

export type FamilyRecord = {
  id: string;
  ownerUserId: string;
  familyName: string;
  emailVerifiedAt: string | null;
  consentGrantedAt: string | null;
  consentPolicyVersion: string | null;
  createdAt: string;
  updatedAt: string;
};

export type ConsentEventRecord = {
  id: string;
  familyId: string;
  ownerUserId: string;
  consentType: "parent_guardian_account" | "child_profile_creation" | "consent_withdrawn";
  policyVersion: string;
  emailVerifiedSnapshot: boolean;
  note: string | null;
  createdAt: string;
};

export type ChildProfileRecord = {
  id: string;
  familyId: string;
  username: string;
  usernameNormalized: string;
  displayName: string;
  avatarId: string | null;
  preferredLanguage: string;
  isActive: boolean;
  passwordUpdatedAt: string;
  lastLoginAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type ChildSessionRecord = {
  id: string;
  childId: string;
  familyId: string;
  tokenHash: string;
  createdAt: string;
  expiresAt: string;
  lastSeenAt: string;
  revokedAt: string | null;
};

export type AuthAttemptRecord = {
  usernameNormalized: string;
  failedCount: number;
  firstFailedAt: string | null;
  lastFailedAt: string | null;
  lockedUntil: string | null;
};

export type ChildReadingStateRecord = {
  childId: string;
  familyId: string;
  namespace: ChildReadingNamespace;
  data: Record<string, unknown>;
  updatedAt: string;
};

export interface FamilyRepository {
  getFamilyByOwner(ownerUserId: string): Promise<FamilyRecord | null>;
  getFamilyById(familyId: string): Promise<FamilyRecord | null>;
  upsertFamily(input: {
    ownerUserId: string;
    familyName: string;
    emailVerifiedAt: string | null;
    consentGrantedAt: string | null;
    consentPolicyVersion: string | null;
  }): Promise<FamilyRecord>;
  recordConsentEvent(input: {
    familyId: string;
    ownerUserId: string;
    consentType: ConsentEventRecord["consentType"];
    policyVersion: string;
    emailVerifiedSnapshot: boolean;
    note: string | null;
  }): Promise<ConsentEventRecord>;
  listConsentEvents(familyId: string): Promise<ConsentEventRecord[]>;

  listChildrenByFamily(familyId: string): Promise<ChildProfileRecord[]>;
  getChildById(childId: string): Promise<ChildProfileRecord | null>;
  getChildByUsername(usernameNormalized: string): Promise<ChildProfileRecord | null>;
  createChild(input: {
    familyId: string;
    username: string;
    usernameNormalized: string;
    displayName: string;
    avatarId: string | null;
    preferredLanguage: string;
    credential: StoredPasswordHash;
  }): Promise<ChildProfileRecord>;
  updateChild(
    childId: string,
    familyId: string,
    patch: {
      username?: string;
      usernameNormalized?: string;
      displayName?: string;
      avatarId?: string | null;
      preferredLanguage?: string;
      isActive?: boolean;
      lastLoginAt?: string;
      passwordUpdatedAt?: string;
    },
  ): Promise<ChildProfileRecord | null>;
  deleteChild(childId: string, familyId: string): Promise<boolean>;

  getCredential(childId: string): Promise<StoredPasswordHash | null>;
  setCredential(childId: string, credential: StoredPasswordHash): Promise<void>;

  createSession(input: {
    childId: string;
    familyId: string;
    tokenHash: string;
    expiresAt: string;
  }): Promise<ChildSessionRecord>;
  getSessionByTokenHash(tokenHash: string): Promise<ChildSessionRecord | null>;
  touchSession(sessionId: string, nowIso: string): Promise<void>;
  revokeSessionByTokenHash(tokenHash: string, nowIso: string): Promise<void>;
  revokeAllSessionsForChild(childId: string, exceptSessionId?: string): Promise<void>;

  getAuthAttempt(usernameNormalized: string): Promise<AuthAttemptRecord | null>;
  saveAuthAttempt(record: AuthAttemptRecord): Promise<void>;
  clearAuthAttempt(usernameNormalized: string): Promise<void>;

  getChildState(
    childId: string,
    familyId: string,
  ): Promise<Record<string, Record<string, unknown>>>;
  saveChildState(
    childId: string,
    familyId: string,
    namespace: ChildReadingNamespace,
    data: Record<string, unknown>,
  ): Promise<ChildReadingStateRecord>;

  deleteFamilyCascade(familyId: string, ownerUserId: string): Promise<void>;
}

export class FamilyAuthError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number = 400,
    public readonly code: string = "FAMILY_AUTH_ERROR",
  ) {
    super(message);
    this.name = "FamilyAuthError";
  }
}

export function toSafeFamily(row: FamilyRecord): SafeFamilySummary {
  return {
    id: row.id,
    familyName: row.familyName,
    emailVerified: Boolean(row.emailVerifiedAt),
    emailVerifiedAt: row.emailVerifiedAt,
    consentGranted: Boolean(row.consentGrantedAt),
    consentGrantedAt: row.consentGrantedAt,
    consentPolicyVersion: row.consentPolicyVersion,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function toSafeChild(row: ChildProfileRecord): SafeChildProfile {
  return {
    id: row.id,
    familyId: row.familyId,
    username: row.username,
    displayName: row.displayName,
    avatarId: row.avatarId,
    preferredLanguage: row.preferredLanguage,
    isActive: row.isActive,
    passwordUpdatedAt: row.passwordUpdatedAt,
    lastLoginAt: row.lastLoginAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export type ParentActor = {
  userId: string;
  emailConfirmedAt: string | null;
};

export function createFamilyAuthService(
  repo: FamilyRepository,
  options: { now?: () => number; deleteAuthUser?: (userId: string) => Promise<void> } = {},
) {
  const now = () => options.now?.() ?? Date.now();
  const nowIso = () => new Date(now()).toISOString();

  async function requireVerifiedFamilyWithConsent(actor: ParentActor): Promise<FamilyRecord> {
    if (!actor.emailConfirmedAt) {
      throw new FamilyAuthError(
        "Please verify your parent or guardian email address first.",
        403,
        "EMAIL_NOT_VERIFIED",
      );
    }
    const family = await repo.getFamilyByOwner(actor.userId);
    if (!family || !family.consentGrantedAt) {
      throw new FamilyAuthError(
        "Please complete parental consent setup before managing child profiles.",
        403,
        "CONSENT_REQUIRED",
      );
    }
    if (!family.emailVerifiedAt) {
      return repo.upsertFamily({
        ownerUserId: actor.userId,
        familyName: family.familyName,
        emailVerifiedAt: actor.emailConfirmedAt,
        consentGrantedAt: family.consentGrantedAt,
        consentPolicyVersion: family.consentPolicyVersion,
      });
    }
    return family;
  }

  async function requireActiveChildSession(rawToken: string): Promise<{
    session: ChildSessionRecord;
    child: ChildProfileRecord;
    family: FamilyRecord;
  }> {
    if (!rawToken || rawToken.length < 16) {
      throw new FamilyAuthError("Not signed in.", 401, "UNAUTHORIZED");
    }
    const tokenHash = hashSessionToken(rawToken);
    const session = await repo.getSessionByTokenHash(tokenHash);
    if (!session || session.revokedAt) {
      throw new FamilyAuthError("Your session expired. Please sign in again.", 401, "UNAUTHORIZED");
    }
    if (Date.parse(session.expiresAt) <= now()) {
      await repo.revokeSessionByTokenHash(tokenHash, nowIso());
      throw new FamilyAuthError("Your session expired. Please sign in again.", 401, "UNAUTHORIZED");
    }
    const child = await repo.getChildById(session.childId);
    if (!child || !child.isActive || child.familyId !== session.familyId) {
      await repo.revokeAllSessionsForChild(session.childId);
      throw new FamilyAuthError("This profile is no longer active.", 401, "UNAUTHORIZED");
    }
    const family = await repo.getFamilyById(session.familyId);
    if (!family || !family.consentGrantedAt || !family.emailVerifiedAt) {
      await repo.revokeAllSessionsForChild(session.childId);
      throw new FamilyAuthError(
        "A parent or guardian must confirm this family account before signing in.",
        403,
        "CONSENT_REQUIRED",
      );
    }
    await repo.touchSession(session.id, nowIso());
    return { session, child, family };
  }

  return {
    async getParentOverview(actor: ParentActor) {
      const family = await repo.getFamilyByOwner(actor.userId);
      const children = family ? await repo.listChildrenByFamily(family.id) : [];
      const consentEvents = family ? await repo.listConsentEvents(family.id) : [];
      return {
        emailVerified: Boolean(actor.emailConfirmedAt),
        emailConfirmedAt: actor.emailConfirmedAt,
        family: family ? toSafeFamily(family) : null,
        children: children.map(toSafeChild),
        consentEvents: consentEvents.map((ev) => ({
          id: ev.id,
          consentType: ev.consentType,
          policyVersion: ev.policyVersion,
          emailVerifiedSnapshot: ev.emailVerifiedSnapshot,
          note: ev.note,
          createdAt: ev.createdAt,
        })),
      };
    },

    async setupFamilyWithConsent(actor: ParentActor, rawInput: unknown) {
      const parsed = createFamilyConsentSchema.safeParse(rawInput);
      if (!parsed.success) {
        throw new FamilyAuthError(
          parsed.error.issues[0]?.message ?? "Invalid consent request.",
          400,
          "INVALID_INPUT",
        );
      }
      if (!actor.emailConfirmedAt) {
        throw new FamilyAuthError(
          "Please verify your parent or guardian email address before granting consent.",
          403,
          "EMAIL_NOT_VERIFIED",
        );
      }
      const existing = await repo.getFamilyByOwner(actor.userId);
      const consentAt = existing?.consentGrantedAt ?? nowIso();
      const family = await repo.upsertFamily({
        ownerUserId: actor.userId,
        familyName: parsed.data.familyName,
        emailVerifiedAt: actor.emailConfirmedAt,
        consentGrantedAt: consentAt,
        consentPolicyVersion: CONSENT_POLICY_VERSION,
      });
      await repo.recordConsentEvent({
        familyId: family.id,
        ownerUserId: actor.userId,
        consentType: "parent_guardian_account",
        policyVersion: parsed.data.policyVersion,
        emailVerifiedSnapshot: true,
        note: "Parent/guardian verified email and confirmed family account consent.",
      });
      return toSafeFamily(family);
    },

    async createChildProfile(actor: ParentActor, rawInput: unknown) {
      const parsed = createChildProfileSchema.safeParse(rawInput);
      if (!parsed.success) {
        throw new FamilyAuthError(
          parsed.error.issues[0]?.message ?? "Invalid child profile details.",
          400,
          "INVALID_INPUT",
        );
      }
      const family = await requireVerifiedFamilyWithConsent(actor);
      const existingChildren = await repo.listChildrenByFamily(family.id);
      if (existingChildren.length >= MAX_CHILDREN_PER_FAMILY) {
        throw new FamilyAuthError(
          `Each family can have up to ${MAX_CHILDREN_PER_FAMILY} child profiles.`,
          400,
          "CHILD_LIMIT_REACHED",
        );
      }
      const usernameNormalized = normalizeUsername(parsed.data.username);
      const conflict = await repo.getChildByUsername(usernameNormalized);
      if (conflict) {
        throw new FamilyAuthError(
          "That username is already taken. Please pick another.",
          409,
          "USERNAME_TAKEN",
        );
      }
      const credential = await hashPassword(parsed.data.password);
      const created = await repo.createChild({
        familyId: family.id,
        username: parsed.data.username,
        usernameNormalized,
        displayName: parsed.data.displayName,
        avatarId: parsed.data.avatarId ?? "sproutling",
        preferredLanguage: parsed.data.preferredLanguage ?? "en",
        credential,
      });
      await repo.recordConsentEvent({
        familyId: family.id,
        ownerUserId: actor.userId,
        consentType: "child_profile_creation",
        policyVersion: family.consentPolicyVersion ?? CONSENT_POLICY_VERSION,
        emailVerifiedSnapshot: true,
        note: `Created child profile "${created.username}".`,
      });
      return toSafeChild(created);
    },

    async updateChildProfile(actor: ParentActor, rawInput: unknown) {
      const parsed = updateChildProfileSchema.safeParse(rawInput);
      if (!parsed.success) {
        throw new FamilyAuthError(
          parsed.error.issues[0]?.message ?? "Invalid child profile update.",
          400,
          "INVALID_INPUT",
        );
      }
      const family = await requireVerifiedFamilyWithConsent(actor);
      const existing = await repo.getChildById(parsed.data.childId);
      if (!existing || existing.familyId !== family.id) {
        throw new FamilyAuthError("Child profile not found in your family.", 404, "NOT_FOUND");
      }

      const patch: Parameters<FamilyRepository["updateChild"]>[2] = {};
      if (parsed.data.username !== undefined) {
        const normalized = normalizeUsername(parsed.data.username);
        if (normalized !== existing.usernameNormalized) {
          const conflict = await repo.getChildByUsername(normalized);
          if (conflict && conflict.id !== existing.id) {
            throw new FamilyAuthError(
              "That username is already taken. Please pick another.",
              409,
              "USERNAME_TAKEN",
            );
          }
          patch.username = parsed.data.username;
          patch.usernameNormalized = normalized;
        }
      }
      if (parsed.data.displayName !== undefined) patch.displayName = parsed.data.displayName;
      if (parsed.data.avatarId !== undefined) patch.avatarId = parsed.data.avatarId;
      if (parsed.data.preferredLanguage !== undefined) {
        patch.preferredLanguage = parsed.data.preferredLanguage;
      }
      if (parsed.data.isActive !== undefined) {
        patch.isActive = parsed.data.isActive;
        if (!parsed.data.isActive) {
          await repo.revokeAllSessionsForChild(existing.id);
        }
      }

      const updated = await repo.updateChild(existing.id, family.id, patch);
      if (!updated) {
        throw new FamilyAuthError("Child profile not found in your family.", 404, "NOT_FOUND");
      }
      return toSafeChild(updated);
    },

    async deleteChildProfile(actor: ParentActor, rawInput: unknown) {
      const parsed = deleteChildProfileSchema.safeParse(rawInput);
      if (!parsed.success) {
        throw new FamilyAuthError("Invalid child profile ID.", 400, "INVALID_INPUT");
      }
      const family = await requireVerifiedFamilyWithConsent(actor);
      const existing = await repo.getChildById(parsed.data.childId);
      if (!existing || existing.familyId !== family.id) {
        throw new FamilyAuthError("Child profile not found in your family.", 404, "NOT_FOUND");
      }
      await repo.revokeAllSessionsForChild(existing.id);
      const deleted = await repo.deleteChild(existing.id, family.id);
      if (!deleted) {
        throw new FamilyAuthError("Child profile not found in your family.", 404, "NOT_FOUND");
      }
      return { deleted: true as const, childId: existing.id };
    },

    async resetChildPassword(actor: ParentActor, rawInput: unknown) {
      const parsed = parentResetChildPasswordSchema.safeParse(rawInput);
      if (!parsed.success) {
        throw new FamilyAuthError(
          parsed.error.issues[0]?.message ?? "Invalid new password.",
          400,
          "INVALID_INPUT",
        );
      }
      const family = await requireVerifiedFamilyWithConsent(actor);
      const existing = await repo.getChildById(parsed.data.childId);
      if (!existing || existing.familyId !== family.id) {
        throw new FamilyAuthError("Child profile not found in your family.", 404, "NOT_FOUND");
      }
      const credential = await hashPassword(parsed.data.newPassword);
      await repo.setCredential(existing.id, credential);
      await repo.updateChild(existing.id, family.id, { passwordUpdatedAt: nowIso() });
      await repo.revokeAllSessionsForChild(existing.id);
      await repo.clearAuthAttempt(existing.usernameNormalized);
      return { reset: true as const, childId: existing.id, passwordUpdatedAt: nowIso() };
    },

    async childSignIn(rawInput: unknown) {
      const parsed = childLoginSchema.safeParse(rawInput);
      if (!parsed.success) {
        throw new FamilyAuthError("Invalid username or password.", 401, "INVALID_CREDENTIALS");
      }
      const usernameNormalized = normalizeUsername(parsed.data.username);
      const currentTs = now();
      const attempt = await repo.getAuthAttempt(usernameNormalized);
      if (attempt?.lockedUntil && Date.parse(attempt.lockedUntil) > currentTs) {
        const retryMinutes = Math.max(
          1,
          Math.ceil((Date.parse(attempt.lockedUntil) - currentTs) / 60_000),
        );
        throw new FamilyAuthError(
          `Too many tries. Please wait ${retryMinutes} minute${retryMinutes === 1 ? "" : "s"} or ask a parent to reset your password.`,
          429,
          "ACCOUNT_LOCKED",
        );
      }

      const recordFailure = async () => {
        const prevFailed =
          attempt?.lastFailedAt && currentTs - Date.parse(attempt.lastFailedAt) <= LOGIN_LOCKOUT_MS
            ? attempt.failedCount
            : 0;
        const failedCount = prevFailed + 1;
        const lockedUntil =
          failedCount >= MAX_FAILED_LOGIN_ATTEMPTS
            ? new Date(currentTs + LOGIN_LOCKOUT_MS).toISOString()
            : null;
        await repo.saveAuthAttempt({
          usernameNormalized,
          failedCount,
          firstFailedAt: prevFailed === 0 ? nowIso() : (attempt?.firstFailedAt ?? nowIso()),
          lastFailedAt: nowIso(),
          lockedUntil,
        });
      };

      const child = await repo.getChildByUsername(usernameNormalized);
      if (!child || !child.isActive) {
        // Still run a dummy verification so timing does not leak username existence.
        await hashPassword(parsed.data.password);
        await recordFailure();
        throw new FamilyAuthError("Invalid username or password.", 401, "INVALID_CREDENTIALS");
      }

      const family = await repo.getFamilyById(child.familyId);
      if (!family || !family.consentGrantedAt || !family.emailVerifiedAt) {
        await recordFailure();
        throw new FamilyAuthError("Invalid username or password.", 401, "INVALID_CREDENTIALS");
      }

      const credential = await repo.getCredential(child.id);
      const valid = await verifyPassword(parsed.data.password, credential);
      if (!valid) {
        await recordFailure();
        throw new FamilyAuthError("Invalid username or password.", 401, "INVALID_CREDENTIALS");
      }

      await repo.clearAuthAttempt(usernameNormalized);
      const { rawToken, tokenHash } = generateSessionToken();
      const expiresAt = new Date(currentTs + CHILD_SESSION_TTL_MS).toISOString();
      await repo.createSession({
        childId: child.id,
        familyId: child.familyId,
        tokenHash,
        expiresAt,
      });
      const updated =
        (await repo.updateChild(child.id, child.familyId, { lastLoginAt: nowIso() })) ?? child;

      return {
        sessionToken: rawToken,
        expiresAt,
        profile: toSafeChild(updated),
      };
    },

    async getChildSession(rawToken: string) {
      const { session, child } = await requireActiveChildSession(rawToken);
      return {
        expiresAt: session.expiresAt,
        profile: toSafeChild(child),
      };
    },

    async childSignOut(rawToken: string) {
      if (rawToken) {
        await repo.revokeSessionByTokenHash(hashSessionToken(rawToken), nowIso());
      }
      return { signedOut: true as const };
    },

    async childChangePassword(rawToken: string, rawInput: unknown) {
      const parsed = childChangePasswordSchema.safeParse(rawInput);
      if (!parsed.success) {
        throw new FamilyAuthError(
          parsed.error.issues[0]?.message ?? "Invalid password details.",
          400,
          "INVALID_INPUT",
        );
      }
      const { session, child } = await requireActiveChildSession(rawToken);
      const credential = await repo.getCredential(child.id);
      const currentValid = await verifyPassword(parsed.data.currentPassword, credential);
      if (!currentValid) {
        throw new FamilyAuthError(
          "Your current password is incorrect.",
          401,
          "INVALID_CREDENTIALS",
        );
      }
      if (parsed.data.currentPassword === parsed.data.newPassword) {
        throw new FamilyAuthError(
          "Please choose a new password different from your current one.",
          400,
          "PASSWORD_REUSED",
        );
      }
      const nextCred = await hashPassword(parsed.data.newPassword);
      await repo.setCredential(child.id, nextCred);
      const updatedAt = nowIso();
      await repo.updateChild(child.id, child.familyId, { passwordUpdatedAt: updatedAt });
      // Keep only the current session active; revoke all other devices/sessions.
      await repo.revokeAllSessionsForChild(child.id, session.id);
      return { updated: true as const, passwordUpdatedAt: updatedAt };
    },

    async getChildReadingState(rawToken: string) {
      const { child } = await requireActiveChildSession(rawToken);
      return {
        childId: child.id,
        namespaces: await repo.getChildState(child.id, child.familyId),
      };
    },

    async saveChildReadingState(rawToken: string, rawInput: unknown) {
      const parsed = saveChildStateSchema.safeParse(rawInput);
      if (!parsed.success) {
        throw new FamilyAuthError(
          parsed.error.issues[0]?.message ?? "Invalid reading state payload.",
          400,
          "INVALID_INPUT",
        );
      }
      const { child } = await requireActiveChildSession(rawToken);
      const saved = await repo.saveChildState(
        child.id,
        child.familyId,
        parsed.data.namespace,
        parsed.data.data,
      );
      return {
        childId: saved.childId,
        namespace: saved.namespace,
        updatedAt: saved.updatedAt,
      };
    },

    async importChildReadingStateAsParent(
      actor: ParentActor,
      childId: string,
      entries: Array<{ namespace: ChildReadingNamespace; data: Record<string, unknown> }>,
    ) {
      const family = await requireVerifiedFamilyWithConsent(actor);
      const child = await repo.getChildById(childId);
      if (!child || child.familyId !== family.id) {
        throw new FamilyAuthError("Child profile not found in your family.", 404, "NOT_FOUND");
      }
      const importedNamespaces: ChildReadingNamespace[] = [];
      for (const entry of entries) {
        const parsed = saveChildStateSchema.safeParse(entry);
        if (!parsed.success) {
          throw new FamilyAuthError(
            parsed.error.issues[0]?.message ?? "Invalid migration data entry.",
            400,
            "INVALID_INPUT",
          );
        }
        await repo.saveChildState(child.id, family.id, parsed.data.namespace, parsed.data.data);
        importedNamespaces.push(parsed.data.namespace);
      }
      return { childId: child.id, importedNamespaces };
    },

    async getParentChildReadingState(actor: ParentActor, childId: string) {
      const family = await requireVerifiedFamilyWithConsent(actor);
      const child = await repo.getChildById(childId);
      if (!child || child.familyId !== family.id) {
        throw new FamilyAuthError("Child profile not found in your family.", 404, "NOT_FOUND");
      }
      return {
        child: toSafeChild(child),
        namespaces: await repo.getChildState(child.id, family.id),
      };
    },

    async exportFamilyData(actor: ParentActor) {
      const family = await repo.getFamilyByOwner(actor.userId);
      if (!family) {
        return {
          exportedAt: nowIso(),
          family: null,
          consentEvents: [],
          children: [],
        };
      }
      const children = await repo.listChildrenByFamily(family.id);
      const consentEvents = await repo.listConsentEvents(family.id);
      const childrenWithState = await Promise.all(
        children.map(async (child) => ({
          profile: toSafeChild(child),
          readingState: await repo.getChildState(child.id, family.id),
        })),
      );
      return {
        exportedAt: nowIso(),
        family: toSafeFamily(family),
        consentEvents: consentEvents.map((e) => ({
          consentType: e.consentType,
          policyVersion: e.policyVersion,
          emailVerifiedSnapshot: e.emailVerifiedSnapshot,
          note: e.note,
          createdAt: e.createdAt,
        })),
        children: childrenWithState,
      };
    },

    async deleteFamilyAccount(actor: ParentActor, rawInput: unknown) {
      const parsed = deleteFamilyAccountSchema.safeParse(rawInput);
      if (!parsed.success) {
        throw new FamilyAuthError(
          parsed.error.issues[0]?.message ?? 'Type "DELETE FAMILY" to confirm deletion.',
          400,
          "CONFIRMATION_REQUIRED",
        );
      }
      const family = await repo.getFamilyByOwner(actor.userId);
      if (family) {
        const children = await repo.listChildrenByFamily(family.id);
        for (const c of children) {
          await repo.revokeAllSessionsForChild(c.id);
        }
        await repo.deleteFamilyCascade(family.id, actor.userId);
      }
      if (options.deleteAuthUser) {
        await options.deleteAuthUser(actor.userId);
      }
      return { deleted: true as const };
    },
  };
}

/**
 * Checks whether server-side Supabase environment variables are present.
 * Returns only boolean flags — never exposes values.
 */
export function getSupabaseServerConfigStatus() {
  const hasUrl = Boolean(process.env["SUPABASE_URL"]);
  const hasPublishableKey = Boolean(process.env["SUPABASE_PUBLISHABLE_KEY"]);
  const hasServiceRoleKey = Boolean(process.env["SUPABASE_SERVICE_ROLE_KEY"]);
  return {
    configured: hasUrl && hasPublishableKey && hasServiceRoleKey,
    hasUrl,
    hasPublishableKey,
    hasServiceRoleKey,
  };
}

type DbRow = Record<string, unknown>;
type DbResult<T = DbRow> = { data: T | null; error: { message: string } | null };
type DbListResult<T = DbRow> = { data: T[] | null; error: { message: string } | null };

interface UntypedTableQuery {
  select(columns?: string): UntypedTableQuery;
  insert(values: DbRow): UntypedTableQuery;
  upsert(values: DbRow, options?: { onConflict?: string }): UntypedTableQuery;
  update(values: DbRow): UntypedTableQuery;
  delete(): UntypedTableQuery;
  eq(column: string, value: unknown): UntypedTableQuery;
  neq(column: string, value: unknown): UntypedTableQuery;
  order(column: string, options?: { ascending?: boolean }): UntypedTableQuery;
  maybeSingle(): Promise<DbResult>;
  single(): Promise<DbResult>;
  then<TResult1 = DbListResult, TResult2 = never>(
    onfulfilled?: ((value: DbListResult) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ): Promise<TResult1 | TResult2>;
}

interface UntypedAdminClient {
  from(table: string): UntypedTableQuery;
  auth: {
    admin: {
      getUserById(uid: string): Promise<{
        data: { user: { id: string; email_confirmed_at?: string | null } | null };
        error: { message: string } | null;
      }>;
      deleteUser(uid: string): Promise<{ error: { message: string } | null }>;
    };
  };
}

function mapFamily(row: DbRow): FamilyRecord {
  return {
    id: String(row["id"]),
    ownerUserId: String(row["owner_user_id"]),
    familyName: String(row["family_name"]),
    emailVerifiedAt: row["email_verified_at"] ? String(row["email_verified_at"]) : null,
    consentGrantedAt: row["consent_granted_at"] ? String(row["consent_granted_at"]) : null,
    consentPolicyVersion: row["consent_policy_version"]
      ? String(row["consent_policy_version"])
      : null,
    createdAt: String(row["created_at"]),
    updatedAt: String(row["updated_at"]),
  };
}

function mapChild(row: DbRow): ChildProfileRecord {
  return {
    id: String(row["id"]),
    familyId: String(row["family_id"]),
    username: String(row["username"]),
    usernameNormalized: String(row["username_normalized"]),
    displayName: String(row["display_name"]),
    avatarId: row["avatar_id"] ? String(row["avatar_id"]) : null,
    preferredLanguage: String(row["preferred_language"] ?? "en"),
    isActive: Boolean(row["is_active"]),
    passwordUpdatedAt: String(row["password_updated_at"]),
    lastLoginAt: row["last_login_at"] ? String(row["last_login_at"]) : null,
    createdAt: String(row["created_at"]),
    updatedAt: String(row["updated_at"]),
  };
}

function mapSession(row: DbRow): ChildSessionRecord {
  return {
    id: String(row["id"]),
    childId: String(row["child_id"]),
    familyId: String(row["family_id"]),
    tokenHash: String(row["token_hash"]),
    createdAt: String(row["created_at"]),
    expiresAt: String(row["expires_at"]),
    lastSeenAt: String(row["last_seen_at"]),
    revokedAt: row["revoked_at"] ? String(row["revoked_at"]) : null,
  };
}

function mapConsentEvent(row: DbRow): ConsentEventRecord {
  return {
    id: String(row["id"]),
    familyId: String(row["family_id"]),
    ownerUserId: String(row["owner_user_id"]),
    consentType: row["consent_type"] as ConsentEventRecord["consentType"],
    policyVersion: String(row["policy_version"]),
    emailVerifiedSnapshot: Boolean(row["email_verified_snapshot"]),
    note: row["note"] ? String(row["note"]) : null,
    createdAt: String(row["created_at"]),
  };
}

export async function createSupabaseFamilyRepository(): Promise<{
  repo: FamilyRepository;
  getParentActor: (userId: string) => Promise<ParentActor>;
  deleteAuthUser: (userId: string) => Promise<void>;
}> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const admin = supabaseAdmin as unknown as UntypedAdminClient;

  const repo: FamilyRepository = {
    async getFamilyByOwner(ownerUserId) {
      const { data, error } = await admin
        .from("families")
        .select("*")
        .eq("owner_user_id", ownerUserId)
        .maybeSingle();
      if (error) throw new FamilyAuthError(error.message, 500, "DB_ERROR");
      return data ? mapFamily(data) : null;
    },

    async getFamilyById(familyId) {
      const { data, error } = await admin
        .from("families")
        .select("*")
        .eq("id", familyId)
        .maybeSingle();
      if (error) throw new FamilyAuthError(error.message, 500, "DB_ERROR");
      return data ? mapFamily(data) : null;
    },

    async upsertFamily(input) {
      const { data, error } = await admin
        .from("families")
        .upsert(
          {
            owner_user_id: input.ownerUserId,
            family_name: input.familyName,
            email_verified_at: input.emailVerifiedAt,
            consent_granted_at: input.consentGrantedAt,
            consent_policy_version: input.consentPolicyVersion,
          },
          { onConflict: "owner_user_id" },
        )
        .select("*")
        .single();
      if (error || !data)
        throw new FamilyAuthError(error?.message ?? "Save failed", 500, "DB_ERROR");
      return mapFamily(data);
    },

    async recordConsentEvent(input) {
      const { data, error } = await admin
        .from("family_consent_events")
        .insert({
          family_id: input.familyId,
          owner_user_id: input.ownerUserId,
          consent_type: input.consentType,
          policy_version: input.policyVersion,
          email_verified_snapshot: input.emailVerifiedSnapshot,
          note: input.note,
        })
        .select("*")
        .single();
      if (error || !data)
        throw new FamilyAuthError(error?.message ?? "Save failed", 500, "DB_ERROR");
      return mapConsentEvent(data);
    },

    async listConsentEvents(familyId) {
      const { data, error } = await admin
        .from("family_consent_events")
        .select("*")
        .eq("family_id", familyId)
        .order("created_at", { ascending: false });
      if (error) throw new FamilyAuthError(error.message, 500, "DB_ERROR");
      return (data ?? []).map(mapConsentEvent);
    },

    async listChildrenByFamily(familyId) {
      const { data, error } = await admin
        .from("child_profiles")
        .select("*")
        .eq("family_id", familyId)
        .order("created_at", { ascending: true });
      if (error) throw new FamilyAuthError(error.message, 500, "DB_ERROR");
      return (data ?? []).map(mapChild);
    },

    async getChildById(childId) {
      const { data, error } = await admin
        .from("child_profiles")
        .select("*")
        .eq("id", childId)
        .maybeSingle();
      if (error) throw new FamilyAuthError(error.message, 500, "DB_ERROR");
      return data ? mapChild(data) : null;
    },

    async getChildByUsername(usernameNormalized) {
      const { data, error } = await admin
        .from("child_profiles")
        .select("*")
        .eq("username_normalized", usernameNormalized)
        .maybeSingle();
      if (error) throw new FamilyAuthError(error.message, 500, "DB_ERROR");
      return data ? mapChild(data) : null;
    },

    async createChild(input) {
      const { data, error } = await admin
        .from("child_profiles")
        .insert({
          family_id: input.familyId,
          username: input.username,
          username_normalized: input.usernameNormalized,
          display_name: input.displayName,
          avatar_id: input.avatarId,
          preferred_language: input.preferredLanguage,
          is_active: true,
        })
        .select("*")
        .single();
      if (error || !data) {
        throw new FamilyAuthError(
          error?.message ?? "Could not create child profile.",
          500,
          "DB_ERROR",
        );
      }
      const child = mapChild(data);
      const { error: credErr } = await admin
        .from("child_credentials")
        .insert({
          child_id: child.id,
          algorithm: input.credential.algorithm,
          password_salt: input.credential.salt,
          password_hash: input.credential.hash,
          params_n: input.credential.paramsN,
          params_r: input.credential.paramsR,
          params_p: input.credential.paramsP,
        })
        .select("child_id")
        .single();
      if (credErr) {
        await admin
          .from("child_profiles")
          .delete()
          .eq("id", child.id)
          .eq("family_id", input.familyId);
        throw new FamilyAuthError("Could not store credentials securely.", 500, "DB_ERROR");
      }
      return child;
    },

    async updateChild(childId, familyId, patch) {
      const payload: DbRow = {};
      if (patch.username !== undefined) payload["username"] = patch.username;
      if (patch.usernameNormalized !== undefined)
        payload["username_normalized"] = patch.usernameNormalized;
      if (patch.displayName !== undefined) payload["display_name"] = patch.displayName;
      if (patch.avatarId !== undefined) payload["avatar_id"] = patch.avatarId;
      if (patch.preferredLanguage !== undefined)
        payload["preferred_language"] = patch.preferredLanguage;
      if (patch.isActive !== undefined) payload["is_active"] = patch.isActive;
      if (patch.lastLoginAt !== undefined) payload["last_login_at"] = patch.lastLoginAt;
      if (patch.passwordUpdatedAt !== undefined)
        payload["password_updated_at"] = patch.passwordUpdatedAt;

      const { data, error } = await admin
        .from("child_profiles")
        .update(payload)
        .eq("id", childId)
        .eq("family_id", familyId)
        .select("*")
        .maybeSingle();
      if (error) throw new FamilyAuthError(error.message, 500, "DB_ERROR");
      return data ? mapChild(data) : null;
    },

    async deleteChild(childId, familyId) {
      const { error } = await admin
        .from("child_profiles")
        .delete()
        .eq("id", childId)
        .eq("family_id", familyId);
      if (error) throw new FamilyAuthError(error.message, 500, "DB_ERROR");
      return true;
    },

    async getCredential(childId) {
      const { data, error } = await admin
        .from("child_credentials")
        .select("algorithm, password_salt, password_hash, params_n, params_r, params_p")
        .eq("child_id", childId)
        .maybeSingle();
      if (error) throw new FamilyAuthError(error.message, 500, "DB_ERROR");
      if (!data) return null;
      return {
        algorithm: data["algorithm"] as StoredPasswordHash["algorithm"],
        salt: String(data["password_salt"]),
        hash: String(data["password_hash"]),
        paramsN: Number(data["params_n"]),
        paramsR: Number(data["params_r"]),
        paramsP: Number(data["params_p"]),
      };
    },

    async setCredential(childId, credential) {
      const { error } = await admin
        .from("child_credentials")
        .upsert(
          {
            child_id: childId,
            algorithm: credential.algorithm,
            password_salt: credential.salt,
            password_hash: credential.hash,
            params_n: credential.paramsN,
            params_r: credential.paramsR,
            params_p: credential.paramsP,
            updated_at: new Date().toISOString(),
          },
          { onConflict: "child_id" },
        )
        .select("child_id")
        .single();
      if (error) throw new FamilyAuthError(error.message, 500, "DB_ERROR");
    },

    async createSession(input) {
      const { data, error } = await admin
        .from("child_sessions")
        .insert({
          child_id: input.childId,
          family_id: input.familyId,
          token_hash: input.tokenHash,
          expires_at: input.expiresAt,
        })
        .select("*")
        .single();
      if (error || !data)
        throw new FamilyAuthError(error?.message ?? "Session error", 500, "DB_ERROR");
      return mapSession(data);
    },

    async getSessionByTokenHash(tokenHash) {
      const { data, error } = await admin
        .from("child_sessions")
        .select("*")
        .eq("token_hash", tokenHash)
        .maybeSingle();
      if (error) throw new FamilyAuthError(error.message, 500, "DB_ERROR");
      return data ? mapSession(data) : null;
    },

    async touchSession(sessionId, nowIso) {
      await admin.from("child_sessions").update({ last_seen_at: nowIso }).eq("id", sessionId);
    },

    async revokeSessionByTokenHash(tokenHash, nowIso) {
      await admin.from("child_sessions").update({ revoked_at: nowIso }).eq("token_hash", tokenHash);
    },

    async revokeAllSessionsForChild(childId, exceptSessionId) {
      let query = admin
        .from("child_sessions")
        .update({ revoked_at: new Date().toISOString() })
        .eq("child_id", childId);
      if (exceptSessionId) query = query.neq("id", exceptSessionId);
      await query;
    },

    async getAuthAttempt(usernameNormalized) {
      const { data, error } = await admin
        .from("child_auth_attempts")
        .select("*")
        .eq("username_normalized", usernameNormalized)
        .maybeSingle();
      if (error) throw new FamilyAuthError(error.message, 500, "DB_ERROR");
      if (!data) return null;
      return {
        usernameNormalized: String(data["username_normalized"]),
        failedCount: Number(data["failed_count"] ?? 0),
        firstFailedAt: data["first_failed_at"] ? String(data["first_failed_at"]) : null,
        lastFailedAt: data["last_failed_at"] ? String(data["last_failed_at"]) : null,
        lockedUntil: data["locked_until"] ? String(data["locked_until"]) : null,
      };
    },

    async saveAuthAttempt(record) {
      await admin.from("child_auth_attempts").upsert(
        {
          username_normalized: record.usernameNormalized,
          failed_count: record.failedCount,
          first_failed_at: record.firstFailedAt,
          last_failed_at: record.lastFailedAt,
          locked_until: record.lockedUntil,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "username_normalized" },
      );
    },

    async clearAuthAttempt(usernameNormalized) {
      await admin
        .from("child_auth_attempts")
        .delete()
        .eq("username_normalized", usernameNormalized);
    },

    async getChildState(childId, familyId) {
      const { data, error } = await admin
        .from("child_reading_state")
        .select("namespace, data")
        .eq("child_id", childId)
        .eq("family_id", familyId);
      if (error) throw new FamilyAuthError(error.message, 500, "DB_ERROR");
      const map: Record<string, Record<string, unknown>> = {};
      for (const row of data ?? []) {
        const ns = String(row["namespace"]);
        map[ns] = (row["data"] ?? {}) as Record<string, unknown>;
      }
      return map;
    },

    async saveChildState(childId, familyId, namespace, data) {
      const { data: row, error } = await admin
        .from("child_reading_state")
        .upsert(
          {
            child_id: childId,
            family_id: familyId,
            namespace,
            data,
            updated_at: new Date().toISOString(),
          },
          { onConflict: "child_id,namespace" },
        )
        .select("*")
        .single();
      if (error || !row)
        throw new FamilyAuthError(error?.message ?? "Save failed", 500, "DB_ERROR");
      return {
        childId: String(row["child_id"]),
        familyId: String(row["family_id"]),
        namespace: row["namespace"] as ChildReadingNamespace,
        data: (row["data"] ?? {}) as Record<string, unknown>,
        updatedAt: String(row["updated_at"]),
      };
    },

    async deleteFamilyCascade(familyId, ownerUserId) {
      const { error } = await admin
        .from("families")
        .delete()
        .eq("id", familyId)
        .eq("owner_user_id", ownerUserId);
      if (error) throw new FamilyAuthError(error.message, 500, "DB_ERROR");
    },
  };

  const getParentActor = async (userId: string): Promise<ParentActor> => {
    const { data, error } = await admin.auth.admin.getUserById(userId);
    if (error || !data.user) {
      throw new FamilyAuthError("Could not verify account status.", 401, "UNAUTHORIZED");
    }
    return {
      userId: data.user.id,
      emailConfirmedAt: data.user.email_confirmed_at ?? null,
    };
  };

  const deleteAuthUser = async (userId: string) => {
    const { error } = await admin.auth.admin.deleteUser(userId);
    if (error) throw new FamilyAuthError(error.message, 500, "AUTH_DELETE_FAILED");
  };

  return { repo, getParentActor, deleteAuthUser };
}
