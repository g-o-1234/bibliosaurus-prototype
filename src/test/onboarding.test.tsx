import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";

vi.mock("@tanstack/react-router", () => ({
  Link: ({
    to,
    children,
    onClick,
    className,
  }: {
    to: string;
    children: ReactNode;
    onClick?: () => void;
    className?: string;
  }) => (
    <a href={to} onClick={onClick} className={className}>
      {children}
    </a>
  ),
}));

import { OnboardingTour } from "@/components/OnboardingTour";
import {
  getOnboardingState,
  markOnboardingCompleted,
  markOnboardingSkipped,
  ONBOARDING_STEPS,
  requestOpenOnboarding,
  resetOnboardingState,
  shouldShowOnboarding,
} from "@/lib/onboarding";

describe("Onboarding state persistence", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("includes all 6 required student walkthrough topics", () => {
    expect(ONBOARDING_STEPS.map((s) => s.id)).toEqual([
      "explore",
      "shelf",
      "lex",
      "vocabulary",
      "notes",
      "achievements",
    ]);
  });

  it("transitions cleanly between unseen, skipped, completed, and reset", () => {
    expect(shouldShowOnboarding()).toBe(true);
    expect(getOnboardingState().status).toBe("unseen");

    markOnboardingSkipped(["explore"]);
    expect(shouldShowOnboarding()).toBe(false);
    expect(getOnboardingState().status).toBe("skipped");
    expect(getOnboardingState().completedStepIds).toEqual(["explore"]);

    markOnboardingCompleted(ONBOARDING_STEPS.map((s) => s.id));
    expect(shouldShowOnboarding()).toBe(false);
    expect(getOnboardingState().status).toBe("completed");
    expect(getOnboardingState().completedStepIds).toHaveLength(6);

    resetOnboardingState();
    expect(shouldShowOnboarding()).toBe(true);
    expect(getOnboardingState().status).toBe("unseen");
  });
});

describe("OnboardingTour interactive flow", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("walks through all 6 steps with interactive previews and completes", () => {
    render(<OnboardingTour autoOpen />);

    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByText(/i’m lex, your reading dinosaur/i)).toBeInTheDocument();

    // Step 1: Explore mini-demo
    const mysteryBtn = screen.getByRole("button", { name: "Mystery" });
    fireEvent.click(mysteryBtn);
    expect(mysteryBtn).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText(/we'll spotlight/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /next/i }));

    // Step 2: Bookshelf mini-demo
    expect(
      screen.getByRole("heading", { name: /personalize your bookshelf/i }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Favorites" }));
    fireEvent.click(screen.getByRole("button", { name: /next/i }));

    // Step 3: Ask Lex mini-demo
    expect(screen.getByRole("heading", { name: /read with lex/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /explain this in spanish/i }));
    expect(screen.getByText(/¡claro!/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /next/i }));

    // Step 4: Vocabulary mini-demo
    expect(
      screen.getByRole("heading", { name: /save unfamiliar vocabulary/i }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "curious" }));
    expect(screen.getByText(/eager to know or learn/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /next/i }));

    // Step 5: Highlight & notes mini-demo
    expect(screen.getByRole("heading", { name: /highlight & take notes/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /highlight preview in blue/i }));
    fireEvent.click(screen.getByRole("button", { name: /next/i }));

    // Step 6: Achievements & finish
    expect(screen.getByRole("heading", { name: /earn reading achievements/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /start reading/i }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(getOnboardingState().status).toBe("completed");
  });

  it("can be skipped and replayed later via requestOpenOnboarding", () => {
    render(<OnboardingTour autoOpen />);

    fireEvent.click(screen.getByRole("button", { name: /^skip tour$/i }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(getOnboardingState().status).toBe("skipped");

    act(() => {
      requestOpenOnboarding();
    });

    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /find & explore books/i })).toBeInTheDocument();

    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
