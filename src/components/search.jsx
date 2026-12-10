import { useEffect, useRef, useState } from "react";
import { searchMedia } from "@/services/media_router";
import { getMediaPath, navigate } from "@/utils/navigation";

const STORAGE_KEY = "frame:recent-searches";
const MAX_RECENT_SEARCHES = 6;

const trendingSearches = [
  "Mind-bending sci-fi",
  "Underrated thrillers",
  "Feel-good romance",
  "Anime masterpieces",
  "Oscar-winning stories",
  "Classic action",
  "Psychological horror",
  "Movies that stay with you",
];

function readRecentSearches() {
  if (typeof window === "undefined") return [];

  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (!stored) return [];

    const parsed = JSON.parse(stored);
    if (!Array.isArray(parsed)) return [];

    return parsed
      .filter((item) => typeof item === "string" && item.trim().length > 0)
      .slice(0, MAX_RECENT_SEARCHES);
  } catch {
    return [];
  }
}



function SearchPoster({ src, title }) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div className="flex aspect-2/3 w-full items-center justify-center rounded-sm bg-[#222] text-xs text-[#777]">
        NO POSTER
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={title}
      loading="lazy"
      onError={() => setFailed(true)}
      className="aspect-2/3 w-full rounded-sm object-cover transition-opacity duration-300 group-hover:opacity-75"
    />
  );
}


const SearchOverlay = ({
  isOpen,
  onClose,
  initialQuery = "",
  onClear,
}) => {

  const [results, setResults] = useState([]);
const [isSearching, setIsSearching] = useState(false);
const [searchError, setSearchError] = useState("");
const [hasSearched, setHasSearched] = useState(false);
  const [query, setQuery] = useState(initialQuery);
  const [recentSearches, setRecentSearches] = useState(readRecentSearches);
  const [showAllTrending, setShowAllTrending] = useState(false);
  const inputRef = useRef(null);
  const searchRequestRef = useRef(0);


useEffect(() => {
  if (!isOpen) {
    inputRef.current?.blur();
    return;
  }

  const previousOverflow = document.body.style.overflow;
  document.body.style.overflow = "hidden";

  // Focus the search input after the black transition finishes.
  const focusTimer = window.setTimeout(() => {
    inputRef.current?.focus();
  }, 650);

  const handleKeyDown = (event) => {
    if (event.key === "Escape") onClose?.();
  };

  window.addEventListener("keydown", handleKeyDown);

  return () => {
  window.clearTimeout(focusTimer);
  document.body.style.overflow = previousOverflow;
  window.removeEventListener("keydown", handleKeyDown);
  };
}, [isOpen, onClose]);


  const persistSearch = (value) => {
    const next = [
      value,
      ...recentSearches.filter((item) => item.toLowerCase() !== value.toLowerCase()),
    ].slice(0, MAX_RECENT_SEARCHES);

    setRecentSearches(next);

    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Search still works if local storage is unavailable.
    }
  };



const submit = async (value = query) => {
  const trimmed = value.trim();
  if (!trimmed) return;

  const requestId = ++searchRequestRef.current;

  persistSearch(trimmed);
  setQuery(trimmed);
  setShowAllTrending(false);

  setIsSearching(true);
  setSearchError("");
  setResults([]);
  setHasSearched(true);

  try {
    await searchMedia(trimmed, {
      onResults: (data) => {
        // Ignore results belonging to an older search.
        if (requestId === searchRequestRef.current) {
          setResults(data);
        }
      },
    });
  } catch (err) {
    if (requestId === searchRequestRef.current) {
      console.error("Search failed:", err);
      setSearchError(err.message);
    }
  } finally {
    if (requestId === searchRequestRef.current) {
      setIsSearching(false);
    }
  }
};


  const clearRecentSearches = () => {
    setRecentSearches([]);
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore storage errors; in-memory state is already cleared.
    }
  };

  return (
  <div
  inert={!isOpen}
  aria-hidden={!isOpen}
  className={`fixed inset-0 z-100 overflow-y-auto bg-[#090909] text-paper transition-all duration-500 ease-[cubic-bezier(.22,1,.36,1)] ${
    isOpen
      ? "pointer-events-auto translate-y-0 opacity-100"
      : "pointer-events-none -translate-y-3 opacity-0"
  }`}
>
      <div className="mx-auto flex min-h-svh w-full max-w-275 flex-col px-6 py-7 sm:px-12 sm:py-10">
        <header className="flex items-center justify-between">
          <p className="font-mono text-[10px] tracking-[.32em] text-[#aaa69e]">
            AFTERFRAME <span className="text-[#555]">/ SEARCH</span>
          </p>

          <button
            type="button"
           onClick={() => onClose?.()}
            tabIndex={isOpen ? 0 : -1}
            aria-label="Close search"
            className="flex h-10 w-10 items-center justify-center rounded-full border border-white/15 text-xl text-[#aaa69e] transition-colors hover:border-white/50 hover:text-white"
          >
            ×
          </button>
        </header>

        <div className="mx-auto mt-[9vh] w-full max-w-190">
          <p className="mb-5 text-center font-mono text-[9px] uppercase tracking-[.35em] text-[#77716a]">
            The next story starts here
          </p>

          <form
            onSubmit={(event) => {
              event.preventDefault();
              submit();
            }}
          >
            <label className="sr-only" htmlFor="frame-full-search">
              Search movies, genres or moods
            </label>

            <div className="relative">
              <input
                ref={inputRef}
                id="frame-full-search"
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="What are you in the mood for?"
                autoComplete="off"
                tabIndex={isOpen ? 0 : -1}
                className="w-full border-0 border-b border-white/25 bg-transparent px-1 py-5 pr-12 text-center text-[clamp(20px,4vw,36px)] font-medium tracking-[-.035em] text-paper outline-none placeholder:text-[#514e49] focus:border-white/70"
              />

              {query && (
                <button
                  type="button"
                 onClick={() => {
  setQuery("");
  setResults([]);
  setSearchError("");
  setHasSearched(false);
  onClear?.();
  inputRef.current?.focus();
}}
                  tabIndex={isOpen ? 0 : -1}
                  aria-label="Clear search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-xl text-[#777] transition-colors hover:text-white"
                >
                  ×
                </button>
              )}
            </div>
          </form>

         

{hasSearched ? (
  <>
    {isSearching && (
      <p className="mt-8 text-center font-mono text-[10px] tracking-widest text-[#aaa69e]">
        {results.length > 0
          ? "FINDING MORE TITLES..."
          : "SEARCHING THE COLLECTION..."}
      </p>
    )}

    {searchError && results.length === 0 && (
      <p className="mt-12 text-center text-sm text-red-400">
        {searchError}
      </p>
    )}

    {results.length > 0 ? (
      <div className="mt-8 grid grid-cols-2 gap-5 sm:grid-cols-3 md:grid-cols-4">
        {results.map((item) => (
          <a
            key={item.id}
            href={getMediaPath(item)}
            onClick={(event) => {
              if (
                event.button !== 0 ||
                event.metaKey ||
                event.ctrlKey ||
                event.shiftKey ||
                event.altKey
              ) {
                return;
              }

              event.preventDefault();
              navigate(getMediaPath(item));
              onClose?.();
            }}
            className="group block text-left"
          >
           <SearchPoster src={item.poster} title={item.title} />

            <p className="mt-3 text-sm text-[#eee]">
              {item.title}
            </p>

            <p className="mt-1 font-mono text-[9px] uppercase tracking-widest text-[#777]">
              {item.category === "movie"
                ? "FILM"
                : item.category === "anime"
                  ? "ANIME"
                  : "TV SERIES"}
              {" / "}
              {(item.releaseDate || "").slice(0, 4)}
            </p>
          </a>
        ))}
      </div>
    ) : !isSearching && !searchError ? (
      <p className="mt-12 text-center text-sm text-[#aaa69e]">
        No results found. Try another search.
      </p>
    ) : null}
  </>
) : (
  <div className="mt-12 grid gap-12 md:grid-cols-2 md:gap-16">

            <section aria-labelledby="frame-recent-heading">
              <div className="mb-5 flex items-center justify-between">
                <h2
                  id="frame-recent-heading"
                  className="font-mono text-[10px] uppercase tracking-[.25em] text-[#aaa69e]"
                >
                  Recent searches
                </h2>

                {recentSearches.length > 0 && (
                  <button
                    type="button"
                    onClick={clearRecentSearches}
                    tabIndex={isOpen ? 0 : -1}
                    className="font-mono text-[9px] uppercase tracking-[.15em] text-[#68645e] transition-colors hover:text-white"
                  >
                    Clear all
                  </button>
                )}
              </div>

              {recentSearches.length ? (
                <ul className="space-y-1">
                  {recentSearches.map((item) => (
                    <li key={item}>
                      <button
                        type="button"
                        onClick={() => submit(item)}
                        tabIndex={isOpen ? 0 : -1}
                        className="group flex w-full items-center gap-3 border-b border-white/[.07] py-3 text-left text-sm text-[#aaa69e] transition-colors hover:border-white/25 hover:text-white"
                      >
                        <span aria-hidden="true" className="text-[#666]">↗</span>
                        <span>{item}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="border-l border-white/15 py-2 pl-4 text-sm leading-6 text-[#68645e]">
                  Your search history will find its place here. Search for
                  something and it will be saved on this device.
                </p>
              )}
            </section>

            <section aria-labelledby="frame-trending-heading">
              <div className="mb-5 flex items-center justify-between gap-4">
                <h2
                  id="frame-trending-heading"
                  className="font-mono text-[10px] uppercase tracking-[.25em] text-[#aaa69e]"
                >
                  Explore trending
                </h2>

                <button
                  type="button"
                  onClick={() => setShowAllTrending((current) => !current)}
                  tabIndex={isOpen ? 0 : -1}
                  aria-expanded={showAllTrending}
                  className="whitespace-nowrap font-mono text-[9px] uppercase tracking-[.15em] text-[#8f8980] transition-colors hover:text-white"
                >
                  {showAllTrending ? "Show less ↑" : "Explore all ↗"}
                </button>
              </div>

              <div className="flex flex-wrap gap-2">
                {trendingSearches
                  .slice(0, showAllTrending ? trendingSearches.length : 5)
                  .map((trend, index) => (
                    <button
                      key={trend}
                      type="button"
                      onClick={() => submit(trend)}
                      tabIndex={isOpen ? 0 : -1}
                      className="group flex items-center gap-2 border border-white/13 px-3 py-2.5 text-left text-xs text-[#aaa69e] transition-all duration-300 hover:border-white/50 hover:bg-white/06 hover:text-white"
                    >
                      <span className="font-mono text-[9px] text-[#5f5b55]">
                        {String(index + 1).padStart(2, "0")}
                      </span>
                      {trend}
                    </button>
                  ))}
              </div>

              <p className="mt-5 max-w-82.5 text-xs leading-6 text-[#625e58]">
                Follow a feeling, revisit a classic, or let a new obsession
                find you.
              </p>
            </section>
          </div>
        )}
        </div>

        <footer className="mt-auto flex justify-between pt-16 font-mono text-[8px] uppercase tracking-[.2em] text-[#514e49]">
          <span>Curated by feeling</span>
          <span>Search your next favourite</span>
        </footer>
      </div>
    </div>
  );
}


export default SearchOverlay;
