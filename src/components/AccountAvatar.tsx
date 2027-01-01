import { EyeOff, Sparkles } from "lucide-react";
import { DinoArt, Lex } from "@/components/brand";
import { cn } from "@/lib/utils";

export const ACCOUNT_AVATAR_CHOICES = [
  { id: "sproutling", label: "Sproutling" },
  { id: "emberwing", label: "Emberwing" },
  { id: "pebblesnout", label: "Pebblesnout" },
  { id: "tidefin", label: "Tidefin" },
  { id: "lex", label: "Lex" },
  { id: "star", label: "Star" },
] as const;

export function AccountAvatar({
  avatarId,
  className,
}: {
  avatarId?: string | null;
  className?: string;
}) {
  const id = avatarId || "sproutling";

  if (id === "guest") {
    return (
      <span
        aria-hidden="true"
        className={cn(
          "inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-slate-200 text-slate-700",
          className,
        )}
      >
        <EyeOff className="h-5 w-5" />
      </span>
    );
  }

  if (id === "star") {
    return (
      <span
        aria-hidden="true"
        className={cn(
          "inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-700",
          className,
        )}
      >
        <Sparkles className="h-5 w-5" />
      </span>
    );
  }

  if (id === "lex") {
    return (
      <span
        aria-hidden="true"
        className={cn(
          "inline-flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary/10",
          className,
        )}
      >
        <Lex className="h-9 w-9" bob={false} />
      </span>
    );
  }

  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-muted",
        className,
      )}
    >
      <DinoArt species={id} className="h-9 w-9" />
    </span>
  );
}
