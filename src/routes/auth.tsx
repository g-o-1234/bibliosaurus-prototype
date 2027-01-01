import { DEMO_MODE } from "@/lib/demo-mode";
import { createFileRoute, redirect, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable";
import { LexSays, Logo } from "@/components/brand";
import { CONSENT_POLICY_VERSION, parentPasswordSchema } from "@/lib/family-validation";

type Search = { mode?: "signin" | "signup" | "forgot" | undefined; redirect?: string | undefined };

export const Route = createFileRoute("/auth")({
  beforeLoad: () => {
    if (DEMO_MODE) throw redirect({ to: "/dashboard", replace: true });
  },
  validateSearch: (s: Record<string, unknown>): Search => ({
    mode:
      s["mode"] === "signup" || s["mode"] === "forgot" ? (s["mode"] as Search["mode"]) : undefined,
    redirect:
      typeof s["redirect"] === "string" &&
      s["redirect"].startsWith("/") &&
      !s["redirect"].startsWith("//")
        ? s["redirect"]
        : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Sign in — Bibliosaurus" },
      {
        name: "description",
        content:
          "Sign in or create a Bibliosaurus account to start your reading adventure with Lex.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { property: "og:title", content: "Sign in — Bibliosaurus" },
      { property: "og:description", content: "Join Lex and start your reading adventure." },
    ],
  }),
  component: AuthPage,
});

const inputCls =
  "w-full rounded-2xl border-2 border-input bg-card px-4 py-3 text-base outline-none transition focus:border-primary";

function AuthPage() {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const [mode, setMode] = useState<"signin" | "signup" | "forgot">(search.mode ?? "signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [nickname, setNickname] = useState("");
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<string | null>(null);
  const dest = search.redirect ?? "/dashboard";

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      if (data.user) navigate({ to: dest, replace: true });
    });
    const { data } = supabase.auth.onAuthStateChange((e, session) => {
      if (e === "SIGNED_IN" && session) navigate({ to: dest, replace: true });
    });
    return () => data.subscription.unsubscribe();
  }, [dest, navigate]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      if (mode === "signin") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      } else if (mode === "signup") {
        if (!consent)
          throw new Error("Please confirm a parent or guardian is OK with this account.");
        const nick = nickname.trim();
        if (!nick || nick.length > 30) throw new Error("Pick a nickname up to 30 letters.");
        const pwCheck = parentPasswordSchema.safeParse(password);
        if (!pwCheck.success) {
          throw new Error(
            pwCheck.error.issues[0]?.message ??
              "Parent password must be at least 10 characters with letters and numbers.",
          );
        }
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: window.location.origin + "/family",
            data: {
              display_name: nick,
              parent_consent_policy_version: CONSENT_POLICY_VERSION,
              parent_consent_requested_at: new Date().toISOString(),
            },
          },
        });
        if (error) throw error;
        if (!data.session)
          setSent("Check the email inbox to confirm the account, then come back and sign in.");
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/reset-password`,
        });
        if (error) throw error;
        setSent("If that email has an account, a reset link is on its way.");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  async function google() {
    const r = await lovable.auth.signInWithOAuth("google", {
      redirect_uri: window.location.origin + "/auth",
    });
    if (r.error) toast.error("Google sign-in didn't work. Please try again.");
  }

  return (
    <div className="paper-texture flex min-h-screen items-center justify-center bg-background px-4 py-10">
      <div className="w-full max-w-md">
        <Link to="/" className="mb-6 block text-center">
          <Logo className="text-3xl" />
        </Link>
        <LexSays className="mb-4">
          {mode === "signup"
            ? "Rawr! Let's make your explorer pass."
            : mode === "forgot"
              ? "Forgot your password? No worries!"
              : "Welcome back, explorer!"}
        </LexSays>
        <div className="rounded-3xl border border-border bg-card p-6 shadow-[var(--shadow-soft)]">
          {sent ? (
            <div className="space-y-4 text-center">
              <p className="font-semibold">{sent}</p>
              <button
                className="font-bold text-primary underline"
                onClick={() => {
                  setSent(null);
                  setMode("signin");
                }}
              >
                Back to sign in
              </button>
            </div>
          ) : (
            <form onSubmit={submit} className="space-y-4">
              {mode === "signup" && (
                <div>
                  <label htmlFor="nick" className="mb-1 block text-sm font-bold">
                    Nickname
                  </label>
                  <input
                    id="nick"
                    className={inputCls}
                    value={nickname}
                    onChange={(e) => setNickname(e.target.value)}
                    maxLength={30}
                    placeholder="e.g. StarReader"
                    required
                  />
                  <p className="mt-1 text-xs text-muted-foreground">
                    Please don't use your full real name.
                  </p>
                </div>
              )}
              <div>
                <label htmlFor="email" className="mb-1 block text-sm font-bold">
                  {mode === "signup" ? "Parent or guardian email" : "Email"}
                </label>
                <input
                  id="email"
                  type="email"
                  autoComplete="email"
                  className={inputCls}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>
              {mode !== "forgot" && (
                <div>
                  <label htmlFor="pw" className="mb-1 block text-sm font-bold">
                    Password
                  </label>
                  <input
                    id="pw"
                    type="password"
                    autoComplete={mode === "signup" ? "new-password" : "current-password"}
                    minLength={mode === "signup" ? 10 : 6}
                    className={inputCls}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                  />
                  {mode === "signup" && (
                    <p className="mt-1 text-xs text-muted-foreground">
                      At least 10 characters, including letters and numbers.
                    </p>
                  )}
                </div>
              )}
              {mode === "signup" && (
                <label className="flex items-start gap-3 rounded-2xl bg-muted p-3 text-sm">
                  <input
                    type="checkbox"
                    className="mt-1 h-4 w-4 accent-primary"
                    checked={consent}
                    onChange={(e) => setConsent(e.target.checked)}
                  />
                  <span>
                    I'm a parent or guardian creating this account for my child, or I'm 13+ and have
                    permission. Bibliosaurus only stores a nickname, this email, and reading
                    progress.
                  </span>
                </label>
              )}
              <button
                disabled={busy}
                className="w-full rounded-full bg-primary py-3 text-lg font-bold text-primary-foreground shadow-[var(--shadow-pop)] transition active:translate-y-0.5 disabled:opacity-60"
              >
                {busy
                  ? "One moment…"
                  : mode === "signup"
                    ? "Create account"
                    : mode === "forgot"
                      ? "Send reset link"
                      : "Sign in"}
              </button>
              {mode !== "forgot" && (
                <>
                  <div className="flex items-center gap-3 text-xs text-muted-foreground">
                    <span className="h-px flex-1 bg-border" />
                    or
                    <span className="h-px flex-1 bg-border" />
                  </div>
                  <button
                    type="button"
                    onClick={google}
                    className="w-full rounded-full border-2 border-border bg-background py-3 font-bold hover:bg-muted"
                  >
                    Continue with Google
                  </button>
                </>
              )}
              <div className="flex flex-col items-center gap-1 pt-2 text-sm">
                {mode === "signin" && (
                  <>
                    <button
                      type="button"
                      className="font-bold text-primary"
                      onClick={() => setMode("signup")}
                    >
                      New here? Create an account
                    </button>
                    <button
                      type="button"
                      className="text-muted-foreground"
                      onClick={() => setMode("forgot")}
                    >
                      Forgot password?
                    </button>
                  </>
                )}
                {mode !== "signin" && (
                  <button
                    type="button"
                    className="font-bold text-primary"
                    onClick={() => setMode("signin")}
                  >
                    I already have an account
                  </button>
                )}
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
