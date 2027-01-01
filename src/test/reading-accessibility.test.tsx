import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import {
  applyReducedMotionToDocument,
  DEFAULT_READING_ACCESSIBILITY,
  getSavedReaderFont,
  getSavedReadingAccessibility,
  READING_A11Y_CHANGE_EVENT,
  resetReadingAccessibility,
  sanitizeReadingAccessibility,
  saveReaderFont,
  saveReadingAccessibility,
} from "../lib/guest-store";
import {
  ReadingAccessibilityControls,
  ReadingAccessibilityPanel,
} from "../components/ReadingAccessibilityPanel";

describe("Reading Accessibility settings storage", () => {
  beforeEach(() => {
    window.localStorage.clear();
    delete document.documentElement.dataset.reducedMotion;
  });

  it("returns defaults and migrates legacy saved OpenDyslexic font", () => {
    expect(getSavedReadingAccessibility()).toEqual(DEFAULT_READING_ACCESSIBILITY);

    saveReaderFont("opendyslexic");
    const migrated = getSavedReadingAccessibility();
    expect(migrated.fontFamily).toBe("opendyslexic");
    expect(migrated.fontSize).toBe(DEFAULT_READING_ACCESSIBILITY.fontSize);
    expect(migrated.theme).toBe("light");
  });

  it("persists every setting independently and keeps legacy reader font in sync", () => {
    saveReadingAccessibility({ fontSize: 24 });
    saveReadingAccessibility({ lineSpacing: 2.1 });
    saveReadingAccessibility({ marginPx: 48 });
    saveReadingAccessibility({ textWidth: 820 });
    saveReadingAccessibility({ theme: "sepia" });
    saveReadingAccessibility({ fontFamily: "opendyslexic" });
    saveReadingAccessibility({ reducedMotion: true });
    saveReadingAccessibility({ highlightCurrentSentence: false });

    const saved = getSavedReadingAccessibility();
    expect(saved).toEqual({
      fontSize: 24,
      lineSpacing: 2.1,
      marginPx: 48,
      textWidth: 820,
      theme: "sepia",
      fontFamily: "opendyslexic",
      reducedMotion: true,
      highlightCurrentSentence: false,
    });
    expect(getSavedReaderFont()).toBe("opendyslexic");
    expect(document.documentElement.dataset.reducedMotion).toBe("true");

    // Updating one setting leaves all other settings untouched
    saveReadingAccessibility({ theme: "dark" });
    const updated = getSavedReadingAccessibility();
    expect(updated.theme).toBe("dark");
    expect(updated.fontSize).toBe(24);
    expect(updated.lineSpacing).toBe(2.1);
    expect(updated.marginPx).toBe(48);
    expect(updated.textWidth).toBe(820);
    expect(updated.fontFamily).toBe("opendyslexic");
    expect(updated.reducedMotion).toBe(true);
    expect(updated.highlightCurrentSentence).toBe(false);

    // Updating legacy saveReaderFont keeps unified record synchronized
    saveReaderFont("default");
    expect(getSavedReadingAccessibility().fontFamily).toBe("default");
  });

  it("clamps and sanitizes out-of-range or invalid stored values", () => {
    const sanitized = sanitizeReadingAccessibility({
      fontSize: 99,
      lineSpacing: 0.4,
      marginPx: -20,
      textWidth: 5000,
      theme: "neon" as "light",
      fontFamily: "comic" as "default",
      reducedMotion: "yes" as unknown as boolean,
      highlightCurrentSentence: undefined,
    });

    expect(sanitized).toEqual({
      fontSize: 32,
      lineSpacing: 1.2,
      marginPx: 12,
      textWidth: 960,
      theme: "light",
      fontFamily: "default",
      reducedMotion: false,
      highlightCurrentSentence: true,
    });
  });

  it("dispatches change event and resets cleanly to defaults", () => {
    const listener = vi.fn();
    window.addEventListener(READING_A11Y_CHANGE_EVENT, listener);

    saveReadingAccessibility({ reducedMotion: true, theme: "dark" });
    expect(listener).toHaveBeenCalledTimes(1);
    expect(document.documentElement.dataset.reducedMotion).toBe("true");

    const reset = resetReadingAccessibility();
    expect(reset).toEqual(DEFAULT_READING_ACCESSIBILITY);
    expect(getSavedReaderFont()).toBe("default");
    expect(document.documentElement.dataset.reducedMotion).toBeUndefined();
    expect(listener).toHaveBeenCalledTimes(2);

    applyReducedMotionToDocument(true);
    expect(document.documentElement.dataset.reducedMotion).toBe("true");
    applyReducedMotionToDocument(false);
    expect(document.documentElement.dataset.reducedMotion).toBeUndefined();

    window.removeEventListener(READING_A11Y_CHANGE_EVENT, listener);
  });
});

describe("ReadingAccessibilityPanel & Controls", () => {
  it("exposes accessible roles, labels, and independent control updates", () => {
    const onChange = vi.fn();
    const onReset = vi.fn();
    render(
      <ReadingAccessibilityControls
        settings={{ ...DEFAULT_READING_ACCESSIBILITY, theme: "sepia" }}
        onChange={onChange}
        onReset={onReset}
        showPreview
      />,
    );

    const darkRadio = screen.getByRole("radio", { name: /dark theme/i });
    fireEvent.click(darkRadio);
    expect(onChange).toHaveBeenCalledWith({ theme: "dark" });

    const fontSelect = screen.getByLabelText(/reading font/i);
    fireEvent.change(fontSelect, { target: { value: "opendyslexic" } });
    expect(onChange).toHaveBeenCalledWith({ fontFamily: "opendyslexic" });

    const fontSizeSlider = screen.getByLabelText("Font size");
    fireEvent.change(fontSizeSlider, { target: { value: "26" } });
    expect(onChange).toHaveBeenCalledWith({ fontSize: 26 });

    const lineSpacingSlider = screen.getByLabelText("Line spacing");
    fireEvent.change(lineSpacingSlider, { target: { value: "2" } });
    expect(onChange).toHaveBeenCalledWith({ lineSpacing: 2 });

    const textWidthSlider = screen.getByLabelText("Text width");
    fireEvent.change(textWidthSlider, { target: { value: "860" } });
    expect(onChange).toHaveBeenCalledWith({ textWidth: 860 });

    const marginSlider = screen.getByLabelText("Side margins");
    fireEvent.change(marginSlider, { target: { value: "40" } });
    expect(onChange).toHaveBeenCalledWith({ marginPx: 40 });

    const reducedMotionSwitch = screen.getByRole("switch", { name: /reduced motion/i });
    expect(reducedMotionSwitch).toHaveAttribute("aria-checked", "false");
    fireEvent.click(reducedMotionSwitch);
    expect(onChange).toHaveBeenCalledWith({ reducedMotion: true });

    const highlightSwitch = screen.getByRole("switch", {
      name: /highlight sentence during read-aloud/i,
    });
    expect(highlightSwitch).toHaveAttribute("aria-checked", "true");
    fireEvent.click(highlightSwitch);
    expect(onChange).toHaveBeenCalledWith({ highlightCurrentSentence: false });

    const resetBtn = screen.getByRole("button", { name: /reset defaults/i });
    fireEvent.click(resetBtn);
    expect(onReset).toHaveBeenCalledTimes(1);
  });

  it("closes modal dialog on Escape and exposes dialog semantics", () => {
    const onClose = vi.fn();
    render(
      <ReadingAccessibilityPanel
        open
        onClose={onClose}
        settings={DEFAULT_READING_ACCESSIBILITY}
        onChange={vi.fn()}
        onReset={vi.fn()}
      />,
    );

    const dialog = screen.getByRole("dialog", { name: /reading accessibility/i });
    expect(dialog).toHaveAttribute("aria-modal", "true");
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
