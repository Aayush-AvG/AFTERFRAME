import { useEffect, useMemo, useState } from "react";
import { AlertCircle, ArrowUpRight, ChevronLeft, ChevronRight, Play, RefreshCw } from "lucide-react";
import {
  getTrendingMovies,
  getTrendingTV,
  getPopularMovies,
  getPopularTV,
  getUpcomingMovies,
  discoverMoviesByGenre,
  discoverTVByGenre,
} from "@/services/tmdb";
import { getAnimeSpotlight, getTopAiringAnime, getRecentAnimeEpisodes } from "@/services/anime_api";
import { normalizeMediaList } from "@/utils/media_normalizer";
import { genres } from "@/data/genres";
import { getMediaPath, navigate } from "@/utils/navigation";

const titleOf = (item) => item?.title?.english || item?.title?.userPreferred || item?.title?.romaji ||
  (typeof item?.title === "string" ? item.title : null) || item?.name || "Untitled";
const imageOf = (item) => item?.poster || item?.image?.original || item?.image?.large || item?.coverImage?.extraLarge || item?.bannerImage || null;
const backdropOf = (item) => item?.backdrop || item?.bannerImage || item?.raw?.backdrop_path || imageOf(item);
const releasedByToday = (items) => {
  const today = new Date().toISOString().slice(0, 10);
  return items.filter((item) => {
    const date = item.releaseDate || item.raw?.release_date || item.raw?.first_air_date;
    return !date || String(date).slice(0, 10) <= today;
  });
};

function MediaCard({ item }) {
  const title = titleOf(item);
  const image = imageOf(item);
  const path = getMediaPath(item);
  return (
    <button type="button" className="af-media-card" onClick={() => navigate(path)} disabled={path === "/"} aria-label={`Open ${title}`}>
      <span className="af-poster-wrap">
        {image ? <img src={image} alt="" loading="lazy" decoding="async" /> : <span className="af-no-poster">AFTERFRAME</span>}
        <span className="af-card-open" aria-hidden="true"><ArrowUpRight size={17} /></span>
      </span>
      <span className="af-card-title">{title}</span>
      <span className="af-card-meta">{item?.releaseDate?.slice?.(0, 4) || item?.status || item?.category || "DISCOVER"}</span>
    </button>
  );
}

function MediaRow({ title, items }) {
  if (!items?.length) return null;
  return (
    <section className="af-content-row t-panel-reveal" aria-label={title}>
      <div className="af-row-heading"><h2>{title}</h2><span>{items.length} TITLES</span></div>
      <div className="af-card-track">{items.map((item, index) => <MediaCard key={`${item.provider}-${item.providerId}-${index}`} item={item} />)}</div>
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
  const style = backdrop ? {
    backgroundImage: `linear-gradient(90deg, rgba(10,10,10,.96) 0%, rgba(10,10,10,.72) 48%, rgba(10,10,10,.16) 100%), linear-gradient(0deg, #090909 0%, transparent 48%), url("${backdrop.replaceAll('"', '')}")`,
  } : undefined;

  return (
    <section className="af-hero t-panel-reveal" style={style} aria-label="Featured titles">
      <div className="af-hero-copy">
        <h2>{titleOf(item)}</h2>
        <p className="af-hero-description">{item.overview || item.description || "A story worth making time for."}</p>
        <div className="af-hero-actions">
          <button type="button" className="af-primary-action" onClick={() => navigate(path)} disabled={path === "/"}><Play size={15} fill="currentColor" /> Explore title</button>
          <span className="af-hero-rating">{item.rating ? `★ ${Number(item.rating).toFixed(1)}` : "SELECTED TITLE"}</span>
        </div>
      </div>
      {slides.length > 1 && (
        <div className="af-carousel-controls">
          <button type="button" aria-label="Previous featured title" onClick={() => setActive((value) => (value - 1 + slides.length) % slides.length)}><ChevronLeft size={18} /></button>
          <div className="af-carousel-dots">{slides.map((slide, index) => <button key={`${slide.provider}-${slide.providerId}`} type="button" aria-label={`Show ${titleOf(slide)}`} aria-current={safeActive === index ? "true" : undefined} className={safeActive === index ? "is-active" : ""} onClick={() => setActive(index)} />)}</div>
          <button type="button" aria-label="Next featured title" onClick={() => setActive((value) => (value + 1) % slides.length)}><ChevronRight size={18} /></button>
        </div>
      )}
    </section>
  );
}

const ROW_ORDER = [
  "Trending across Afterframe", "Trending films", "Trending series", "Films worth your evening",
  "Series to get lost in", "Anime in the spotlight", "Popular movies", "Popular on television",
  "Coming soon", "Anime spotlight", "Top airing", "Recently updated", "Top anime picks", "Airing now",
  "Top films", "Top series", "Films", "Series", "Anime",
];

export default function CatalogPage({ section = "home", genreId = null }) {
  const [rows, setRows] = useState([]);
  const [featured, setFeatured] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errors, setErrors] = useState([]);
  const [attempt, setAttempt] = useState(0);
  const genre = genres.find((item) => item.id === genreId);

  useEffect(() => {
    const controller = new AbortController();
    let successfulSources = 0;
    const addRow = (title, items, { append = false } = {}) => {
      if (controller.signal.aborted || !items.length) return;
      setRows((current) => {
        const existing = current.find((row) => row.title === title);
        const nextItems = append && existing ? [...existing.items, ...items] : items;
        const without = current.filter((row) => row.title !== title);
        return [...without, { title, items: nextItems }].sort((a, b) => {
          const ai = ROW_ORDER.indexOf(a.title);
          const bi = ROW_ORDER.indexOf(b.title);
          return (ai < 0 ? 999 : ai) - (bi < 0 ? 999 : bi);
        });
      });
      successfulSources += 1;
      setFeatured((current) => {
        const known = new Set(current.map((item) => `${item.provider}:${item.providerId}`));
        const additions = items.filter((item) => !known.has(`${item.provider}:${item.providerId}`));
        return [...current, ...additions].slice(0, 6);
      });
    };
    const fail = (label, error) => {
      if (!controller.signal.aborted) setErrors((current) => [...current, { label, message: error?.message || "Request failed." }]);
    };
    const job = async (label, request, normalize, title, options = {}) => {
      try {
        const raw = await request();
        if (controller.signal.aborted) return;
        const items = normalize(raw);
        if (items.length) addRow(title, items, options);
        else if (Array.isArray(raw) && raw.length === 0) return;
      } catch (error) {
        if (error?.name !== "AbortError" && !controller.signal.aborted) fail(label, error);
      }
    };

    setRows([]);
    setFeatured([]);
    setErrors([]);
    setLoading(true);

    const tmdbMovies = (data) => normalizeMediaList(data, "tmdb-movie");
    const releasedMovies = (data) => releasedByToday(tmdbMovies(data));
    const tmdbTV = (data) => normalizeMediaList(data, "tmdb-tv");
    const anime = (data) => normalizeMediaList(data, "miruro");
    const tasks = [];
    const signal = controller.signal;

    if (section === "home") {
      tasks.push(job("Trending films", () => getTrendingMovies("week", { signal }), releasedMovies, "Trending across Afterframe", { append: true }));
      tasks.push(job("Trending series", () => getTrendingTV("week", { signal }), tmdbTV, "Trending across Afterframe", { append: true }));
      tasks.push(job("Popular films", () => getPopularMovies({ signal }), releasedMovies, "Films worth your evening"));
      tasks.push(job("Popular television", () => getPopularTV({ signal }), tmdbTV, "Series to get lost in"));
      tasks.push(job("Anime spotlight", () => getAnimeSpotlight({ signal }), anime, "Anime in the spotlight"));
    } else if (section === "movies") {
      tasks.push(job("Trending films", () => getTrendingMovies("week", { signal }), releasedMovies, "Trending films"));
      tasks.push(job("Popular films", () => getPopularMovies({ signal }), releasedMovies, "Popular movies"));
      tasks.push(job("Coming soon", () => getUpcomingMovies({ signal }), tmdbMovies, "Coming soon"));
    } else if (section === "tv") {
      tasks.push(job("Trending series", () => getTrendingTV("week", { signal }), tmdbTV, "Trending series"));
      tasks.push(job("Popular television", () => getPopularTV({ signal }), tmdbTV, "Popular on television"));
    } else if (section === "anime") {
      tasks.push(job("Anime spotlight", () => getAnimeSpotlight({ signal }), anime, "Anime spotlight"));
      tasks.push(job("Top airing", () => getTopAiringAnime({ signal }), anime, "Top airing"));
      tasks.push(job("Recently updated", () => getRecentAnimeEpisodes({ signal }), anime, "Recently updated"));
    } else if (section === "genre" && genre) {
      if (genre.id === "anime") {
        tasks.push(job("Anime spotlight", () => getAnimeSpotlight({ signal }), anime, "Top anime picks"));
        tasks.push(job("Top airing", () => getTopAiringAnime({ signal }), anime, "Airing now"));
        tasks.push(job("Recently updated", () => getRecentAnimeEpisodes({ signal }), anime, "Recently updated"));
      } else {
        tasks.push(job("Films", () => discoverMoviesByGenre(genre, { signal }), tmdbMovies, "Films"));
        tasks.push(job("Series", () => discoverTVByGenre(genre, { signal }), tmdbTV, "Series"));
        const matchesGenre = (items) => anime(items).filter((item) => {
          const names = (item.genres || []).map((name) => String(name).toLowerCase());
          const terms = String(genre.keywords || "").toLowerCase().split(/\s+/).filter((word) => word.length > 3);
          return names.some((name) => terms.some((term) => name.includes(term)));
        });
        tasks.push(job("Anime matches", () => getAnimeSpotlight({ signal }), matchesGenre, "Anime"));
      }
    }

    Promise.allSettled(tasks).then(() => {
      if (!controller.signal.aborted) {
        setLoading(false);
        if (!successfulSources) setErrors((current) => current.length ? current : [{ label: "Catalogue", message: "No provider returned titles for this collection." }]);
      }
    });

    return () => {
      controller.abort();
    };
  }, [section, genreId, attempt]);

  const pageTitle = section === "genre" ? genre?.name || "GENRE" : ({ home: "Home", movies: "Movies", tv: "TV", anime: "Anime" }[section] || "Discover");
  const pageDescription = section === "genre" ? genre?.mood : ({
    home: "Films, series and anime in one considered catalogue.",
    movies: "Browse popular films, current releases and what is coming next.",
    tv: "Find a series, then follow its seasons and episodes.",
    anime: "Explore the Miruro catalogue, from current titles to recent updates.",
  }[section]);
  const orderedRows = useMemo(() => rows.filter((row) => row.items?.length), [rows]);

  return (
    <main className="af-catalog-page">
      <div className="af-catalog-intro">
        <h1>{pageTitle}</h1>
        <p>{pageDescription}</p>
      </div>
      {featured.length > 0 && <HeroCarousel items={featured} />}
      {errors.length > 0 && (
        <div className="af-provider-warning" role="status">
          <AlertCircle size={15} aria-hidden="true" />
          <span>{orderedRows.length ? "Some catalogues did not respond. Available titles are still shown." : "The collection could not be loaded."}</span>
          {!loading && <button type="button" onClick={() => setAttempt((value) => value + 1)}><RefreshCw size={13} /> Retry</button>}
          <details className="af-provider-warning-details"><summary>Provider details</summary><ul>{errors.map((item, index) => <li key={`${item.label}-${index}`}>{item.label}: {item.message}</li>)}</ul></details>
        </div>
      )}
      {orderedRows.map((row) => <MediaRow key={row.title} title={row.title} items={row.items} />)}
      {!loading && !orderedRows.length && errors.length > 0 && <p className="af-error-note">Check the API deployment and provider settings, then retry.</p>}
    </main>
  );
}
