import { useEffect, useId, useRef, useState } from "react";
import { Minus, Moon, Plus, RotateCcw, Sun, Sunset, Volume2, X } from "lucide-react";
import {
  DEFAULT_READING_ACCESSIBILITY,
  READING_ACCESSIBILITY_LIMITS,
  type ReaderFontOption,
  type ReaderThemeOption,
  type ReadingAccessibilitySettings,
} from "@/lib/guest-store";
import { cn } from "@/lib/utils";

const THEME_OPTIONS: Array<{
  id: ReaderThemeOption;
  label: string;
  description: string;
  swatchClass: string;
  icon: typeof Sun;
}> = [
  {
    id: "light",
    label: "Light",
    description: "Bright paper background with dark ink",
    swatchClass: "bg-[oklch(0.985_0.012_88)] text-[oklch(0.25_0.02_80)] border-border",
    icon: Sun,
  },
  {
    id: "sepia",
    label: "Warm",
    description: "Soft sepia tones to reduce glare",
    swatchClass: "bg-[oklch(0.94_0.04_80)] text-[oklch(0.28_0.04_60)] border-amber-300",
    icon: Sunset,
  },
  {
    id: "dark",
    label: "Dark",
    description: "Deep forest background for low-light reading",
    swatchClass: "bg-[oklch(0.2_0.022_150)] text-[oklch(0.93_0.016_90)] border-emerald-500/60",
    icon: Moon,
  },
];

const LINE_SPACING_PRESETS = [
  { value: 1.4, label: "Tight" },
  { value: 1.7, label: "Comfy" },
  { value: 2.1, label: "Airy" },
] as const;

const WIDTH_PRESETS = [
  { value: 560, label: "Narrow" },
  { value: 680, label: "Medium" },
  { value: 860, label: "Wide" },
] as const;

const MARGIN_PRESETS = [
  { value: 16, label: "Compact" },
  { value: 28, label: "Balanced" },
  { value: 56, label: "Wide" },
] as const;

export function ReadingAccessibilityControls({
  settings,
  onChange,
  onReset,
  showPreview = true,
}: {
  settings: ReadingAccessibilitySettings;
  onChange: (patch: Partial<ReadingAccessibilitySettings>) => void;
  onReset: () => void;
  showPreview?: boolean;
}) {
  const baseId = useId();
  const [announcement, setAnnouncement] = useState("");
  const [systemReducedMotion, setSystemReducedMotion] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setSystemReducedMotion(mq.matches);
    const onMq = (e: MediaQueryListEvent) => setSystemReducedMotion(e.matches);
    mq.addEventListener("change", onMq);
    return () => mq.removeEventListener("change", onMq);
  }, []);

  const announce = (msg: string) => {
    setAnnouncement("");
    requestAnimationFrame(() => setAnnouncement(msg));
  };

  const isDefault =
    settings.fontSize === DEFAULT_READING_ACCESSIBILITY.fontSize &&
    settings.lineSpacing === DEFAULT_READING_ACCESSIBILITY.lineSpacing &&
    settings.marginPx === DEFAULT_READING_ACCESSIBILITY.marginPx &&
    settings.textWidth === DEFAULT_READING_ACCESSIBILITY.textWidth &&
    settings.theme === DEFAULT_READING_ACCESSIBILITY.theme &&
    settings.fontFamily === DEFAULT_READING_ACCESSIBILITY.fontFamily &&
    settings.reducedMotion === DEFAULT_READING_ACCESSIBILITY.reducedMotion &&
    settings.highlightCurrentSentence === DEFAULT_READING_ACCESSIBILITY.highlightCurrentSentence;

  const fontSizeId = `${baseId}-font-size`;
  const lineSpacingId = `${baseId}-line-spacing`;
  const textWidthId = `${baseId}-text-width`;
  const marginId = `${baseId}-margin`;
  const fontSelectId = `${baseId}-font-family`;
  const themeGroupId = `${baseId}-theme-group`;
  const reducedMotionId = `${baseId}-reduced-motion`;
  const highlightSentenceId = `${baseId}-highlight-sentence`;

  return (
    <div className="space-y-5">
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {announcement}
      </div>

      {/* Live Preview */}
      {showPreview && (
        <div
          aria-label="Reading style preview"
          className={cn(
            "overflow-hidden rounded-2xl border border-border bg-reader-bg text-reader-fg",
            `reader-${settings.theme}`,
          )}
        >
          <div className="border-b border-current/15 px-4 py-1.5 text-[11px] font-bold uppercase tracking-wide text-reader-muted">
            Live preview
          </div>
          <div
            className={cn(
              "overflow-hidden py-3",
              settings.fontFamily === "opendyslexic" ? "reader-font-opendyslexic" : "font-serif",
            )}
            style={{
              paddingLeft: Math.min(40, settings.marginPx),
              paddingRight: Math.min(40, settings.marginPx),
              fontSize: Math.min(24, settings.fontSize),
              lineHeight: settings.lineSpacing,
            }}
          >
            <p className="m-0">
              <span
                className={cn(
                  settings.highlightCurrentSentence &&
                    (settings.theme === "dark"
                      ? "rounded-[3px] bg-amber-400/20 px-0.5 text-amber-50 underline decoration-amber-300 decoration-2 underline-offset-4"
                      : "rounded-[3px] bg-primary/20 px-0.5 underline decoration-primary decoration-2 underline-offset-4"),
                )}
              >
                Alice opened the tiny golden door.
              </span>{" "}
              A warm garden sparkled just beyond it.
            </p>
          </div>
        </div>
      )}

      {/* Reading Theme */}
      <fieldset className="space-y-2">
        <legend id={themeGroupId} className="text-sm font-bold">
          Reading theme
        </legend>
        <div role="radiogroup" aria-labelledby={themeGroupId} className="grid grid-cols-3 gap-2">
          {THEME_OPTIONS.map((opt) => {
            const Icon = opt.icon;
            const selected = settings.theme === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                role="radio"
                aria-checked={selected}
                aria-label={`${opt.label} theme: ${opt.description}`}
                onClick={() => {
                  onChange({ theme: opt.id });
                  announce(`${opt.label} reading theme selected.`);
                }}
                className={cn(
                  "flex flex-col items-center gap-1 rounded-2xl border-2 px-3 py-2.5 text-xs font-bold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                  opt.swatchClass,
                  selected
                    ? "ring-2 ring-primary ring-offset-2 ring-offset-card"
                    : "opacity-85 hover:opacity-100",
                )}
              >
                <Icon className="h-4 w-4" aria-hidden />
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>
      </fieldset>

      {/* Reading Font */}
      <div className="space-y-1.5">
        <label htmlFor={fontSelectId} className="block text-sm font-bold">
          Reading font (book text only)
        </label>
        <select
          id={fontSelectId}
          value={settings.fontFamily}
          onChange={(e) => {
            const next: ReaderFontOption =
              e.target.value === "opendyslexic" ? "opendyslexic" : "default";
            onChange({ fontFamily: next });
            announce(
              next === "opendyslexic"
                ? "Reading font set to OpenDyslexic."
                : "Reading font set to default Literata.",
            );
          }}
          className="w-full rounded-2xl border-2 border-input bg-background px-3.5 py-2 text-sm font-medium text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <option value="default">Default (Literata)</option>
          <option value="opendyslexic">OpenDyslexic (dyslexia-friendly)</option>
        </select>
        <p className="text-xs text-muted-foreground">
          Applies only to the book text; app menus stay unchanged.
        </p>
      </div>

      {/* Font Size */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <label htmlFor={fontSizeId} className="text-sm font-bold">
            Font size
          </label>
          <span className="text-xs font-bold tabular-nums text-muted-foreground">
            {settings.fontSize}px
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-label="Decrease font size"
            disabled={settings.fontSize <= READING_ACCESSIBILITY_LIMITS.fontSize.min}
            onClick={() =>
              onChange({
                fontSize: Math.max(
                  READING_ACCESSIBILITY_LIMITS.fontSize.min,
                  settings.fontSize - READING_ACCESSIBILITY_LIMITS.fontSize.step,
                ),
              })
            }
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-input bg-background hover:bg-muted disabled:opacity-40"
          >
            <Minus className="h-3.5 w-3.5" aria-hidden />
          </button>
          <input
            id={fontSizeId}
            type="range"
            min={READING_ACCESSIBILITY_LIMITS.fontSize.min}
            max={READING_ACCESSIBILITY_LIMITS.fontSize.max}
            step={READING_ACCESSIBILITY_LIMITS.fontSize.step}
            value={settings.fontSize}
            aria-valuetext={`${settings.fontSize} pixels`}
            onChange={(e) => onChange({ fontSize: Number(e.target.value) })}
            className="w-full accent-primary"
          />
          <button
            type="button"
            aria-label="Increase font size"
            disabled={settings.fontSize >= READING_ACCESSIBILITY_LIMITS.fontSize.max}
            onClick={() =>
              onChange({
                fontSize: Math.min(
                  READING_ACCESSIBILITY_LIMITS.fontSize.max,
                  settings.fontSize + READING_ACCESSIBILITY_LIMITS.fontSize.step,
                ),
              })
            }
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-input bg-background hover:bg-muted disabled:opacity-40"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden />
          </button>
        </div>
      </div>

      {/* Line Spacing */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <label htmlFor={lineSpacingId} className="text-sm font-bold">
            Line spacing
          </label>
          <span className="text-xs font-bold tabular-nums text-muted-foreground">
            {settings.lineSpacing.toFixed(1)}×
          </span>
        </div>
        <input
          id={lineSpacingId}
          type="range"
          min={READING_ACCESSIBILITY_LIMITS.lineSpacing.min}
          max={READING_ACCESSIBILITY_LIMITS.lineSpacing.max}
          step={READING_ACCESSIBILITY_LIMITS.lineSpacing.step}
          value={settings.lineSpacing}
          aria-valuetext={`${settings.lineSpacing.toFixed(1)} times font size`}
          onChange={(e) => onChange({ lineSpacing: Number(e.target.value) })}
          className="w-full accent-primary"
        />
        <div className="flex flex-wrap gap-1.5">
          {LINE_SPACING_PRESETS.map((preset) => (
            <button
              key={preset.value}
              type="button"
              aria-pressed={Math.abs(settings.lineSpacing - preset.value) < 0.05}
              onClick={() => onChange({ lineSpacing: preset.value })}
              className={cn(
                "rounded-md border px-2.5 py-1 text-xs font-semibold transition",
                Math.abs(settings.lineSpacing - preset.value) < 0.05
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-muted/60 text-foreground hover:bg-muted",
              )}
            >
              {preset.label} ({preset.value})
            </button>
          ))}
        </div>
      </div>

      {/* Text Width */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <label htmlFor={textWidthId} className="text-sm font-bold">
            Text width
          </label>
          <span className="text-xs font-bold tabular-nums text-muted-foreground">
            {settings.textWidth}px
          </span>
        </div>
        <input
          id={textWidthId}
          type="range"
          min={READING_ACCESSIBILITY_LIMITS.textWidth.min}
          max={READING_ACCESSIBILITY_LIMITS.textWidth.max}
          step={READING_ACCESSIBILITY_LIMITS.textWidth.step}
          value={settings.textWidth}
          aria-valuetext={`${settings.textWidth} pixels wide`}
          onChange={(e) => onChange({ textWidth: Number(e.target.value) })}
          className="w-full accent-primary"
        />
        <div className="flex flex-wrap gap-1.5">
          {WIDTH_PRESETS.map((preset) => (
            <button
              key={preset.value}
              type="button"
              aria-pressed={settings.textWidth === preset.value}
              onClick={() => onChange({ textWidth: preset.value })}
              className={cn(
                "rounded-md border px-2.5 py-1 text-xs font-semibold transition",
                settings.textWidth === preset.value
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-muted/60 text-foreground hover:bg-muted",
              )}
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      {/* Side Margins */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <label htmlFor={marginId} className="text-sm font-bold">
            Side margins
          </label>
          <span className="text-xs font-bold tabular-nums text-muted-foreground">
            {settings.marginPx}px
          </span>
        </div>
        <input
          id={marginId}
          type="range"
          min={READING_ACCESSIBILITY_LIMITS.marginPx.min}
          max={READING_ACCESSIBILITY_LIMITS.marginPx.max}
          step={READING_ACCESSIBILITY_LIMITS.marginPx.step}
          value={settings.marginPx}
          aria-valuetext={`${settings.marginPx} pixels on each side`}
          onChange={(e) => onChange({ marginPx: Number(e.target.value) })}
          className="w-full accent-primary"
        />
        <div className="flex flex-wrap gap-1.5">
          {MARGIN_PRESETS.map((preset) => (
            <button
              key={preset.value}
              type="button"
              aria-pressed={settings.marginPx === preset.value}
              onClick={() => onChange({ marginPx: preset.value })}
              className={cn(
                "rounded-md border px-2.5 py-1 text-xs font-semibold transition",
                settings.marginPx === preset.value
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-muted/60 text-foreground hover:bg-muted",
              )}
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      {/* Switches */}
      <div className="space-y-2.5 border-t border-border pt-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <label htmlFor={reducedMotionId} className="block text-sm font-bold">
              Reduced motion
            </label>
            <p className="text-xs text-muted-foreground">
              Turns off decorative animations and smooth scrolling.
              {systemReducedMotion && " Your device already requests reduced motion."}
            </p>
          </div>
          <button
            id={reducedMotionId}
            type="button"
            role="switch"
            aria-checked={settings.reducedMotion}
            onClick={() => {
              const next = !settings.reducedMotion;
              onChange({ reducedMotion: next });
              announce(next ? "Reduced motion turned on." : "Reduced motion turned off.");
            }}
            className={cn(
              "relative mt-0.5 inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
              settings.reducedMotion ? "bg-primary" : "bg-muted-foreground/45",
            )}
          >
            <span
              className={cn(
                "inline-block h-4 w-4 rounded-full bg-white shadow transition-transform",
                settings.reducedMotion ? "translate-x-5" : "translate-x-0.5",
              )}
            />
          </button>
        </div>

        <div className="flex items-start justify-between gap-3">
          <div>
            <label
              htmlFor={highlightSentenceId}
              className="inline-flex items-center gap-1.5 text-sm font-bold"
            >
              <Volume2 className="h-3.5 w-3.5 text-primary" aria-hidden />
              Highlight sentence during read-aloud
            </label>
            <p className="text-xs text-muted-foreground">
              Highlights the active sentence visually while Read aloud is speaking.
            </p>
          </div>
          <button
            id={highlightSentenceId}
            type="button"
            role="switch"
            aria-checked={settings.highlightCurrentSentence}
            onClick={() => {
              const next = !settings.highlightCurrentSentence;
              onChange({ highlightCurrentSentence: next });
              announce(
                next
                  ? "Read-aloud sentence highlighting turned on."
                  : "Read-aloud sentence highlighting turned off.",
              );
            }}
            className={cn(
              "relative mt-0.5 inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
              settings.highlightCurrentSentence ? "bg-primary" : "bg-muted-foreground/45",
            )}
          >
            <span
              className={cn(
                "inline-block h-4 w-4 rounded-full bg-white shadow transition-transform",
                settings.highlightCurrentSentence ? "translate-x-5" : "translate-x-0.5",
              )}
            />
          </button>
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 border-t border-border pt-3">
        <p className="text-xs text-muted-foreground">Saved automatically in this browser.</p>
        <button
          type="button"
          disabled={isDefault}
          onClick={() => {
            onReset();
            announce("Reading accessibility settings reset to defaults.");
          }}
          className="inline-flex shrink-0 items-center gap-1 rounded-full border border-border px-3 py-1.5 text-xs font-bold hover:bg-muted disabled:opacity-40"
        >
          <RotateCcw className="h-3 w-3" aria-hidden />
          Reset defaults
        </button>
      </div>
    </div>
  );
}

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function ReadingAccessibilityPanel({
  open,
  onClose,
  settings,
  onChange,
  onReset,
  returnFocusRef,
}: {
  open: boolean;
  onClose: () => void;
  settings: ReadingAccessibilitySettings;
  onChange: (patch: Partial<ReadingAccessibilitySettings>) => void;
  onReset: () => void;
  returnFocusRef?: React.RefObject<HTMLButtonElement | null>;
}) {
  const titleId = useId();
  const descId = useId();
  const panelRef = useRef<HTMLDivElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const wasOpenRef = useRef(false);

  // Move focus into dialog when opened and restore focus to trigger when closed
  useEffect(() => {
    if (open) {
      wasOpenRef.current = true;
      const timer = requestAnimationFrame(() => closeBtnRef.current?.focus());
      return () => cancelAnimationFrame(timer);
    }
    if (wasOpenRef.current) {
      wasOpenRef.current = false;
      returnFocusRef?.current?.focus();
    }
  }, [open, returnFocusRef]);

  // Trap keyboard focus inside dialog and close on Escape
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key !== "Tab" || !panelRef.current) return;
      const focusable = Array.from(
        panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
      );
      if (focusable.length === 0) return;
      const first = focusable[0]!;
      const last = focusable[focusable.length - 1]!;
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descId}
        className="flex h-full w-full max-w-md flex-col bg-card p-5 text-card-foreground shadow-2xl"
      >
        <div className="flex items-start justify-between gap-2 border-b border-border pb-3">
          <div>
            <h2 id={titleId} className="font-display text-xl font-bold">
              Reading Accessibility
            </h2>
            <p id={descId} className="text-xs text-muted-foreground">
              Customize how books look and behave. Changes apply right away and stay saved.
            </p>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            aria-label="Close reading accessibility settings"
            onClick={onClose}
            className="rounded-full p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <X className="h-5 w-5" aria-hidden />
          </button>
        </div>

        <div className="mt-4 flex-1 overflow-y-auto pr-1">
          <ReadingAccessibilityControls
            settings={settings}
            onChange={onChange}
            onReset={onReset}
            showPreview
          />
        </div>

        <div className="mt-3 border-t border-border pt-3 text-[11px] text-muted-foreground">
          Keyboard tips: Use <kbd className="rounded border border-border px-1">Tab</kbd> to move
          between controls, arrow keys on sliders,{" "}
          <kbd className="rounded border border-border px-1">Esc</kbd> to close, and{" "}
          <kbd className="rounded border border-border px-1">←</kbd> /{" "}
          <kbd className="rounded border border-border px-1">→</kbd> to turn pages while reading.
        </div>
      </div>
    </div>
  );
}
