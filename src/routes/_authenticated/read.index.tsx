import { createFileRoute, Link, Navigate } from "@tanstack/react-router";
import { EmptyState, Spinner } from "@/components/brand";
import { useProgressList } from "@/hooks/use-data";

export const Route = createFileRoute("/_authenticated/read/")({
  head: () => ({
    meta: [
      { title: "Read — Bibliosaurus" },
      { property: "og:title", content: "Read — Bibliosaurus" },
      { name: "description", content: "Jump back into your current book." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { property: "og:description", content: "Jump back into your current book." },
    ],
  }),
  component: ReadIndex,
});

function ReadIndex() {
  const { data, isPending } = useProgressList();
  if (isPending) return <Spinner />;
  const current = data?.find((p) => !p.completed_at) ?? data?.[0];
  if (current) return <Navigate to="/read/$id" params={{ id: String(current.book_id) }} replace />;
  return (
    <EmptyState
      title="No book open yet"
      body="Pick a book from the library and it will show up here so you can jump right back in."
      action={
        <Link
          to="/explore"
          className="rounded-full bg-primary px-5 py-2 font-bold text-primary-foreground"
        >
          Find a book
        </Link>
      }
    />
  );
}
