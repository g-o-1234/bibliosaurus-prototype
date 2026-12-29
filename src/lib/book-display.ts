/** Display-only normalization: callers retain the unmodified catalog record. */
export function normalizeTitle(raw: string) {
  const clean = raw
    .replace(/\$b\s*/gi, ": ")
    .replace(/\$[a-z0-9]\s*/gi, "")
    .replace(/\s*:\s*:+\s*/g, ": ")
    .replace(/\s+/g, " ")
    .trim();
  const split = clean.indexOf(":");
  const title = (split >= 0 ? clean.slice(0, split) : clean).trim() || "Untitled book";
  const rest = split >= 0 ? clean.slice(split + 1).trim() : "";
  const subtitle = rest.replace(/^\[([\s\S]*)\]$/, "$1").trim();
  return { title, subtitle, fullTitle: subtitle ? `${title}: ${subtitle}` : title };
}

// No catalog image has independently verified image rights AND hosting permission yet.
// Add only reviewed, locally hosted assets with links documenting both checks.
type VerifiedCover = {
  sourceUrl: string;
  assetUrl: string;
  imageRightsSource: string;
  hostingPermissionSource: string;
};
const verifiedCovers: Readonly<Record<number, VerifiedCover>> = {};

export function verifiedCoverOf(book: {
  id?: number;
  formats: Record<string, string>;
}): string | null {
  const entry = book.id === undefined ? undefined : verifiedCovers[book.id];
  const jpeg = book.formats["image/jpeg"];
  return entry &&
    jpeg === entry.sourceUrl &&
    entry.imageRightsSource &&
    entry.hostingPermissionSource
    ? entry.assetUrl
    : null;
}

/** Also guards older saved cover URLs; catalog text rights never grant image rights. */
export function isVerifiedCover(src: string | null | undefined): src is string {
  return (
    !!src &&
    Object.values(verifiedCovers).some(
      (cover) => cover.assetUrl === src && cover.imageRightsSource && cover.hostingPermissionSource,
    )
  );
}

export function coverVariant(title: string, authors = "", subjects: string[] = []) {
  const seed = `${normalizeTitle(title).fullTitle}|${authors}|${subjects.join("|")}`;
  let hash = 0;
  for (const char of seed) hash = (Math.imul(hash, 31) + char.charCodeAt(0)) >>> 0;
  return hash % 6;
}
