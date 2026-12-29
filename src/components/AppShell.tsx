import { useState, type ReactNode } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import {
  BookMarked,
  BookOpen,
  Compass,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageCircle,
  Settings,
  Trophy,
  TreePalm,
  X,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useProfile } from "@/hooks/use-data";
import { EggBadge, EnergyBadge, Lex, Logo } from "@/components/brand";
import { DEMO_MODE } from "@/lib/demo-mode";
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
    await qc.cancelQueries();
    qc.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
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

export function AppShell({ children }: { children: ReactNode }) {
  const { data: profile } = useProfile();
  const signOut = useSignOut();
  const [open, setOpen] = useState(false);

  return (
    <div className="min-h-screen bg-background">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col bg-sidebar p-4 lg:flex">
        <Link to="/dashboard" className="mb-6 flex items-center gap-2 px-2 text-sidebar-foreground">
          <Lex className="h-12 w-12" bob={false} />
          <Logo className="text-sidebar-foreground" />
        </Link>
        <NavLinks />
        <div className="mt-auto space-y-3 rounded-2xl bg-sidebar-accent p-3">
          <p className="text-sm font-semibold text-sidebar-accent-foreground">
            Hi, {profile?.display_name ?? "reader"}!
          </p>
          <div className="flex flex-wrap gap-2">
            <EggBadge value={profile?.eggs} />
            <EnergyBadge value={profile?.energy} />
          </div>
          {!DEMO_MODE && (
            <button
              onClick={signOut}
              className="flex w-full items-center gap-2 rounded-xl px-2 py-1.5 text-sm font-semibold text-sidebar-accent-foreground/80 hover:text-sidebar-accent-foreground"
            >
              <LogOut className="h-4 w-4" aria-hidden /> Log out
            </button>
          )}
        </div>
      </aside>

      {/* Mobile top bar */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-border bg-background/90 px-4 py-2 backdrop-blur lg:hidden">
        <Link to="/dashboard" className="flex items-center gap-1">
          <Lex className="h-9 w-9" bob={false} />
          <Logo className="text-lg" />
        </Link>
        <div className="flex items-center gap-2">
          <EggBadge value={profile?.eggs} className="px-2 py-0.5 text-xs" />
          <EnergyBadge value={profile?.energy} className="px-2 py-0.5 text-xs" />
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
          <div className="absolute inset-y-0 right-0 flex w-72 flex-col bg-sidebar p-4 animate-in slide-in-from-right">
            <div className="mb-4 flex items-center justify-between">
              <Logo className="text-sidebar-foreground" />
              <button
                aria-label="Close menu"
                onClick={() => setOpen(false)}
                className="rounded-xl p-2 text-sidebar-foreground hover:bg-sidebar-accent"
              >
                <X className="h-6 w-6" />
              </button>
            </div>
            <NavLinks onNavigate={() => setOpen(false)} />
            {!DEMO_MODE && (
              <button
                onClick={signOut}
                className="mt-auto flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold text-sidebar-foreground/80 hover:bg-sidebar-accent"
              >
                <LogOut className="h-4 w-4" aria-hidden /> Log out
              </button>
            )}
          </div>
        </div>
      )}

      <main className="paper-texture min-h-screen pb-24 lg:ml-64 lg:pb-10">
        <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:py-10">{children}</div>
      </main>

      {/* Mobile bottom nav */}
      <nav
        aria-label="Quick"
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t border-border bg-card/95 backdrop-blur lg:hidden"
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
    </div>
  );
}
