import { DEMO_MODE } from "@/lib/demo-mode";
import { createFileRoute, redirect, Link } from "@tanstack/react-router";
import { BookOpen, Egg, ShieldCheck, Sparkles, Zap } from "lucide-react";
import worldBg from "@/assets/world-bg.jpg";
import { DinoArt, Lex, Logo } from "@/components/brand";

export const Route = createFileRoute("/")({
  beforeLoad: () => {
    if (DEMO_MODE) throw redirect({ to: "/dashboard", replace: true });
  },
  head: () => ({
    meta: [
      { title: "Bibliosaurus — A dinosaur-powered reading adventure for kids" },
      {
        name: "description",
        content:
          "Discover classic books, read them right in the app, and grow your own dinosaur with Lex, your reading buddy. Made for ages 8–13.",
      },
      { property: "og:title", content: "Bibliosaurus — Reading adventures with Lex" },
      {
        property: "og:description",
        content:
          "A kids' digital library with real classic books, a dinosaur reading buddy, and rewards for reading every day.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Landing,
});

function Landing() {
  return (
    <div className="min-h-screen bg-background">
      <header className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-4 pt-[max(1rem,env(safe-area-inset-top))]">
        <Logo className="text-2xl" />
        <div className="flex gap-2">
          <Link
            to="/auth"
            className="rounded-full px-4 py-2 font-bold text-foreground hover:bg-muted"
          >
            Sign in
          </Link>
          <Link
            to="/auth"
            search={{ mode: "signup" }}
            className="rounded-full bg-primary px-5 py-2 font-bold text-primary-foreground shadow-[var(--shadow-pop)] transition active:translate-y-0.5"
          >
            Start reading
          </Link>
        </div>
      </header>

      <section className="relative overflow-hidden">
        <img
          src={worldBg}
          alt=""
          width={1600}
          height={912}
          className="absolute inset-0 h-full w-full object-cover opacity-90"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-background via-background/85 to-background/10" />
        <div className="relative mx-auto grid max-w-6xl items-center gap-8 px-5 py-16 md:grid-cols-2 md:py-24">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full bg-secondary px-3 py-1 text-sm font-bold text-secondary-foreground">
              <Sparkles className="h-4 w-4" /> For readers ages 8–13
            </span>
            <h1 className="mt-4 text-5xl font-bold leading-[1.05] text-foreground sm:text-6xl">
              Dig up stories.
              <br />
              Grow a <span className="text-accent">dinosaur</span>.
            </h1>
            <p className="mt-4 max-w-md text-lg text-muted-foreground">
              Bibliosaurus is a cozy library of real classic books with Lex, a friendly dinosaur who
              cheers you on, explains tricky words, and helps your own dino grow every time you
              read.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link
                to="/auth"
                search={{ mode: "signup" }}
                className="rounded-full bg-primary px-6 py-3 text-lg font-bold text-primary-foreground shadow-[var(--shadow-pop)] transition active:translate-y-0.5"
              >
                Meet Lex
              </Link>
              <Link
                to="/auth"
                className="rounded-full border-2 border-primary bg-card px-6 py-3 text-lg font-bold text-primary"
              >
                I have an account
              </Link>
            </div>
          </div>
          <div className="relative flex items-end justify-center">
            <Lex className="h-72 w-72 sm:h-96 sm:w-96" />
            <DinoArt
              species="sproutling"
              className="absolute -bottom-2 right-0 h-32 w-32 sm:h-40 sm:w-40"
            />
          </div>
        </div>
      </section>

      <section className="mx-auto grid max-w-6xl gap-5 px-5 py-14 md:grid-cols-3">
        {[
          {
            icon: BookOpen,
            title: "Real books, read here",
            body: "Thousands of classics from Project Gutenberg — open them and read right inside Bibliosaurus.",
          },
          {
            icon: Egg,
            title: "Earn Dino Eggs",
            body: "Real reading time earns eggs. Finish books, keep streaks, and pass Lex's quizzes for bonuses.",
          },
          {
            icon: Zap,
            title: "Grow your dinosaur",
            body: "Turn eggs into Fossil Energy to hatch, grow, and collect new dinosaurs and scale colors.",
          },
        ].map((f) => (
          <div
            key={f.title}
            className="rounded-3xl border border-border bg-card p-6 shadow-[var(--shadow-soft)]"
          >
            <f.icon className="h-8 w-8 text-primary" />
            <h2 className="mt-3 text-xl font-semibold">{f.title}</h2>
            <p className="mt-1 text-muted-foreground">{f.body}</p>
          </div>
        ))}
      </section>

      <section className="mx-auto max-w-6xl px-5 pb-16">
        <div className="flex flex-col items-start gap-4 rounded-3xl bg-secondary p-6 md:flex-row md:items-center">
          <ShieldCheck className="h-10 w-10 shrink-0 text-primary" />
          <div>
            <h2 className="text-xl font-semibold text-secondary-foreground">Privacy by design</h2>
            <p className="text-secondary-foreground/80">
              We only ask for a nickname and a login email (a parent's is best). No ads, no chat, no
              public profiles, and no selling or sharing data for advertising.
            </p>
          </div>
        </div>
      </section>

      <footer className="border-t border-border px-5 py-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-center text-sm text-muted-foreground">
        Books provided via Project Gutenberg and Gutendex. Bibliosaurus is not affiliated with
        Project Gutenberg.
      </footer>
    </div>
  );
}
