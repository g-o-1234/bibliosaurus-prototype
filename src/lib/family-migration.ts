import type { ChildReadingNamespace } from "./family-validation";

/**
 * Explicit, non-destructive inventory of existing browser-local Bibliosaurus data.
 * Nothing is automatically migrated or deleted when a parent signs in or creates
 * a child profile — migration always requires explicit preview and confirmation.
 */
export const LOCAL_DATA_MIGRATION_MAP: Array<{
  key: string;
  namespace: ChildReadingNamespace;
  label: string;
}> = [
  { key: "bibliosaurus:guest:favorites:v1", namespace: "bookshelf", label: "Saved favorites" },
  { key: "bibliosaurus:guest:collections:v1", namespace: "bookshelf", label: "Custom shelves" },
  { key: "bibliosaurus:guest:chapters:v1", namespace: "chapters", label: "Chapter progress" },
  {
    key: "bibliosaurus:guest:annotations:v1",
    namespace: "annotations",
    label: "Highlights & notes",
  },
  {
    key: "bibliosaurus:guest:vocabulary:v1",
    namespace: "vocabulary",
    label: "Vocabulary notebook",
  },
  {
    key: "bibliosaurus:guest:vocab-collections:v1",
    namespace: "vocab_collections",
    label: "Vocabulary collections",
  },
  { key: "bibliosaurus:guest:quizzes:v1", namespace: "quizzes", label: "Quiz attempts" },
  {
    key: "bibliosaurus:reading-accessibility:v1",
    namespace: "accessibility",
    label: "Reading accessibility preferences",
  },
  { key: "bibliosaurus:onboarding:v1", namespace: "onboarding", label: "Tour completion status" },
  {
    key: "bibliosaurus:tts-settings:v1",
    namespace: "accessibility",
    label: "Read-aloud preferences",
  },
  {
    key: "bibliosaurus:bilingual-settings:v1",
    namespace: "accessibility",
    label: "Bilingual reading settings",
  },
  {
    key: "bibliosaurus:zh-script:v1",
    namespace: "accessibility",
    label: "Chinese script preference",
  },
  {
    key: "bibliosaurus:reader-font:v1",
    namespace: "accessibility",
    label: "Reader font preference",
  },
];

export type LocalMigrationItem = {
  key: string;
  namespace: ChildReadingNamespace;
  label: string;
  itemCount: number;
  byteSize: number;
};

export type LocalMigrationPreview = {
  items: LocalMigrationItem[];
  totalBytes: number;
  hasDynamicKeys: {
    challenges: number;
    recommendations: number;
    lexMemory: number;
    offlineBooks: number;
    demoState: boolean;
  };
};

function countPayloadItems(parsed: unknown): number {
  if (Array.isArray(parsed)) return parsed.length;
  if (parsed && typeof parsed === "object")
    return Object.keys(parsed as Record<string, unknown>).length;
  return parsed == null ? 0 : 1;
}

/**
 * Reads localStorage keys strictly for previewing what can be migrated.
 * Never writes, modifies, or deletes any key.
 */
export function inspectLocalReadingData(
  storage: Pick<Storage, "getItem" | "length" | "key"> | undefined = typeof window !== "undefined"
    ? window.localStorage
    : undefined,
): LocalMigrationPreview {
  if (!storage) {
    return {
      items: [],
      totalBytes: 0,
      hasDynamicKeys: {
        challenges: 0,
        recommendations: 0,
        lexMemory: 0,
        offlineBooks: 0,
        demoState: false,
      },
    };
  }

  const items: LocalMigrationItem[] = [];
  let totalBytes = 0;

  for (const mapping of LOCAL_DATA_MIGRATION_MAP) {
    try {
      const raw = storage.getItem(mapping.key);
      if (!raw) continue;
      const parsed = JSON.parse(raw) as unknown;
      const byteSize = raw.length * 2;
      totalBytes += byteSize;
      items.push({
        key: mapping.key,
        namespace: mapping.namespace,
        label: mapping.label,
        itemCount: countPayloadItems(parsed),
        byteSize,
      });
    } catch {
      // Skip malformed entries without crashing or deleting them.
    }
  }

  let challenges = 0;
  let recommendations = 0;
  let lexMemory = 0;
  let offlineBooks = 0;
  let demoState = false;

  for (let i = 0; i < storage.length; i += 1) {
    const k = storage.key(i);
    if (!k) continue;
    if (k.startsWith("bibliosaurus:guest:challenges:v1")) challenges += 1;
    else if (k.startsWith("bibliosaurus:rec-interests:v1")) recommendations += 1;
    else if (
      k.startsWith("bibliosaurus:lex-memory:v1:") ||
      k.startsWith("bibliosaurus:lex-conversations:v1:")
    ) {
      lexMemory += 1;
    } else if (k.startsWith("bibliosaurus:offline-")) offlineBooks += 1;
    else if (k === "bibliosaurus-demo-v1") demoState = true;
  }

  return {
    items,
    totalBytes,
    hasDynamicKeys: { challenges, recommendations, lexMemory, offlineBooks, demoState },
  };
}

/**
 * Packages selected localStorage keys into per-namespace objects suitable for
 * an explicit parent-confirmed import into one child profile.
 * Never mutates or removes localStorage entries.
 */
export function buildMigrationPayload(
  selectedKeys: string[],
  storage: Pick<Storage, "getItem"> | undefined = typeof window !== "undefined"
    ? window.localStorage
    : undefined,
): Array<{ namespace: ChildReadingNamespace; data: Record<string, unknown> }> {
  if (!storage || selectedKeys.length === 0) return [];
  const allowed = new Set(selectedKeys);
  const grouped = new Map<ChildReadingNamespace, Record<string, unknown>>();

  for (const mapping of LOCAL_DATA_MIGRATION_MAP) {
    if (!allowed.has(mapping.key)) continue;
    try {
      const raw = storage.getItem(mapping.key);
      if (!raw) continue;
      const parsed = JSON.parse(raw) as unknown;
      const bucket = grouped.get(mapping.namespace) ?? {};
      bucket[mapping.key] = parsed;
      grouped.set(mapping.namespace, bucket);
    } catch {
      // Leave unparseable records untouched locally.
    }
  }

  return Array.from(grouped.entries()).map(([namespace, data]) => ({ namespace, data }));
}
