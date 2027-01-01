import { useEffect } from "react";
import { BookOpen, Lock, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";

export type UnlockDialogItem = {
  id: string;
  name: string;
  kind: string;
  costEnergy: number;
};

type UnlockConfirmDialogProps = {
  item: UnlockDialogItem | null;
  balance: number;
  pending: boolean;
  onCancel: () => void;
  onConfirm: () => void;
  onGoRead: () => void;
};

export function UnlockConfirmDialog({
  item,
  balance,
  pending,
  onCancel,
  onConfirm,
  onGoRead,
}: UnlockConfirmDialogProps) {
  useEffect(() => {
    if (!item) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !pending) onCancel();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [item, pending, onCancel]);

  if (!item) return null;

  const cost = Math.max(0, Number(item.costEnergy) || 0);
  const currentBalance = Math.max(0, Number(balance) || 0);
  const canAfford = currentBalance >= cost;
  const remaining = currentBalance - cost;
  const needed = cost - currentBalance;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="unlock-dialog-title"
    >
      <button
        type="button"
        aria-label="Close dialog"
        disabled={pending}
        onClick={onCancel}
        className="absolute inset-0 bg-foreground/45 backdrop-blur-[1px]"
      />
      <div className="relative w-full max-w-md rounded-3xl border-2 border-border bg-card p-6 text-card-foreground shadow-[var(--shadow-soft)]">
        <div className="flex items-start gap-3">
          <span
            className={
              canAfford
                ? "inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-energy/25 text-energy-foreground"
                : "inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-200"
            }
          >
            {canAfford ? (
              <Zap className="h-5 w-5" aria-hidden />
            ) : (
              <Lock className="h-5 w-5" aria-hidden />
            )}
          </span>
          <div className="min-w-0 flex-1">
            <h2 id="unlock-dialog-title" className="text-xl font-bold">
              {canAfford ? `Unlock ${item.name}?` : `Need more Fossil Energy`}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {canAfford
                ? "This will spend Fossil Energy from your balance."
                : `You need ${needed} more Fossil Energy to unlock ${item.name}.`}
            </p>
          </div>
        </div>

        <dl className="mt-5 space-y-2 rounded-2xl bg-muted/60 p-4 text-sm">
          <div className="flex items-center justify-between gap-2">
            <dt className="text-muted-foreground">Cost</dt>
            <dd className="font-bold text-foreground">{cost} Fossil Energy</dd>
          </div>
          <div className="flex items-center justify-between gap-2">
            <dt className="text-muted-foreground">Your balance</dt>
            <dd className="font-bold text-foreground">{currentBalance} Fossil Energy</dd>
          </div>
          <div className="border-t border-border/70 pt-2">
            {canAfford ? (
              <div className="flex items-center justify-between gap-2">
                <dt className="text-muted-foreground">Remaining balance</dt>
                <dd className="font-bold text-primary">{remaining} Fossil Energy</dd>
              </div>
            ) : (
              <p className="font-semibold text-amber-900 dark:text-amber-200">
                You need {needed} more Fossil Energy. Keep reading to earn more!
              </p>
            )}
          </div>
        </dl>

        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={pending}
            onClick={onCancel}
            className="rounded-full font-bold"
          >
            {canAfford ? "Cancel" : "Close"}
          </Button>
          {canAfford ? (
            <Button
              type="button"
              disabled={pending}
              onClick={onConfirm}
              className="rounded-full bg-primary font-bold text-primary-foreground hover:bg-primary/90"
            >
              {pending ? "Unlocking…" : "Unlock"}
            </Button>
          ) : (
            <Button
              type="button"
              onClick={onGoRead}
              className="rounded-full bg-primary font-bold text-primary-foreground hover:bg-primary/90"
            >
              <BookOpen className="h-4 w-4" aria-hidden />
              Go Read
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
