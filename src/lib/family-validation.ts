import { z } from "zod";

export const CONSENT_POLICY_VERSION = "2026-12-29.v1";

export const CHILD_AVATAR_OPTIONS = [
  { id: "sproutling", label: "Sproutling" },
  { id: "emberwing", label: "Emberwing" },
  { id: "pebblesnout", label: "Pebblesnout" },
  { id: "tidefin", label: "Tidefin" },
  { id: "lex", label: "Lex" },
  { id: "star", label: "Star Reader" },
] as const;

export const CHILD_AVATAR_IDS = CHILD_AVATAR_OPTIONS.map((a) => a.id);

export const CHILD_READING_NAMESPACES = [
  "profile_meta",
  "bookshelf",
  "progress",
  "bookmarks",
  "annotations",
  "vocabulary",
  "vocab_collections",
  "quizzes",
  "chapters",
  "challenges",
  "recommendations",
  "lex_memory",
  "accessibility",
  "onboarding",
  "dinosaur_world",
] as const;

export type ChildReadingNamespace = (typeof CHILD_READING_NAMESPACES)[number];

const RESERVED_USERNAMES = new Set([
  "admin",
  "administrator",
  "root",
  "system",
  "support",
  "staff",
  "parent",
  "guardian",
  "bibliosaurus",
  "lex",
]);

export function normalizeUsername(username: string): string {
  return username.trim().toLowerCase();
}

export const usernameSchema = z
  .string()
  .trim()
  .min(3, "Username must be at least 3 characters.")
  .max(24, "Username must be 24 characters or fewer.")
  .regex(
    /^[A-Za-z0-9._-]+$/,
    "Username can only use letters, numbers, dots, dashes, and underscores.",
  )
  .refine((u) => !RESERVED_USERNAMES.has(u.toLowerCase()), {
    message: "Please choose a different username.",
  });

export const childPasswordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters.")
  .max(128, "Password must be 128 characters or fewer.")
  .refine((pw) => /[A-Za-z]/.test(pw) && /\d/.test(pw), {
    message: "Password must include at least one letter and one number.",
  });

export const parentPasswordSchema = z
  .string()
  .min(10, "Parent password must be at least 10 characters.")
  .max(128, "Parent password must be 128 characters or fewer.")
  .refine((pw) => /[A-Za-z]/.test(pw) && /\d/.test(pw), {
    message: "Parent password must include at least one letter and one number.",
  });

export const displayNameSchema = z
  .string()
  .trim()
  .min(1, "Display name is required.")
  .max(30, "Display name must be 30 characters or fewer.");

export const familyNameSchema = z
  .string()
  .trim()
  .min(1, "Family name is required.")
  .max(60, "Family name must be 60 characters or fewer.");

export const avatarIdSchema = z
  .string()
  .trim()
  .regex(/^[a-z0-9_-]{1,32}$/, "Invalid avatar choice.")
  .nullable()
  .optional();

export const preferredLanguageSchema = z
  .string()
  .trim()
  .min(2)
  .max(8)
  .regex(/^[a-z]{2}(-[A-Za-z]{2,4})?$/, "Invalid language code.")
  .default("en");

export const createFamilyConsentSchema = z.object({
  familyName: familyNameSchema.default("My Family"),
  consentAccepted: z.literal(true, {
    errorMap: () => ({ message: "Parental or guardian consent is required." }),
  }),
  policyVersion: z.literal(CONSENT_POLICY_VERSION).default(CONSENT_POLICY_VERSION),
});

export const createChildProfileSchema = z.object({
  username: usernameSchema,
  password: childPasswordSchema,
  displayName: displayNameSchema,
  avatarId: avatarIdSchema,
  preferredLanguage: preferredLanguageSchema.optional(),
});

export const updateChildProfileSchema = z.object({
  childId: z.string().uuid("Invalid child profile ID."),
  username: usernameSchema.optional(),
  displayName: displayNameSchema.optional(),
  avatarId: avatarIdSchema,
  preferredLanguage: preferredLanguageSchema.optional(),
  isActive: z.boolean().optional(),
});

export const deleteChildProfileSchema = z.object({
  childId: z.string().uuid("Invalid child profile ID."),
});

export const parentResetChildPasswordSchema = z.object({
  childId: z.string().uuid("Invalid child profile ID."),
  newPassword: childPasswordSchema,
});

export const childLoginSchema = z.object({
  username: z.string().trim().min(1, "Enter your username.").max(40),
  password: z.string().min(1, "Enter your password.").max(128),
});

export const childChangePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Enter your current password.").max(128),
  newPassword: childPasswordSchema,
});

export const childReadingNamespaceSchema = z.enum(CHILD_READING_NAMESPACES);

export const saveChildStateSchema = z.object({
  namespace: childReadingNamespaceSchema,
  data: z.record(z.string(), z.unknown()),
});

export const deleteFamilyAccountSchema = z.object({
  confirmation: z.literal("DELETE FAMILY", {
    errorMap: () => ({ message: 'Type "DELETE FAMILY" to confirm permanent account deletion.' }),
  }),
});

export type SafeFamilySummary = {
  id: string;
  familyName: string;
  emailVerified: boolean;
  emailVerifiedAt: string | null;
  consentGranted: boolean;
  consentGrantedAt: string | null;
  consentPolicyVersion: string | null;
  createdAt: string;
  updatedAt: string;
};

export type SafeChildProfile = {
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
