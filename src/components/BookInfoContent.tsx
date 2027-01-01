import { useState } from "react";
import type { BookSourceInfo } from "@/lib/book-text-loader";
import type { GBook } from "@/lib/gutendex";
import { authorsOf, contributorsByRole } from "@/lib/gutendex";

type BookInfoContentProps = {
  book?: GBook | undefined;
  bookId: number;
  sourceInfo?: BookSourceInfo | undefined;
  readingLevelBadge?: string | undefined;
  compact?: boolean;
};

export function BookInfoContent({
  book,
  bookId,
  sourceInfo,
  readingLevelBadge,
  compact = false,
}: BookInfoContentProps) {
  const [showFullLicense, setShowFullLicense] = useState(false);
  const roles = book ? contributorsByRole(book) : null;
  const sourceUrl = sourceInfo?.sourceUrl ?? `https://www.gutenberg.org/ebooks/${bookId}`;
  const licenseUrl = sourceInfo?.licenseUrl ?? "https://www.gutenberg.org/policy/license.html";
  const credits = sourceInfo?.credits ?? [];
  const editionNotes = sourceInfo?.editionNotes ?? [];
  const transcriberNotes = sourceInfo?.transcriberNotes ?? [];
  const hasCredits = credits.length > 0;
  const hasEditionNotes = editionNotes.length > 0;
  const hasTranscriberNotes = transcriberNotes.length > 0;
  const authorList = book?.authors ?? [];
  const copyright = book?.copyright;

  return (
    <div
      className={
        compact
          ? "space-y-4 text-xs text-muted-foreground"
          : "space-y-3 text-xs text-muted-foreground"
      }
    >
      <dl className="space-y-1.5">
        <div>
          <dt className="inline font-semibold text-foreground">Source:</dt>{" "}
          <dd className="inline">
            Project Gutenberg (Ebook #{sourceInfo?.ebookId ?? bookId}) —{" "}
            <a
              className="font-bold text-primary underline"
              href={sourceUrl}
              target="_blank"
              rel="noreferrer"
            >
              View official record
            </a>
          </dd>
        </div>
        {readingLevelBadge && (
          <div>
            <dt className="inline font-semibold text-foreground">Reading Level:</dt>{" "}
            <dd className="inline">{readingLevelBadge}</dd>
          </div>
        )}
        {sourceInfo?.releaseDate && (
          <div>
            <dt className="inline font-semibold text-foreground">Release Date:</dt>{" "}
            <dd className="inline">{sourceInfo.releaseDate}</dd>
          </div>
        )}
        {sourceInfo?.updatedDate && (
          <div>
            <dt className="inline font-semibold text-foreground">Most Recently Updated:</dt>{" "}
            <dd className="inline">{sourceInfo.updatedDate}</dd>
          </div>
        )}
        {sourceInfo?.isbn && (
          <div>
            <dt className="inline font-semibold text-foreground">ISBN:</dt>{" "}
            <dd className="inline">{sourceInfo.isbn}</dd>
          </div>
        )}
        {compact && book && authorList.length > 0 && (
          <div>
            <dt className="inline font-semibold text-foreground">
              Author{authorList.length > 1 ? "s" : ""}:
            </dt>{" "}
            <dd className="inline">{authorsOf(book)}</dd>
          </div>
        )}
        {compact && roles && roles.translators.length > 0 && (
          <div>
            <dt className="inline font-semibold text-foreground">
              Translator{roles.translators.length > 1 ? "s" : ""}:
            </dt>{" "}
            <dd className="inline">{roles.translators.join("; ")}</dd>
          </div>
        )}
        {compact && roles && roles.illustrators.length > 0 && (
          <div>
            <dt className="inline font-semibold text-foreground">
              Illustrator{roles.illustrators.length > 1 ? "s" : ""}:
            </dt>{" "}
            <dd className="inline">{roles.illustrators.join("; ")}</dd>
          </div>
        )}
        {compact && roles && roles.editors.length > 0 && (
          <div>
            <dt className="inline font-semibold text-foreground">
              Editor{roles.editors.length > 1 ? "s" : ""}:
            </dt>{" "}
            <dd className="inline">{roles.editors.join("; ")}</dd>
          </div>
        )}
        <div>
          <dt className="inline font-semibold text-foreground">Licensing:</dt>{" "}
          <dd className="inline">
            {copyright === false
              ? "Listed by Project Gutenberg as public domain in the United States. Local copyright rules may vary outside the U.S."
              : copyright
                ? "Shared with copyright holder permission via Project Gutenberg."
                : (sourceInfo?.licenseSummary ??
                  "Licensing status not specified in catalog metadata; see official Project Gutenberg record.")}
          </dd>
        </div>
      </dl>

      {hasCredits && (
        <div className="rounded-xl border border-border bg-background/70 p-3">
          <h3 className="text-xs font-bold text-foreground">
            Digitization &amp; Proofreading Credits
          </h3>
          <div className="mt-1.5 space-y-1.5 leading-relaxed">
            {credits.map((credit, idx) => (
              <p key={idx}>{credit}</p>
            ))}
          </div>
        </div>
      )}

      {hasEditionNotes && (
        <div className="rounded-xl border border-border bg-background/70 p-3">
          <h3 className="text-xs font-bold text-foreground">Edition Notes</h3>
          <div className="mt-1.5 space-y-1.5 leading-relaxed">
            {editionNotes.map((note, idx) => (
              <p key={idx}>{note}</p>
            ))}
          </div>
        </div>
      )}

      {hasTranscriberNotes && (
        <div className="rounded-xl border border-border bg-background/70 p-3">
          <h3 className="text-xs font-bold text-foreground">Transcriber&apos;s Notes</h3>
          <div className="mt-1.5 space-y-2 whitespace-pre-line leading-relaxed">
            {transcriberNotes.map((note, idx) => (
              <p key={idx}>{note}</p>
            ))}
          </div>
        </div>
      )}

      <div className="rounded-xl border border-border bg-secondary/40 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-bold text-foreground">Legal Notice &amp; License</h3>
          <a
            href={licenseUrl}
            target="_blank"
            rel="noreferrer"
            className="font-bold text-primary underline"
          >
            Project Gutenberg License
          </a>
        </div>
        <p className="mt-1.5 leading-relaxed">
          {sourceInfo?.licenseSummary ??
            "This eBook is provided by Project Gutenberg. Works not protected by U.S. copyright law may be freely copied, redistributed, and re-used under the Project Gutenberg License. Copyright rules may vary outside the United States."}
        </p>
        {sourceInfo?.licenseNotice && (
          <div className="mt-2">
            <button
              type="button"
              onClick={() => setShowFullLicense((v) => !v)}
              className="font-bold text-primary hover:underline"
            >
              {showFullLicense ? "Hide full license notice" : "Read full license & legal notice"}
            </button>
            {showFullLicense && (
              <pre className="mt-2 max-h-56 overflow-y-auto whitespace-pre-wrap rounded-lg border border-border bg-background p-2.5 font-sans text-[11px] leading-relaxed text-foreground/85">
                {sourceInfo.licenseNotice}
              </pre>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
