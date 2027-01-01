import { scopedStorageGet, scopedStorageSet } from "./account-switcher";

export const ONBOARDING_KEY = "bibliosaurus:onboarding:v1";
export const ONBOARDING_CHANGE_EVENT = "bibliosaurus:onboarding-change";
export const ONBOARDING_OPEN_EVENT = "bibliosaurus:onboarding-open";

export type OnboardingStatus = "unseen" | "completed" | "skipped";

export type OnboardingState = {
  status: OnboardingStatus;
  completedStepIds: string[];
  updatedAt: string | null;
};

export type OnboardingStepId =
  "explore" | "shelf" | "lex" | "vocabulary" | "notes" | "achievements";

export type OnboardingStep = {
  id: OnboardingStepId;
  title: string;
  lexLine: string;
  description: string;
  ctaLabel: string;
  ctaTo: "/explore" | "/shelf" | "/lex" | "/achievements";
};

export const ONBOARDING_STEPS: OnboardingStep[] = [
  {
    id: "explore",
    title: "Find & explore books",
    lexLine:
      "Hi! I’m Lex, your reading dinosaur. Let’s take a quick 1-minute tour — or skip anytime!",
    description:
      "Browse classic stories by genre, age level, or language, and pick books that match what you love.",
    ctaLabel: "Open Explore Library",
    ctaTo: "/explore",
  },
  {
    id: "shelf",
    title: "Personalize your bookshelf",
    lexLine: "Keep all your favorite stories tidy on your own shelves!",
    description:
      "Sort books into Reading, Want to Read, Completed, or Favorites — and group them into custom collections.",
    ctaLabel: "Open My Library",
    ctaTo: "/shelf",
  },
  {
    id: "lex",
    title: "Read with Lex",
    lexLine: "Stuck on a tricky chapter? Just tap me while you’re reading!",
    description:
      "Ask questions about characters, plot, or big ideas in your preferred language. I’ll give hints without spoiling later chapters.",
    ctaLabel: "Visit Ask Lex",
    ctaTo: "/lex",
  },
  {
    id: "vocabulary",
    title: "Save unfamiliar vocabulary",
    lexLine: "New words are like shiny fossils — collect them as you read!",
    description:
      "Tap any word in a book to see its meaning, translation, and pronunciation, then save it with the sentence where you found it.",
    ctaLabel: "Open Vocabulary Notebook",
    ctaTo: "/lex",
  },
  {
    id: "notes",
    title: "Highlight & take notes",
    lexLine: "Spot a clue or a quote you love? Save it right on the page.",
    description:
      "Select any passage to highlight it in color and add your own thoughts. Jump back to saved highlights anytime from My Library.",
    ctaLabel: "See saved highlights",
    ctaTo: "/shelf",
  },
  {
    id: "achievements",
    title: "Earn reading achievements",
    lexLine: "Every story you explore helps your dinosaur grow!",
    description:
      "Join optional reading challenges, unlock badges, and collect Dino Eggs and Fossil Energy along the way.",
    ctaLabel: "View Achievements",
    ctaTo: "/achievements",
  },
];

const DEFAULT_STATE: OnboardingState = {
  status: "unseen",
  completedStepIds: [],
  updatedAt: null,
};

function emitChange() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(ONBOARDING_CHANGE_EVENT));
  }
}

export function getOnboardingState(): OnboardingState {
  if (typeof window === "undefined") return { ...DEFAULT_STATE };
  try {
    const raw = scopedStorageGet(ONBOARDING_KEY);
    if (!raw) return { ...DEFAULT_STATE };
    const parsed = JSON.parse(raw) as Partial<OnboardingState>;
    const status: OnboardingStatus =
      parsed.status === "completed" || parsed.status === "skipped" ? parsed.status : "unseen";
    const completedStepIds = Array.isArray(parsed.completedStepIds)
      ? [...new Set(parsed.completedStepIds.filter((id): id is string => typeof id === "string"))]
      : [];
    return {
      status,
      completedStepIds,
      updatedAt: typeof parsed.updatedAt === "string" ? parsed.updatedAt : null,
    };
  } catch {
    return { ...DEFAULT_STATE };
  }
}

export function shouldShowOnboarding(): boolean {
  return getOnboardingState().status === "unseen";
}

function writeState(next: OnboardingState): OnboardingState {
  if (typeof window !== "undefined") {
    try {
      scopedStorageSet(ONBOARDING_KEY, JSON.stringify(next));
    } catch {
      /* ignore quota errors */
    }
  }
  emitChange();
  return next;
}

export function markOnboardingCompleted(completedStepIds: string[]): OnboardingState {
  return writeState({
    status: "completed",
    completedStepIds: [...new Set(completedStepIds)],
    updatedAt: new Date().toISOString(),
  });
}

export function markOnboardingSkipped(visitedStepIds: string[] = []): OnboardingState {
  const current = getOnboardingState();
  return writeState({
    status: "skipped",
    completedStepIds: [...new Set([...current.completedStepIds, ...visitedStepIds])],
    updatedAt: new Date().toISOString(),
  });
}

export function resetOnboardingState(): OnboardingState {
  return writeState({
    status: "unseen",
    completedStepIds: [],
    updatedAt: new Date().toISOString(),
  });
}

export function requestOpenOnboarding(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(ONBOARDING_OPEN_EVENT));
  }
}
