import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { accountClient as supabase } from "@/lib/account-client";
import { Card, PageHeader } from "@/components/brand";
import { useSignOut } from "@/components/AppShell";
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
import { getSavedReaderFont, saveReaderFont, type ReaderFontOption } from "@/lib/guest-store";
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
  const [name, setName] = useState("");
  const [lang, setLang] = useState("en");
  const [readerFont, setReaderFont] = useState<ReaderFontOption>("default");
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    setReaderFont(getSavedReaderFont());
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
      localStorage.removeItem("bibliosaurus:tts-settings:v1");
      localStorage.removeItem("bibliosaurus:tts-resume:v1");
      localStorage.removeItem("bibliosaurus:bilingual-settings:v1");
      setReaderFont("default");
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
        <label className="block text-sm font-bold">
          Reading font (book text only)
          <select
            aria-label="Reading font"
            value={readerFont}
            onChange={(e) => {
              const next = e.target.value === "opendyslexic" ? "opendyslexic" : "default";
              setReaderFont(next);
              saveReaderFont(next);
              toast.success(
                next === "opendyslexic"
                  ? "Reader book text set to OpenDyslexic."
                  : "Reader book text set to default font.",
              );
            }}
            className="mt-1 w-full rounded-2xl border-2 border-input px-4 py-2"
          >
            <option value="default">Default (Literata)</option>
            <option value="opendyslexic">OpenDyslexic (dyslexia-friendly)</option>
          </select>
          <span className="mt-1 block text-xs font-normal text-muted-foreground">
            Changes only the story text inside the book reader; app menus stay unchanged.
          </span>
        </label>
        <button
          onClick={save}
          className="rounded-full bg-primary px-5 py-2 font-bold text-primary-foreground"
        >
          Save
        </button>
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
