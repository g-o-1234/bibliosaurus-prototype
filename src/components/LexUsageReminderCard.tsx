import { Lex } from "@/components/brand";
import { Button } from "@/components/ui/button";
import {
  getLexReminderCopy,
  getLexReminderDirection,
  getReminderDisplayMinutes,
  LEX_REMINDER_CONFIG,
  type LexReminderConfig,
  type LexReminderKind,
} from "@/lib/lex-usage-reminder";
import { cn } from "@/lib/utils";

type LexUsageReminderCardProps = {
  kind: LexReminderKind;
  thresholdMs: number;
  language: string;
  config?: LexReminderConfig | undefined;
  onBackToReading: () => void;
  onContinueChatting: () => void;
  className?: string;
};

/**
 * Friendly, calming in-chat card encouraging independent reading and healthy
 * technology habits after extended active chatting with Lex.
 */
export function LexUsageReminderCard({
  kind,
  thresholdMs,
  language,
  config = LEX_REMINDER_CONFIG,
  onBackToReading,
  onContinueChatting,
  className,
}: LexUsageReminderCardProps) {
  const copy = getLexReminderCopy(language);
  const dir = getLexReminderDirection(language);
  const minutes = getReminderDisplayMinutes(thresholdMs, config);
  const message = kind === "first" ? copy.firstMessage : copy.repeatMessage(minutes);

  return (
    <aside
      role="region"
      aria-live="polite"
      aria-label={copy.regionLabel}
      dir={dir}
      data-testid="lex-usage-reminder-card"
      data-reminder-kind={kind}
      className={cn(
        "shrink-0 border-t border-emerald-200/80 bg-emerald-50/90 px-3.5 py-3 text-emerald-950",
        "dark:border-emerald-800/70 dark:bg-emerald-950/65 dark:text-emerald-50",
        className,
      )}
    >
      <div className="flex items-start gap-2.5">
        <div
          className={cn(
            "mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border shadow-sm",
            "border-emerald-200/90 bg-amber-50/95",
            "dark:border-emerald-700/70 dark:bg-emerald-900/80",
          )}
        >
          <Lex bob={false} className="h-7 w-7" />
        </div>
        <div className="min-w-0 flex-1 space-y-2.5">
          <p className="text-[13px] leading-relaxed text-emerald-950/95 dark:text-emerald-50/95">
            {message}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              onClick={onBackToReading}
              className="rounded-full bg-primary px-4 font-bold text-primary-foreground shadow-sm hover:bg-primary/90"
            >
              {copy.backToReading}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={onContinueChatting}
              className="rounded-full border-emerald-300/90 bg-background/85 px-3.5 font-medium text-emerald-900 hover:bg-background dark:border-emerald-700/80 dark:bg-emerald-950/70 dark:text-emerald-100 dark:hover:bg-emerald-900/80"
            >
              {copy.continueChatting}
            </Button>
          </div>
        </div>
      </div>
    </aside>
  );
}
