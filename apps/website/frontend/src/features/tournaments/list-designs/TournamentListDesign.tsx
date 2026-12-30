import { AdjustmentsHorizontalIcon, MagnifyingGlassIcon } from "@heroicons/react/24/outline";
import { useEffect, useRef } from "react";
import type { ListDesign, ListedTournament } from "./designs";
import { DesignA } from "./DesignA";
import { DesignB } from "./DesignB";
import { DesignC } from "./DesignC";
import "./listDesigns.css";

type TournamentListDesignProps = {
  design: ListDesign;
  tournaments: ListedTournament[];
  loading: boolean;
  error: string | null;
  query: string;
  onQueryChange: (query: string) => void;
  filtersOpen: boolean;
  filtersActive: boolean;
  onToggleFilters: () => void;
  page: number;
  pageCount: number;
  onPageChange: (page: number) => void;
};

const LISTS = { a: DesignA, b: DesignB, c: DesignC };

/** Title, search, list and paging shared by the three designs. Each design styles them through its own class. */
export function TournamentListDesign({
  design,
  tournaments,
  loading,
  error,
  query,
  onQueryChange,
  filtersOpen,
  filtersActive,
  onToggleFilters,
  page,
  pageCount,
  onPageChange,
}: TournamentListDesignProps) {
  const List = LISTS[design];
  const filterButtonRef = useRef<HTMLButtonElement>(null);
  const wasOpenRef = useRef(filtersOpen);

  // Hand focus back to the button when the filter dialog closes.
  useEffect(() => {
    if (wasOpenRef.current && !filtersOpen) filterButtonRef.current?.focus();
    wasOpenRef.current = filtersOpen;
  }, [filtersOpen]);

  return (
    <div className={`td td-${design}`}>
      <div className="tdHeader">
        <h1 className="tdTitle">Tournaments</h1>
        <div className="tdControls">
          <div className="tdSearch">
            <MagnifyingGlassIcon className="tdIcon" aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(e) => onQueryChange(e.target.value)}
              className="tdSearchInput"
              placeholder="Name or location"
              aria-label="Search by name or location"
            />
          </div>
          <button
            ref={filterButtonRef}
            type="button"
            className={filtersActive ? "tdButton tdButtonActive" : "tdButton"}
            onClick={onToggleFilters}
            aria-haspopup="dialog"
            aria-expanded={filtersOpen}
          >
            <AdjustmentsHorizontalIcon className="tdIcon" aria-hidden="true" />
            {filtersActive ? "Filters on" : "Filters"}
          </button>
        </div>
      </div>

      <section aria-label="Tournament list">
        {tournaments.length > 0 ? (
          <List tournaments={tournaments} />
        ) : (
          <p className="tdEmpty" role="status">
            {loading
              ? "Loading tournaments\u2026"
              : error
                ? "The tournaments could not be loaded. Reload the page to try again."
                : "No tournaments match. Try another search or clear the filters."}
          </p>
        )}
      </section>

      {pageCount > 1 && (
        <nav className="tdPaging" aria-label="Pages">
          <button type="button" className="tdButton" onClick={() => onPageChange(page - 1)} disabled={page === 1}>
            Previous
          </button>
          <span>
            Page {page} of {pageCount}
          </span>
          <button type="button" className="tdButton" onClick={() => onPageChange(page + 1)} disabled={page === pageCount}>
            Next
          </button>
        </nav>
      )}
    </div>
  );
}
