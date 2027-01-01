import crypto from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import {
  createFamilyAuthService,
  LOGIN_LOCKOUT_MS,
  MAX_FAILED_LOGIN_ATTEMPTS,
  type AuthAttemptRecord,
  type ChildProfileRecord,
  type ChildReadingStateRecord,
  type ChildSessionRecord,
  type ConsentEventRecord,
  type FamilyRecord,
  type FamilyRepository,
  type ParentActor,
} from "@/lib/family-auth.server";
import {
  generateSessionToken,
  hashPassword,
  hashSessionToken,
  verifyPassword,
  type StoredPasswordHash,
} from "@/lib/family-crypto.server";
import { buildMigrationPayload, inspectLocalReadingData } from "@/lib/family-migration";
import { CONSENT_POLICY_VERSION } from "@/lib/family-validation";

function createInMemoryFamilyRepo() {
  const families = new Map<string, FamilyRecord>();
  const consents: ConsentEventRecord[] = [];
  const children = new Map<string, ChildProfileRecord>();
  const credentials = new Map<string, StoredPasswordHash>();
  const sessions = new Map<string, ChildSessionRecord>();
  const attempts = new Map<string, AuthAttemptRecord>();
  const readingState = new Map<string, ChildReadingStateRecord>();

  const nowIso = () => new Date().toISOString();

  const repo: FamilyRepository = {
    async getFamilyByOwner(ownerUserId) {
      return [...families.values()].find((f) => f.ownerUserId === ownerUserId) ?? null;
    },
    async getFamilyById(familyId) {
      return families.get(familyId) ?? null;
    },
    async upsertFamily(input) {
      const existing = [...families.values()].find((f) => f.ownerUserId === input.ownerUserId);
      const record: FamilyRecord = {
        id: existing?.id ?? crypto.randomUUID(),
        ownerUserId: input.ownerUserId,
        familyName: input.familyName,
        emailVerifiedAt: input.emailVerifiedAt,
        consentGrantedAt: input.consentGrantedAt,
        consentPolicyVersion: input.consentPolicyVersion,
        createdAt: existing?.createdAt ?? nowIso(),
        updatedAt: nowIso(),
      };
      families.set(record.id, record);
      return record;
    },
    async recordConsentEvent(input) {
      const ev: ConsentEventRecord = {
        id: crypto.randomUUID(),
        ...input,
        createdAt: nowIso(),
      };
      consents.push(ev);
      return ev;
    },
    async listConsentEvents(familyId) {
      return consents.filter((c) => c.familyId === familyId);
    },
    async listChildrenByFamily(familyId) {
      return [...children.values()].filter((c) => c.familyId === familyId);
    },
    async getChildById(childId) {
      return children.get(childId) ?? null;
    },
    async getChildByUsername(usernameNormalized) {
      return (
        [...children.values()].find((c) => c.usernameNormalized === usernameNormalized) ?? null
      );
    },
    async createChild(input) {
      const child: ChildProfileRecord = {
        id: crypto.randomUUID(),
        familyId: input.familyId,
        username: input.username,
        usernameNormalized: input.usernameNormalized,
        displayName: input.displayName,
        avatarId: input.avatarId,
        preferredLanguage: input.preferredLanguage,
        isActive: true,
        passwordUpdatedAt: nowIso(),
        lastLoginAt: null,
        createdAt: nowIso(),
        updatedAt: nowIso(),
      };
      children.set(child.id, child);
      credentials.set(child.id, input.credential);
      return child;
    },
    async updateChild(childId, familyId, patch) {
      const existing = children.get(childId);
      if (!existing || existing.familyId !== familyId) return null;
      const updated: ChildProfileRecord = {
        ...existing,
        ...(patch.username !== undefined ? { username: patch.username } : {}),
        ...(patch.usernameNormalized !== undefined
          ? { usernameNormalized: patch.usernameNormalized }
          : {}),
        ...(patch.displayName !== undefined ? { displayName: patch.displayName } : {}),
        ...(patch.avatarId !== undefined ? { avatarId: patch.avatarId } : {}),
        ...(patch.preferredLanguage !== undefined
          ? { preferredLanguage: patch.preferredLanguage }
          : {}),
        ...(patch.isActive !== undefined ? { isActive: patch.isActive } : {}),
        ...(patch.lastLoginAt !== undefined ? { lastLoginAt: patch.lastLoginAt } : {}),
        ...(patch.passwordUpdatedAt !== undefined
          ? { passwordUpdatedAt: patch.passwordUpdatedAt }
          : {}),
        updatedAt: nowIso(),
      };
      children.set(childId, updated);
      return updated;
    },
    async deleteChild(childId, familyId) {
      const existing = children.get(childId);
      if (!existing || existing.familyId !== familyId) return false;
      children.delete(childId);
      credentials.delete(childId);
      for (const [sid, s] of sessions.entries()) {
        if (s.childId === childId) sessions.delete(sid);
      }
      for (const key of [...readingState.keys()]) {
        if (key.startsWith(`${childId}:`)) readingState.delete(key);
      }
      return true;
    },
    async getCredential(childId) {
      return credentials.get(childId) ?? null;
    },
    async setCredential(childId, credential) {
      credentials.set(childId, credential);
    },
    async createSession(input) {
      const session: ChildSessionRecord = {
        id: crypto.randomUUID(),
        childId: input.childId,
        familyId: input.familyId,
        tokenHash: input.tokenHash,
        createdAt: nowIso(),
        expiresAt: input.expiresAt,
        lastSeenAt: nowIso(),
        revokedAt: null,
      };
      sessions.set(session.id, session);
      return session;
    },
    async getSessionByTokenHash(tokenHash) {
      return [...sessions.values()].find((s) => s.tokenHash === tokenHash) ?? null;
    },
    async touchSession(sessionId, ts) {
      const s = sessions.get(sessionId);
      if (s) sessions.set(sessionId, { ...s, lastSeenAt: ts });
    },
    async revokeSessionByTokenHash(tokenHash, ts) {
      for (const [id, s] of sessions.entries()) {
        if (s.tokenHash === tokenHash) sessions.set(id, { ...s, revokedAt: ts });
      }
    },
    async revokeAllSessionsForChild(childId, exceptSessionId) {
      const ts = nowIso();
      for (const [id, s] of sessions.entries()) {
        if (s.childId === childId && id !== exceptSessionId) {
          sessions.set(id, { ...s, revokedAt: ts });
        }
      }
    },
    async getAuthAttempt(usernameNormalized) {
      return attempts.get(usernameNormalized) ?? null;
    },
    async saveAuthAttempt(record) {
      attempts.set(record.usernameNormalized, record);
    },
    async clearAuthAttempt(usernameNormalized) {
      attempts.delete(usernameNormalized);
    },
    async getChildState(childId, familyId) {
      const out: Record<string, Record<string, unknown>> = {};
      for (const row of readingState.values()) {
        if (row.childId === childId && row.familyId === familyId) {
          out[row.namespace] = row.data;
        }
      }
      return out;
    },
    async saveChildState(childId, familyId, namespace, data) {
      const record: ChildReadingStateRecord = {
        childId,
        familyId,
        namespace,
        data,
        updatedAt: nowIso(),
      };
      readingState.set(`${childId}:${namespace}`, record);
      return record;
    },
    async deleteFamilyCascade(familyId, ownerUserId) {
      const f = families.get(familyId);
      if (!f || f.ownerUserId !== ownerUserId) return;
      for (const c of [...children.values()]) {
        if (c.familyId === familyId) {
          children.delete(c.id);
          credentials.delete(c.id);
        }
      }
      for (const [sid, s] of sessions.entries()) {
        if (s.familyId === familyId) sessions.delete(sid);
      }
      for (const [k, row] of readingState.entries()) {
        if (row.familyId === familyId) readingState.delete(k);
      }
      families.delete(familyId);
    },
  };

  return { repo, families, children, credentials, sessions, consents, readingState };
}

describe("family-crypto scrypt & session token helpers", () => {
  it("hashes passwords with unique salts and verifies in constant time", async () => {
    const h1 = await hashPassword("DinoBooks2026!");
    const h2 = await hashPassword("DinoBooks2026!");

    expect(h1.salt).not.toBe(h2.salt);
    expect(h1.hash).not.toBe(h2.hash);
    expect(h1.hash).not.toContain("DinoBooks2026!");
    expect(await verifyPassword("DinoBooks2026!", h1)).toBe(true);
    expect(await verifyPassword("WrongPassword1", h1)).toBe(false);
    expect(await verifyPassword("DinoBooks2026!", { ...h1, hash: "bad" })).toBe(false);
  });

  it("hashes session tokens deterministically without storing raw tokens", () => {
    const { rawToken, tokenHash } = generateSessionToken();
    expect(rawToken.length).toBeGreaterThanOrEqual(32);
    expect(tokenHash).not.toBe(rawToken);
    expect(hashSessionToken(rawToken)).toBe(tokenHash);
  });
});

describe("family account service — consent, auth, isolation & recovery", () => {
  let clock = Date.UTC(2026, 11, 29, 20, 0, 0);
  let deletedUsers: string[] = [];
  let store: ReturnType<typeof createInMemoryFamilyRepo>;
  let service: ReturnType<typeof createFamilyAuthService>;

  const parentA: ParentActor = {
    userId: "11111111-1111-4111-8111-111111111111",
    emailConfirmedAt: "2026-12-29T19:00:00.000Z",
  };
  const parentB: ParentActor = {
    userId: "22222222-2222-4222-8222-222222222222",
    emailConfirmedAt: "2026-12-29T19:05:00.000Z",
  };
  const unverifiedParent: ParentActor = {
    userId: "33333333-3333-4333-8333-333333333333",
    emailConfirmedAt: null,
  };

  beforeEach(() => {
    clock = Date.UTC(2026, 11, 29, 20, 0, 0);
    deletedUsers = [];
    store = createInMemoryFamilyRepo();
    service = createFamilyAuthService(store.repo, {
      now: () => clock,
      deleteAuthUser: async (uid) => {
        deletedUsers.push(uid);
      },
    });
  });

  it("blocks unverified parents and requires explicit parental consent", async () => {
    await expect(
      service.setupFamilyWithConsent(unverifiedParent, {
        familyName: "Unverified",
        consentAccepted: true,
        policyVersion: CONSENT_POLICY_VERSION,
      }),
    ).rejects.toThrow(/verify your parent/i);

    await expect(
      service.createChildProfile(parentA, {
        username: "dino.maya",
        password: "Password123",
        displayName: "Maya",
      }),
    ).rejects.toThrow(/parental consent/i);

    const family = await service.setupFamilyWithConsent(parentA, {
      familyName: "Guo Family",
      consentAccepted: true,
      policyVersion: CONSENT_POLICY_VERSION,
    });
    expect(family.consentGranted).toBe(true);
    expect(family.emailVerified).toBe(true);
  });

  it("enforces unique usernames, hides password hashes, and prevents cross-family access", async () => {
    await service.setupFamilyWithConsent(parentA, {
      familyName: "Family A",
      consentAccepted: true,
      policyVersion: CONSENT_POLICY_VERSION,
    });
    await service.setupFamilyWithConsent(parentB, {
      familyName: "Family B",
      consentAccepted: true,
      policyVersion: CONSENT_POLICY_VERSION,
    });

    const childA = await service.createChildProfile(parentA, {
      username: "Star.Kid",
      password: "ReadMore2026",
      displayName: "Maya",
      avatarId: "emberwing",
    });

    // Safe profile never leaks credential fields
    expect(Object.keys(childA).join(" ")).not.toMatch(/password_hash|salt|token/i);
    expect(store.credentials.get(childA.id)?.hash).not.toBe("ReadMore2026");

    // Case-insensitive username uniqueness across families
    await expect(
      service.createChildProfile(parentB, {
        username: "star.kid",
        password: "OtherPassword9",
        displayName: "Impostor",
      }),
    ).rejects.toThrow(/already taken/i);

    // Cross-family edit, reset password, and delete are strictly blocked
    await expect(
      service.updateChildProfile(parentB, { childId: childA.id, displayName: "Hacked" }),
    ).rejects.toThrow(/not found in your family/i);

    await expect(
      service.resetChildPassword(parentB, { childId: childA.id, newPassword: "NewPassword9" }),
    ).rejects.toThrow(/not found in your family/i);

    await expect(service.deleteChildProfile(parentB, { childId: childA.id })).rejects.toThrow(
      /not found in your family/i,
    );
  });

  it("handles child login, brute-force lockout, password change, and parent recovery", async () => {
    await service.setupFamilyWithConsent(parentA, {
      familyName: "Family A",
      consentAccepted: true,
      policyVersion: CONSENT_POLICY_VERSION,
    });
    const child = await service.createChildProfile(parentA, {
      username: "trex.sam",
      password: "InitialPass1",
      displayName: "Sam",
    });

    // Failed attempts trigger lockout with generic credential errors
    for (let i = 0; i < MAX_FAILED_LOGIN_ATTEMPTS; i += 1) {
      await expect(
        service.childSignIn({ username: "trex.sam", password: "WrongPass1" }),
      ).rejects.toThrow(/invalid username or password/i);
    }
    await expect(
      service.childSignIn({ username: "trex.sam", password: "InitialPass1" }),
    ).rejects.toThrow(/too many tries/i);

    // Advance past lockout window
    clock += LOGIN_LOCKOUT_MS + 1000;

    const session1 = await service.childSignIn({
      username: "TREX.SAM",
      password: "InitialPass1",
    });
    const session2 = await service.childSignIn({
      username: "trex.sam",
      password: "InitialPass1",
    });

    // Stored session hashes raw token — never stores raw token itself
    const storedHashes = [...store.sessions.values()].map((s) => s.tokenHash);
    expect(storedHashes).not.toContain(session1.sessionToken);
    expect(storedHashes).toContain(hashSessionToken(session1.sessionToken));

    // Child changes password -> session1 stays valid, session2 is revoked
    await service.childChangePassword(session1.sessionToken, {
      currentPassword: "InitialPass1",
      newPassword: "UpdatedPass2",
    });
    await expect(service.getChildSession(session1.sessionToken)).resolves.toMatchObject({
      profile: { id: child.id },
    });
    await expect(service.getChildSession(session2.sessionToken)).rejects.toThrow(/expired/i);

    // Parent password reset revokes ALL active sessions including session1
    await service.resetChildPassword(parentA, {
      childId: child.id,
      newPassword: "RecoveryPass3",
    });
    await expect(service.getChildSession(session1.sessionToken)).rejects.toThrow(/expired/i);
    await expect(
      service.childSignIn({ username: "trex.sam", password: "UpdatedPass2" }),
    ).rejects.toThrow(/invalid username or password/i);
    const session3 = await service.childSignIn({
      username: "trex.sam",
      password: "RecoveryPass3",
    });
    expect(session3.profile.id).toBe(child.id);
  });

  it("isolates sibling and cross-family reading data and handles export/deletion", async () => {
    await service.setupFamilyWithConsent(parentA, {
      familyName: "Family A",
      consentAccepted: true,
      policyVersion: CONSENT_POLICY_VERSION,
    });
    const maya = await service.createChildProfile(parentA, {
      username: "maya.reads",
      password: "MayaPassword1",
      displayName: "Maya",
    });
    const leo = await service.createChildProfile(parentA, {
      username: "leo.reads",
      password: "LeoPassword1",
      displayName: "Leo",
    });

    const mayaSession = await service.childSignIn({
      username: "maya.reads",
      password: "MayaPassword1",
    });
    const leoSession = await service.childSignIn({
      username: "leo.reads",
      password: "LeoPassword1",
    });

    await service.saveChildReadingState(mayaSession.sessionToken, {
      namespace: "vocabulary",
      data: { words: ["curious"] },
    });
    await service.saveChildReadingState(leoSession.sessionToken, {
      namespace: "vocabulary",
      data: { words: ["voyage"] },
    });

    const mayaState = await service.getChildReadingState(mayaSession.sessionToken);
    const leoState = await service.getChildReadingState(leoSession.sessionToken);

    expect(mayaState.namespaces["vocabulary"]).toEqual({ words: ["curious"] });
    expect(leoState.namespaces["vocabulary"]).toEqual({ words: ["voyage"] });

    // Export never contains password hashes or session tokens
    const exported = await service.exportFamilyData(parentA);
    const serialized = JSON.stringify(exported);
    expect(serialized).toContain("maya.reads");
    expect(serialized).toContain("curious");
    expect(serialized).not.toContain(mayaSession.sessionToken);
    expect(serialized).not.toContain(store.credentials.get(maya.id)!.hash);

    // Deletion requires exact confirmation phrase
    await expect(service.deleteFamilyAccount(parentA, { confirmation: "yes" })).rejects.toThrow(
      /DELETE FAMILY/,
    );

    await service.deleteFamilyAccount(parentA, { confirmation: "DELETE FAMILY" });
    expect(store.families.size).toBe(0);
    expect(store.children.size).toBe(0);
    expect(store.credentials.size).toBe(0);
    expect(store.sessions.size).toBe(0);
    expect(deletedUsers).toEqual([parentA.userId]);
    expect(leo.id).toBeTruthy();
  });

  it("previews and builds opt-in local-storage migration without deleting local data", () => {
    window.localStorage.clear();
    window.localStorage.setItem(
      "bibliosaurus:guest:vocabulary:v1",
      JSON.stringify([{ word: "lantern" }]),
    );
    window.localStorage.setItem(
      "bibliosaurus:guest:favorites:v1",
      JSON.stringify([{ id: 11, title: "Alice" }]),
    );

    const preview = inspectLocalReadingData(window.localStorage);
    expect(preview.items.map((i) => i.key)).toContain("bibliosaurus:guest:vocabulary:v1");

    const payload = buildMigrationPayload(
      ["bibliosaurus:guest:vocabulary:v1"],
      window.localStorage,
    );
    expect(payload).toHaveLength(1);
    expect(payload[0]?.namespace).toBe("vocabulary");

    // Existing browser data stays intact
    expect(window.localStorage.getItem("bibliosaurus:guest:vocabulary:v1")).not.toBeNull();
    expect(window.localStorage.getItem("bibliosaurus:guest:favorites:v1")).not.toBeNull();
  });
});
