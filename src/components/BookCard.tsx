import { Link } from "@tanstack/react-router";
import {
  BookOpen,
  Download,
  Heart,
  Leaf,
  Feather,
  Flower2,
  Compass,
  HardDrive,
  Shell,
  Sprout,
} from "lucide-react";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { coverVariant, isVerifiedCover, normalizeTitle } from "@/lib/book-display";
import { classifyBookReadingLevel } from "@/lib/reading-level";
import { isFavoriteBook, toggleFavoriteBook } from "@/lib/guest-store";
import { isBookSavedOffline, OFFLINE_BOOKS_CHANGE_EVENT } from "@/lib/offline-books";

export function Cover({
  src,
  title,
  authors = "",
  subjects = [],
  className,
}: {
  src: string | null | undefined;
  title: string;
  authors?: string;
  subjects?: string[];
  className?: string;
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const display = normalizeTitle(title);
  const variant = coverVariant(title, authors, subjects);
  const Artwork = [Leaf, Feather, Flower2, Compass, Shell, Sprout][variant] ?? BookOpen;
  if (isVerifiedCover(src) && failedSrc !== src) {
    return (
      <img
        src={src}
        alt={`Cover of ${display.fullTitle}`}
        loading="lazy"
        onError={() => setFailedSrc(src)}
        className={cn("aspect-[2/3] w-full rounded-xl object-cover shadow-md", className)}
      />
    );
  }
  return (
    <div
      role="img"
      aria-label={`Illustrated cover for ${display.fullTitle} by ${authors || "Unknown author"}`}
      className={cn(
        "book-cover relative flex aspect-[2/3] w-full flex-col items-center justify-between overflow-hidden rounded-xl p-3 text-center shadow-md",
        `book-cover-${variant}`,
        className,
      )}
    >
      <span className="relative z-10 mt-2 line-clamp-1 max-w-full text-[10px] font-bold uppercase">
        {subjects[0]?.split("--")[0]?.trim() || "Classic literature"}
      </span>
      <Artwork
        className="relative z-10 h-10 w-10 shrink-0 opacity-80"
        strokeWidth={1.2}
        aria-hidden
      />
      <div className="relative z-10 w-full min-w-0">
        <span className="line-clamp-4 break-words font-display text-base font-semibold leading-tight">
          {display.title}
        </span>
        {display.subtitle && <span className="mt-1 line-clamp-2 text-xs">{display.subtitle}</span>}
        <span className="mt-2 block truncate border-t border-current/30 pt-2 text-[10px]">
          {authors || "Unknown author"}
        </span>
      </div>
    </div>
  );
}

export function BookCard({
  id,
  title,
  authors,
  cover,
  downloads,
  progress,
  subjects = [],
  bookshelves = [],
  onFavoriteChange,
}: {
  id: number;
  title: string;
  authors: string;
  cover: string | null;
  downloads?: number;
  progress?: number;
  subjects?: string[];
  bookshelves?: string[];
  onFavoriteChange?: () => void;
}) {
  const display = normalizeTitle(title);
  const readingLevel = classifyBookReadingLevel({ title, subjects, bookshelves });
  const [favorited, setFavorited] = useState(false);
  const [savedOffline, setSavedOffline] = useState(false);

  useEffect(() => {
    setFavorited(isFavoriteBook(id));
    setSavedOffline(isBookSavedOffline(id));
    const onChange = () => setSavedOffline(isBookSavedOffline(id));
    window.addEventListener(OFFLINE_BOOKS_CHANGE_EVENT, onChange);
    return () => window.removeEventListener(OFFLINE_BOOKS_CHANGE_EVENT, onChange);
  }, [id]);

  return (
    <div className="group relative flex flex-col">
      <button
        type="button"
        aria-label={
          favorited ? `Remove ${display.title} from favorites` : `Favorite ${display.title}`
        }
        aria-pressed={favorited}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          const res = toggleFavoriteBook({ id, title, authors, cover, subjects });
          setFavorited(res.favorited);
          onFavoriteChange?.();
        }}
        className={cn(
          "absolute right-3 top-3 z-20 rounded-full p-1.5 shadow transition",
          favorited
            ? "bg-primary text-primary-foreground"
            : "bg-card/90 text-muted-foreground opacity-90 hover:text-primary",
        )}
      >
        <Heart className={cn("h-3.5 w-3.5", favorited && "fill-current")} aria-hidden />
      </button>
      <Link
        to="/book/$id"
        params={{ id: String(id) }}
        className="flex flex-col gap-2 rounded-2xl p-2 transition hover:-translate-y-1 hover:bg-card focus-visible:outline-2 focus-visible:outline-ring"
      >
        <Cover
          src={cover}
          title={title}
          authors={authors}
          subjects={subjects}
          className="transition group-hover:shadow-xl"
        />
        <div className="px-1">
          <h3 className="line-clamp-2 break-words font-sans text-sm font-bold leading-tight text-foreground">
            {display.title}
          </h3>
          {display.subtitle && (
            <p className="line-clamp-1 text-xs text-muted-foreground">{display.subtitle}</p>
          )}
          <p className="line-clamp-1 text-xs text-muted-foreground">{authors}</p>
          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
            <span className="rounded-md bg-secondary px-1.5 py-0.5 font-semibold text-secondary-foreground">
              {readingLevel.shortLabel}
            </span>
            {downloads !== undefined && (
              <span className="inline-flex items-center gap-1">
                <Download className="h-3 w-3" aria-hidden /> {downloads.toLocaleString()}
              </span>
            )}
            {savedOffline && (
              <span
                title="Available offline"
                className="inline-flex items-center gap-1 rounded-md bg-sage/60 px-1.5 py-0.5 font-semibold text-secondary-foreground"
              >
                <HardDrive className="h-3 w-3" aria-hidden /> Offline
              </span>
            )}
          </div>
          {progress !== undefined && (
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted">
              <div className="h-full bg-primary" style={{ width: `${Math.max(3, progress)}%` }} />
            </div>
          )}
        </div>
      </Link>
    </div>
  );
}

export function BookGridSkeleton({ n = 12 }: { n?: number }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6">
      {Array.from({ length: n }).map((_, i) => (
        <div key={i} className="p-2">
          <div className="aspect-[2/3] animate-pulse rounded-xl bg-muted" />
          <div className="mt-2 h-3 w-3/4 animate-pulse rounded bg-muted" />
          <div className="mt-1 h-3 w-1/2 animate-pulse rounded bg-muted" />
        </div>
      ))}
    </div>
  );
}
