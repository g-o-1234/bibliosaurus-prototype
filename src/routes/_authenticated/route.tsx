import {
  createFileRoute,
  Outlet,
  redirect,
  useLocation,
  useNavigate,
} from "@tanstack/react-router";
import { useEffect } from "react";
import { DEMO_MODE } from "@/lib/demo-mode";
import { seedDemoChaptersIfNeeded } from "@/lib/guest-store";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import { useProfile } from "@/hooks/use-data";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async ({ location }) => {
    if (DEMO_MODE) return;
    const { data } = await supabase.auth.getUser();
    if (!data.user) throw redirect({ to: "/auth", search: { redirect: location.pathname } });
  },
  component: AuthedLayout,
});

function AuthedLayout() {
  const { data: profile } = useProfile();
  const loc = useLocation();
  const navigate = useNavigate();
  useEffect(() => {
    if (DEMO_MODE) seedDemoChaptersIfNeeded();
  }, []);
  useEffect(() => {
    if (profile && !profile.onboarded && loc.pathname !== "/welcome") navigate({ to: "/welcome" });
  }, [profile, loc.pathname, navigate]);

  if (loc.pathname.startsWith("/read/") || loc.pathname === "/welcome") return <Outlet />;
  return (
    <AppShell>
      <Outlet />
    </AppShell>
  );
}
