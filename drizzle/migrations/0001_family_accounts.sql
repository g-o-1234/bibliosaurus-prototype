-- ==========================================================================
-- 0001_family_accounts.sql (PROPOSED ADDITIVE MIGRATION — REVIEW BEFORE APPLY)
-- ==========================================================================
-- Adds family accounts, child profiles, isolated server-only credentials,
-- hashed child session tokens, brute-force lockout tracking, immutable
-- parental consent audit records, and per-child reading state namespaces.
--
-- Non-destructive guarantees:
--   * Does NOT drop, alter, or delete any existing table or user row.
--   * Keeps existing public.profiles and auth.users RLS policies intact.
--   * Child accounts do NOT create fake auth.users emails; all child
--     credentials live in public.child_credentials with zero anon/authenticated
--     grants (service_role only on the server).
-- ==========================================================================

-- 1. Families (1:1 with verified parent/guardian auth.users row)
CREATE TABLE IF NOT EXISTS public.families (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id uuid NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  family_name text NOT NULL DEFAULT 'My Family' CHECK (char_length(family_name) BETWEEN 1 AND 60),
  email_verified_at timestamptz,
  consent_granted_at timestamptz,
  consent_policy_version text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS families_owner_idx ON public.families (owner_user_id);

REVOKE ALL ON public.families FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE (family_name, updated_at) ON public.families TO authenticated;
GRANT ALL ON public.families TO service_role;

ALTER TABLE public.families ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Parent reads own family" ON public.families;
CREATE POLICY "Parent reads own family"
  ON public.families FOR SELECT TO authenticated
  USING (auth.uid() = owner_user_id);

DROP POLICY IF EXISTS "Parent inserts own family" ON public.families;
CREATE POLICY "Parent inserts own family"
  ON public.families FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = owner_user_id
    AND email_verified_at IS NULL
    AND consent_granted_at IS NULL
  );

DROP POLICY IF EXISTS "Parent updates own family name" ON public.families;
CREATE POLICY "Parent updates own family name"
  ON public.families FOR UPDATE TO authenticated
  USING (auth.uid() = owner_user_id)
  WITH CHECK (auth.uid() = owner_user_id);

-- 2. Immutable parental consent audit log
CREATE TABLE IF NOT EXISTS public.family_consent_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  owner_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  consent_type text NOT NULL CHECK (consent_type IN ('parent_guardian_account', 'child_profile_creation', 'consent_withdrawn')),
  policy_version text NOT NULL CHECK (char_length(policy_version) BETWEEN 1 AND 32),
  email_verified_snapshot boolean NOT NULL DEFAULT false,
  note text CHECK (note IS NULL OR char_length(note) <= 240),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS family_consent_events_family_idx
  ON public.family_consent_events (family_id, created_at DESC);

REVOKE ALL ON public.family_consent_events FROM PUBLIC, anon;
GRANT SELECT ON public.family_consent_events TO authenticated;
GRANT ALL ON public.family_consent_events TO service_role;

ALTER TABLE public.family_consent_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Parent reads own consent events" ON public.family_consent_events;
CREATE POLICY "Parent reads own consent events"
  ON public.family_consent_events FOR SELECT TO authenticated
  USING (
    auth.uid() = owner_user_id
    AND EXISTS (
      SELECT 1 FROM public.families f
      WHERE f.id = family_consent_events.family_id
        AND f.owner_user_id = auth.uid()
    )
  );

-- 3. Child reading profiles (public metadata only — NEVER credentials)
CREATE TABLE IF NOT EXISTS public.child_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  username text NOT NULL CHECK (char_length(username) BETWEEN 3 AND 24 AND username ~ '^[A-Za-z0-9._-]+$'),
  username_normalized text NOT NULL UNIQUE CHECK (username_normalized = lower(username)),
  display_name text NOT NULL CHECK (char_length(display_name) BETWEEN 1 AND 30),
  avatar_id text CHECK (avatar_id IS NULL OR avatar_id ~ '^[a-z0-9_-]{1,32}$'),
  preferred_language text NOT NULL DEFAULT 'en' CHECK (char_length(preferred_language) BETWEEN 2 AND 8),
  is_active boolean NOT NULL DEFAULT true,
  password_updated_at timestamptz NOT NULL DEFAULT now(),
  last_login_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS child_profiles_family_idx ON public.child_profiles (family_id, created_at);

REVOKE ALL ON public.child_profiles FROM PUBLIC, anon;
GRANT SELECT ON public.child_profiles TO authenticated;
GRANT ALL ON public.child_profiles TO service_role;

ALTER TABLE public.child_profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Parent reads own family children" ON public.child_profiles;
CREATE POLICY "Parent reads own family children"
  ON public.child_profiles FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.families f
      WHERE f.id = child_profiles.family_id
        AND f.owner_user_id = auth.uid()
    )
  );

-- Note: INSERT / UPDATE / DELETE on child_profiles are performed through
-- authenticated server functions (using service_role) so parental consent,
-- verified email status, username uniqueness, and credential creation stay
-- atomic and strictly enforced.

-- 4. Child credentials (SERVER-ONLY — zero anon/authenticated access)
CREATE TABLE IF NOT EXISTS public.child_credentials (
  child_id uuid PRIMARY KEY REFERENCES public.child_profiles(id) ON DELETE CASCADE,
  algorithm text NOT NULL DEFAULT 'scrypt-v1' CHECK (algorithm = 'scrypt-v1'),
  password_salt text NOT NULL,
  password_hash text NOT NULL,
  params_n integer NOT NULL DEFAULT 16384 CHECK (params_n >= 16384),
  params_r integer NOT NULL DEFAULT 8 CHECK (params_r >= 8),
  params_p integer NOT NULL DEFAULT 1 CHECK (params_p >= 1),
  updated_at timestamptz NOT NULL DEFAULT now()
);

REVOKE ALL ON public.child_credentials FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.child_credentials TO service_role;
ALTER TABLE public.child_credentials ENABLE ROW LEVEL SECURITY;
-- Intentionally NO policies for anon or authenticated.

-- 5. Child sessions (SERVER-ONLY — stores SHA-256 hash of opaque bearer token)
CREATE TABLE IF NOT EXISTS public.child_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  child_id uuid NOT NULL REFERENCES public.child_profiles(id) ON DELETE CASCADE,
  family_id uuid NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz
);

CREATE INDEX IF NOT EXISTS child_sessions_child_idx ON public.child_sessions (child_id, expires_at DESC);
CREATE INDEX IF NOT EXISTS child_sessions_family_idx ON public.child_sessions (family_id);

REVOKE ALL ON public.child_sessions FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.child_sessions TO service_role;
ALTER TABLE public.child_sessions ENABLE ROW LEVEL SECURITY;
-- Intentionally NO policies for anon or authenticated.

-- 6. Brute-force / lockout tracker for child sign-in (SERVER-ONLY)
CREATE TABLE IF NOT EXISTS public.child_auth_attempts (
  username_normalized text PRIMARY KEY,
  failed_count integer NOT NULL DEFAULT 0 CHECK (failed_count >= 0),
  first_failed_at timestamptz,
  last_failed_at timestamptz,
  locked_until timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);

REVOKE ALL ON public.child_auth_attempts FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.child_auth_attempts TO service_role;
ALTER TABLE public.child_auth_attempts ENABLE ROW LEVEL SECURITY;
-- Intentionally NO policies for anon or authenticated.

-- 7. Per-child isolated reading state & preferences (namespace JSONB store)
-- Keeps each child's shelves, progress, highlights/notes, vocabulary,
-- collections, quizzes, challenges, Lex memory, accessibility settings, and
-- onboarding state strictly separated from every other child and family.
CREATE TABLE IF NOT EXISTS public.child_reading_state (
  child_id uuid NOT NULL REFERENCES public.child_profiles(id) ON DELETE CASCADE,
  family_id uuid NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  namespace text NOT NULL CHECK (namespace IN (
    'profile_meta',
    'bookshelf',
    'progress',
    'bookmarks',
    'annotations',
    'vocabulary',
    'vocab_collections',
    'quizzes',
    'chapters',
    'challenges',
    'recommendations',
    'lex_memory',
    'accessibility',
    'onboarding',
    'dinosaur_world'
  )),
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (child_id, namespace)
);

CREATE INDEX IF NOT EXISTS child_reading_state_family_idx ON public.child_reading_state (family_id, child_id);

REVOKE ALL ON public.child_reading_state FROM PUBLIC, anon;
GRANT SELECT ON public.child_reading_state TO authenticated;
GRANT ALL ON public.child_reading_state TO service_role;

ALTER TABLE public.child_reading_state ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Parent reads own family child state" ON public.child_reading_state;
CREATE POLICY "Parent reads own family child state"
  ON public.child_reading_state FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.families f
      WHERE f.id = child_reading_state.family_id
        AND f.owner_user_id = auth.uid()
    )
    AND EXISTS (
      SELECT 1 FROM public.child_profiles c
      WHERE c.id = child_reading_state.child_id
        AND c.family_id = child_reading_state.family_id
    )
  );
-- Writes go strictly through server functions verifying either parent ownership
-- (for migrations/resets) or an active hashed child_session pinned to child_id.

-- 8. Helper trigger to keep updated_at fresh
CREATE OR REPLACE FUNCTION public._touch_updated_at()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END $$;

REVOKE EXECUTE ON FUNCTION public._touch_updated_at() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS families_touch_updated_at ON public.families;
CREATE TRIGGER families_touch_updated_at
  BEFORE UPDATE ON public.families
  FOR EACH ROW EXECUTE FUNCTION public._touch_updated_at();

DROP TRIGGER IF EXISTS child_profiles_touch_updated_at ON public.child_profiles;
CREATE TRIGGER child_profiles_touch_updated_at
  BEFORE UPDATE ON public.child_profiles
  FOR EACH ROW EXECUTE FUNCTION public._touch_updated_at();
