import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { accountClient as supabase } from "@/lib/account-client";
import type { Rules } from "@/lib/game";

async function uid() {
  const { data } = await supabase.auth.getUser();
  if (!data.user) throw new Error("Not signed in");
  return data.user.id;
}

function unwrap<T>(r: { data: T; error: { message: string } | null }): T {
  if (r.error) throw new Error(r.error.message);
  return r.data;
}

export function useUser() {
  return useQuery({
    queryKey: ["me", "user"],
    queryFn: async () => (await supabase.auth.getUser()).data.user,
    staleTime: 60_000,
  });
}

export function useProfile() {
  return useQuery({
    queryKey: ["me", "profile"],
    queryFn: async () =>
      unwrap(
        await supabase
          .from("profiles")
          .select("*")
          .eq("id", await uid())
          .maybeSingle(),
      ),
  });
}

export function useRules() {
  return useQuery({
    queryKey: ["rules"],
    staleTime: 10 * 60_000,
    queryFn: async () => {
      const rows = unwrap(await supabase.from("reward_rules").select("*").order("key"));
      const map: Rules = {};
      for (const r of rows ?? []) map[r.key] = r.value;
      return { map, rows: rows ?? [] };
    },
  });
}

export function useStreak() {
  return useQuery({
    queryKey: ["me", "streak"],
    queryFn: async () =>
      unwrap(
        await supabase
          .from("reading_streaks")
          .select("*")
          .eq("user_id", await uid())
          .maybeSingle(),
      ),
  });
}

export function useDinos() {
  return useQuery({
    queryKey: ["me", "dinos"],
    queryFn: async () =>
      unwrap(await supabase.from("user_dinosaurs").select("*").order("created_at")),
  });
}

export function useCollectibles() {
  return useQuery({
    queryKey: ["collectibles"],
    staleTime: 10 * 60_000,
    queryFn: async () => unwrap(await supabase.from("collectibles").select("*").order("sort")),
  });
}

export function useInventory() {
  return useQuery({
    queryKey: ["me", "inventory"],
    queryFn: async () => unwrap(await supabase.from("dinosaur_inventory").select("*")),
  });
}

export function useProgressList() {
  return useQuery({
    queryKey: ["me", "progress"],
    queryFn: async () =>
      unwrap(
        await supabase
          .from("reading_progress")
          .select("*")
          .order("last_read_at", { ascending: false }),
      ),
  });
}

export function useUserBooks() {
  return useQuery({
    queryKey: ["me", "books"],
    queryFn: async () =>
      unwrap(
        await supabase.from("user_books").select("*").order("updated_at", { ascending: false }),
      ),
  });
}

export function useBookmarks(bookId?: number) {
  return useQuery({
    queryKey: ["me", "bookmarks", bookId ?? "all"],
    queryFn: async () => {
      let q = supabase.from("bookmarks").select("*").order("created_at", { ascending: false });
      if (bookId) q = q.eq("book_id", bookId);
      return unwrap(await q);
    },
  });
}

export function useAchievements() {
  return useQuery({
    queryKey: ["achievements"],
    staleTime: 10 * 60_000,
    queryFn: async () => unwrap(await supabase.from("achievements").select("*").order("sort")),
  });
}

export function useUserAchievements() {
  return useQuery({
    queryKey: ["me", "user_achievements"],
    queryFn: async () => unwrap(await supabase.from("user_achievements").select("*")),
  });
}

export function useTransactions(limit = 30) {
  return useQuery({
    queryKey: ["me", "transactions", limit],
    queryFn: async () =>
      unwrap(
        await supabase
          .from("reward_transactions")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(limit),
      ),
  });
}

export function useSessions() {
  return useQuery({
    queryKey: ["me", "sessions"],
    queryFn: async () =>
      unwrap(
        await supabase
          .from("reading_sessions")
          .select(
            "id, book_id, genre, started_at, active_seconds, pages_read, verified, eggs_awarded",
          )
          .not("ended_at", "is", null)
          .order("started_at", { ascending: false })
          .limit(500),
      ),
  });
}

/** Invalidate all per-user data after any write. */
export function useRefreshMe() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: ["me"] });
}

type Achv = { id: string; name: string; reward_eggs: number };

export function celebrate(
  result: { eggs?: number; achievements?: Achv[]; reason?: string | null } | null | undefined,
) {
  if (!result) return;
  if (result.eggs && result.eggs > 0)
    toast.success(`+${result.eggs} Dino Eggs! 🥚`, { description: "Lex is doing a happy stomp." });
  for (const a of result.achievements ?? []) {
    toast.success(`Achievement unlocked: ${a.name} 🏆`, {
      description: a.reward_eggs ? `+${a.reward_eggs} bonus Dino Eggs` : undefined,
    });
  }
  if (result.reason) toast(result.reason);
}

/** Generic mutation wrapper for trusted backend actions. */
export function useAction<TArgs, TResult>(
  fn: (a: TArgs) => Promise<TResult>,
  opts?: { success?: (r: TResult) => void },
) {
  const refresh = useRefreshMe();
  return useMutation({
    mutationFn: fn,
    onSuccess: (r) => {
      opts?.success?.(r);
      refresh();
    },
    onError: (e: Error) => toast.error(e.message || "Something went wrong"),
  });
}

export async function rpc<T = unknown>(name: string, args: Record<string, unknown>): Promise<T> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data, error } = await (supabase.rpc as any)(name, args);
  if (error) throw new Error(error.message);
  return data as T;
}

export type BookRef = {
  id: number;
  title: string;
  authors: string;
  cover: string | null;
  subjects: string[];
};

export async function setShelf(book: BookRef, status: "reading" | "want" | "completed" | "saved") {
  const user_id = await uid();
  const { error } = await supabase.from("user_books").upsert(
    {
      user_id,
      book_id: book.id,
      title: book.title.slice(0, 300),
      authors: book.authors,
      cover_url: book.cover,
      subjects: book.subjects.slice(0, 10),
      status,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id,book_id" },
  );
  if (error) throw new Error(error.message);
}

export async function removeFromShelf(bookId: number) {
  const { error } = await supabase.from("user_books").delete().eq("book_id", bookId);
  if (error) throw new Error(error.message);
}
