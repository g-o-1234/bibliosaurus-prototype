import { DEMO_MODE } from "@/lib/demo-mode";
import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { LexSays } from "@/components/brand";

export const Route = createFileRoute("/reset-password")({
  beforeLoad: () => {
    if (DEMO_MODE) throw redirect({ to: "/dashboard", replace: true });
  },
  head: () => ({
    meta: [
      { title: "Reset password — Bibliosaurus" },
      { name: "description", content: "Choose a new password for your Bibliosaurus account." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { property: "og:title", content: "Reset password — Bibliosaurus" },
      {
        property: "og:description",
        content: "Choose a new password for your Bibliosaurus account.",
      },
    ],
  }),
  component: ResetPassword,
});

function ResetPassword() {
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();

  async function submit(e: FormEvent): Promise<void> {
    e.preventDefault();
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password: pw });
    setBusy(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Password updated!");
    navigate({ to: "/dashboard" });
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="w-full max-w-md">
        <LexSays className="mb-4">Let's set a brand-new password.</LexSays>
        <form
          onSubmit={submit}
          className="space-y-4 rounded-3xl border border-border bg-card p-6 shadow-[var(--shadow-soft)]"
        >
          <label htmlFor="pw" className="block text-sm font-bold">
            New password
          </label>
          <input
            id="pw"
            type="password"
            minLength={6}
            required
            value={pw}
            onChange={(e) => setPw(e.target.value)}
            className="w-full rounded-2xl border-2 border-input bg-card px-4 py-3"
          />
          <button
            disabled={busy}
            className="w-full rounded-full bg-primary py-3 font-bold text-primary-foreground disabled:opacity-60"
          >
            {busy ? "Saving…" : "Save password"}
          </button>
        </form>
      </div>
    </div>
  );
}
