import { Clock, X } from "lucide-react";
import { cn } from "@/lib/utils";

type RecentSearchesDropdownProps = {
  id: string;
  searches: string[];
  activeIndex: number;
  onActiveIndexChange: (index: number) => void;
  onSelect: (query: string) => void;
  onRemove: (query: string) => void;
  onClearAll: () => void;
};

export function RecentSearchesDropdown({
  id,
  searches,
  activeIndex,
  onActiveIndexChange,
  onSelect,
  onRemove,
  onClearAll,
}: RecentSearchesDropdownProps) {
  if (searches.length === 0) return null;

  return (
    <div
      className="absolute left-0 right-0 top-full z-30 mt-2 overflow-hidden rounded-2xl border-2 border-border bg-popover text-popover-foreground shadow-[var(--shadow-soft)]"
      onMouseDown={(e) => {
        // Keep focus on the search input when interacting with controls inside the dropdown.
        e.preventDefault();
      }}
    >
      <div className="flex items-center justify-between border-b border-border/70 px-4 py-2">
        <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
          Recent Searches
        </span>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onClearAll();
          }}
          className="cursor-pointer rounded-full px-2.5 py-1 text-xs font-bold text-primary transition hover:bg-secondary/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          Clear All
        </button>
      </div>
      <ul id={id} role="listbox" aria-label="Recent Searches" className="py-1">
        {searches.map((term, index) => {
          const isActive = index === activeIndex;
          return (
            <li
              key={term.toLocaleLowerCase()}
              id={`${id}-option-${index}`}
              role="option"
              aria-selected={isActive}
              onMouseEnter={() => onActiveIndexChange(index)}
              className={cn(
                "flex min-h-11 items-center gap-1 px-2 transition",
                isActive ? "bg-secondary/75 text-secondary-foreground" : "hover:bg-muted/70",
              )}
            >
              <button
                type="button"
                onClick={() => onSelect(term)}
                className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-3 px-2 py-2 text-left text-sm font-semibold focus-visible:outline-none"
              >
                <Clock className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                <span className="truncate">{term}</span>
              </button>
              <button
                type="button"
                aria-label={`Remove "${term}" from recent searches`}
                onClick={(e) => {
                  e.stopPropagation();
                  onRemove(term);
                }}
                className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition hover:bg-background/80 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <X className="h-4 w-4" aria-hidden />
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
