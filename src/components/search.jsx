import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { AlertCircle, ArrowUpRight, Clock3, LoaderCircle, Search, X } from "lucide-react";
import { searchMedia } from "@/services/media_router";
import { getMediaPath, navigate } from "@/utils/navigation";

const STORAGE_KEY = "afterframe:recent-searches";
const MAX_RECENT_SEARCHES = 6;
const FILTERS = [
  { id: "all", label: "All" },
  { id: "movie", label: "Films" },
  { id: "tv", label: "Series" },
  { id: "anime", label: "Anime" },
];

const readRecentSearches = () => {
  if (typeof window === "undefined") return [];
  try {
    const parsed = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || "[]");
    return Array.isArray(parsed)
      ? parsed.filter((item) => typeof item === "string" && item.trim()).slice(0, MAX_RECENT_SEARCHES)
      : [];
  } catch {
    return [];
  }
};

function SearchPoster({ src }) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) {
    return <span className="af-search-no-poster">NO ARTWORK</span>;
  }
  return <img src={src} alt="" loading="lazy" decoding="async" onError={() => setFailed(true)} />;
}

const SearchOverlay = ({ isOpen, onClose, initialQuery = "", onClear }) => {
  const [results, setResults] = useState([]);
  const [providerStates, setProviderStates] = useState({});
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [hasSearched, setHasSearched] = useState(false);
  const [query, setQuery] = useState(initialQuery);
  const [recentSearches, setRecentSearches] = useState(readRecentSearches);
  const [filter, setFilter] = useState("all");
  const inputRef = useRef(null);
  const overlayRef = useRef(null);
  const lastFocusRef = useRef(null);
  const requestRef = useRef(null);
  const requestIdRef = useRef(0);
  const tabsRef = useRef(null);
  const tabRefs = useRef({});
  const [indicator, setIndicator] = useState({ left: 0, width: 0 });

  useEffect(() => {
    if (!isOpen) {
      requestRef.current?.abort();
      inputRef.current?.blur();
      if (lastFocusRef.current?.isConnected) lastFocusRef.current.focus();
      return undefined;
    }

    lastFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const focusTimer = window.setTimeout(() => inputRef.current?.focus(), 180);
    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        onClose?.();
        return;
      }
      if (event.key !== "Tab") return;
      const focusable = [...(overlayRef.current?.querySelectorAll(
        'button:not([disabled]),a[href],input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])'
      ) || [])].filter((element) => !element.closest('[inert]'));
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.clearTimeout(focusTimer);
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
      requestRef.current?.abort();
    };
  }, [isOpen, onClose]);

  useEffect(() => () => requestRef.current?.abort(), []);

  useLayoutEffect(() => {
    if (!isOpen) return;
    const node = tabRefs.current[filter];
    if (!node || !tabsRef.current) return;
    setIndicator({ left: node.offsetLeft, width: node.offsetWidth });
  }, [filter, isOpen]);

  const persistSearch = (value) => {
    const next = [value, ...recentSearches.filter((item) => item.toLowerCase() !== value.toLowerCase())].slice(0, MAX_RECENT_SEARCHES);
    setRecentSearches(next);
    try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch { /* Storage is optional. */ }
  };

  const submit = async (value = query) => {
    const trimmed = value.trim();
    if (!trimmed) return;

    requestRef.current?.abort();
    const controller = new AbortController();
    requestRef.current = controller;
    const requestId = ++requestIdRef.current;

    persistSearch(trimmed);
    setQuery(trimmed);
    setFilter("all");
    setIsSearching(true);
    setSearchError("");
    setResults([]);
    setProviderStates({ tmdb: { status: "loading" }, tvmaze: { status: "loading" }, miruro: { status: "loading" } });
    setHasSearched(true);

    try {
      await searchMedia(trimmed, {
        signal: controller.signal,
        onResults: (nextResults, states) => {
          if (requestId !== requestIdRef.current) return;
          setResults(nextResults);
          setProviderStates(states);
        },
      });
    } catch (error) {
      if (requestId === requestIdRef.current && error?.name !== "AbortError") {
        setSearchError(error?.message || "The catalogue search failed.");
      }
    } finally {
      if (requestId === requestIdRef.current) setIsSearching(false);
    }
  };

  const clearRecentSearches = () => {
    setRecentSearches([]);
    try { window.localStorage.removeItem(STORAGE_KEY); } catch { /* In-memory state is already cleared. */ }
  };

  const clearQuery = () => {
    requestRef.current?.abort();
    setQuery("");
    setResults([]);
    setProviderStates({});
    setSearchError("");
    setHasSearched(false);
    setIsSearching(false);
    onClear?.();
    inputRef.current?.focus();
  };

  const visibleResults = useMemo(
    () => filter === "all" ? results : results.filter((item) => item.category === filter),
    [results, filter],
  );

  const providerLabels = [
    ["tmdb", "TMDB"],
    ["tvmaze", "TVmaze"],
    ["miruro", "Miruro"],
  ];

  return (
    <div
      ref={overlayRef}
      role="dialog"
      aria-modal="true"
      aria-label="Search the AFTERFRAME catalogue"
      inert={!isOpen}
      aria-hidden={!isOpen}
      className={`af-search-overlay fixed inset-0 z-[100] overflow-y-auto bg-[#090909] text-paper transition-[opacity,transform] duration-300 ease-out ${isOpen ? "is-open" : "is-closed"}`}
    >
      <div className="mx-auto flex min-h-svh w-full max-w-[1100px] flex-col px-5 py-6 sm:px-10 sm:py-9">
        <header className="flex items-center justify-between border-b border-white/10 pb-5">
          <p className="font-light text-[10px] tracking-[.25em] text-[#aaa69e]">AFTERFRAME <span className="text-[#555]">/ SEARCH</span></p>
          <button type="button" onClick={onClose} tabIndex={isOpen ? 0 : -1} aria-label="Close search" className="grid h-10 w-10 place-items-center border border-white/15 text-[#aaa69e] transition-colors hover:border-white/50 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#d4a17b]">
            <X size={17} />
          </button>
        </header>

        <div className="mx-auto mt-[8vh] w-full max-w-[860px]">
          <p className="mb-4 text-center font-light text-[12px] uppercase tracking-[.3em] text-[#77716a]">Search the collection</p>
          <form onSubmit={(event) => { event.preventDefault(); submit(); }}>
            <label className="sr-only" htmlFor="afterframe-search">Search films, series and anime</label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-1 top-1/2 -translate-y-1/2 text-[#77716a]" size={20} strokeWidth={1.5} />
              <input
                ref={inputRef}
                id="afterframe-search"
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="A title, actor, director or genre"
                autoComplete="off"
                tabIndex={isOpen ? 0 : -1}
                className="w-full border-0 border-b border-white/25 bg-transparent py-5 pl-9 pr-12 text-[clamp(20px,3.8vw,34px)] font-medium tracking-[-.04em] text-paper outline-none placeholder:text-[#514e49] focus:border-[#d4a17b]"
              />
              {query && <button type="button" onClick={clearQuery} tabIndex={isOpen ? 0 : -1} aria-label="Clear search" className="absolute right-1 top-1/2 -translate-y-1/2 text-[#777] transition-colors hover:text-white"><X size={18} /></button>}
            </div>
          </form>

          {!hasSearched ? (
            <div className="mt-12 grid gap-10 md:grid-cols-[1fr_1.1fr] md:gap-16">
              <section aria-labelledby="recent-search-heading">
                <div className="mb-5 flex items-center justify-between gap-3">
                  <h2 id="recent-search-heading" className="font-light text-[10px] uppercase tracking-[.22em] text-[#aaa69e]">Recent searches</h2>
                  {recentSearches.length > 0 && <button type="button" onClick={clearRecentSearches} tabIndex={isOpen ? 0 : -1} className="font-light text-[12px] uppercase tracking-[.12em] text-[#77716a] transition-colors hover:text-white">Clear</button>}
                </div>
                {recentSearches.length ? (
                  <ul className="space-y-0">
                    {recentSearches.map((item) => <li key={item}><button type="button" onClick={() => submit(item)} tabIndex={isOpen ? 0 : -1} className="flex w-full items-center gap-3 border-b border-white/[.07] py-3 text-left text-sm text-[#aaa69e] transition-colors hover:border-white/25 hover:text-white"><Clock3 size={14} className="shrink-0 text-[#666]" /><span className="min-w-0 flex-1 truncate">{item}</span><ArrowUpRight size={14} className="text-[#666]" /></button></li>)}
                  </ul>
                ) : <p className="border-l border-white/15 py-2 pl-4 text-sm leading-6 text-[#77716a]">Searches you make on this device will appear here.</p>}
              </section>
              <section className="border-l border-white/10 pl-6 md:pl-9">
                <p className="font-light text-[10px] uppercase tracking-[.22em] text-[#aaa69e]">Search across</p>
                <div className="mt-5 divide-y divide-white/[.08]">
                  {[["01", "Films", "TMDB catalogue"], ["02", "Television", "TMDB and TVmaze"], ["03", "Anime", "Miruro catalogue"]].map(([number, label, source]) => (
                    <div key={label} className="flex items-center justify-between gap-4 py-4">
                      <div className="flex items-center gap-4"><span className="font-light text-[12px] text-[#68645e]">{number}</span><span className="text-[15px] text-[#e8e3dc]">{label}</span></div>
                      <span className="font-light text-[12px] tracking-[.08em] text-[#77716a]">{source}</span>
                    </div>
                  ))}
                </div>
                <p className="mt-5 max-w-sm text-xs leading-6 text-[#6f6961]">Results appear as each catalogue responds. A slower provider will not hold back the others.</p>
              </section>
            </div>
          ) : (
            <section className="mt-8" aria-labelledby="search-results-heading">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 id="search-results-heading" className="text-lg font-medium tracking-[-.025em] text-[#eeeae3]">Results for “{query}”</h2>
                  <p className="mt-1 font-light text-[12px] tracking-[.12em] text-[#77716a]">{visibleResults.length} {visibleResults.length === 1 ? "TITLE" : "TITLES"}</p>
                </div>
                <div className="flex flex-wrap gap-3" aria-label="Provider search status">
                  {providerLabels.map(([key, label]) => {
                    const state = providerStates[key];
                    const status = state?.status || "loading";
                    return <span key={key} className={`af-provider-status is-${status}`} title={state?.message || `${label} ${status}`}>
                      {status === "loading" ? <LoaderCircle size={11} className="animate-spin" /> : status === "error" ? <AlertCircle size={11} /> : <span className="af-status-dot" />}
                      {label}
                    </span>;
                  })}
                </div>
              </div>

              <div ref={tabsRef} className="af-search-tabs mt-7" role="group" aria-label="Filter search results">
                {FILTERS.map((item) => <button
                  key={item.id}
                  ref={(node) => { tabRefs.current[item.id] = node; }}
                  type="button"
                  aria-pressed={filter === item.id}
                  data-active={filter === item.id}
                  onClick={() => setFilter(item.id)}
                  tabIndex={isOpen ? 0 : -1}
                >{item.label}{item.id === "all" ? ` · ${results.length}` : ` · ${results.filter((entry) => entry.category === item.id).length}`}</button>)}
                <span className="af-search-tab-indicator" style={{ left: indicator.left, width: indicator.width }} aria-hidden="true" />
              </div>

              {visibleResults.length > 0 ? (
                <div className="mt-7 grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 sm:gap-x-5 md:grid-cols-4 lg:grid-cols-5">
                  {visibleResults.map((item) => {
                    const path = getMediaPath(item);
                    return <a key={item.id} href={path} onClick={(event) => {
                      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                      event.preventDefault();
                      navigate(path);
                      onClose?.();
                    }} className="af-search-result group block min-w-0 text-left">
                      <span className="af-search-poster"><SearchPoster src={item.poster} /><span className="af-search-result-arrow"><ArrowUpRight size={16} /></span></span>
                      <span className="mt-3 block line-clamp-2 text-[13px] leading-5 text-[#e8e3dc] transition-colors group-hover:text-white">{item.title}</span>
                      <span className="mt-1 block font-light text-[12px] uppercase tracking-[.11em] text-[#77716a]">{item.category === "movie" ? "FILM" : item.category === "anime" ? "ANIME" : "SERIES"}{item.releaseDate ? ` / ${item.releaseDate.slice(0, 4)}` : ""}</span>
                    </a>;
                  })}
                </div>
              ) : isSearching ? <p className="mt-12 text-center text-sm text-[#77716a]">Searching the catalogues…</p> : (
                <div className="mt-12 flex flex-col items-center gap-3 text-center">
                  <p className="max-w-lg text-sm leading-6 text-[#aaa69e]">
                    {searchError || (errorsSummary(providerStates)
                      ? "One or more catalogues did not respond, and no titles were returned. Check the provider status above or try again."
                      : "No titles in this filter. Try another category or a different search.")}
                  </p>
                  {(searchError || errorsSummary(providerStates)) && (
                    <button type="button" onClick={() => submit()} className="border border-white/20 px-4 py-2 font-light text-[12px] uppercase tracking-[.15em] text-[#d7d1c8] transition-colors hover:border-white/50">
                      Retry search
                    </button>
                  )}
                  {errorsSummary(providerStates) && (
                    <details className="mt-2 max-w-xl text-left text-xs text-[#82796f]">
                      <summary className="cursor-pointer font-light text-[12px] uppercase tracking-widest">Provider errors</summary>
                      <ul className="mt-2 space-y-1">
                        {providerLabels.filter(([key]) => providerStates[key]?.status === "error").map(([key, label]) => (
                          <li key={key}>{label}: {providerStates[key].message}</li>
                        ))}
                      </ul>
                    </details>
                  )}
                </div>
              )}

              {!isSearching && results.length > 0 && errorsSummary(providerStates) && <p className="mt-8 text-center text-xs text-[#82796f]">Some catalogues did not respond. The available results are shown above.</p>}
            </section>
          )}
        </div>

        <footer className="mt-auto flex justify-between gap-4 pt-16 font-light text-[8px] uppercase tracking-[.18em] text-[#514e49]">
          <span>AFTERFRAME / FIND</span>
          <span>One search · three catalogues</span>
        </footer>
      </div>
    </div>
  );
};

function errorsSummary(states) {
  return Object.values(states || {}).some((state) => state?.status === "error");
}

export default SearchOverlay;
