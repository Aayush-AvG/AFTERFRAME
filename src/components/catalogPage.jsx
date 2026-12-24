import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Play, ArrowUpRight } from "lucide-react";
import {
  getTrendingMovies, getTrendingTV, getPopularMovies, getPopularTV,
  getUpcomingMovies, discoverMoviesByGenre, discoverTVByGenre,
} from "@/services/tmdb";
import { getAnimeSpotlight, getTopAiringAnime, getRecentAnimeEpisodes } from "@/services/anime_api";
import { normalizeMediaList } from "@/utils/media_normalizer";
import { genres } from "@/data/genres";
import { getMediaPath, navigate } from "@/utils/navigation";

const titleOf = (item) =>
  item?.title?.english ||
  item?.title?.userPreferred ||
  item?.title?.romaji ||
  (typeof item?.title === "string" ? item.title : null) ||
  item?.name ||
  "Untitled";
const imageOf = (item) => item?.poster || item?.image?.original || item?.image?.large || item?.coverImage?.extraLarge || item?.bannerImage || null;
const backdropOf = (item) => item?.backdrop || item?.bannerImage || imageOf(item);
const safe = (promise) => promise.catch(() => []);
const releasedByToday = (items) => {
  const today = new Date().toISOString().slice(0, 10);
  return items.filter((item) => {
    const date = item.releaseDate || item.raw?.release_date || item.raw?.first_air_date;
    return !date || String(date).slice(0, 10) <= today;
  });
};

function MediaCard({ item, eyebrow }) {
  const title = titleOf(item);
  const image = imageOf(item);
  const path = getMediaPath(item);
  return (
    <button type="button" className="af-media-card" onClick={() => navigate(path)} disabled={path === "/"}>
      <span className="af-poster-wrap">
        {image ? <img src={image} alt={`${title} poster`} loading="lazy" /> : <span className="af-no-poster">AFTERFRAME</span>}
        <span className="af-poster-grain" aria-hidden="true" />
        <span className="af-card-open" aria-hidden="true"><ArrowUpRight size={17} /></span>
      </span>
      <span className="af-card-copy">
        <span className="af-card-title">{title}</span>
        <span className="af-card-meta">{eyebrow || (item?.releaseDate ? String(item.releaseDate).slice(0, 4) : item?.status || item?.category || "Discover")}</span>
      </span>
    </button>
  );
}

function MediaRow({ title, items, eyebrow }) {
  if (!items?.length) return null;
  return (
    <section className="af-content-row">
      <div className="af-row-heading">
        <div className="af-row-heading-copy"><span className="af-row-rule" aria-hidden="true" /><h2>{title}</h2></div>
        <span>{eyebrow || `${items.length} titles`}</span>
      </div>
      <div className="af-card-track">{items.map((item, index) => <MediaCard key={`${item.category}-${item.providerId}-${index}`} item={item} />)}</div>
    </section>
  );
}

function HeroCarousel({ items }) {
  const [active, setActive] = useState(0);
  const slides = items.slice(0, 6);
  if (!slides.length) return <div className="af-hero af-hero-loading"><span>CURATING YOUR NEXT STORY…</span></div>;
  const safeActive = Math.min(active, slides.length - 1);
  const item = slides[safeActive];
  const backdrop = backdropOf(item);
  const path = getMediaPath(item);
  return (
    <section className="af-hero" style={backdrop ? { backgroundImage: `linear-gradient(90deg, rgba(10,10,10,.94) 0%, rgba(10,10,10,.72) 46%, rgba(10,10,10,.18) 100%), linear-gradient(0deg, #090909 0%, transparent 52%), url("${backdrop}")` } : undefined} aria-label="Featured titles">
      <div className="af-hero-frame-mark" aria-hidden="true"><span>AF</span><i /></div>
      <div className="af-hero-copy">
        <p className="af-overline">A STORY IN THE ARCHIVE</p>
        <p className="af-hero-kicker">FEATURED · {item.category?.toUpperCase() || "DISCOVER"}</p>
        <h1>{titleOf(item)}</h1>
        <p className="af-hero-description">{item.overview || item.description || "A story worth making time for."}</p>
        <div className="af-hero-actions">
          <button type="button" className="af-primary-action" onClick={() => navigate(path)} disabled={path === "/"}><Play size={15} fill="currentColor" /> Explore title</button>
          <span className="af-hero-rating">{item.rating ? `★ ${Number(item.rating).toFixed(1)}` : "CURATED FOR YOU"}</span>
        </div>
      </div>
      <div className="af-carousel-controls">
        <span className="af-carousel-position" aria-hidden="true">{String(safeActive + 1).padStart(2, "0")} <i>/</i> {String(slides.length).padStart(2, "0")}</span>
        <button type="button" aria-label="Previous featured title" onClick={() => setActive((value) => (value - 1 + slides.length) % slides.length)}><ChevronLeft size={18} /></button>
        <div className="af-carousel-dots">{slides.map((slide, index) => <button key={`${slide.providerId}-${index}`} type="button" aria-label={`Show ${titleOf(slide)}`} aria-current={safeActive === index ? "true" : undefined} className={safeActive === index ? "is-active" : ""} onClick={() => setActive(index)} />)}</div>
        <button type="button" aria-label="Next featured title" onClick={() => setActive((value) => (value + 1) % slides.length)}><ChevronRight size={18} /></button>
      </div>
    </section>
  );
}

export default function CatalogPage({ section = "home", genreId = null }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [rows, setRows] = useState([]);
  const [featured, setFeatured] = useState([]);
  const genre = genres.find((item) => item.id === genreId);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        let nextRows = [];
        let nextFeatured = [];

        if (section === "home") {
          const [movies, tv, popularMovies, popularTV, anime] = await Promise.all([
            safe(getTrendingMovies()), safe(getTrendingTV()), safe(getPopularMovies()), safe(getPopularTV()), safe(getAnimeSpotlight()),
          ]);
          const movieTrending = releasedByToday(normalizeMediaList(movies, "tmdb-movie"));
          const tvTrending = normalizeMediaList(tv, "tmdb-tv");
          const trending = movieTrending.flatMap((movie, index) => [movie, tvTrending[index]].filter(Boolean));
          const animeItems = anime.slice(0, 8);
          nextFeatured = trending.slice(0, 4).flatMap((item, index) => [item, animeItems[index]].filter(Boolean)).slice(0, 6);
          nextRows = [
            { title: "Trending across Afterframe", items: trending.slice(0, 18) },
            { title: "Films worth your evening", items: normalizeMediaList(popularMovies, "tmdb-movie").slice(0, 18) },
            { title: "Series to get lost in", items: normalizeMediaList(popularTV, "tmdb-tv").slice(0, 18) },
            { title: "Anime in the spotlight", items: animeItems },
          ];
        } else if (section === "movies") {
          const [trending, popular, upcoming] = await Promise.all([safe(getTrendingMovies()), safe(getPopularMovies()), safe(getUpcomingMovies())]);
          const a = releasedByToday(normalizeMediaList(trending, "tmdb-movie"));
          nextFeatured = a.slice(0, 6);
          nextRows = [
            { title: "Trending films", items: a },
            { title: "Popular movies", items: normalizeMediaList(popular, "tmdb-movie") },
            { title: "Coming soon", items: normalizeMediaList(upcoming, "tmdb-movie") },
          ];
        } else if (section === "tv") {
          const [trending, popular] = await Promise.all([safe(getTrendingTV()), safe(getPopularTV())]);
          const a = normalizeMediaList(trending, "tmdb-tv");
          nextFeatured = a.slice(0, 6);
          nextRows = [
            { title: "Trending series", items: a },
            { title: "Popular on television", items: normalizeMediaList(popular, "tmdb-tv") },
          ];
        } else if (section === "anime") {
          const [spotlight, airing, recent] = await Promise.all([safe(getAnimeSpotlight()), safe(getTopAiringAnime()), safe(getRecentAnimeEpisodes())]);
          const animeSpotlight = normalizeMediaList(spotlight, "anilist");
          const animeAiring = normalizeMediaList(airing, "anilist");
          nextFeatured = [...animeSpotlight, ...animeAiring].slice(0, 6);
          nextRows = [
            { title: "Anime spotlight", items: animeSpotlight.slice(0, 18) },
            { title: "Top airing", items: animeAiring.slice(0, 18) },
            { title: "Recently updated", items: recent.slice(0, 18) },
          ];
        } else if (section === "genre" && genre) {
          if (genre.id === "anime") {
            const [spotlight, airing, recent] = await Promise.all([safe(getAnimeSpotlight()), safe(getTopAiringAnime()), safe(getRecentAnimeEpisodes())]);
            const animeSpotlight = normalizeMediaList(spotlight, "anilist");
            const animeAiring = normalizeMediaList(airing, "anilist");
            nextFeatured = [...animeSpotlight, ...animeAiring].slice(0, 6);
            nextRows = [{ title: "Top anime picks", items: animeSpotlight }, { title: "Airing now", items: animeAiring }, { title: "Recently updated", items: recent }];
          } else {
            const [movies, tv, spotlight, airing] = await Promise.all([
              safe(discoverMoviesByGenre(genre)), safe(discoverTVByGenre(genre)), safe(getAnimeSpotlight()), safe(getTopAiringAnime()),
            ]);
            const movieItems = normalizeMediaList(movies, "tmdb-movie");
            const tvItems = normalizeMediaList(tv, "tmdb-tv");
            const genreName = genre.name.toLowerCase().replace(/s$/, "");
            const animeItems = [...spotlight, ...airing].filter((item) => (item.genres || []).some((name) => String(name).toLowerCase().includes(genreName) || genre.keywords.split(" ").some((word) => word.length > 3 && String(name).toLowerCase().includes(word))));
            const mixed = [...movieItems, ...tvItems, ...animeItems];
            nextFeatured = mixed.slice(0, 6);
            nextRows = [{ title: `Top ${genre.name.toLowerCase()} picks`, items: mixed.slice(0, 24) }, { title: "Films", items: movieItems }, { title: "Series", items: tvItems }, ...(animeItems.length ? [{ title: "Anime", items: animeItems }] : [])];
          }
        }

        if (!active) return;
        setRows(nextRows.filter((row) => row.items?.length));
        setFeatured(nextFeatured);
        if (!nextRows.some((row) => row.items?.length)) setError("No titles could be loaded right now. Please try again shortly.");
      } catch (err) {
        if (active) setError(err?.message || "Unable to load this collection.");
      } finally {
        if (active) setLoading(false);
      }
    };

    load();
    return () => { active = false; };
  }, [section, genreId, genre]);

  const pageTitle = section === "genre" ? genre?.name || "GENRE" : ({ home: "Discover", movies: "Films", tv: "Series", anime: "Anime" }[section] || "Discover");
  const pageDescription = section === "genre" ? genre?.mood : ({ home: "A little of everything, chosen for the next story.", movies: "Feature films, from the widely loved to the quietly brilliant.", tv: "Series worth returning to, one episode at a time.", anime: "Worlds without edges. Stories without limits." }[section]);

  return (
    <main
      className={`af-catalog-page af-catalog-page--${section}`}
      data-section={section}
      data-genre={genre?.id || ""}
    >
      <div className="af-catalog-shell">
        <header className="af-catalog-intro">
          <div className="af-catalog-heading-copy">
            <h1>{pageTitle}</h1>
            <p>{pageDescription}</p>
          </div>
          <div className="af-catalog-aside" aria-hidden="true">
            <span>THE MOVING IMAGE ARCHIVE</span>
            <strong>{section === "movies" ? "01" : section === "tv" ? "02" : section === "anime" || genre?.id === "anime" ? "03" : "AF"}</strong>
            <i />
          </div>
        </header>
        {featured.length > 0 && <HeroCarousel items={featured} />}
        {error && <p className="af-error-note" role="alert">{error}</p>}
        <div className="af-catalog-rows">
          {rows.map((row) => <MediaRow key={row.title} title={row.title} items={row.items} />)}
        </div>
        {!loading && !rows.length && !error && <p className="af-error-note">Nothing to show just yet.</p>}
      </div>
    </main>
  );
}
