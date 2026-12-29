import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { Egg, Zap, BookOpen } from "lucide-react";
import { accountClient as supabase } from "@/lib/account-client";
import { DinoArt, Lex, LexSays, Logo } from "@/components/brand";
import { useProfile, useRefreshMe, useRules } from "@/hooks/use-data";
import { TOPICS } from "@/lib/gutendex";

export const Route = createFileRoute("/_authenticated/welcome")({
  head: () => ({
    meta: [
      { title: "Welcome — Bibliosaurus" },
      { property: "og:title", content: "Welcome — Bibliosaurus" },
      { name: "description", content: "Meet Lex and learn how Bibliosaurus works." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { property: "og:description", content: "Meet Lex and learn how Bibliosaurus works." },
    ],
  }),
  component: Welcome,
});

function Welcome() {
  const [step, setStep] = useState(0);
  const { data: profile } = useProfile();
  const { data: rules } = useRules();
  const refresh = useRefreshMe();
  const navigate = useNavigate();
  const r = rules?.map ?? {};

  async function finish(topic?: string) {
    if (profile) await supabase.from("profiles").update({ onboarded: true }).eq("id", profile.id);
    await refresh();
    navigate({ to: "/explore", search: topic ? { topic } : {} });
  }

  return (
    <div className="paper-texture flex min-h-screen flex-col items-center justify-center bg-background px-4 py-10">
      <Logo className="mb-6 text-3xl" />
      <div className="w-full max-w-2xl rounded-3xl border border-border bg-card p-6 shadow-[var(--shadow-soft)] sm:p-10">
        <div className="mb-6 flex justify-center gap-2" aria-label={`Step ${step + 1} of 3`}>
          {[0, 1, 2].map((i) => (
            <span
              key={i}
              className={`h-2 w-10 rounded-full ${i <= step ? "bg-primary" : "bg-muted"}`}
            />
          ))}
        </div>

        {step === 0 && (
          <div className="animate-pop text-center">
            <Lex className="mx-auto h-48 w-48" />
            <h1 className="mt-4 text-3xl font-bold">
              Hi {profile?.display_name ?? "there"}, I'm Lex!
            </h1>
            <p className="mx-auto mt-2 max-w-md text-muted-foreground">
              I'm a book-loving dinosaur. I'll help you find great stories, explain tricky words,
              quiz you for fun, and celebrate every reading win.
            </p>
          </div>
        )}

        {step === 1 && (
          <div className="animate-pop space-y-5">
            <h1 className="text-center text-3xl font-bold">How rewards work</h1>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="rounded-2xl bg-egg p-4 text-egg-foreground">
                <Egg className="h-8 w-8" />
                <h2 className="mt-2 text-xl font-semibold">Dino Eggs</h2>
                <p className="text-sm">
                  Read for at least {Math.round((r["session_min_seconds"] ?? 120) / 60)} minutes and
                  turn {r["session_min_pages"] ?? 2}+ pages to earn eggs. Finishing a book gives{" "}
                  {r["book_complete_eggs"] ?? 50}! Streaks and quizzes give bonuses.
                </p>
              </div>
              <div className="rounded-2xl bg-energy p-4 text-energy-foreground">
                <Zap className="h-8 w-8" />
                <h2 className="mt-2 text-xl font-semibold">Fossil Energy</h2>
                <p className="text-sm">
                  Trade 1 egg for {r["energy_per_egg"] ?? 3} energy in Dinosaur World. Use energy to
                  grow your dino and unlock new species and colors.
                </p>
              </div>
            </div>
            <div className="flex items-end justify-center gap-4">
              <DinoArt species="sproutling" stage={0} className="h-24 w-24" />
              <span className="mb-8 text-2xl">→</span>
              <DinoArt species="sproutling" className="h-28 w-28" />
            </div>
            <p className="text-center text-sm text-muted-foreground">
              This is Sprout, your first dinosaur. It starts as an egg — read to help it hatch!
            </p>
          </div>
        )}

        {step === 2 && (
          <div className="animate-pop">
            <LexSays size="sm">
              What kind of stories do you like? Pick one and I'll show you books!
            </LexSays>
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
              {TOPICS.slice(0, 9).map((t) => (
                <button
                  key={t.topic}
                  onClick={() => finish(t.topic)}
                  className="rounded-2xl border-2 border-border bg-background p-4 text-left font-bold transition hover:-translate-y-0.5 hover:border-primary"
                >
                  <span className="text-2xl">{t.emoji}</span>
                  <span className="mt-1 block">{t.label}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="mt-8 flex justify-between">
          <button
            onClick={() => (step === 0 ? finish() : setStep(step - 1))}
            className="rounded-full px-4 py-2 font-bold text-muted-foreground hover:bg-muted"
          >
            {step === 0 ? "Skip" : "Back"}
          </button>
          {step < 2 ? (
            <button
              onClick={() => setStep(step + 1)}
              className="rounded-full bg-primary px-6 py-2 font-bold text-primary-foreground shadow-[var(--shadow-pop)]"
            >
              Next
            </button>
          ) : (
            <button
              onClick={() => finish()}
              className="inline-flex items-center gap-2 rounded-full bg-primary px-6 py-2 font-bold text-primary-foreground"
            >
              <BookOpen className="h-4 w-4" /> Browse all books
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
