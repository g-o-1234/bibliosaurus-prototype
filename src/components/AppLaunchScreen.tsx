import { useEffect, useState } from "react";
import { Lex, Logo } from "@/components/brand";
import { detectStandaloneMode } from "@/hooks/use-pwa-install";
import { isNativeApp } from "@/lib/native-bridge";
import { cn } from "@/lib/utils";

const BOOT_SPLASH_STORAGE_KEY = "bibliosaurus:standalone-splash-shown:v1";

interface AppLaunchScreenProps {
  message?: string;
  submessage?: string;
  fullScreen?: boolean;
  className?: string;
}

/**
 * Branded Bibliosaurus loading screen featuring Lex the reading companion.
 * Used as a route pending screen and app launch screen across phone, tablet, and desktop.
 */
export function AppLaunchScreen({
  message = "Opening your library…",
  submessage = "Lex is getting your books ready.",
  fullScreen = true,
  className,
}: AppLaunchScreenProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className={cn(
        "paper-texture flex flex-col items-center justify-center bg-background px-6 text-center",
        "pt-[max(2rem,env(safe-area-inset-top))] pb-[max(2rem,env(safe-area-inset-bottom))]",
        "pl-[max(1.5rem,env(safe-area-inset-left))] pr-[max(1.5rem,env(safe-area-inset-right))]",
        fullScreen ? "min-h-screen min-h-[100dvh]" : "min-h-[60vh] rounded-3xl",
        className,
      )}
    >
      <div className="flex max-w-sm flex-col items-center">
        <div className="relative flex h-28 w-28 items-center justify-center rounded-full border-2 border-[var(--lex-badge-border)] bg-[var(--lex-badge-bg)] p-3 shadow-[0_12px_28px_-10px_rgba(18,44,26,0.28)] ring-4 ring-primary/10 sm:h-32 sm:w-32">
          <Lex className="h-full w-full" bob={false} />
        </div>

        <Logo className="mt-5 text-3xl text-foreground sm:text-4xl" />

        <p className="mt-2 text-base font-bold text-foreground">{message}</p>
        {submessage && <p className="mt-1 text-sm text-muted-foreground">{submessage}</p>}

        <div className="mt-5 flex items-center gap-2" aria-hidden="true">
          <span className="h-2.5 w-2.5 rounded-full bg-primary animate-launch-dot [animation-delay:0ms]" />
          <span className="h-2.5 w-2.5 rounded-full bg-primary/80 animate-launch-dot [animation-delay:160ms]" />
          <span className="h-2.5 w-2.5 rounded-full bg-primary/60 animate-launch-dot [animation-delay:320ms]" />
        </div>
      </div>
    </div>
  );
}

/**
 * Brief branded launch splash shown once per app session when opened as an
 * installed standalone PWA (Android / iOS / desktop). Never delays regular
 * browser page loads or SSR output, and defers to the native splash screen in Capacitor.
 */
export function StandaloneBootSplash({
  visibleDurationMs = 520,
  fadeDurationMs = 260,
}: {
  visibleDurationMs?: number;
  fadeDurationMs?: number;
}) {
  const [phase, setPhase] = useState<"hidden" | "visible" | "fading">("hidden");

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (isNativeApp()) return;
    if (!detectStandaloneMode()) return;

    try {
      if (window.sessionStorage.getItem(BOOT_SPLASH_STORAGE_KEY) === "1") return;
      window.sessionStorage.setItem(BOOT_SPLASH_STORAGE_KEY, "1");
    } catch {
      /* sessionStorage may be unavailable in restricted contexts */
    }

    const reducedMotion =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    setPhase("visible");

    const fadeTimer = window.setTimeout(
      () => setPhase("fading"),
      reducedMotion ? 160 : visibleDurationMs,
    );
    const hideTimer = window.setTimeout(
      () => setPhase("hidden"),
      reducedMotion ? 200 : visibleDurationMs + fadeDurationMs,
    );

    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(hideTimer);
    };
  }, [fadeDurationMs, visibleDurationMs]);

  if (phase === "hidden") return null;

  return (
    <div
      data-testid="standalone-boot-splash"
      className={cn(
        "fixed inset-0 z-[100] transition-opacity duration-300 ease-out",
        phase === "fading" ? "pointer-events-none opacity-0" : "opacity-100",
      )}
    >
      <AppLaunchScreen
        message="Welcome back to Bibliosaurus"
        submessage="Opening your reading camp…"
      />
    </div>
  );
}
