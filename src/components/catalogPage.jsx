import { useEffect, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Play,
  ArrowUpRight,
  RotateCcw,
} from "lucide-react";

import {
  getTrendingMovies,
  getTrendingTV,
  getPopularMovies,
  getPopularTV,
  getUpcomingMovies,
  discoverMoviesByGenre,
  discoverTVByGenre,
} from "@/services/tmdb";

import {
  getAnimeSpotlight,
  getTopAiringAnime,
  getRecentAnimeEpisodes,
} from "@/services/anime_api";

import { normalizeMediaList } from "@/utils/media_normalizer";
import { genres } from "@/data/genres";
import { getMediaPath, navigate } from "@/utils/navigation";

const SNAPSHOT_PREFIX = "afterframe:catalog:v3:";
const SNAPSHOT_MAX_AGE = 7 * 24 * 60 * 60 * 1000;

const titleOf = (item) =>
  item?.title?.english ||
  item?.title?.userPreferred ||
  item?.title?.romaji ||
  (typeof item?.title === "string" ? item.title : null) ||
  item?.name ||
  "Untitled";

const imageOf = (item) =>
  item?.poster ||
  item?.image?.original ||
  item?.image?.large ||
  item?.coverImage?.extraLarge ||
  item?.bannerImage ||
  null;

const backdropOf = (item) => item?.backdrop || item?.bannerImage || imageOf(item);

const asList = (value) =>
  Array.isArray(value)
    ? value
    : Array.isArray(value?.results)
      ? value.results
      : [];

const releasedByToday = (items) => {
  const today = new Date().toISOString().slice(0, 10);

  return items.filter((item) => {
    const date = item.releaseDate || item.raw?.release_date || item.raw?.first_air_date;
    return !date || String(date).slice(0, 10) <= today;
  });
};

const mergeMediaItems = (...groups) => {
  const seen = new Set();
  const result = [];

  for (const group of groups) {
    for (const item of group || []) {
      if (!item) continue;

      const identity =
        item.providerId ??
        item.id ??
        item.slug ??
        titleOf(item);

      const key = `${item.category || "media"}:${identity}`;

      if (seen.has(key)) continue;

      seen.add(key);
      result.push(item);
    }
  }

  return result;
};

const interleaveMedia = (first, second) => {
  const result = [];
  const length = Math.max(first.length, second.length);

  for (let index = 0; index < length; index += 1) {
    if (first[index]) result.push(first[index]);
    if (second[index]) result.push(second[index]);
  }

  return mergeMediaItems(result);
};

const readCatalogSnapshot = (key) => {
  if (typeof window === "undefined") return null;

  try {
    const snapshot = JSON.parse(window.localStorage.getItem(key) || "null");

    if (!snapshot || snapshot.version !== 3) return null;

    const age = Date.now() - Number(snapshot.savedAt || 0);

    if (age > SNAPSHOT_MAX_AGE) return null;

    return {
      featured: asList(snapshot.featured),
      rows: asList(snapshot.rows).filter(
        (row) => row?.title && Array.isArray(row.items)
      ),
    };
  } catch {
    return null;
  }
};

const getRowOrder = (section, genre) => {
  if (section === "home") {
    return [
      "Trending across Afterframe",
      "Films worth your evening",
      "Series to get lost in",
      "Anime in the spotlight",
    ];
  }

  if (section === "movies") {
    return ["Trending films", "Popular movies", "Coming soon"];
  }

  if (section === "tv") {
    return ["Trending series", "Popular on television"];
  }

  if (section === "anime") {
    return ["Anime spotlight", "Top airing", "Recently updated"];
  }

  if (section === "genre" && genre?.id === "anime") {
    return ["Top anime picks", "Airing now", "Recently updated"];
  }

  if (section === "genre" && genre) {
    return [
      `Top ${genre.name.toLowerCase()} picks`,
      "Films",
      "Series",
      "Anime",
    ];
  }

  return [];
};

function MediaCard({ item }) {
  const title = titleOf(item);
  const image = imageOf(item);
  const path = getMediaPath(item);

  return (
    <button
      type="button"
      className="af-media-card"
      onClick={() => navigate(path)}
      disabled={path === "/"}
      aria-label={`Open ${title}`}
    >
      <span className="af-poster-wrap">
        {image ? (
          <img
            src={image}
            alt={`${title} poster`}
            loading="lazy"
            decoding="async"
          />
        ) : (
          <span className="af-no-poster">AFTERFRAME</span>
        )}

        <span className="af-poster-grain" aria-hidden="true" />

        <span className="af-card-open" aria-hidden="true">
          <ArrowUpRight size={17} />
        </span>
      </span>

      <span className="af-card-copy">
        <span className="af-card-title">{title}</span>
        <span className="af-card-meta">
          {item?.releaseDate
            ? String(item.releaseDate).slice(0, 4)
            : item?.status || item?.category || "Discover"}
        </span>
      </span>
    </button>
  );
}

function MediaRow({ title, items }) {
  if (!items?.length) return null;

  return (
    <section className="af-content-row">
      <div className="af-row-heading">
        <div className="af-row-heading-copy">
          <span className="af-row-rule" aria-hidden="true" />
          <h2>{title}</h2>
        </div>

        <span>{items.length} titles</span>
      </div>

      <div className="af-card-track">
        {items.map((item, index) => (
          <MediaCard
            key={`${item.category}-${item.providerId ?? item.id ?? index}`}
            item={item}
          />
        ))}
      </div>
    </section>
  );
}

function HeroCarousel({ items }) {
  const [active, setActive] = useState(0);
  const slides = items.slice(0, 6);

  if (!slides.length) return null;

  const safeActive = Math.min(active, slides.length - 1);
  const item = slides[safeActive];
  const backdrop = backdropOf(item);
  const path = getMediaPath(item);

  return (
    <section
      className="af-hero"
      style={
        backdrop
          ? {
              backgroundImage: `linear-gradient(90deg, rgba(10,10,10,.94) 0%, rgba(10,10,10,.72) 46%, rgba(10,10,10,.18) 100%), linear-gradient(0deg, #090909 0%, transparent 52%), url("${backdrop}")`,
            }
          : undefined
      }
      aria-label="Featured titles"
    >
      <div className="af-hero-frame-mark" aria-hidden="true">
        <span>AF</span>
        <i />
      </div>

      <div className="af-hero-copy" key={`${item.providerId}-${safeActive}`}>
        <p className="af-overline">A STORY IN THE ARCHIVE</p>
        <p className="af-hero-kicker">
          FEATURED · {item.category?.toUpperCase() || "DISCOVER"}
        </p>

        <h1>{titleOf(item)}</h1>

        <p className="af-hero-description">
          {item.overview || item.description || "A story worth making time for."}
        </p>

        <div className="af-hero-actions">
          <button
            type="button"
            className="af-primary-action"
            onClick={() => navigate(path)}
            disabled={path === "/"}
          >
            <Play size={15} fill="currentColor" />
            Explore title
          </button>

          <span className="af-hero-rating">
            {item.rating ? `★ ${Number(item.rating).toFixed(1)}` : "CURATED FOR YOU"}
          </span>
        </div>
      </div>

      <div className="af-carousel-controls">
        <span className="af-carousel-position" aria-hidden="true">
          {String(safeActive + 1).padStart(2, "0")}
          {" "}
          <i>/</i>
          {" "}
          {String(slides.length).padStart(2, "0")}
        </span>

        <button
          type="button"
          aria-label="Previous featured title"
          onClick={() =>
            setActive((value) => (value - 1 + slides.length) % slides.length)
          }
        >
          <ChevronLeft size={18} />
        </button>

        <div className="af-carousel-dots">
          {slides.map((slide, index) => (
            <button
              key={`${slide.providerId}-${index}`}
              type="button"
              aria-label={`Show ${titleOf(slide)}`}
              aria-current={safeActive === index ? "true" : undefined}
              className={safeActive === index ? "is-active" : ""}
              onClick={() => setActive(index)}
            />
          ))}
        </div>

        <button
          type="button"
          aria-label="Next featured title"
          onClick={() => setActive((value) => (value + 1) % slides.length)}
        >
          <ChevronRight size={18} />
        </button>
      </div>
    </section>
  );
}

function HeroSkeleton() {
  return (
    <section
      className="af-hero af-hero-skeleton"
      aria-label="Loading featured title"
      role="status"
    >
      <div className="af-hero-skeleton-copy">
        <span className="af-skeleton-bar af-skeleton-overline" />
        <span className="af-skeleton-bar af-skeleton-kicker" />
        <span className="af-skeleton-bar af-skeleton-title" />
        <span className="af-skeleton-bar af-skeleton-description" />
        <span className="af-skeleton-bar af-skeleton-action" />
      </div>

      <span className="af-hero-skeleton-mark">AF</span>
      <span className="sr-only">Preparing the featured collection</span>
    </section>
  );
}

function HeroUnavailable({ onRetry }) {
  return (
    <section className="af-hero af-hero-loading af-hero-unavailable">
      <div>
        <p className="af-overline">AFTERFRAME / THE ARCHIVE</p>
        <h2>The featured reel is taking longer than expected.</h2>
        <button type="button" className="af-loading-retry" onClick={onRetry}>
          <RotateCcw size={14} />
          Retry
        </button>
      </div>
    </section>
  );
}

function MediaRowSkeleton({ title }) {
  return (
    <section className="af-content-row af-content-row-skeleton" aria-hidden="true">
      <div className="af-row-heading">
        <div className="af-row-heading-copy">
          <span className="af-row-rule" />
          <span className="af-skeleton-bar af-skeleton-row-title" />
        </div>
        <span className="af-skeleton-bar af-skeleton-row-count" />
      </div>

      <div className="af-card-track af-card-track-skeleton">
        {Array.from({ length: 7 }, (_, index) => (
          <div className="af-row-skeleton-card" key={`${title}-${index}`}>
            <span className="af-skeleton-bar af-row-skeleton-art" />
            <span className="af-skeleton-bar af-row-skeleton-name" />
            <span className="af-skeleton-bar af-row-skeleton-meta" />
          </div>
        ))}
      </div>
    </section>
  );
}

function MediaRowError({ title, message, onRetry }) {
  return (
    <section className="af-content-row af-content-row-error" role="status">
      <div className="af-row-heading">
        <div className="af-row-heading-copy">
          <span className="af-row-rule" />
          <h2>{title}</h2>
        </div>
      </div>

      <div className="af-row-error-copy">
        <p>{message || "This collection could not be reached."}</p>
        <button type="button" className="af-loading-retry" onClick={onRetry}>
          <RotateCcw size={14} />
          Retry collection
        </button>
      </div>
    </section>
  );
}

export default function CatalogPage({ section = "home", genreId = null }) {
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState([]);
  const [featured, setFeatured] = useState([]);
  const [rowStates, setRowStates] = useState({});
  const [rowErrors, setRowErrors] = useState({});
  const [heroState, setHeroState] = useState("loading");
  const [refreshKey, setRefreshKey] = useState(0);

  const genre = genres.find((item) => item.id === genreId);
  const rowOrder = getRowOrder(section, genre);
  const isAnimeCatalog =
    section === "anime" || (section === "genre" && genre?.id === "anime");

  useEffect(() => {
    let active = true;

    const cacheKey = `${SNAPSHOT_PREFIX}${section}:${genreId || "all"}`;
    const cached = readCatalogSnapshot(cacheKey);

    let currentRows = cached?.rows || [];
    let currentFeatured = cached?.featured || [];

    const hasCachedRow = (title) =>
      currentRows.some((row) => row.title === title && row.items?.length);

    const persistSnapshot = () => {
      if (typeof window === "undefined") return;
      if (!currentRows.length && !currentFeatured.length) return;

      try {
        window.localStorage.setItem(
          cacheKey,
          JSON.stringify({
            version: 3,
            savedAt: Date.now(),
            featured: currentFeatured.slice(0, 6),
            rows: currentRows.map((row) => ({
              title: row.title,
              items: row.items.slice(0, 18),
            })),
          })
        );
      } catch {
        // Storage can be unavailable or full. The live catalogue still works.
      }
    };

    const markRow = (title, status) => {
      if (!active) return;

      setRowStates((previous) => ({
        ...previous,
        [title]: status,
      }));
    };

    const updateRow = (title, incomingItems, { merge = false } = {}) => {
      if (!active || !Array.isArray(incomingItems)) return [];

      const existing = currentRows.find((row) => row.title === title);
      const previousItems = existing?.items || [];

      const nextItems = merge
        ? mergeMediaItems(previousItems, incomingItems)
        : mergeMediaItems(incomingItems);

      // Keep stale content when an upstream request returns an empty response.
      if (!nextItems.length) return previousItems;

      currentRows = [
        ...currentRows.filter((row) => row.title !== title),
        { title, items: nextItems },
      ].sort((a, b) => {
        const first = rowOrder.indexOf(a.title);
        const second = rowOrder.indexOf(b.title);
        return (first < 0 ? 999 : first) - (second < 0 ? 999 : second);
      });

      setRows(currentRows);
      markRow(title, "ready");
      persistSnapshot();

      return nextItems;
    };

    const updateFeatured = (items) => {
      if (!active || !Array.isArray(items) || !items.length) return;

      currentFeatured = items.slice(0, 6);
      setFeatured(currentFeatured);
      setHeroState("ready");
      persistSnapshot();
    };

    setRows(currentRows);
    setFeatured(currentFeatured);
    setLoading(true);
    setRowErrors({});

    setRowStates(
      Object.fromEntries(
        rowOrder.map((title) => [
          title,
          hasCachedRow(title) ? "ready" : "loading",
        ])
      )
    );

    setHeroState(currentFeatured.length ? "ready" : "loading");

    const runJob = async ({
      rowTitle,
      request,
      map = asList,
      apply,
      feature = false,
    }) => {
      const existingItems =
        currentRows.find((row) => row.title === rowTitle)?.items || [];

      markRow(rowTitle, existingItems.length ? "refreshing" : "loading");

      setRowErrors((previous) => {
        const next = { ...previous };
        delete next[rowTitle];
        return next;
      });

      if (feature && !currentFeatured.length) {
        setHeroState("loading");
      }

      try {
        const response = await request();

        if (!active) return [];

        const mappedItems = asList(map(response));
        const visibleItems = apply
          ? apply(mappedItems)
          : updateRow(rowTitle, mappedItems);

        const resultItems = Array.isArray(visibleItems)
          ? visibleItems
          : mappedItems;

        const rowNowExists = currentRows.some(
          (row) => row.title === rowTitle && row.items?.length
        );

        markRow(rowTitle, rowNowExists ? "ready" : "empty");

        if (feature) {
          if (resultItems.length) {
            updateFeatured(resultItems.slice(0, 6));
          } else if (!currentFeatured.length) {
            setHeroState("empty");
          }
        }

        return resultItems;
      } catch (error) {
        if (!active) return [];

        const staleItems =
          currentRows.find((row) => row.title === rowTitle)?.items || [];

        markRow(rowTitle, staleItems.length ? "ready" : "error");

        if (!staleItems.length) {
          setRowErrors((previous) => ({
            ...previous,
            [rowTitle]: error?.message || "The collection request failed.",
          }));
        }

        if (feature && !currentFeatured.length) {
          setHeroState("error");
        }

        return [];
      }
    };

    const load = async () => {
      try {
        if (section === "home") {
          let trendingMovies = [];
          let trendingTV = [];

          const commitTrending = () => {
            const mixed = interleaveMedia(trendingMovies, trendingTV);
            updateRow("Trending across Afterframe", mixed);
            updateFeatured(mixed.slice(0, 6));
            return mixed;
          };

          // Priority request: establish the hero and first collection row.
          await runJob({
            rowTitle: "Trending across Afterframe",
            request: getTrendingMovies,
            map: (data) => releasedByToday(
              normalizeMediaList(data, "tmdb-movie")
            ),
            apply: (items) => {
              trendingMovies = items;
              return commitTrending();
            },
            feature: true,
          });

          if (!active) return;

          // Secondary collections now load independently.
          await Promise.all([
            runJob({
              rowTitle: "Trending across Afterframe",
              request: getTrendingTV,
              map: (data) => normalizeMediaList(data, "tmdb-tv"),
              apply: (items) => {
                trendingTV = items;
                return commitTrending();
              },
              feature: true,
            }),
            runJob({
              rowTitle: "Films worth your evening",
              request: getPopularMovies,
              map: (data) => normalizeMediaList(data, "tmdb-movie"),
            }),
            runJob({
              rowTitle: "Series to get lost in",
              request: getPopularTV,
              map: (data) => normalizeMediaList(data, "tmdb-tv"),
            }),
            runJob({
              rowTitle: "Anime in the spotlight",
              request: getAnimeSpotlight,
              map: (data) => normalizeMediaList(data, "anilist"),
            }),
          ]);
        } else if (section === "movies") {
          await runJob({
            rowTitle: "Trending films",
            request: getTrendingMovies,
            map: (data) => releasedByToday(
              normalizeMediaList(data, "tmdb-movie")
            ),
            feature: true,
          });

          if (!active) return;

          await Promise.all([
            runJob({
              rowTitle: "Popular movies",
              request: getPopularMovies,
              map: (data) => normalizeMediaList(data, "tmdb-movie"),
            }),
            runJob({
              rowTitle: "Coming soon",
              request: getUpcomingMovies,
              map: (data) => normalizeMediaList(data, "tmdb-movie"),
            }),
          ]);
        } else if (section === "tv") {
          await runJob({
            rowTitle: "Trending series",
            request: getTrendingTV,
            map: (data) => normalizeMediaList(data, "tmdb-tv"),
            feature: true,
          });

          if (!active) return;

          await runJob({
            rowTitle: "Popular on television",
            request: getPopularTV,
            map: (data) => normalizeMediaList(data, "tmdb-tv"),
          });
        } else if (section === "anime") {
          await runJob({
            rowTitle: "Anime spotlight",
            request: getAnimeSpotlight,
            map: (data) => normalizeMediaList(data, "anilist"),
            feature: true,
          });

          if (!active) return;

          await Promise.all([
            runJob({
              rowTitle: "Top airing",
              request: getTopAiringAnime,
              map: (data) => normalizeMediaList(data, "anilist"),
            }),
            runJob({
              rowTitle: "Recently updated",
              request: getRecentAnimeEpisodes,
              map: asList,
            }),
          ]);
        } else if (section === "genre" && genre?.id === "anime") {
          await runJob({
            rowTitle: "Top anime picks",
            request: getAnimeSpotlight,
            map: (data) => normalizeMediaList(data, "anilist"),
            feature: true,
          });

          if (!active) return;

          await Promise.all([
            runJob({
              rowTitle: "Airing now",
              request: getTopAiringAnime,
              map: (data) => normalizeMediaList(data, "anilist"),
            }),
            runJob({
              rowTitle: "Recently updated",
              request: getRecentAnimeEpisodes,
              map: asList,
            }),
          ]);
        } else if (section === "genre" && genre) {
          const topTitle = `Top ${genre.name.toLowerCase()} picks`;
          let genreMovies = [];
          let genreTV = [];
          let genreAnime = [];

          const updateMixedGenre = () => {
            const mixed = mergeMediaItems(
              genreMovies,
              genreTV,
              genreAnime
            );

            updateRow(topTitle, mixed.slice(0, 24));
            updateFeatured(mixed.slice(0, 6));

            return mixed;
          };

          await runJob({
            rowTitle: topTitle,
            request: () => discoverMoviesByGenre(genre),
            map: (data) => normalizeMediaList(data, "tmdb-movie"),
            apply: (items) => {
              genreMovies = items;
              updateRow("Films", items);
              return updateMixedGenre();
            },
            feature: true,
          });

          if (!active) return;

          await Promise.all([
            runJob({
              rowTitle: "Series",
              request: () => discoverTVByGenre(genre),
              map: (data) => normalizeMediaList(data, "tmdb-tv"),
              apply: (items) => {
                genreTV = items;
                updateRow("Series", items);
                return updateMixedGenre();
              },
              feature: true,
            }),
            runJob({
              rowTitle: "Anime",
              request: async () => Promise.all([
                getAnimeSpotlight(),
                getTopAiringAnime(),
              ]),
              map: ([spotlight, airing]) => {
                const genreName = genre.name.toLowerCase().replace(/s$/, "");
                const keywords = String(genre.keywords || "")
                  .split(" ")
                  .filter((word) => word.length > 3);

                return mergeMediaItems(
                  normalizeMediaList(spotlight, "anilist"),
                  normalizeMediaList(airing, "anilist")
                ).filter((item) => {
                  const itemGenres = asList(item.genres).map((entry) =>
                    typeof entry === "string" ? entry : entry?.name
                  );

                  return itemGenres.some((name) => {
                    const value = String(name || "").toLowerCase();

                    return (
                      value.includes(genreName) ||
                      keywords.some((word) => value.includes(word.toLowerCase()))
                    );
                  });
                });
              },
              apply: (items) => {
                genreAnime = items;
                updateRow("Anime", items);
                return updateMixedGenre();
              },
              feature: true,
            }),
          ]);
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    load();

    return () => {
      active = false;
    };
  }, [section, genreId, genre, refreshKey]);

  const pageTitle =
    section === "genre"
      ? genre?.name || "GENRE"
      : ({
          home: "Discover",
          movies: "Films",
          tv: "Series",
          anime: "Anime",
        }[section] || "Discover");

  const pageDescription =
    section === "genre"
      ? genre?.mood
      : ({
          home: "A little of everything, chosen for the next story.",
          movies: "Feature films, from the widely loved to the quietly brilliant.",
          tv: "Series worth returning to, one episode at a time.",
          anime: "Worlds without edges. Stories without limits.",
        }[section]);

  const retry = () => setRefreshKey((value) => value + 1);

  const hasContent = rows.length > 0 || featured.length > 0;
  const noResultsAfterLoading = !loading && !hasContent;

  return (
    <main
      className={`af-catalog-page${isAnimeCatalog ? " af-anime-catalog" : ""}`}
      data-section={isAnimeCatalog ? "anime" : section}
      data-genre={genre?.id || ""}
    >
      <div className="af-catalog-shell">
        <header className="af-catalog-intro">
          <div className="af-catalog-heading-copy">
            <p className="af-overline">
              <span className="af-overline-rule" />
              AFTERFRAME / {section === "genre" ? "GENRE COLLECTION" : "THE ARCHIVE"}
            </p>
            <h1>{pageTitle}</h1>
            <p>{pageDescription}</p>
          </div>

          <div className="af-catalog-aside" aria-hidden="true">
            <strong>
              {section === "movies"
                ? "01"
                : section === "tv"
                  ? "02"
                  : isAnimeCatalog
                    ? "03"
                    : "AF"}
            </strong>
            <i />
          </div>
        </header>

        {featured.length > 0 ? (
          <HeroCarousel items={featured} />
        ) : heroState === "error" || heroState === "empty" ? (
          <HeroUnavailable onRetry={retry} />
        ) : (
          <HeroSkeleton />
        )}

        {loading && hasContent && (
          <p className="af-loading-note" role="status">
            Refreshing the archive in the background…
          </p>
        )}

        {noResultsAfterLoading && (
          <section className="af-catalog-empty-state" role="status">
            <p className="af-overline">AFTERFRAME / THE ARCHIVE</p>
            <h2>The collection could not be reached.</h2>
            <p>
              The provider did not return usable results. This is not being
              treated as an empty catalogue.
            </p>
            <button type="button" className="af-loading-retry" onClick={retry}>
              <RotateCcw size={14} />
              Try again
            </button>
          </section>
        )}

        <div className="af-catalog-rows">
          {rowOrder.map((title) => {
            const row = rows.find((entry) => entry.title === title);
            const state = rowStates[title] || "loading";

            if (row?.items?.length) {
              return (
                <MediaRow
                  key={title}
                  title={title}
                  items={row.items}
                />
              );
            }

            if (state === "loading" || state === "refreshing") {
              return <MediaRowSkeleton key={title} title={title} />;
            }

            if (state === "error" && !noResultsAfterLoading) {
              return (
                <MediaRowError
                  key={title}
                  title={title}
                  message={rowErrors[title]}
                  onRetry={retry}
                />
              );
            }

            return null;
          })}
        </div>

        <footer className="af-catalog-footer">
          <span>AFTERFRAME</span>
          <span>
            KEEP THE STORY GOING <b aria-hidden="true">✳</b>
          </span>
        </footer>
      </div>
    </main>
  );
}