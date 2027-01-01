import { useEffect, useState } from "react";
import { CheckCircle2, Download, Monitor, Share2, Smartphone } from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { usePWAInstall, type InstallPlatform } from "@/hooks/use-pwa-install";
import { cn } from "@/lib/utils";

interface PWAInstallInstructionsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  platform: InstallPlatform;
  canPromptInstall: boolean;
  onPromptInstall: () => Promise<"accepted" | "dismissed" | "unavailable">;
}

export function PWAInstallInstructionsDialog({
  open,
  onOpenChange,
  platform,
  canPromptInstall,
  onPromptInstall,
}: PWAInstallInstructionsDialogProps) {
  const [selectedTab, setSelectedTab] = useState<InstallPlatform>(platform);

  useEffect(() => {
    if (open) {
      setSelectedTab(platform);
    }
  }, [open, platform]);

  const handleInstallClick = async () => {
    const outcome = await onPromptInstall();
    if (outcome === "accepted") {
      toast.success("Bibliosaurus is installing on your device!");
      onOpenChange(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] max-w-lg overflow-y-auto rounded-3xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 font-display text-xl">
            <img
              src="/pwa-192x192.png"
              alt=""
              width={32}
              height={32}
              className="h-8 w-8 rounded-lg border border-border"
            />
            Install Bibliosaurus
          </DialogTitle>
          <DialogDescription>
            Add Bibliosaurus to your Home Screen or desktop so it opens in its own full-screen
            window with quick access to your library and saved offline books.
          </DialogDescription>
        </DialogHeader>

        {canPromptInstall && (
          <div className="rounded-2xl border-2 border-primary/30 bg-primary/5 p-3.5">
            <p className="text-sm font-semibold text-foreground">
              Ready to install in one tap on this browser.
            </p>
            <button
              type="button"
              onClick={handleInstallClick}
              className="mt-2.5 inline-flex items-center gap-2 rounded-full bg-primary px-4 py-2 text-sm font-bold text-primary-foreground hover:bg-primary/90"
            >
              <Download className="h-4 w-4" aria-hidden />
              Install Bibliosaurus now
            </button>
          </div>
        )}

        <div
          role="tablist"
          aria-label="Choose device instructions"
          className="grid grid-cols-3 gap-1.5 rounded-2xl bg-muted p-1"
        >
          {(
            [
              { id: "ios", label: "iPhone / iPad", icon: Share2 },
              { id: "android", label: "Android", icon: Smartphone },
              { id: "desktop", label: "Desktop", icon: Monitor },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={selectedTab === tab.id}
              onClick={() => setSelectedTab(tab.id)}
              className={cn(
                "flex items-center justify-center gap-1.5 rounded-xl px-2 py-2 text-xs font-bold transition",
                selectedTab === tab.id
                  ? "bg-card text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <tab.icon className="h-3.5 w-3.5 shrink-0" aria-hidden />
              <span>{tab.label}</span>
            </button>
          ))}
        </div>

        <div className="space-y-2.5 rounded-2xl border border-border bg-card p-4 text-sm">
          {selectedTab === "ios" && (
            <>
              <p className="font-bold text-foreground">Safari on iPhone or iPad</p>
              <ol className="list-decimal space-y-1.5 pl-5 text-muted-foreground">
                <li>Open Bibliosaurus in Safari.</li>
                <li>
                  Tap the <strong className="text-foreground">Share</strong> button (square with an
                  arrow pointing up).
                </li>
                <li>
                  Scroll down and tap{" "}
                  <strong className="text-foreground">Add to Home Screen</strong>.
                </li>
                <li>
                  Confirm the name <strong className="text-foreground">Bibliosaurus</strong> and tap{" "}
                  <strong className="text-foreground">Add</strong>.
                </li>
              </ol>
              <p className="text-xs text-muted-foreground">
                Tip: On iOS/iPadOS, Safari does not show an automatic install banner — using the
                Share menu installs Bibliosaurus cleanly.
              </p>
            </>
          )}

          {selectedTab === "android" && (
            <>
              <p className="font-bold text-foreground">Chrome on Android</p>
              <ol className="list-decimal space-y-1.5 pl-5 text-muted-foreground">
                <li>Open Bibliosaurus in Chrome.</li>
                <li>
                  If prompted above, tap{" "}
                  <strong className="text-foreground">Install Bibliosaurus now</strong>.
                </li>
                <li>
                  Otherwise tap the <strong className="text-foreground">menu button (⋮)</strong> in
                  the top-right corner.
                </li>
                <li>
                  Tap <strong className="text-foreground">Install app</strong> or{" "}
                  <strong className="text-foreground">Add to Home screen</strong>, then confirm.
                </li>
              </ol>
            </>
          )}

          {selectedTab === "desktop" && (
            <>
              <p className="font-bold text-foreground">Desktop browsers</p>
              <ol className="list-decimal space-y-1.5 pl-5 text-muted-foreground">
                <li>
                  In <strong className="text-foreground">Chrome or Edge</strong>, click the install
                  icon in the address bar or choose{" "}
                  <strong className="text-foreground">Menu → Save and share → Install</strong>.
                </li>
                <li>
                  In <strong className="text-foreground">macOS Safari</strong>, choose{" "}
                  <strong className="text-foreground">File → Add to Dock…</strong>.
                </li>
                <li>Bibliosaurus will launch in its own window with your Lex icon.</li>
              </ol>
            </>
          )}
        </div>

        <p className="text-xs text-muted-foreground">
          Books you save for offline reading, highlights, notes, and preferences stay available on
          this device. Account switching works identically inside the installed app and in your
          browser.
        </p>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Subtle sidebar / mobile menu trigger to install Bibliosaurus.
 * Automatically hides when already running in standalone installed mode.
 */
export function SidebarInstallButton({
  className,
  onAfterClick,
}: {
  className?: string;
  onAfterClick?: () => void;
}) {
  const { platform, isStandalone, isInstalled, canPromptInstall, promptInstall } = usePWAInstall();
  const [open, setOpen] = useState(false);

  if (isStandalone || isInstalled) return null;

  const handleClick = async () => {
    if (canPromptInstall) {
      const outcome = await promptInstall();
      if (outcome === "accepted") {
        toast.success("Bibliosaurus is installing on your device!");
        onAfterClick?.();
        return;
      }
      if (outcome === "dismissed") return;
    }
    setOpen(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={cn(
          "flex w-full items-center gap-2 rounded-xl px-2 py-1.5 text-sm font-semibold text-sidebar-accent-foreground/90 hover:bg-sidebar/40 hover:text-sidebar-accent-foreground",
          className,
        )}
      >
        <Download className="h-4 w-4" aria-hidden />
        <span>Install app</span>
      </button>
      <PWAInstallInstructionsDialog
        open={open}
        onOpenChange={setOpen}
        platform={platform}
        canPromptInstall={canPromptInstall}
        onPromptInstall={promptInstall}
      />
    </>
  );
}

/**
 * Inline status + install button used in Profile & Settings.
 */
export function SettingsPWAInstallControls() {
  const { platform, isStandalone, isInstalled, canPromptInstall, promptInstall } = usePWAInstall();
  const [open, setOpen] = useState(false);

  if (isStandalone || isInstalled) {
    return (
      <div className="inline-flex items-center gap-2 rounded-full bg-primary/15 px-3.5 py-2 text-xs font-bold text-primary">
        <CheckCircle2 className="h-4 w-4" aria-hidden />
        <span>{isStandalone ? "Running as installed app" : "Installed on this device"}</span>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap gap-2">
      {canPromptInstall && (
        <button
          type="button"
          onClick={async () => {
            const outcome = await promptInstall();
            if (outcome === "accepted") {
              toast.success("Bibliosaurus is installing on your device!");
            }
          }}
          className="inline-flex items-center gap-2 rounded-full bg-primary px-4 py-2 text-sm font-bold text-primary-foreground hover:bg-primary/90"
        >
          <Download className="h-4 w-4" aria-hidden />
          Install app
        </button>
      )}
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-2 rounded-full border-2 border-primary bg-card px-4 py-2 text-sm font-bold text-primary hover:bg-primary/10"
      >
        {canPromptInstall ? "Install instructions" : "How to install"}
      </button>
      <PWAInstallInstructionsDialog
        open={open}
        onOpenChange={setOpen}
        platform={platform}
        canPromptInstall={canPromptInstall}
        onPromptInstall={promptInstall}
      />
    </div>
  );
}
