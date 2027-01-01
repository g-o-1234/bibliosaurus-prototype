import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Json } from "@/integrations/supabase/types";
import type { ChildReadingNamespace } from "./family-validation";

async function loadService() {
  const { createFamilyAuthService, createSupabaseFamilyRepository, getSupabaseServerConfigStatus } =
    await import("./family-auth.server");
  const status = getSupabaseServerConfigStatus();
  if (!status.configured) {
    throw new Error("Supabase environment variables are not configured in this environment yet.");
  }
  const { repo, getParentActor, deleteAuthUser } = await createSupabaseFamilyRepository();
  const service = createFamilyAuthService(repo, { deleteAuthUser });
  return { service, getParentActor };
}

/** Public boolean readiness check — never exposes secret values or keys. */
export const getFamilyBackendStatus = createServerFn({ method: "GET" }).handler(async () => {
  const { getSupabaseServerConfigStatus } = await import("./family-auth.server");
  return getSupabaseServerConfigStatus();
});

export const getParentFamilyOverview = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { service, getParentActor } = await loadService();
    const actor = await getParentActor(context.userId);
    return service.getParentOverview(actor);
  });

export const setupParentFamilyConsent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (d: { familyName?: string; consentAccepted: boolean; policyVersion?: string }) => d,
  )
  .handler(async ({ context, data }) => {
    const { service, getParentActor } = await loadService();
    const actor = await getParentActor(context.userId);
    return service.setupFamilyWithConsent(actor, data);
  });

export const createChildAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (d: {
      username: string;
      password: string;
      displayName: string;
      avatarId?: string | null;
      preferredLanguage?: string;
    }) => d,
  )
  .handler(async ({ context, data }) => {
    const { service, getParentActor } = await loadService();
    const actor = await getParentActor(context.userId);
    return service.createChildProfile(actor, data);
  });

export const updateChildAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (d: {
      childId: string;
      username?: string;
      displayName?: string;
      avatarId?: string | null;
      preferredLanguage?: string;
      isActive?: boolean;
    }) => d,
  )
  .handler(async ({ context, data }) => {
    const { service, getParentActor } = await loadService();
    const actor = await getParentActor(context.userId);
    return service.updateChildProfile(actor, data);
  });

export const deleteChildAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { childId: string }) => d)
  .handler(async ({ context, data }) => {
    const { service, getParentActor } = await loadService();
    const actor = await getParentActor(context.userId);
    return service.deleteChildProfile(actor, data);
  });

export const resetChildAccountPassword = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { childId: string; newPassword: string }) => d)
  .handler(async ({ context, data }) => {
    const { service, getParentActor } = await loadService();
    const actor = await getParentActor(context.userId);
    return service.resetChildPassword(actor, data);
  });

export const importLocalDataToChild = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (d: {
      childId: string;
      entries: Array<{ namespace: ChildReadingNamespace; data: Record<string, unknown> }>;
    }) => d,
  )
  .handler(async ({ context, data }) => {
    const { service, getParentActor } = await loadService();
    const actor = await getParentActor(context.userId);
    return service.importChildReadingStateAsParent(actor, data.childId, data.entries);
  });

export const exportParentFamilyData = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { service, getParentActor } = await loadService();
    const actor = await getParentActor(context.userId);
    const data = await service.exportFamilyData(actor);
    return data as unknown as {
      exportedAt: string;
      family: {
        id: string;
        familyName: string;
        emailVerified: boolean;
        emailVerifiedAt: string | null;
        consentGranted: boolean;
        consentGrantedAt: string | null;
        consentPolicyVersion: string | null;
        createdAt: string;
        updatedAt: string;
      } | null;
      consentEvents: Array<{
        consentType: string;
        policyVersion: string;
        emailVerifiedSnapshot: boolean;
        note: string | null;
        createdAt: string;
      }>;
      children: Array<{
        profile: {
          id: string;
          familyId: string;
          username: string;
          displayName: string;
          avatarId: string | null;
          preferredLanguage: string;
          isActive: boolean;
          passwordUpdatedAt: string;
          lastLoginAt: string | null;
          createdAt: string;
          updatedAt: string;
        };
        readingState: Record<string, { [key: string]: Json | undefined }>;
      }>;
    };
  });

export const deleteParentFamilyAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { confirmation: string }) => d)
  .handler(async ({ context, data }) => {
    const { service, getParentActor } = await loadService();
    const actor = await getParentActor(context.userId);
    return service.deleteFamilyAccount(actor, data);
  });

/* ---------- Child session server functions (memory-held opaque tokens) ---------- */

export const childSignInFn = createServerFn({ method: "POST" })
  .inputValidator((d: { username: string; password: string }) => d)
  .handler(async ({ data }) => {
    const { service } = await loadService();
    return service.childSignIn(data);
  });

export const getChildSessionFn = createServerFn({ method: "POST" })
  .inputValidator((d: { sessionToken: string }) => d)
  .handler(async ({ data }) => {
    const { service } = await loadService();
    return service.getChildSession(data.sessionToken);
  });

export const childSignOutFn = createServerFn({ method: "POST" })
  .inputValidator((d: { sessionToken: string }) => d)
  .handler(async ({ data }) => {
    const { service } = await loadService();
    return service.childSignOut(data.sessionToken);
  });

export const childChangePasswordFn = createServerFn({ method: "POST" })
  .inputValidator((d: { sessionToken: string; currentPassword: string; newPassword: string }) => d)
  .handler(async ({ data }) => {
    const { service } = await loadService();
    return service.childChangePassword(data.sessionToken, {
      currentPassword: data.currentPassword,
      newPassword: data.newPassword,
    });
  });

export const getChildReadingStateFn = createServerFn({ method: "POST" })
  .inputValidator((d: { sessionToken: string }) => d)
  .handler(async ({ data }) => {
    const { service } = await loadService();
    const state = await service.getChildReadingState(data.sessionToken);
    return state as unknown as {
      childId: string;
      namespaces: Record<string, { [key: string]: Json | undefined }>;
    };
  });

export const saveChildReadingStateFn = createServerFn({ method: "POST" })
  .inputValidator(
    (d: {
      sessionToken: string;
      namespace: ChildReadingNamespace;
      data: Record<string, unknown>;
    }) => d,
  )
  .handler(async ({ data }) => {
    const { service } = await loadService();
    return service.saveChildReadingState(data.sessionToken, {
      namespace: data.namespace,
      data: data.data,
    });
  });
