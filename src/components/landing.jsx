import { ArrowUpRight, Search } from "lucide-react";
import { genres } from "@/data/genres";
import { navigate } from "@/utils/navigation";

const LandingPage = ({ theme = "light", onOpenSearch }) => {
  return (
    <main className={`af-landing-page af-home-theme-${theme}`}>
      <section className="af-landing-hero" aria-labelledby="af-home-heading">
        <div className="af-home-art af-home-art--light" aria-hidden="true" />
        <div className="af-home-art af-home-art--dark" aria-hidden="true" />
        <div className="af-home-shade" aria-hidden="true" />
        <div className="af-home-grain" aria-hidden="true" />

        <div className="af-landing-copy">
          <p className="af-overline af-home-overline">
            <span className="af-overline-rule" />
          </p>

          <h1 id="af-home-heading" className="af-landing-title">
            <span>EVERY STORY</span>
            <span className="is-oxblood">LEAVES A MARK.</span>
          </h1>

          <div className="af-landing-deck">
            <p>Find the film you’ll think about tomorrow.<br />Stay for the ones you didn’t know you needed.</p>
          </div>

          <button type="button" className="af-home-search-cta" onClick={onOpenSearch}>
            <Search size={18} strokeWidth={1.8} aria-hidden="true" />
          </button>
        </div>

        <div className="af-landing-index" aria-hidden="true">
        </div>
        <p className="af-home-scene-caption" aria-hidden="true">
          {theme === "dark" ? "THE NIGHT HAS ITS OWN STORIES" : "A GOOD STORY STAYS WITH YOU"}
        </p>
        <a className="af-home-scroll-cue" href="#af-genre-heading" aria-label="Scroll to explore genres">
          <span>SCROLL TO EXPLORE</span><i aria-hidden="true" />
        </a>
      </section>

      <section className="af-genre-section" aria-labelledby="af-genre-heading">
        <div className="af-collection-heading">
          <div>
            <h2 id="af-genre-heading">Explore by feeling.</h2>
          </div>
          <p className="af-collection-aside">SEVEN DOORS <span>·</span> NO WRONG WAY IN</p>
        </div>

        <div className="panel-collection af-panel-collection" aria-label="Explore film genres">
          {genres.map((genre) => (
            <button
              key={genre.id}
              type="button"
              className={`panel af-genre-panel${genre.id === "anime" ? " panel--anime" : ""}`}
              aria-label={`Explore ${genre.name}: ${genre.featuredFilm}`}
              onClick={() => navigate(`/genre/${genre.id}`)}
            >
              <span className="af-panel-index" aria-hidden="true">{genre.number} <i>/</i> 07</span>
              <span aria-hidden="true" className="colour-wash pointer-events-none absolute inset-0 z-[-1] opacity-0 mix-blend-screen transition-opacity duration-500" />
              <span className="panel-copy af-panel-copy">
                <span className="af-panel-mood">{genre.mood}</span>
                <span className="af-panel-title">{genre.name}</span>
                <span className="af-panel-featured">{genre.featuredFilm}</span>
                <span className="af-panel-enter" aria-hidden="true"><ArrowUpRight size={16} strokeWidth={1.6} /></span>
              </span>
            </button>
          ))}
          <div aria-hidden="true" className="af-panel-edge af-panel-edge--left" />
          <div aria-hidden="true" className="af-panel-edge af-panel-edge--right" />
        </div>
      </section>

      
    </main>
  );
};

export default LandingPage;
