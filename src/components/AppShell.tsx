import { useEffect, useState, type ReactNode } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeftRight,
  BookMarked,
  BookOpen,
  Compass,
  EyeOff,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageCircle,
  Settings,
  Trophy,
  TreePalm,
  WifiOff,
  X,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useProfile, useRefreshMe } from "@/hooks/use-data";
import { useOfflineSyncBootstrap, useOnlineStatus } from "@/hooks/use-offline";
import { clearServiceWorkerPageCache } from "@/hooks/use-pwa-install";
import { AccountAvatar } from "@/components/AccountAvatar";
import { AccountSwitcherModal } from "@/components/AccountSwitcherModal";
import { EggBadge, EnergyBadge, Lex, Logo } from "@/components/brand";
import { OnboardingTour } from "@/components/OnboardingTour";
import { SidebarInstallButton } from "@/components/PWAInstallPrompt";
import {
  ACCOUNT_CHANGE_EVENT,
  completeDeviceSignOut,
  getActiveAccount,
  requestOpenAccountSwitcher,
  type ActiveAccountState,
} from "@/lib/account-switcher";
import { DEMO_MODE } from "@/lib/demo-mode";
import { clearDemoStateCache } from "@/lib/demo-store";
import {
  applyReducedMotionToDocument,
  getSavedReadingAccessibility,
  READING_A11Y_CHANGE_EVENT,
} from "@/lib/guest-store";
import { cn } from "@/lib/utils";

const NAV = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/explore", label: "Explore Library", icon: Compass },
  { to: "/shelf", label: "My Library", icon: BookMarked },
  { to: "/read", label: "Read", icon: BookOpen },
  { to: "/world", label: "Dinosaur World", icon: TreePalm },
  { to: "/lex", label: "Ask Lex", icon: MessageCircle },
  { to: "/achievements", label: "Achievements", icon: Trophy },
  { to: "/settings", label: "Profile & Settings", icon: Settings },
] as const;

const MOBILE = [NAV[0], NAV[1], NAV[3], NAV[4]] as const;

export function useSignOut() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  return async () => {
    clearDemoStateCache();
    completeDeviceSignOut();
    clearServiceWorkerPageCache();
    await qc.cancelQueries();
    qc.clear();
    if (!DEMO_MODE) {
      await supabase.auth.signOut();
      navigate({ to: "/auth", replace: true });
    } else {
      navigate({ to: "/dashboard", replace: true });
    }
  };
}

function NavLinks({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <nav aria-label="Main" className="flex flex-col gap-1">
      {NAV.map((n) => (
        <Link
          key={n.to}
          to={n.to}
          onClick={onNavigate}
          className="flex items-center gap-3 rounded-2xl px-4 py-2.5 text-[15px] font-semibold text-sidebar-foreground/85 transition hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
          activeProps={{
            className: "!bg-sidebar-primary !text-sidebar-primary-foreground shadow-sm",
          }}
        >
          <n.icon className="h-5 w-5" aria-hidden />
          {n.label}
        </Link>
      ))}
    </nav>
  );
}

function SidebarLexBadge({
  size = "lg",
  interactive = false,
}: {
  size?: "sm" | "md" | "lg";
  interactive?: boolean;
}) {
  const sizeClass =
    size === "lg"
      ? "h-14 w-14 p-1.5"
      : size === "md"
        ? "h-11 w-11 p-1"
        : "h-9 w-9 p-1 sm:h-10 sm:w-10";

  return (
    <span
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center rounded-full border-2 border-[var(--lex-badge-border)] bg-[var(--lex-badge-bg)] shadow-[0_4px_12px_-3px_rgba(12,32,18,0.34)] ring-1 ring-white/45 dark:ring-white/25",
        sizeClass,
        interactive &&
          "transition-all duration-200 ease-out group-hover:scale-105 group-hover:shadow-[0_6px_16px_-3px_rgba(12,32,18,0.44)]",
      )}
    >
      <Lex className="h-full w-full drop-shadow-[0_1px_2px_rgba(18,44,26,0.18)]" bob={false} />
    </span>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const { data: profile } = useProfile();
  const refresh = useRefreshMe();
  const isOnline = useOnlineStatus();
  const signOut = useSignOut();
  const [open, setOpen] = useState(false);
  const [activeAcct, setActiveAcct] = useState<ActiveAccountState | null>(() => getActiveAccount());

  useOfflineSyncBootstrap(refresh);

  useEffect(() => {
    const syncA11y = () => {
      applyReducedMotionToDocument(getSavedReadingAccessibility().reducedMotion);
    };
    const syncAccount = () => {
      setActiveAcct(getActiveAccount());
      clearDemoStateCache();
      clearServiceWorkerPageCache();
      syncA11y();
      void qc.invalidateQueries({ queryKey: ["me"] });
    };
    syncA11y();
    window.addEventListener(READING_A11Y_CHANGE_EVENT, syncA11y);
    window.addEventListener(ACCOUNT_CHANGE_EVENT, syncAccount);
    return () => {
      window.removeEventListener(READING_A11Y_CHANGE_EVENT, syncA11y);
      window.removeEventListener(ACCOUNT_CHANGE_EVENT, syncAccount);
    };
  }, [qc]);

  const activeName = activeAcct?.isGuestPrivate
    ? "Guest Reader"
    : (activeAcct?.displayName ?? profile?.display_name ?? "reader");
  const activeSub = activeAcct?.isGuestPrivate
    ? "Private session"
    : activeAcct
      ? `@${activeAcct.username}`
      : "Active profile";

  return (
    <div className="min-h-screen bg-background">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col overflow-y-auto bg-sidebar p-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-[max(1rem,env(safe-area-inset-top))] lg:flex">
        <Link
          to="/dashboard"
          className="group mb-6 flex items-center gap-3 px-1 text-sidebar-foreground"
        >
          <SidebarLexBadge size="lg" interactive />
          <Logo className="text-sidebar-foreground" />
        </Link>
        <NavLinks />
        <div className="mt-auto space-y-3 rounded-2xl bg-sidebar-accent p-3">
          <div className="flex items-center gap-2.5">
            <AccountAvatar avatarId={activeAcct?.avatarId ?? "sproutling"} className="h-9 w-9" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-sidebar-accent-foreground">
                Hi, {activeName}!
              </p>
              <p className="truncate text-[11px] text-sidebar-accent-foreground/75">{activeSub}</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <EggBadge value={profile?.eggs} />
            <EnergyBadge value={profile?.energy} />
          </div>
          <div className="flex flex-col gap-1 border-t border-sidebar-border/40 pt-2">
            <button
              type="button"
              onClick={requestOpenAccountSwitcher}
              className="flex w-full items-center gap-2 rounded-xl px-2 py-1.5 text-sm font-semibold text-sidebar-accent-foreground/90 hover:bg-sidebar/40 hover:text-sidebar-accent-foreground"
            >
              <ArrowLeftRight className="h-4 w-4" aria-hidden /> Switch account
            </button>
            <SidebarInstallButton />
            <button
              type="button"
              onClick={signOut}
              className="flex w-full items-center gap-2 rounded-xl px-2 py-1.5 text-sm font-semibold text-sidebar-accent-foreground/80 hover:bg-sidebar/40 hover:text-sidebar-accent-foreground"
            >
              <LogOut className="h-4 w-4" aria-hidden /> Log out
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile top bar */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-border bg-background/90 px-4 py-2 pt-[max(0.5rem,env(safe-area-inset-top))] backdrop-blur lg:hidden">
        <Link to="/dashboard" className="group flex items-center gap-2">
          <SidebarLexBadge size="sm" interactive />
          <Logo className="text-lg" />
        </Link>
        <div className="flex items-center gap-2">
          <EggBadge value={profile?.eggs} className="px-2 py-0.5 text-xs" />
          <EnergyBadge value={profile?.energy} className="px-2 py-0.5 text-xs" />
          <button
            type="button"
            aria-label="Switch account"
            onClick={requestOpenAccountSwitcher}
            className="rounded-xl p-1 hover:bg-muted"
          >
            <AccountAvatar avatarId={activeAcct?.avatarId ?? "sproutling"} className="h-8 w-8" />
          </button>
          <button
            aria-label="Open menu"
            onClick={() => setOpen(true)}
            className="rounded-xl p-2 hover:bg-muted"
          >
            <Menu className="h-6 w-6" />
          </button>
        </div>
      </header>

      {open && (
        <div
          className="fixed inset-0 z-50 lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Menu"
        >
          <button
            className="absolute inset-0 bg-foreground/40"
            aria-label="Close menu"
            onClick={() => setOpen(false)}
          />
          <div className="absolute inset-y-0 right-0 flex w-72 max-w-[85vw] flex-col overflow-y-auto bg-sidebar p-4 pb-[max(1rem,env(safe-area-inset-bottom))] pr-[max(1rem,env(safe-area-inset-right))] pt-[max(1rem,env(safe-area-inset-top))] animate-in slide-in-from-right">
            <div className="mb-4 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <SidebarLexBadge size="md" />
                <Logo className="text-sidebar-foreground" />
              </div>
              <button
                aria-label="Close menu"
                onClick={() => setOpen(false)}
                className="rounded-xl p-2 text-sidebar-foreground hover:bg-sidebar-accent"
              >
                <X className="h-6 w-6" />
              </button>
            </div>
            <NavLinks onNavigate={() => setOpen(false)} />
            <div className="mt-auto space-y-1 border-t border-sidebar-border/40 pt-3">
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  requestOpenAccountSwitcher();
                }}
                className="flex w-full items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold text-sidebar-foreground/90 hover:bg-sidebar-accent"
              >
                <ArrowLeftRight className="h-4 w-4" aria-hidden /> Switch account
              </button>
              <SidebarInstallButton
                className="px-4 py-2 text-sidebar-foreground/90 hover:bg-sidebar-accent hover:text-sidebar-foreground"
                onAfterClick={() => setOpen(false)}
              />
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  void signOut();
                }}
                className="flex w-full items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold text-sidebar-foreground/80 hover:bg-sidebar-accent"
              >
                <LogOut className="h-4 w-4" aria-hidden /> Log out
              </button>
            </div>
          </div>
        </div>
      )}

      <main className="paper-texture min-h-screen pb-24 lg:ml-64 lg:pb-10">
        {activeAcct?.isGuestPrivate && (
          <div
            role="status"
            aria-live="polite"
            className="flex flex-wrap items-center justify-center gap-2 border-b border-slate-300 bg-slate-100 px-4 py-2 text-center text-xs font-semibold text-slate-900"
          >
            <EyeOff className="h-3.5 w-3.5 shrink-0" aria-hidden />
            <span>
              Guest / Private Session — reading data, highlights, vocabulary, and Lex chats stay
              temporary and clear when you sign out.
            </span>
            <button
              type="button"
              onClick={requestOpenAccountSwitcher}
              className="rounded-full bg-slate-900 px-2.5 py-0.5 text-[11px] font-bold text-white"
            >
              Switch or exit
            </button>
          </div>
        )}
        {!isOnline && (
          <div
            role="status"
            aria-live="polite"
            className="border-b border-amber-300 bg-amber-100 px-4 py-2 text-center text-xs font-semibold text-amber-950"
          >
            <WifiOff className="mr-1.5 inline h-3.5 w-3.5" aria-hidden />
            Offline mode — saved books, reading positions, highlights, and notes stay available and
            will sync when you reconnect.
          </div>
        )}
        <div className="mx-auto max-w-6xl py-6 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] sm:pl-[max(1.5rem,env(safe-area-inset-left))] sm:pr-[max(1.5rem,env(safe-area-inset-right))] lg:py-10">
          {children}
        </div>
      </main>

      {/* Mobile bottom nav */}
      <nav
        aria-label="Quick"
        className="fixed inset-x-0 bottom-0 z-30 grid min-h-[3.5rem] grid-cols-4 border-t border-border bg-card/95 pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] backdrop-blur lg:hidden"
      >
        {MOBILE.map((n) => (
          <Link
            key={n.to}
            to={n.to}
            className={cn(
              "flex flex-col items-center gap-0.5 py-2 text-[11px] font-bold text-muted-foreground",
            )}
            activeProps={{ className: "!text-primary" }}
          >
            <n.icon className="h-6 w-6" aria-hidden />
            {n.label.split(" ")[0]}
          </Link>
        ))}
      </nav>
      <OnboardingTour />
      <AccountSwitcherModal activeDisplayName={profile?.display_name} />
    </div>
  );
}
