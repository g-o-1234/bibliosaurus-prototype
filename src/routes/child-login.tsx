import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { KeyRound, LogOut } from "lucide-react";
import { toast } from "sonner";
import { LexSays, Logo } from "@/components/brand";
import {
  clearActiveChildSession,
  getActiveChildSession,
  setActiveChildSession,
  subscribeChildSession,
  type ActiveChildSession,
} from "@/lib/child-session";
import {
  childChangePasswordFn,
  childSignInFn,
  childSignOutFn,
  getFamilyBackendStatus,
} from "@/lib/family.functions";
import { DEMO_MODE } from "@/lib/demo-mode";

export const Route = createFileRoute("/child-login")({
  head: () => ({
    meta: [
      { title: "Reader Sign In — Bibliosaurus" },
      { property: "og:title", content: "Reader Sign In — Bibliosaurus" },
      {
        name: "description",
        content: "Sign in with your child reading profile username and password.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      {
        property: "og:description",
        content: "Sign in with your child reading profile username and password.",
      },
    ],
  }),
  component: ChildLoginPage,
});

const inputCls =
  "w-full rounded-2xl border-2 border-input bg-card px-4 py-3 text-base outline-none transition focus:border-primary";

function ChildLoginPage() {
  const [session, setSession] = useState<ActiveChildSession | null>(() => getActiveChildSession());
  const [backendConfigured, setBackendConfigured] = useState<boolean | null>(null);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const unsub = subscribeChildSession(setSession);
    getFamilyBackendStatus()
      .then((s) => setBackendConfigured(s.configured))
      .catch(() => setBackendConfigured(false));
    return unsub;
  }, []);

  async function handleSignIn(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await childSignInFn({ data: { username, password } });
      setActiveChildSession(res);
      setPassword("");
      toast.success(`Welcome back, ${res.profile.displayName}!`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not sign in.");
    } finally {
      setBusy(false);
    }
  }

  async function handleChangePassword(e: FormEvent) {
    e.preventDefault();
    if (!session) return;
    setBusy(true);
    try {
      await childChangePasswordFn({
        data: {
          sessionToken: session.sessionToken,
          currentPassword,
          newPassword,
        },
      });
      setCurrentPassword("");
      setNewPassword("");
      toast.success("Password updated! Other signed-in devices were logged out.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not update password.");
    } finally {
      setBusy(false);
    }
  }

  async function handleSignOut() {
    if (!session) return;
    setBusy(true);
    try {
      await childSignOutFn({ data: { sessionToken: session.sessionToken } });
    } catch {
      // Clear local memory session regardless
    } finally {
      clearActiveChildSession();
      setBusy(false);
    }
  }

  return (
    <div className="paper-texture flex min-h-screen items-center justify-center bg-background px-4 py-10">
      <div className="w-full max-w-md space-y-4">
        <Link to="/dashboard" className="block text-center">
          <Logo className="text-3xl" />
        </Link>

        <LexSays>
          {session
            ? `Hi ${session.profile.displayName}! You're signed in safely.`
            : "Sign in with your reading username and password!"}
        </LexSays>

        <div className="rounded-3xl border border-border bg-card p-6 shadow-[var(--shadow-soft)]">
          {session ? (
            <div className="space-y-5">
              <div className="rounded-2xl bg-muted/60 p-4 text-sm">
                <p className="font-bold">{session.profile.displayName}</p>
                <p className="text-muted-foreground">Username: {session.profile.username}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Your sign-in stays only in memory while this tab is open.
                </p>
              </div>

              <form
                onSubmit={handleChangePassword}
                className="space-y-3 border-t border-border pt-4"
              >
                <div className="flex items-center gap-2 text-sm font-bold">
                  <KeyRound className="h-4 w-4 text-primary" aria-hidden />
                  Change password
                </div>
                <input
                  type="password"
                  autoComplete="current-password"
                  placeholder="Current password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className={inputCls}
                  required
                />
                <input
                  type="password"
                  autoComplete="new-password"
                  placeholder="New password (8+ chars, letters & numbers)"
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className={inputCls}
                  required
                />
                <button
                  disabled={busy}
                  className="w-full rounded-full bg-primary py-2.5 text-sm font-bold text-primary-foreground disabled:opacity-60"
                >
                  Update password
                </button>
              </form>

              <div className="flex flex-wrap gap-2">
                <Link
                  to="/dashboard"
                  className="flex-1 rounded-full border-2 border-primary py-2 text-center text-sm font-bold text-primary"
                >
                  Go to Library
                </Link>
                <button
                  type="button"
                  onClick={handleSignOut}
                  disabled={busy}
                  className="inline-flex items-center justify-center gap-1.5 rounded-full border-2 border-destructive px-4 py-2 text-sm font-bold text-destructive"
                >
                  <LogOut className="h-4 w-4" aria-hidden /> Sign out
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSignIn} className="space-y-4">
              {(DEMO_MODE || backendConfigured === false) && (
                <div className="rounded-2xl border border-primary/25 bg-primary/5 p-3 text-xs text-muted-foreground">
                  Child profile sign-in activates once the Supabase family migration is applied and
                  backend credentials are connected.
                </div>
              )}
              <div>
                <label htmlFor="child-username" className="mb-1 block text-sm font-bold">
                  Username
                </label>
                <input
                  id="child-username"
                  autoComplete="username"
                  className={inputCls}
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="e.g. dino.sam"
                  required
                />
              </div>
              <div>
                <label htmlFor="child-password" className="mb-1 block text-sm font-bold">
                  Password
                </label>
                <input
                  id="child-password"
                  type="password"
                  autoComplete="current-password"
                  className={inputCls}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </div>
              <button
                disabled={busy || DEMO_MODE || backendConfigured === false}
                className="w-full rounded-full bg-primary py-3 text-lg font-bold text-primary-foreground shadow-[var(--shadow-pop)] transition active:translate-y-0.5 disabled:opacity-50"
              >
                {busy ? "Checking…" : "Sign in"}
              </button>
              <p className="text-center text-xs text-muted-foreground">
                Forgot your password? Ask your parent or guardian to reset it from{" "}
                <Link to="/family" className="font-bold text-primary underline">
                  Family Accounts
                </Link>
                .
              </p>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
