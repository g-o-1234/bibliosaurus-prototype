import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  CheckCircle2,
  Download,
  KeyRound,
  Plus,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { Card, PageHeader } from "@/components/brand";
import { DEMO_MODE } from "@/lib/demo-mode";
import {
  createChildAccount,
  deleteChildAccount,
  deleteParentFamilyAccount,
  exportParentFamilyData,
  getFamilyBackendStatus,
  getParentFamilyOverview,
  importLocalDataToChild,
  resetChildAccountPassword,
  setupParentFamilyConsent,
  updateChildAccount,
} from "@/lib/family.functions";
import {
  buildMigrationPayload,
  inspectLocalReadingData,
  type LocalMigrationPreview,
} from "@/lib/family-migration";
import {
  CHILD_AVATAR_OPTIONS,
  CONSENT_POLICY_VERSION,
  type SafeChildProfile,
  type SafeFamilySummary,
} from "@/lib/family-validation";
import { LANGUAGES } from "@/lib/gutendex";

export const Route = createFileRoute("/_authenticated/family")({
  head: () => ({
    meta: [
      { title: "Family Accounts — Bibliosaurus" },
      { property: "og:title", content: "Family Accounts — Bibliosaurus" },
      {
        name: "description",
        content: "Manage parent consent, child reading profiles, passwords, and data exports.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      {
        property: "og:description",
        content: "Manage parent consent, child reading profiles, passwords, and data exports.",
      },
    ],
  }),
  component: FamilyAccountsPage,
});

type OverviewData = {
  emailVerified: boolean;
  emailConfirmedAt: string | null;
  family: SafeFamilySummary | null;
  children: SafeChildProfile[];
  consentEvents: Array<{
    id: string;
    consentType: string;
    policyVersion: string;
    emailVerifiedSnapshot: boolean;
    note: string | null;
    createdAt: string;
  }>;
};

type BackendStatus = {
  configured: boolean;
  hasUrl: boolean;
  hasPublishableKey: boolean;
  hasServiceRoleKey: boolean;
};

const inputCls =
  "mt-1 w-full rounded-2xl border-2 border-input bg-card px-3.5 py-2 text-sm outline-none focus:border-primary";

function FamilyAccountsPage() {
  const [backend, setBackend] = useState<BackendStatus | null>(null);
  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Consent setup
  const [familyName, setFamilyName] = useState("My Family");
  const [consentChecked, setConsentChecked] = useState(false);

  // New child form
  const [newUsername, setNewUsername] = useState("");
  const [newDisplayName, setNewDisplayName] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newAvatar, setNewAvatar] = useState<string>("sproutling");
  const [newLang, setNewLang] = useState("en");

  // Edit / reset state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDisplayName, setEditDisplayName] = useState("");
  const [editUsername, setEditUsername] = useState("");
  const [editAvatar, setEditAvatar] = useState("sproutling");
  const [editLang, setEditLang] = useState("en");
  const [resettingId, setResettingId] = useState<string | null>(null);
  const [resetPassword, setResetPassword] = useState("");
  const [confirmingDeleteId, setConfirmingDeleteId] = useState<string | null>(null);

  // Local migration preview (always opt-in, never auto-transferred or deleted)
  const [localPreview, setLocalPreview] = useState<LocalMigrationPreview | null>(null);
  const [selectedMigrationKeys, setSelectedMigrationKeys] = useState<string[]>([]);
  const [migrationChildId, setMigrationChildId] = useState<string>("");

  // Account deletion
  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const [busy, setBusy] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const preview = inspectLocalReadingData();
      setLocalPreview(preview);
      setSelectedMigrationKeys(preview.items.map((item) => item.key));

      const status = await getFamilyBackendStatus();
      setBackend(status);

      if (!DEMO_MODE && status.configured) {
        const data = await getParentFamilyOverview();
        setOverview(data);
        if (data.family) setFamilyName(data.family.familyName);
        if (data.children[0]) setMigrationChildId((prev) => prev || data.children[0]!.id);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not load family account status.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function handleConsentSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await setupParentFamilyConsent({
        data: {
          familyName: familyName.trim() || "My Family",
          consentAccepted: consentChecked,
          policyVersion: CONSENT_POLICY_VERSION,
        },
      });
      toast.success("Family account and parental consent saved.");
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save consent.");
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateChild(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await createChildAccount({
        data: {
          username: newUsername,
          displayName: newDisplayName,
          password: newPassword,
          avatarId: newAvatar,
          preferredLanguage: newLang,
        },
      });
      setNewUsername("");
      setNewDisplayName("");
      setNewPassword("");
      toast.success("Child profile created!");
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not create child profile.");
    } finally {
      setBusy(false);
    }
  }

  function startEdit(child: SafeChildProfile) {
    setEditingId(child.id);
    setEditDisplayName(child.displayName);
    setEditUsername(child.username);
    setEditAvatar(child.avatarId ?? "sproutling");
    setEditLang(child.preferredLanguage);
  }

  async function handleSaveEdit(e: FormEvent) {
    e.preventDefault();
    if (!editingId) return;
    setBusy(true);
    try {
      await updateChildAccount({
        data: {
          childId: editingId,
          displayName: editDisplayName,
          username: editUsername,
          avatarId: editAvatar,
          preferredLanguage: editLang,
        },
      });
      setEditingId(null);
      toast.success("Child profile updated.");
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not update profile.");
    } finally {
      setBusy(false);
    }
  }

  async function handleResetChildPw(e: FormEvent) {
    e.preventDefault();
    if (!resettingId) return;
    setBusy(true);
    try {
      await resetChildAccountPassword({
        data: { childId: resettingId, newPassword: resetPassword },
      });
      setResettingId(null);
      setResetPassword("");
      toast.success("Child password reset. Previous sessions were signed out.");
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not reset password.");
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteChild(child: SafeChildProfile) {
    if (confirmingDeleteId !== child.id) {
      setConfirmingDeleteId(child.id);
      return;
    }
    setBusy(true);
    try {
      await deleteChildAccount({ data: { childId: child.id } });
      setConfirmingDeleteId(null);
      toast.success(`Removed ${child.displayName}'s profile.`);
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not delete child profile.");
    } finally {
      setBusy(false);
    }
  }

  async function handleMigrateLocal() {
    if (!migrationChildId || selectedMigrationKeys.length === 0) return;
    setBusy(true);
    try {
      const entries = buildMigrationPayload(selectedMigrationKeys);
      const res = await importLocalDataToChild({
        data: { childId: migrationChildId, entries },
      });
      toast.success(
        `Copied ${res.importedNamespaces.length} reading data section(s). Your browser copy was kept intact.`,
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not import local data.");
    } finally {
      setBusy(false);
    }
  }

  async function handleExport() {
    setBusy(true);
    try {
      const payload = await exportParentFamilyData();
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `bibliosaurus-family-export-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success("Family data export downloaded.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not export family data.");
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteFamily(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await deleteParentFamilyAccount({ data: { confirmation: deleteConfirmText } });
      setDeleteConfirmText("");
      toast.success("Family account and all child profiles have been deleted.");
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not delete family account.");
    } finally {
      setBusy(false);
    }
  }

  const readyForLiveParent = !DEMO_MODE && Boolean(backend?.configured);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Family Accounts"
        subtitle="Manage parent consent, separate child reading profiles, and data controls."
      />

      <Card className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-primary" aria-hidden />
            <h2 className="text-lg font-semibold">Supabase Connection &amp; Rollout Status</h2>
          </div>
          <Link
            to="/child-login"
            className="rounded-full border-2 border-primary px-4 py-1.5 text-sm font-bold text-primary hover:bg-primary/10"
          >
            Child sign-in page →
          </Link>
        </div>

        {loading ? (
          <p className="text-sm text-muted-foreground">Checking configuration…</p>
        ) : (
          <div className="grid gap-2 text-sm sm:grid-cols-2">
            <div className="rounded-2xl bg-muted/60 p-3">
              <p className="font-bold">Mode</p>
              <p className="text-muted-foreground">
                {DEMO_MODE
                  ? "Local preview mode is still active so existing guest reading data is preserved."
                  : "Account-backed Supabase mode is active."}
              </p>
            </div>
            <div className="rounded-2xl bg-muted/60 p-3">
              <p className="font-bold">Database credentials</p>
              <p className="text-muted-foreground">
                {backend?.configured
                  ? "Server Supabase environment variables are configured."
                  : "Waiting for SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, and SUPABASE_SERVICE_ROLE_KEY."}
              </p>
            </div>
          </div>
        )}

        {errorMsg && <p className="text-sm font-semibold text-destructive">{errorMsg}</p>}

        {!readyForLiveParent && (
          <div className="rounded-2xl border border-primary/25 bg-primary/5 p-4 text-sm">
            <p className="font-bold text-foreground">
              Safe rollout active — no existing data touched
            </p>
            <p className="mt-1 text-muted-foreground">
              The additive migration{" "}
              <code className="rounded bg-muted px-1 py-0.5 text-xs">
                drizzle/migrations/0001_family_accounts.sql
              </code>{" "}
              and server-side authentication endpoints are ready for review. Once you apply the
              migration to your Supabase project, configure the environment variables, and turn off{" "}
              <code className="rounded bg-muted px-1 py-0.5 text-xs">DEMO_MODE</code>, parent
              registration, verified-email consent, and child sign-in activate automatically.
            </p>
          </div>
        )}
      </Card>

      {readyForLiveParent && overview && (
        <>
          <Card className="space-y-4">
            <div className="flex items-center gap-2">
              <CheckCircle2
                className={`h-5 w-5 ${overview.family?.consentGranted ? "text-emerald-600" : "text-amber-600"}`}
                aria-hidden
              />
              <h2 className="text-lg font-semibold">Parent Verification &amp; Consent</h2>
            </div>
            {!overview.emailVerified ? (
              <p className="text-sm text-destructive">
                Your parent email address is not verified yet. Please confirm the link sent to your
                inbox before creating child profiles.
              </p>
            ) : (
              <form onSubmit={handleConsentSubmit} className="space-y-3">
                <label className="block text-sm font-bold">
                  Family name
                  <input
                    value={familyName}
                    maxLength={60}
                    onChange={(e) => setFamilyName(e.target.value)}
                    className={inputCls}
                    required
                  />
                </label>
                {!overview.family?.consentGranted && (
                  <label className="flex items-start gap-2.5 rounded-2xl bg-muted p-3 text-sm">
                    <input
                      type="checkbox"
                      checked={consentChecked}
                      onChange={(e) => setConsentChecked(e.target.checked)}
                      className="mt-1 h-4 w-4 accent-primary"
                      required
                    />
                    <span>
                      I confirm I am the parent or legal guardian and give consent to create and
                      manage child reading profiles under policy version {CONSENT_POLICY_VERSION}.
                    </span>
                  </label>
                )}
                <button
                  disabled={busy || (!overview.family?.consentGranted && !consentChecked)}
                  className="rounded-full bg-primary px-5 py-2 text-sm font-bold text-primary-foreground disabled:opacity-60"
                >
                  {overview.family?.consentGranted
                    ? "Update family name"
                    : "Confirm consent & continue"}
                </button>
              </form>
            )}
          </Card>

          {overview.family?.consentGranted && (
            <>
              <Card className="space-y-4">
                <div className="flex items-center gap-2">
                  <Users className="h-5 w-5 text-primary" aria-hidden />
                  <h2 className="text-lg font-semibold">
                    Child Reading Profiles ({overview.children.length})
                  </h2>
                </div>

                {overview.children.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    No child profiles yet. Add one below so each reader gets their own username,
                    password, bookshelf, vocabulary, and progress.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {overview.children.map((child) => (
                      <div
                        key={child.id}
                        className="rounded-2xl border border-border bg-background p-4"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div>
                            <p className="font-bold">{child.displayName}</p>
                            <p className="text-xs text-muted-foreground">
                              Username: <strong>{child.username}</strong> · Language:{" "}
                              {child.preferredLanguage} · Avatar: {child.avatarId ?? "sproutling"}
                            </p>
                          </div>
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() => startEdit(child)}
                              className="rounded-full border border-border px-3 py-1 text-xs font-bold hover:bg-muted"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setResettingId(child.id);
                                setResetPassword("");
                              }}
                              className="inline-flex items-center gap-1 rounded-full border border-primary/40 px-3 py-1 text-xs font-bold text-primary hover:bg-primary/10"
                            >
                              <KeyRound className="h-3.5 w-3.5" aria-hidden /> Reset password
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteChild(child)}
                              disabled={busy}
                              className="inline-flex items-center gap-1 rounded-full border border-destructive/40 px-3 py-1 text-xs font-bold text-destructive hover:bg-destructive/10"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden />{" "}
                              {confirmingDeleteId === child.id ? "Confirm delete" : "Delete"}
                            </button>
                            {confirmingDeleteId === child.id && (
                              <button
                                type="button"
                                onClick={() => setConfirmingDeleteId(null)}
                                className="rounded-full px-2 py-1 text-xs font-bold text-muted-foreground hover:underline"
                              >
                                Cancel
                              </button>
                            )}
                          </div>
                        </div>

                        {editingId === child.id && (
                          <form
                            onSubmit={handleSaveEdit}
                            className="mt-3 grid gap-3 border-t border-border pt-3 sm:grid-cols-2"
                          >
                            <label className="text-xs font-bold">
                              Display name
                              <input
                                value={editDisplayName}
                                maxLength={30}
                                onChange={(e) => setEditDisplayName(e.target.value)}
                                className={inputCls}
                                required
                              />
                            </label>
                            <label className="text-xs font-bold">
                              Username
                              <input
                                value={editUsername}
                                maxLength={24}
                                onChange={(e) => setEditUsername(e.target.value)}
                                className={inputCls}
                                required
                              />
                            </label>
                            <label className="text-xs font-bold">
                              Avatar
                              <select
                                value={editAvatar}
                                onChange={(e) => setEditAvatar(e.target.value)}
                                className={inputCls}
                              >
                                {CHILD_AVATAR_OPTIONS.map((a) => (
                                  <option key={a.id} value={a.id}>
                                    {a.label}
                                  </option>
                                ))}
                              </select>
                            </label>
                            <label className="text-xs font-bold">
                              Language
                              <select
                                value={editLang}
                                onChange={(e) => setEditLang(e.target.value)}
                                className={inputCls}
                              >
                                {LANGUAGES.map((l) => (
                                  <option key={l.code} value={l.code}>
                                    {l.label}
                                  </option>
                                ))}
                              </select>
                            </label>
                            <div className="flex gap-2 sm:col-span-2">
                              <button
                                disabled={busy}
                                className="rounded-full bg-primary px-4 py-1.5 text-xs font-bold text-primary-foreground"
                              >
                                Save changes
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingId(null)}
                                className="rounded-full px-3 py-1.5 text-xs font-bold text-muted-foreground"
                              >
                                Cancel
                              </button>
                            </div>
                          </form>
                        )}

                        {resettingId === child.id && (
                          <form
                            onSubmit={handleResetChildPw}
                            className="mt-3 flex flex-wrap items-end gap-2 border-t border-border pt-3"
                          >
                            <label className="min-w-[220px] flex-1 text-xs font-bold">
                              New password (min 8 chars, letters &amp; numbers)
                              <input
                                type="password"
                                minLength={8}
                                value={resetPassword}
                                onChange={(e) => setResetPassword(e.target.value)}
                                className={inputCls}
                                required
                              />
                            </label>
                            <button
                              disabled={busy}
                              className="rounded-full bg-primary px-4 py-2 text-xs font-bold text-primary-foreground"
                            >
                              Set password
                            </button>
                            <button
                              type="button"
                              onClick={() => setResettingId(null)}
                              className="rounded-full px-3 py-2 text-xs font-bold text-muted-foreground"
                            >
                              Cancel
                            </button>
                          </form>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                <form
                  onSubmit={handleCreateChild}
                  className="grid gap-3 border-t border-border pt-4 sm:grid-cols-2"
                >
                  <div className="flex items-center gap-2 sm:col-span-2">
                    <UserPlus className="h-4 w-4 text-primary" aria-hidden />
                    <h3 className="font-bold">Add a child profile</h3>
                  </div>
                  <label className="text-xs font-bold">
                    Display name / nickname
                    <input
                      value={newDisplayName}
                      maxLength={30}
                      onChange={(e) => setNewDisplayName(e.target.value)}
                      placeholder="e.g. DinoReader"
                      className={inputCls}
                      required
                    />
                  </label>
                  <label className="text-xs font-bold">
                    Unique username
                    <input
                      value={newUsername}
                      maxLength={24}
                      onChange={(e) => setNewUsername(e.target.value)}
                      placeholder="e.g. dino.sam"
                      className={inputCls}
                      required
                    />
                  </label>
                  <label className="text-xs font-bold">
                    Password (8+ chars, letters &amp; numbers)
                    <input
                      type="password"
                      minLength={8}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      className={inputCls}
                      required
                    />
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="text-xs font-bold">
                      Avatar
                      <select
                        value={newAvatar}
                        onChange={(e) => setNewAvatar(e.target.value)}
                        className={inputCls}
                      >
                        {CHILD_AVATAR_OPTIONS.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="text-xs font-bold">
                      Language
                      <select
                        value={newLang}
                        onChange={(e) => setNewLang(e.target.value)}
                        className={inputCls}
                      >
                        {LANGUAGES.map((l) => (
                          <option key={l.code} value={l.code}>
                            {l.label}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                  <div className="sm:col-span-2">
                    <button
                      disabled={busy}
                      className="inline-flex items-center gap-1.5 rounded-full bg-primary px-5 py-2 text-sm font-bold text-primary-foreground"
                    >
                      <Plus className="h-4 w-4" aria-hidden /> Create child profile
                    </button>
                  </div>
                </form>
              </Card>

              <Card className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold">Export family data</h2>
                  <p className="text-sm text-muted-foreground">
                    Download your family profile list, consent timestamps, and child reading states.
                    Password hashes and session tokens are never included.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleExport}
                  className="inline-flex items-center gap-1.5 rounded-full border-2 border-primary px-4 py-2 text-sm font-bold text-primary"
                >
                  <Download className="h-4 w-4" aria-hidden /> Download JSON
                </button>
              </Card>

              <Card className="space-y-3 border-destructive/40">
                <h2 className="text-lg font-semibold text-destructive">Delete family account</h2>
                <p className="text-sm text-muted-foreground">
                  Permanently deletes your parent login, family consent log, all child profiles,
                  credentials, sessions, and synced reading state.
                </p>
                <form onSubmit={handleDeleteFamily} className="flex flex-wrap items-end gap-3">
                  <label className="min-w-[220px] flex-1 text-xs font-bold">
                    Type <strong>DELETE FAMILY</strong> to confirm
                    <input
                      value={deleteConfirmText}
                      onChange={(e) => setDeleteConfirmText(e.target.value)}
                      className={inputCls}
                      placeholder="DELETE FAMILY"
                    />
                  </label>
                  <button
                    disabled={busy || deleteConfirmText !== "DELETE FAMILY"}
                    className="rounded-full bg-destructive px-5 py-2 text-sm font-bold text-destructive-foreground disabled:opacity-50"
                  >
                    Delete account permanently
                  </button>
                </form>
              </Card>
            </>
          )}
        </>
      )}

      <Card className="space-y-3">
        <h2 className="text-lg font-semibold">Local-Storage Migration Preview (Opt-in Only)</h2>
        <p className="text-sm text-muted-foreground">
          Existing browser reading data is never moved or deleted automatically. Below is what this
          browser currently stores locally so you can choose what to copy once your family account
          is live.
        </p>
        {localPreview && localPreview.items.length > 0 ? (
          <div className="space-y-2">
            {localPreview.items.map((item) => {
              const checked = selectedMigrationKeys.includes(item.key);
              return (
                <label
                  key={item.key}
                  className="flex items-center justify-between gap-3 rounded-xl border border-border px-3 py-2 text-sm"
                >
                  <span className="flex items-center gap-2.5">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) =>
                        setSelectedMigrationKeys((prev) =>
                          e.target.checked
                            ? [...prev, item.key]
                            : prev.filter((k) => k !== item.key),
                        )
                      }
                      className="h-4 w-4 accent-primary"
                    />
                    <span>
                      <strong>{item.label}</strong>{" "}
                      <span className="text-xs text-muted-foreground">({item.namespace})</span>
                    </span>
                  </span>
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {item.itemCount} item(s)
                  </span>
                </label>
              );
            })}
            {readyForLiveParent && overview?.children.length ? (
              <div className="flex flex-wrap items-center gap-3 pt-2">
                <select
                  value={migrationChildId}
                  onChange={(e) => setMigrationChildId(e.target.value)}
                  className="rounded-full border border-input bg-card px-3 py-1.5 text-sm"
                >
                  {overview.children.map((c) => (
                    <option key={c.id} value={c.id}>
                      Copy to: {c.displayName} ({c.username})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={busy || selectedMigrationKeys.length === 0}
                  onClick={handleMigrateLocal}
                  className="rounded-full bg-primary px-4 py-1.5 text-sm font-bold text-primary-foreground disabled:opacity-50"
                >
                  Copy selected data (keeps local copy)
                </button>
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">
                No local data was moved. Connect Supabase and create a child profile to copy
                selected items.
              </p>
            )}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            No transferable local reading keys were detected in this browser yet.
          </p>
        )}
      </Card>
    </div>
  );
}
