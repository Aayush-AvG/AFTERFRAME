import { ArrowUpRight, Search } from "lucide-react";
import { genres } from "@/data/genres";
import { navigate } from "@/utils/navigation";

export default function LandingPage({ onOpenSearch }) {
  return (
    <main className="af-landing-page">
      <header className="af-landing-masthead">
        <div className="af-landing-heading">
          <p className="af-landing-overline">
            <span>THE AFTERFRAME INDEX</span>
            <span className="af-landing-overline-rule" aria-hidden="true" />
            <span>FILM · SERIES · ANIMATION</span>
          </p>
          <h1 className="af-landing-wordmark">
            AFTER<span>FRAME</span><i aria-hidden="true">.</i>
          </h1>
          <p className="af-landing-tagline">
            A considered index of films, series and animation.
          </p>
        </div>

        <button
          type="button"
          className="af-landing-search"
          onClick={onOpenSearch}
          aria-label="Search titles, genres and moods"
        >
          <span className="af-landing-search-icon"><Search size={16} strokeWidth={1.7} /></span>
          <span className="af-landing-search-copy">
            <strong>Find something to watch</strong>
            <small>Search by title, genre or feeling</small>
          </span>
          <span className="af-landing-search-key" aria-hidden="true">↵</span>
        </button>
      </header>

      <div className="af-genre-index-heading">
        <span><b>01—07</b> / THE COLLECTIONS</span>
        <span>CHOOSE A MOOD <ArrowUpRight size={12} strokeWidth={1.7} /></span>
      </div>

      <section
        aria-label="Explore film genres"
        className="panel-collection af-genre-panels"
      >
        {genres.map((genre) => (
          <button
            key={genre.id}
            type="button"
            className="panel af-genre-panel"
            aria-label={`${genre.name}: ${genre.mood}. Featured: ${genre.featuredFilm}`}
            onClick={() => navigate(`/genre/${genre.id}`)}
          >
            <span className="af-panel-index">{genre.number} <i>/</i> 07</span>
            <span className="panel-copy af-panel-copy">
              <span className="panel-rule af-panel-rule" />
              <span className="af-panel-mood">{genre.mood}</span>
              <span className="af-panel-title">{genre.name}</span>
              <span className="af-panel-feature">Featuring <b>{genre.featuredFilm}</b></span>
            </span>
            <span className="af-panel-open" aria-hidden="true"><ArrowUpRight size={16} /></span>
          </button>
        ))}
      </section>

      <footer className="af-landing-footer">
        <span>CURATED BY FEELING</span>
        <span>SEVEN WAYS INTO THE COLLECTION</span>
        <span>AF / 001</span>
      </footer>
    </main>
  );
}
