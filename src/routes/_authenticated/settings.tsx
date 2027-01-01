import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { accountClient as supabase } from "@/lib/account-client";
import { AccountAvatar } from "@/components/AccountAvatar";
import { Card, PageHeader } from "@/components/brand";
import { ReadingAccessibilityControls } from "@/components/ReadingAccessibilityPanel";
import { SettingsPWAInstallControls } from "@/components/PWAInstallPrompt";
import { useSignOut } from "@/components/AppShell";
import { useOfflineBooks, useOnlineStatus } from "@/hooks/use-offline";
import {
  ACCOUNT_CHANGE_EVENT,
  getActiveAccount,
  requestOpenAccountSwitcher,
  startGuestPrivateSession,
  type ActiveAccountState,
} from "@/lib/account-switcher";
import {
  useProfile,
  useProgressList,
  useRefreshMe,
  useSessions,
  useStreak,
  useUserBooks,
} from "@/hooks/use-data";
import { DEMO_MODE } from "@/lib/demo-mode";
import { resetDemoState } from "@/lib/demo-store";
import {
  DEFAULT_READING_ACCESSIBILITY,
  getSavedReadingAccessibility,
  resetReadingAccessibility,
  saveReadingAccessibility,
  type ReadingAccessibilitySettings,
} from "@/lib/guest-store";
import { clearAllOfflineBooks } from "@/lib/offline-books";
import {
  getOnboardingState,
  ONBOARDING_CHANGE_EVENT,
  ONBOARDING_KEY,
  requestOpenOnboarding,
  resetOnboardingState,
  type OnboardingState,
} from "@/lib/onboarding";
import { LANGUAGES } from "@/lib/gutendex";

export const Route = createFileRoute("/_authenticated/settings")({
  head: () => ({
    meta: [
      { title: "Profile & Settings — Bibliosaurus" },
      { property: "og:title", content: "Profile & Settings — Bibliosaurus" },
      { name: "description", content: "Your profile and reading stats." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { property: "og:description", content: "Your profile and reading stats." },
    ],
  }),
  component: Settings,
});

function Settings() {
  const { data: p } = useProfile();
  const { data: sessions } = useSessions();
  const { data: books } = useUserBooks();
  const { data: progressList } = useProgressList();
  const { data: streak } = useStreak();
  const refresh = useRefreshMe();
  const signOut = useSignOut();
  const isOnline = useOnlineStatus();
  const { offlineBooks } = useOfflineBooks();
  const [name, setName] = useState("");
  const [lang, setLang] = useState("en");
  const [readingA11y, setReadingA11y] = useState<ReadingAccessibilitySettings>(
    DEFAULT_READING_ACCESSIBILITY,
  );
  const [onboarding, setOnboarding] = useState<OnboardingState>({
    status: "unseen",
    completedStepIds: [],
    updatedAt: null,
  });
  const [confirmReset, setConfirmReset] = useState(false);
  const [activeAcct, setActiveAcct] = useState<ActiveAccountState | null>(() => getActiveAccount());

  useEffect(() => {
    setReadingA11y(getSavedReadingAccessibility());
    const syncOnboarding = () => setOnboarding(getOnboardingState());
    const syncAccount = () => {
      setActiveAcct(getActiveAccount());
      setReadingA11y(getSavedReadingAccessibility());
      syncOnboarding();
    };
    syncOnboarding();
    window.addEventListener(ONBOARDING_CHANGE_EVENT, syncOnboarding);
    window.addEventListener(ACCOUNT_CHANGE_EVENT, syncAccount);
    return () => {
      window.removeEventListener(ONBOARDING_CHANGE_EVENT, syncOnboarding);
      window.removeEventListener(ACCOUNT_CHANGE_EVENT, syncAccount);
    };
  }, []);

  useEffect(() => {
    if (p) {
      setName(p.display_name);
      setLang(p.preferred_language);
    }
  }, [p]);
  const verified = sessions?.filter((s) => s.verified) ?? [];
  const minutes = Math.round((sessions ?? []).reduce((a, s) => a + s.active_seconds, 0) / 60);
  const completedCount = new Set([
    ...(books?.filter((b) => b.status === "completed").map((b) => b.book_id) ?? []),
    ...(progressList
      ?.filter((pr) => pr.completed_at || Number(pr.percent) >= 95)
      .map((pr) => pr.book_id) ?? []),
  ]).size;

  async function save() {
    if (!p || !name.trim()) return;
    const { error } = await supabase
      .from("profiles")
      .update({ display_name: name.trim().slice(0, 30), preferred_language: lang })
      .eq("id", p.id);
    if (error) {
      toast.error(error.message);
    } else {
      toast.success("Saved!");
    }
    refresh();
  }

  function handleResetGuestData() {
    if (!confirmReset) {
      setConfirmReset(true);
      return;
    }
    resetDemoState();
    try {
      localStorage.removeItem("bibliosaurus:guest:favorites:v1");
      localStorage.removeItem("bibliosaurus:guest:vocabulary:v1");
      localStorage.removeItem("bibliosaurus:guest:quizzes:v1");
      localStorage.removeItem("bibliosaurus:guest:annotations:v1");
      localStorage.removeItem("bibliosaurus:guest:collections:v1");
      localStorage.removeItem("bibliosaurus:guest:chapters:v1");
      localStorage.removeItem("bibliosaurus:guest:chapters-seeded:v1");
      localStorage.removeItem("bibliosaurus:zh-script:v1");
      localStorage.removeItem("bibliosaurus:reader-font:v1");
      localStorage.removeItem("bibliosaurus:reading-accessibility:v1");
      localStorage.removeItem("bibliosaurus:tts-settings:v1");
      localStorage.removeItem("bibliosaurus:tts-resume:v1");
      localStorage.removeItem("bibliosaurus:bilingual-settings:v1");
      localStorage.removeItem(ONBOARDING_KEY);
      void clearAllOfflineBooks();
      setOnboarding(getOnboardingState());
      setReadingA11y(resetReadingAccessibility());
    } catch {
      /* ignore */
    }
    setConfirmReset(false);
    refresh();
    toast.success("Local guest data reset to defaults.");
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Profile & Settings" />
      <Card className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <AccountAvatar avatarId={activeAcct?.avatarId ?? "sproutling"} className="h-12 w-12" />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-semibold">
                {activeAcct?.isGuestPrivate
                  ? "Guest Reader"
                  : (activeAcct?.displayName ?? p?.display_name ?? "StarReader")}
              </h2>
              <span className="rounded-full bg-primary/15 px-2.5 py-0.5 text-xs font-bold text-primary">
                {activeAcct?.isGuestPrivate ? "Private Session" : "Active account"}
              </span>
            </div>
            <p className="text-xs text-muted-foreground">
              {activeAcct?.isGuestPrivate
                ? "Temporary session — cleared automatically when you log out."
                : activeAcct
                  ? `Signed in as @${activeAcct.username}. Switching accounts requires authentication.`
                  : "Using the default preview profile. Add or switch family accounts anytime."}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={requestOpenAccountSwitcher}
            className="rounded-full bg-primary px-4 py-2 text-sm font-bold text-primary-foreground"
          >
            Switch account
          </button>
          <button
            type="button"
            onClick={() => {
              startGuestPrivateSession();
              refresh();
              toast.success("Started Guest / Private Session.");
            }}
            className="rounded-full border-2 border-border bg-card px-4 py-2 text-sm font-bold hover:bg-muted"
          >
            Guest / Private
          </button>
          <button
            type="button"
            onClick={signOut}
            className="rounded-full border-2 border-destructive bg-card px-4 py-2 text-sm font-bold text-destructive hover:bg-destructive/10"
          >
            Log out
          </button>
        </div>
      </Card>
      <Card className="space-y-3">
        <label className="block text-sm font-bold">
          Nickname
          <input
            value={name}
            maxLength={30}
            onChange={(e) => setName(e.target.value)}
            className="mt-1 w-full rounded-2xl border-2 border-input px-4 py-2"
          />
        </label>
        <label className="block text-sm font-bold">
          Preferred book language
          <select
            value={lang}
            onChange={(e) => setLang(e.target.value)}
            className="mt-1 w-full rounded-2xl border-2 border-input px-4 py-2"
          >
            {LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>
                {l.label}
              </option>
            ))}
          </select>
        </label>
        <button
          onClick={save}
          className="rounded-full bg-primary px-5 py-2 font-bold text-primary-foreground"
        >
          Save
        </button>
      </Card>
      <Card className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold">Reading Accessibility</h2>
          <p className="text-sm text-muted-foreground">
            Adjust how books appear inside the reader. Every setting saves independently in this
            browser.
          </p>
        </div>
        <ReadingAccessibilityControls
          settings={readingA11y}
          onChange={(patch) => setReadingA11y(saveReadingAccessibility(patch))}
          onReset={() => {
            setReadingA11y(resetReadingAccessibility());
            toast.success("Reading accessibility settings reset to defaults.");
          }}
          showPreview
        />
      </Card>
      <Card className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Welcome Tour &amp; Tutorials</h2>
          <p className="text-sm text-muted-foreground">
            {onboarding.status === "completed"
              ? "Tour completed. Replay anytime to revisit how Bibliosaurus and Lex work."
              : onboarding.status === "skipped"
                ? "Tour skipped. You can take the quick walkthrough with Lex anytime."
                : "Take a short 6-step walkthrough with Lex to explore Bibliosaurus."}
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            resetOnboardingState();
            requestOpenOnboarding();
          }}
          className="shrink-0 rounded-full border-2 border-primary bg-card px-4 py-2 text-sm font-bold text-primary hover:bg-primary/10"
        >
          Replay tour
        </button>
      </Card>
      <Card className="flex flex-wrap items-center justify-between gap-4">
        <div className="max-w-xl space-y-1">
          <h2 className="text-lg font-semibold">Install App &amp; Offline Access</h2>
          <p className="text-sm text-muted-foreground">
            Install Bibliosaurus on your iPhone, iPad, Android, or desktop so it opens in a
            standalone app window.{" "}
            {isOnline ? "Currently online." : "Currently offline — showing saved local data."}{" "}
            {offlineBooks.length === 1
              ? "1 book is saved on this device for offline reading."
              : `${offlineBooks.length} books are saved on this device for offline reading.`}
          </p>
        </div>
        <SettingsPWAInstallControls />
      </Card>
      <Card className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Family Accounts &amp; Child Profiles</h2>
          <p className="text-sm text-muted-foreground">
            Review the Supabase family account rollout, parental consent controls, child reader
            sign-in, and opt-in local-storage migration preview.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            to="/family"
            className="shrink-0 rounded-full border-2 border-primary bg-card px-4 py-2 text-sm font-bold text-primary hover:bg-primary/10"
          >
            Manage family
          </Link>
          <Link
            to="/child-login"
            className="shrink-0 rounded-full border-2 border-border bg-card px-4 py-2 text-sm font-bold hover:bg-muted"
          >
            Child sign-in
          </Link>
        </div>
      </Card>
      <Card>
        <h2 className="text-lg font-semibold">Reading stats</h2>
        <div className="mt-2 grid grid-cols-2 gap-3 text-center sm:grid-cols-4">
          {[
            ["Minutes read", minutes],
            ["Sessions", verified.length],
            ["Books finished", completedCount],
            ["Longest streak", streak?.longest_streak ?? 0],
          ].map(([l, v]) => (
            <div key={l} className="rounded-2xl bg-muted p-3">
              <div className="text-2xl font-bold tabular-nums">{v}</div>
              <div className="text-xs">{l}</div>
            </div>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap gap-4">
          <Link to="/dashboard" className="inline-block font-bold text-primary">
            View reading progress →
          </Link>
          <Link to="/shelf" className="inline-block font-bold text-primary">
            Manage my library →
          </Link>
        </div>
      </Card>
      <Card className="space-y-3">
        <h2 className="text-lg font-semibold">Privacy & Guest Mode</h2>
        <p className="text-sm text-muted-foreground">
          {DEMO_MODE
            ? "No sign-up needed! Your nickname, reading progress, favorites, vocabulary notebook, quizzes, and dinosaur rewards stay saved locally in this browser. No ads, chat, or public profiles."
            : "We store only your nickname, login email, and reading progress. No ads, chat, or public profiles. Grown-ups: Bibliosaurus is designed with children’s privacy rules like COPPA in mind, but you should review whether it meets your needs."}
        </p>
        {DEMO_MODE && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={handleResetGuestData}
              className="rounded-full border-2 border-destructive px-4 py-1.5 text-sm font-bold text-destructive"
            >
              {confirmReset ? "Click again to confirm reset" : "Reset local guest data"}
            </button>
            {confirmReset && (
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="rounded-full px-3 py-1.5 text-sm text-muted-foreground hover:underline"
              >
                Cancel
              </button>
            )}
          </div>
        )}
      </Card>
      {!DEMO_MODE && (
        <button
          onClick={signOut}
          className="rounded-full border-2 border-destructive px-5 py-2 font-bold text-destructive"
        >
          Log out
        </button>
      )}
    </div>
  );
}
