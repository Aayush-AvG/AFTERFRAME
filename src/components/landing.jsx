
import { genres } from "@/data/genres";
import { navigate } from "@/utils/navigation";



const LandingPage = ({ onOpenSearch }) => {
  const filteredGenres = genres;

  return (
    <>
      <main className="af-landing-page relative mx-auto flex h-svh min-h-0 w-full max-w-360 flex-col items-center justify-start overflow-x-clip overflow-y-hidden bg-ink px-[5.2vw] pt-[12vh] text-paper">
        {/* Ambient page texture is supplied by global.css. */}
        <header className="relative z-10 text-center">
          <h1 className="mb-2 ml-[.26em] text-[30px] font-extrabold leading-none tracking-[.26em] sm:text-[43px]">
            AFTERFRAME
          </h1>
          <p className="font-mono text-[9px] uppercase tracking-[.36em] text-[#88837b]">
            Every story has a frequency
          </p>
        </header>

        <div className="relative mb-7 w-[min(330px,82vw)] sm:mb-12">
          <label className="sr-only" htmlFor="genre-search">Search genres or moods</label>
          <input
            id="genre-search"
            type="search"
            onFocus={onOpenSearch}
            onClick={onOpenSearch}
            placeholder="Search a genre or a feeling"
            autoComplete="off"
            readOnly
            className="w-full cursor-text border-0 border-b border-white/30 bg-transparent px-1 py-3 pr-8 text-center font-mono text-[11px] tracking-[.13em] text-paper outline-none placeholder:text-[#68645e] focus:border-white/70"
          />
          <span aria-hidden="true" className="pointer-events-none absolute right-1 top-3 text-xs text-[#777]">⌕</span>
        </div>

        <section
          aria-label="Explore film genres"
          className="panel-collection relative isolate mt-8 flex h-[clamp(270px,31vw,390px)] min-h-0 w-full max-w-full flex-none items-center justify-center overflow-hidden"
        >
          {genres.map((genre) => (
            <article
              key={genre.id}
              hidden={!filteredGenres.some((item) => item.id === genre.id)}
              className="panel relative z-0 flex h-[clamp(270px,31vw,390px)] min-w-0 flex-1 flex-col justify-end overflow-hidden grayscale brightness-[.77] transition-[flex,filter,transform] duration-700 ease-[cubic-bezier(.2,.8,.2,1)]"
              aria-label={`${genre.name}: ${genre.featuredFilm}`}
              role="link"
              tabIndex={0}
              onClick={() => navigate(`/genre/${genre.id}`)}
              onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); navigate(`/genre/${genre.id}`); } }}
            >
              <span className="absolute left-4.25 top-4.25 z-1 [writing-mode:vertical-rl] font-mono text-[9px] tracking-[.18em] text-white/60">
                {genre.number} / GENRE
              </span>

              <span
                aria-hidden="true"
                className="colour-wash pointer-events-none absolute inset-0 z-[-1] opacity-0 mix-blend-screen transition-opacity duration-500"
              />

              <div className="panel-copy relative z-1 px-4.25 pb-5.75 transition-transform duration-500">
                <div className="panel-rule mb-2.5 h-px w-6 bg-white/70 transition-all duration-500" />

                <p className="mb-2 whitespace-nowrap font-mono text-[8px] uppercase tracking-[.2em] text-white/65">
                  {genre.mood}
                </p>

                <h2 className="mb-1.5 text-xl font-bold leading-none">
                  {genre.name}
                </h2>

                <p className="max-w-37.5 text-[9px] text-white/65">
                  {genre.featuredFilm}
                </p>
              </div>
            </article>
          ))}

          {/* Keep these overlays after the seven panels so nth-child-based
              panel art/stagger rules in global.css stay aligned. */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-[4%] left-0 z-3 w-[12%] bg-linear-to-r from-ink to-transparent"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-[4%] right-0 z-3 w-[12%] bg-linear-to-l to-transparent"
          />
        </section>

        {filteredGenres.length === 0 && (
          <p
            role="status"
            className="py-0 text-center font-mono text-[10px] tracking-[.16em] text-dim"
          >
            NO GENRES FOUND
          </p>
        )}
        
      </main>

    </>
  );
};

export default LandingPage;
