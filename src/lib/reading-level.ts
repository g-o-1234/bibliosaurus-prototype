export type AgeRange = "5-7" | "8-10" | "11-13" | "14+";

export type ReadingLevelInfo = {
  ageRange: AgeRange;
  readingLevel: string;
  badge: string;
  shortLabel: string;
};

export const AGE_RANGES: {
  id: AgeRange;
  label: string;
  readingLevel: string;
  description: string;
}[] = [
  {
    id: "5-7",
    label: "Ages 5–7",
    readingLevel: "Early Reader",
    description: "Nursery rhymes, fables, short picture stories, and simple animal tales",
  },
  {
    id: "8-10",
    label: "Ages 8–10",
    readingLevel: "Developing Reader",
    description: "Classic children's chapter books, fairy tales, folklore, and wonder stories",
  },
  {
    id: "11-13",
    label: "Ages 11–13",
    readingLevel: "Middle Grade",
    description: "Adventure, mystery, mythology, sea stories, and historical fiction",
  },
  {
    id: "14+",
    label: "Ages 14+",
    readingLevel: "Young Adult & Classic",
    description: "World classics, epic poetry, drama, science, and deeper literature",
  },
];

const EARLY_READER_RE =
  /\b(nursery rhymes?|mother goose|primer|alphabet|picture books?|bedtime|beatrix potter|peter rabbit|aesop|fables?|easy reading|kindergarten)\b/i;

const DEVELOPING_READER_RE =
  /\b(children'?s|juvenile|fairy tales?|fairy tale|wonderland|peter pan|wizard of oz|pinocchio|heidi|winnie|black beauty|jungle book|secret garden|little women|wind in the willows|just so stories|anne of green gables)\b/i;

const MIDDLE_GRADE_RE =
  /\b(adventure|treasure island|robinson crusoe|tom sawyer|huckleberry|mystery|detective|sherlock|mythology|myths|legends|folklore|pirates|sea stories|voyages|jul[ei]s verne|around the world|twenty thousand leagues|robin hood|king arthur|greek|norse|historical fiction|young readers|boy scouts|girl scouts)\b/i;

const ADVANCED_CLASSIC_RE =
  /\b(epic poetry|odyssey|iliad|philosophy|ethics|treatise|critique|metaphysics|political science|economics|constitutional|theology|drama|tragedy|shakespeare|faust|crime and punishment|moby[- ]dick|les mis[eé]rables|don quixote|don quijote|monte[- ]cristo|pride and prejudice|frankenstein|dracula)\b/i;

export function classifyBookReadingLevel(book: {
  title: string;
  subjects?: string[];
  bookshelves?: string[];
}): ReadingLevelInfo {
  const haystack = [book.title, ...(book.subjects ?? []), ...(book.bookshelves ?? [])].join(" ");

  if (EARLY_READER_RE.test(haystack) && !ADVANCED_CLASSIC_RE.test(haystack)) {
    return {
      ageRange: "5-7",
      readingLevel: "Early Reader",
      badge: "Ages 5–7 · Early Reader",
      shortLabel: "Ages 5–7",
    };
  }

  if (DEVELOPING_READER_RE.test(haystack) && !ADVANCED_CLASSIC_RE.test(haystack)) {
    return {
      ageRange: "8-10",
      readingLevel: "Developing Reader",
      badge: "Ages 8–10 · Developing Reader",
      shortLabel: "Ages 8–10",
    };
  }

  if (MIDDLE_GRADE_RE.test(haystack) && !ADVANCED_CLASSIC_RE.test(haystack)) {
    return {
      ageRange: "11-13",
      readingLevel: "Middle Grade",
      badge: "Ages 11–13 · Middle Grade",
      shortLabel: "Ages 11–13",
    };
  }

  return {
    ageRange: "14+",
    readingLevel: "Young Adult & Classic",
    badge: "Ages 14+ · Young Adult",
    shortLabel: "Ages 14+",
  };
}

export function isValidAgeRange(value: string | null | undefined): value is AgeRange {
  return value === "5-7" || value === "8-10" || value === "11-13" || value === "14+";
}

export function ageKeywordsForSearch(age: AgeRange): string[] {
  switch (age) {
    case "5-7":
      return ["ages 5-7", "early reader", "nursery rhymes", "fables"];
    case "8-10":
      return ["ages 8-10", "developing reader", "children", "fairy tales"];
    case "11-13":
      return ["ages 11-13", "middle grade", "adventure", "mythology"];
    case "14+":
      return ["ages 14+", "young adult", "classic literature"];
  }
}
