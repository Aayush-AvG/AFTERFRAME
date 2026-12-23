import { Search } from "lucide-react";
import { genres } from "@/data/genres";
import { navigate } from "@/utils/navigation";
import ShinyText from "@/components/ui/ShinyText";

export default function LandingPage({ onOpenSearch }) {
  return (
    <main className="af-landing-page relative mx-auto flex h-svh min-h-0 w-full max-w-360 flex-col items-center justify-start overflow-x-clip overflow-y-hidden bg-ink px-[5.2vw] pt-[12vh] text-paper">
      <header className="relative z-10 text-center">
        <h1 className="mb-2 text-[30px] font-extrabold leading-none tracking-[.2em] sm:text-[43px]">
          <ShinyText>AFTERFRAME</ShinyText>
        </h1>
        <p className="font-light text-[12px] uppercase tracking-[.3em] text-[#88837b]">Stories, sorted by feeling</p>
      </header>

      <div className="relative mb-7 w-[min(360px,84vw)] sm:mb-12">
        <button
          id="genre-search"
          aria-label="Search films, series and anime"
          type="button"
          onClick={onOpenSearch}
          className="af-landing-search flex min-h-11 w-full items-center justify-between gap-4 border-b border-white/30 bg-transparent px-1 py-3 text-left font-light text-[10px] tracking-[.12em] text-[#969087] transition-colors hover:border-white/65 hover:text-paper focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#d4a17b]"
        >
          <span>Search a title, genre or mood</span>
          <Search size={15} strokeWidth={1.5} aria-hidden="true" />
        </button>
      </div>

      <section
        aria-label="Explore film genres"
        className="panel-collection relative isolate mt-8 flex h-[clamp(270px,31vw,390px)] min-h-0 w-full max-w-full flex-none items-center justify-center overflow-hidden"
      >
        {genres.map((genre) => (
          <button
            key={genre.id}
            type="button"
            className="panel relative z-0 flex h-[clamp(270px,31vw,390px)] min-w-0 flex-1 flex-col justify-end overflow-hidden grayscale brightness-[.77] transition-[flex,filter,transform] duration-700 ease-[cubic-bezier(.2,.8,.2,1)]"
            aria-label={`Explore ${genre.name.toLowerCase()}: ${genre.mood}`}
            onClick={() => navigate(`/genre/${genre.id}`)}
          >
            <span className="absolute left-4.25 top-4.25 z-1 [writing-mode:vertical-rl] font-light text-[12px] tracking-[.18em] text-white/60" aria-hidden="true">
              {genre.number} / GENRE
            </span>
            <span aria-hidden="true" className="colour-wash pointer-events-none absolute inset-0 z-[-1] opacity-0 mix-blend-screen transition-opacity duration-500" />
            <span className="panel-copy relative z-1 px-4.25 pb-5.75 text-left transition-transform duration-500">
              <span className="panel-rule mb-2.5 block h-px w-6 bg-white/70 transition-all duration-500" />
              <span className="mb-2 block whitespace-nowrap font-light text-[8px] uppercase tracking-[.2em] text-white/65">{genre.mood}</span>
              <span className="mb-1.5 block text-xl font-bold leading-none">{genre.name}</span>
              <span className="block max-w-37.5 text-[12px] text-white/65">{genre.featuredFilm}</span>
            </span>
          </button>
        ))}

        <span aria-hidden="true" className="pointer-events-none absolute inset-y-[4%] left-0 z-3 w-[12%] bg-linear-to-r from-ink to-transparent" />
        <span aria-hidden="true" className="pointer-events-none absolute inset-y-[4%] right-0 z-3 w-[12%] bg-linear-to-l from-ink to-transparent" />
      </section>
      <p className="mt-6 text-center font-light text-[8px] uppercase tracking-[.2em] text-[#5e5a54]">Films · Series · Anime</p>
    </main>
  );
}
