import { useEffect, useState, type FormEvent } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeftRight, Check, EyeOff, Lock, LogOut, Trash2, UserPlus, X } from "lucide-react";
import { toast } from "sonner";
import { ACCOUNT_AVATAR_CHOICES, AccountAvatar } from "@/components/AccountAvatar";
import { supabase } from "@/integrations/supabase/client";
import {
  ACCOUNT_CHANGE_EVENT,
  ACCOUNT_SWITCHER_OPEN_EVENT,
  completeDeviceSignOut,
  createLocalFamilyAccount,
  getActiveAccount,
  getSavedDeviceAccounts,
  hasLocalPasswordVerifier,
  removeSavedAccountFromDevice,
  setActiveAccountSession,
  startGuestPrivateSession,
  switchToLocalFamilyAccount,
  type ActiveAccountState,
  type SavedDeviceAccount,
} from "@/lib/account-switcher";
import { clearActiveChildSession, setActiveChildSession } from "@/lib/child-session";
import { DEMO_MODE } from "@/lib/demo-mode";
import { clearDemoStateCache } from "@/lib/demo-store";
import { childSignInFn } from "@/lib/family.functions";

type Mode = "list" | "add" | "auth-switch";

const inputCls =
  "mt-1 w-full rounded-2xl border-2 border-input bg-card px-3.5 py-2 text-sm outline-none focus:border-primary";

export function AccountSwitcherModal({
  open,
  onOpenChange,
  activeDisplayName,
}: {
  open?: boolean | undefined;
  onOpenChange?: ((next: boolean) => void) | undefined;
  activeDisplayName?: string | undefined;
}) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [internalOpen, setInternalOpen] = useState(false);
  const isOpen = open ?? internalOpen;
  const setIsOpen = (next: boolean) => {
    if (onOpenChange) onOpenChange(next);
    else setInternalOpen(next);
  };

  const [mode, setMode] = useState<Mode>("list");
  const [active, setActive] = useState<ActiveAccountState | null>(() => getActiveAccount());
  const [savedAccounts, setSavedAccounts] = useState<SavedDeviceAccount[]>(() =>
    getSavedDeviceAccounts(),
  );
  const [targetAccount, setTargetAccount] = useState<SavedDeviceAccount | null>(null);
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Auth / Add form fields (never persisted anywhere)
  const [switchPassword, setSwitchPassword] = useState("");
  const [newUsername, setNewUsername] = useState("");
  const [newDisplayName, setNewDisplayName] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newAvatar, setNewAvatar] = useState("emberwing");
  const [liveChildUsername, setLiveChildUsername] = useState("");
  const [liveChildPassword, setLiveChildPassword] = useState("");

  const syncState = () => {
    setActive(getActiveAccount());
    setSavedAccounts(getSavedDeviceAccounts());
  };

  useEffect(() => {
    const onOpenEvent = () => {
      syncState();
      setMode("list");
      setTargetAccount(null);
      setSwitchPassword("");
      setConfirmRemoveId(null);
      setIsOpen(true);
    };
    const onAccountChange = () => syncState();
    window.addEventListener(ACCOUNT_SWITCHER_OPEN_EVENT, onOpenEvent);
    window.addEventListener(ACCOUNT_CHANGE_EVENT, onAccountChange);
    return () => {
      window.removeEventListener(ACCOUNT_SWITCHER_OPEN_EVENT, onOpenEvent);
      window.removeEventListener(ACCOUNT_CHANGE_EVENT, onAccountChange);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    syncState();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  async function flushCachesForSwitch() {
    clearDemoStateCache();
    await qc.cancelQueries();
    qc.clear();
  }

  function startSwitch(account: SavedDeviceAccount) {
    setTargetAccount(account);
    setSwitchPassword("");
    setConfirmRemoveId(null);
    setMode("auth-switch");
  }

  async function handleConfirmSwitch(e: FormEvent) {
    e.preventDefault();
    if (!targetAccount) return;
    setBusy(true);
    try {
      if (targetAccount.kind === "local_family" || hasLocalPasswordVerifier(targetAccount.id)) {
        await switchToLocalFamilyAccount({
          accountId: targetAccount.id,
          password: switchPassword,
        });
      } else if (targetAccount.kind === "supabase_child") {
        const res = await childSignInFn({
          data: { username: targetAccount.username, password: switchPassword },
        });
        setActiveChildSession(res);
        setActiveAccountSession(
          {
            id: res.profile.id,
            username: res.profile.username,
            displayName: res.profile.displayName,
            avatarId: res.profile.avatarId ?? "sproutling",
            kind: "supabase_child",
            isGuestPrivate: false,
            authenticatedAt: new Date().toISOString(),
          },
          false,
        );
      } else {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: targetAccount.username,
          password: switchPassword,
        });
        if (error || !data.user) throw error ?? new Error("Sign-in failed.");
        clearActiveChildSession();
        setActiveAccountSession(
          {
            id: data.user.id,
            username: data.user.email ?? targetAccount.username,
            displayName: String(
              data.user.user_metadata?.["display_name"] ?? targetAccount.displayName,
            ),
            avatarId: targetAccount.avatarId,
            kind: "supabase_parent",
            isGuestPrivate: false,
            authenticatedAt: new Date().toISOString(),
          },
          false,
        );
      }
      await flushCachesForSwitch();
      setSwitchPassword("");
      setIsOpen(false);
      toast.success(`Switched to ${targetAccount.displayName}.`);
      navigate({ to: "/dashboard" });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not verify password.");
    } finally {
      setBusy(false);
    }
  }

  async function handleAddLocalAccount(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const created = await createLocalFamilyAccount({
        username: newUsername,
        displayName: newDisplayName,
        password: newPassword,
        avatarId: newAvatar,
      });
      await flushCachesForSwitch();
      setNewUsername("");
      setNewDisplayName("");
      setNewPassword("");
      setMode("list");
      setIsOpen(false);
      toast.success(`Added and switched to ${created.displayName}!`);
      navigate({ to: "/dashboard" });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not add account.");
    } finally {
      setBusy(false);
    }
  }

  async function handleAddLiveChild(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await childSignInFn({
        data: { username: liveChildUsername, password: liveChildPassword },
      });
      setActiveChildSession(res);
      setActiveAccountSession(
        {
          id: res.profile.id,
          username: res.profile.username,
          displayName: res.profile.displayName,
          avatarId: res.profile.avatarId ?? "sproutling",
          kind: "supabase_child",
          isGuestPrivate: false,
          authenticatedAt: new Date().toISOString(),
        },
        false,
      );
      await flushCachesForSwitch();
      setLiveChildUsername("");
      setLiveChildPassword("");
      setIsOpen(false);
      toast.success(`Signed in as ${res.profile.displayName}!`);
      navigate({ to: "/dashboard" });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not sign in.");
    } finally {
      setBusy(false);
    }
  }

  function handleRemoveFromDevice(account: SavedDeviceAccount) {
    if (confirmRemoveId !== account.id) {
      setConfirmRemoveId(account.id);
      return;
    }
    removeSavedAccountFromDevice(account.id);
    setConfirmRemoveId(null);
    syncState();
    toast.success(
      `Removed ${account.displayName} from this device. Their account and reading data were not deleted.`,
    );
  }

  async function handleStartGuestSession() {
    startGuestPrivateSession();
    await flushCachesForSwitch();
    setIsOpen(false);
    toast.success("Started Guest / Private Session. Nothing will be saved on this device.");
    navigate({ to: "/dashboard" });
  }

  async function handleCompleteLogout() {
    setBusy(true);
    try {
      if (!DEMO_MODE) {
        await supabase.auth.signOut();
      }
      completeDeviceSignOut();
      await flushCachesForSwitch();
      setIsOpen(false);
      syncState();
      toast.success("Signed out completely. Your cloud data and saved accounts are safe.");
      navigate({ to: DEMO_MODE ? "/dashboard" : "/auth", replace: true });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not sign out.");
    } finally {
      setBusy(false);
    }
  }

  if (!isOpen) return null;

  const currentLabel = active?.isGuestPrivate
    ? "Guest Reader"
    : (active?.displayName ?? activeDisplayName ?? "StarReader");
  const currentUsername = active?.isGuestPrivate
    ? "Private temporary session"
    : active
      ? `@${active.username}`
      : "@starreader (preview)";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/45 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Switch account"
    >
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl border border-border bg-card shadow-[var(--shadow-soft)]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <div className="flex items-center gap-2.5">
            <ArrowLeftRight className="h-5 w-5 text-primary" aria-hidden />
            <h2 className="font-display text-xl font-bold">
              {mode === "add"
                ? "Add Another Account"
                : mode === "auth-switch"
                  ? "Verify to Switch"
                  : "Switch Account"}
            </h2>
          </div>
          <button
            type="button"
            aria-label="Close account switcher"
            onClick={() => setIsOpen(false)}
            className="rounded-full p-1.5 text-muted-foreground hover:bg-muted"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          {/* Active account banner */}
          <div className="flex items-center gap-3 rounded-2xl border border-primary/25 bg-primary/5 p-3">
            <AccountAvatar avatarId={active?.avatarId ?? "sproutling"} />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="truncate text-sm font-bold">{currentLabel}</p>
                <span className="rounded-full bg-primary/15 px-2 py-0.5 text-[11px] font-bold text-primary">
                  {active?.isGuestPrivate ? "Private Session" : "Active"}
                </span>
              </div>
              <p className="truncate text-xs text-muted-foreground">{currentUsername}</p>
            </div>
          </div>

          {mode === "auth-switch" && targetAccount && (
            <form
              onSubmit={handleConfirmSwitch}
              className="space-y-3 rounded-2xl border border-border p-4"
            >
              <div className="flex items-center gap-3">
                <AccountAvatar avatarId={targetAccount.avatarId} />
                <div>
                  <p className="text-sm font-bold">Sign in as {targetAccount.displayName}</p>
                  <p className="text-xs text-muted-foreground">@{targetAccount.username}</p>
                </div>
              </div>
              <label className="block text-xs font-bold">
                Password
                <input
                  type="password"
                  autoComplete="current-password"
                  value={switchPassword}
                  onChange={(e) => setSwitchPassword(e.target.value)}
                  className={inputCls}
                  placeholder="Enter password to switch safely"
                  required
                />
              </label>
              <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden />
                Passwords are never stored in plaintext on this device.
              </p>
              <div className="flex gap-2">
                <button
                  disabled={busy}
                  className="rounded-full bg-primary px-5 py-2 text-sm font-bold text-primary-foreground disabled:opacity-50"
                >
                  {busy ? "Checking…" : "Unlock & switch"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTargetAccount(null);
                    setSwitchPassword("");
                    setMode("list");
                  }}
                  className="rounded-full px-4 py-2 text-sm font-bold text-muted-foreground hover:bg-muted"
                >
                  Back
                </button>
              </div>
            </form>
          )}

          {mode === "add" &&
            (DEMO_MODE ? (
              <form
                onSubmit={handleAddLocalAccount}
                className="space-y-3 rounded-2xl border border-border p-4"
              >
                <p className="text-xs text-muted-foreground">
                  Adding a profile keeps all existing accounts separate on this device. Each reader
                  gets their own shelves, highlights, vocabulary, Lex chats, and preferences.
                </p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="text-xs font-bold">
                    Display name
                    <input
                      value={newDisplayName}
                      maxLength={30}
                      onChange={(e) => setNewDisplayName(e.target.value)}
                      placeholder="e.g. Maya"
                      className={inputCls}
                      required
                    />
                  </label>
                  <label className="text-xs font-bold">
                    Username
                    <input
                      value={newUsername}
                      maxLength={24}
                      onChange={(e) => setNewUsername(e.target.value)}
                      placeholder="e.g. maya.reads"
                      className={inputCls}
                      required
                    />
                  </label>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="text-xs font-bold">
                    Password (min 6 chars)
                    <input
                      type="password"
                      autoComplete="new-password"
                      minLength={6}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      className={inputCls}
                      required
                    />
                  </label>
                  <label className="text-xs font-bold">
                    Avatar
                    <select
                      value={newAvatar}
                      onChange={(e) => setNewAvatar(e.target.value)}
                      className={inputCls}
                    >
                      {ACCOUNT_AVATAR_CHOICES.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <div className="flex gap-2 pt-1">
                  <button
                    disabled={busy}
                    className="rounded-full bg-primary px-5 py-2 text-sm font-bold text-primary-foreground disabled:opacity-50"
                  >
                    {busy ? "Creating…" : "Add & switch"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode("list")}
                    className="rounded-full px-4 py-2 text-sm font-bold text-muted-foreground hover:bg-muted"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            ) : (
              <div className="space-y-4">
                <form
                  onSubmit={handleAddLiveChild}
                  className="space-y-3 rounded-2xl border border-border p-4"
                >
                  <p className="text-sm font-bold">Add child reading profile</p>
                  <label className="block text-xs font-bold">
                    Username
                    <input
                      value={liveChildUsername}
                      onChange={(e) => setLiveChildUsername(e.target.value)}
                      className={inputCls}
                      required
                    />
                  </label>
                  <label className="block text-xs font-bold">
                    Password
                    <input
                      type="password"
                      value={liveChildPassword}
                      onChange={(e) => setLiveChildPassword(e.target.value)}
                      className={inputCls}
                      required
                    />
                  </label>
                  <button
                    disabled={busy}
                    className="rounded-full bg-primary px-5 py-2 text-sm font-bold text-primary-foreground disabled:opacity-50"
                  >
                    Sign in child reader
                  </button>
                </form>
                <div className="flex flex-wrap justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setIsOpen(false);
                      navigate({ to: "/auth" });
                    }}
                    className="rounded-full border-2 border-primary px-4 py-2 text-xs font-bold text-primary"
                  >
                    Add parent email account →
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode("list")}
                    className="rounded-full px-4 py-2 text-xs font-bold text-muted-foreground hover:bg-muted"
                  >
                    Back
                  </button>
                </div>
              </div>
            ))}

          {mode === "list" && (
            <>
              <div className="space-y-2">
                <p className="text-xs font-bold tracking-wide text-muted-foreground uppercase">
                  Saved accounts on this device
                </p>
                {savedAccounts.length === 0 ? (
                  <p className="rounded-2xl bg-muted/60 p-3 text-xs text-muted-foreground">
                    No saved accounts yet. Add family accounts so everyone can switch safely on this
                    device with their own password and separate reading data.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {savedAccounts.map((acct) => {
                      const isCurrent = !active?.isGuestPrivate && active?.id === acct.id;
                      const confirmingRemove = confirmRemoveId === acct.id;
                      return (
                        <div
                          key={acct.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border bg-background p-3"
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <AccountAvatar avatarId={acct.avatarId} />
                            <div className="min-w-0">
                              <p className="truncate text-sm font-bold">{acct.displayName}</p>
                              <p className="truncate text-xs text-muted-foreground">
                                @{acct.username}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5">
                            {isCurrent ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">
                                <Check className="h-3.5 w-3.5" aria-hidden /> Active
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => startSwitch(acct)}
                                className="inline-flex items-center gap-1 rounded-full bg-primary px-3 py-1 text-xs font-bold text-primary-foreground"
                              >
                                <Lock className="h-3 w-3" aria-hidden /> Switch
                              </button>
                            )}
                            <button
                              type="button"
                              aria-label={
                                confirmingRemove
                                  ? `Confirm remove ${acct.displayName} from this device`
                                  : `Remove ${acct.displayName} from this device`
                              }
                              onClick={() => handleRemoveFromDevice(acct)}
                              className="inline-flex items-center gap-1 rounded-full border border-border px-2.5 py-1 text-xs font-bold text-muted-foreground hover:border-destructive hover:text-destructive"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden />
                              {confirmingRemove ? "Remove?" : "Forget"}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="grid gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setMode("add")}
                  className="inline-flex items-center justify-center gap-2 rounded-2xl border-2 border-primary bg-card px-4 py-2.5 text-sm font-bold text-primary hover:bg-primary/10"
                >
                  <UserPlus className="h-4 w-4" aria-hidden /> Add account
                </button>
                <button
                  type="button"
                  onClick={handleStartGuestSession}
                  className="inline-flex items-center justify-center gap-2 rounded-2xl border-2 border-border bg-card px-4 py-2.5 text-sm font-bold hover:bg-muted"
                >
                  <EyeOff className="h-4 w-4" aria-hidden /> Guest / Private
                </button>
              </div>
              <p className="text-[11px] text-muted-foreground">
                <strong>Guest / Private Session</strong> is great for shared school or library
                devices: reading history, highlights, vocabulary, and Lex chats stay temporary and
                clear automatically when you sign out.
              </p>

              <div className="border-t border-border pt-3">
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleCompleteLogout}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-full border-2 border-destructive px-4 py-2 text-sm font-bold text-destructive hover:bg-destructive/10 disabled:opacity-50"
                >
                  <LogOut className="h-4 w-4" aria-hidden /> Log out completely
                </button>
                <p className="mt-1.5 text-center text-[11px] text-muted-foreground">
                  Signing out never deletes your cloud data or saved family accounts.
                </p>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
