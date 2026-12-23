
import { useEffect, useMemo, useState } from "react";
import { getMediaDetails } from "@/services/media_router";
import { getTMDBImageUrl } from "@/services/tmdb";
import { getMediaPath, getWatchPath, navigate } from "@/utils/navigation";

// --------------------------------------------------
// DATA HELPERS
// --------------------------------------------------

const asArray = (value) => Array.isArray(value) ? value : [];

const cleanText = (value = "") =>
  String(value)
    .replace(/<br\s*\/?\s*>/gi, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, " ")
    .trim();

const tmdbImage = (path, size = "w500") =>
  path ? getTMDBImageUrl(path, size) : null;

const getTitle = (media = {}) => {
  const title = media.title;

  return (
    title?.english ||
    title?.userPreferred ||
    title?.romaji ||
    (typeof title === "string" ? title : null) ||
    media.name ||
    media.original_title ||
    media.original_name ||
    "Untitled"
  );
};

const getPoster = (media = {}) =>
  media.coverImage?.extraLarge ||
  media.coverImage?.large ||
  media.coverImage?.medium ||
  media.poster ||
  media.image?.original ||
  media.image?.medium ||
  tmdbImage(media.poster_path) ||
  null;

const getBackdrop = (media = {}) =>
  media.bannerImage ||
  media.backdrop ||
  tmdbImage(media.backdrop_path, "original") ||
  tmdbImage(media.backdrops?.[0]?.file_path, "original") ||
  getPoster(media);

const getOverview = (media = {}) =>
  cleanText(media.overview || media.description || media.summary || "");

const getGenres = (media = {}) =>
  asArray(media.genres)
    .map((genre) => typeof genre === "string" ? genre : genre?.name)
    .filter(Boolean);

const getYear = (media = {}) => {
  const date =
    media.release_date ||
    media.first_air_date ||
    media.premiered ||
    media.aired ||
    media.releaseDate ||
    media.startDate?.year;

  return date ? String(date).slice(0, 4) : "";
};

const getRating = (media = {}) => {
  if (Number(media.vote_average) > 0) {
    return `${Number(media.vote_average).toFixed(1)} / 10`;
  }

  if (Number(media.averageScore) > 0) {
    return `${Math.round(media.averageScore)} / 100`;
  }

  if (Number(media.rating) > 0) {
    return `${Number(media.rating).toFixed(1)} / 10`;
  }

  if (Number(media.rating?.average) > 0) {
    return `${Number(media.rating.average).toFixed(1)} / 10`;
  }

  return null;
};

const getPersonName = (person) =>
  typeof person?.name === "string"
    ? person.name
    : person?.name?.full ||
      person?.name?.userPreferred ||
      "Unknown";

const getPeople = (media, category) => {
  if (category === "anime") {
    return asArray(media.characters).slice(0, 16).map((person) => ({
      id: person.id,
      name: getPersonName(person),
      role: person.role || "Character",
      image:
        person.image?.large ||
        person.image?.medium ||
        person.image?.original ||
        null,
      secondary: person.voiceActors?.[0]?.name?.full
        ? `${person.voiceActors[0].language || "Voice"} VA · ${person.voiceActors[0].name.full}`
        : person.role || "Character",
    }));
  }

  return asArray(media.cast).slice(0, 16).map((person) => ({
    id: person.id,
    name: person.name || "Unknown",
    role: person.character?.name || person.character || person.type || "Cast",
    image:
      tmdbImage(person.profile_path, "w185") ||
      person.image?.medium ||
      person.image?.original ||
      null,
    secondary:
      person.character?.name || person.character || person.type || "Cast",
  }));
};

const getCrew = (media, category) => {
  const entries = category === "anime"
    ? [
        ...asArray(media.staff),
        ...asArray(media.producers),
      ].map((person) => ({
        id: person.id,
        name: getPersonName(person),
        role: person.role || person.type || "Staff",
        image: person.image?.large || person.image?.medium || null,
      }))
    : [
      ...asArray(media.directors).map((person) => ({
        ...person,
        role: person.job || "Director",
      })),
      ...asArray(media.producers).map((person) => ({
        ...person,
        role: person.job || "Producer",
      })),
      ...asArray(media.writers).map((person) => ({
        ...person,
        role: person.job || "Writer",
      })),
      ...asArray(media.creators).map((person) => ({
        ...person,
        role: "Creator",
      })),
      ...asArray(media.crew).map((entry) => ({
        ...entry.person,
        role: entry.type || "Crew",
      })),
    ];

  const seen = new Set();

  return entries
    .filter((person) => {
      const key = person.id || person.name;
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, 16)
    .map((person) => ({
      id: person.id,
      name: person.name || "Unknown",
      role: person.role || "Crew",
      image:
        person.image?.medium ||
        person.image?.original ||
        (typeof person.image === "string" ? person.image : null) ||
        tmdbImage(person.profile_path, "w185"),
      secondary: person.role || "Crew",
    }));
};

const getTrailerUrl = (media) => {
  const trailer = media.trailer;

  if (typeof trailer === "string" && trailer.startsWith("http")) {
    return trailer;
  }

  if (
    trailer?.site?.toLowerCase() === "youtube" &&
    (trailer.id || trailer.key)
  ) {
    return `https://www.youtube.com/watch?v=${trailer.id || trailer.key}`;
  }

  if (trailer?.url) return trailer.url;

  const video = asArray(media.videos).find(
    (item) =>
      item.key &&
      item.site?.toLowerCase() === "youtube" &&
      /trailer/i.test(item.type || "")
  );

  return video
    ? `https://www.youtube.com/watch?v=${video.key}`
    : null;
};

const getEpisodeNumber = (episode, index) =>
  episode.number ?? episode.episode ?? episode.order ?? index + 1;

const getEpisodeImage = (episode) =>
  episode.image?.original ||
  episode.image?.large ||
  episode.image?.medium ||
  tmdbImage(episode.still_path, "w300");

const getRecommendationTitle = (item) =>
  item.title?.english ||
  item.title?.romaji ||
  item.title?.userPreferred ||
  (typeof item.title === "string" ? item.title : null) ||
  item.name ||
  "Untitled";

// --------------------------------------------------
// UI COMPONENTS
// --------------------------------------------------

const Eyebrow = ({ children }) => (
  <p className="font-light text-[12px] uppercase tracking-[.28em] text-[#827c73]">
    {children}
  </p>
);

const SectionHeading = ({ eyebrow, title, count }) => (
  <div className="mb-7 flex items-end justify-between gap-4">
    <div>
      <Eyebrow>{eyebrow}</Eyebrow>
      <h2 className="mt-2 text-2xl font-semibold tracking-[-.045em] text-[#eeeae3] sm:text-3xl">
        {title}
      </h2>
    </div>
    {count != null && (
      <span className="pb-1 font-light text-[12px] tracking-widest text-[#77716a]">
        {count}
      </span>
    )}
  </div>
);

const PersonCard = ({ person }) => (
  <article className="min-w-0">
    <div className="aspect-[3/4] overflow-hidden rounded-sm bg-[#1d1d1b]">
      {person.image ? (
        <img
          src={person.image}
          alt={person.name}
          loading="lazy"
          className="h-full w-full object-cover transition duration-500 hover:scale-[1.04]"
        />
      ) : (
        <div className="flex h-full items-center justify-center font-light text-[12px] tracking-widest text-[#777]">
          NO IMAGE
        </div>
      )}
    </div>
    <p className="mt-3 truncate text-xs font-medium text-[#e8e5df]">
      {person.name}
    </p>
    <p className="mt-1 line-clamp-2 text-[10px] leading-relaxed text-[#77716a]">
      {person.secondary || person.role}
    </p>
  </article>
);

const PosterCard = ({ item, onClick }) => (
  <button onClick={onClick} className="group min-w-0 text-left">
    <div className="relative aspect-[2/3] overflow-hidden rounded-sm bg-[#1d1d1b]">
      {item.poster ? (
        <img
          src={item.poster}
          alt={item.title}
          loading="lazy"
          className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.045] group-hover:opacity-70"
        />
      ) : (
        <div className="flex h-full items-center justify-center font-light text-[12px] text-[#777]">
          NO POSTER
        </div>
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-black/50 to-transparent opacity-0 transition group-hover:opacity-100" />
    </div>
    <p className="mt-3 line-clamp-2 text-xs leading-relaxed text-[#e8e5df] transition group-hover:text-white">
      {item.title}
    </p>
    {item.subtitle && (
      <p className="mt-1 font-light text-[8px] uppercase tracking-widest text-[#77716a]">
        {item.subtitle}
      </p>
    )}
  </button>
);

const LoadingPage = () => (
  <main className="min-h-svh bg-[#090909] px-5 py-8 text-[#eee] sm:px-10">
    <div className="mx-auto max-w-7xl animate-pulse">
      <div className="mb-8 h-5 w-32 rounded bg-white/10" />
      <div className="grid min-h-[65svh] gap-8 md:grid-cols-[240px_1fr] md:items-end">
        <div className="hidden aspect-[2/3] rounded-sm bg-white/5 md:block" />
        <div className="space-y-5 pb-8">
          <div className="h-3 w-28 rounded bg-white/10" />
          <div className="h-16 w-3/4 rounded bg-white/10" />
          <div className="h-4 w-2/3 rounded bg-white/5" />
          <div className="h-12 w-40 rounded bg-white/10" />
        </div>
      </div>
      <div className="mt-12 h-8 w-2/5 rounded bg-white/10" />
      <div className="mt-5 h-24 rounded bg-white/5" />
    </div>
  </main>
);

// --------------------------------------------------
// MAIN PAGE
// --------------------------------------------------

const MediaDetailsPage = ({ category, id, provider: routeProvider, onOpenSearch }) => {
  const [media, setMedia] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedSeason, setSelectedSeason] = useState("all");
  const [showAllEpisodes, setShowAllEpisodes] = useState(false);

  // Every title now follows one provider-aware path. The AbortController cancels
  // requests when navigation changes instead of merely ignoring late responses.
  useEffect(() => {
    const controller = new AbortController();

    const loadDetails = async () => {
      setLoading(true);
      setError("");
      setMedia(null);
      setSelectedSeason("all");
      setShowAllEpisodes(false);

      try {
        if (!id) throw new Error("No media ID was provided.");
        const provider = routeProvider || (category === "movie" ? "tmdb" : category === "anime" ? "miruro" : "tvmaze");
        const data = await getMediaDetails({
          provider,
          providerId: id,
          category,
          signal: controller.signal,
        });

        if (controller.signal.aborted) return;
        if (!data || typeof data !== "object") throw new Error("The provider returned an invalid title.");

        const episodes = asArray(data.episodes);
        setMedia({
          ...data,
          id: String(data.id ?? id),
          provider: data.provider || provider,
          providerId: String(data.providerId ?? id),
          category,
          episodes,
          totalEpisodes: data.totalEpisodes || data.number_of_episodes || data.numberOfEpisodes || episodes.length,
        });
      } catch (err) {
        if (!controller.signal.aborted) {
          console.error(`[${category} details]`, err);
          setError(err?.message || "We couldn't load this title.");
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };

    loadDetails();
    return () => controller.abort();
  }, [category, id, routeProvider]);

  const people = useMemo(
    () => media ? getPeople(media, category) : [],
    [media, category]
  );

  const crew = useMemo(
    () => media ? getCrew(media, category) : [],
    [media, category]
  );

  const seasons = useMemo(
    () => asArray(media?.seasons).filter((season) => season.number != null),
    [media]
  );

  // Miruro episode rows are provider/audio variants; the guide is deduplicated
  // so the details page shows one row per episode while playback keeps every source.
  const episodes = useMemo(
    () => asArray(category === "anime" ? media?.episodeGuide : media?.episodes),
    [media, category]
  );

  const recommendations = useMemo(() => {
    return asArray(media?.recommendations)
      .map((entry) => {
        const providerId = entry.providerId ?? entry.id;
        return {
          id: providerId,
          providerId,
          provider: media.provider || (category === "movie" ? "tmdb" : category === "anime" ? "miruro" : "tvmaze"),
          category,
          title: getRecommendationTitle(entry),
          poster:
            entry.coverImage?.large ||
            entry.coverImage?.medium ||
            entry.image?.medium ||
            tmdbImage(entry.poster_path, "w342"),
        };
      })
      .filter((entry) => entry.id != null && entry.title !== "Untitled")
      .slice(0, 10);
  }, [media, category]);

  const related = useMemo(() => {
    return asArray(media?.related).map((item) => {
      const relatedId = item.providerId ?? item.id;
      return {
        id: relatedId,
        providerId: relatedId,
        provider: "miruro",
        category: "anime",
        title: getRecommendationTitle(item),
        poster:
          item.coverImage?.large ||
          item.coverImage?.medium ||
          item.image?.medium ||
          null,
        subtitle: String(item.relationType || "RELATED").replaceAll("_", " "),
      };
    }).filter((item) => item.id != null);
  }, [media]);

  if (loading) return <LoadingPage />;

  if (error || !media) {
    return (
      <main className="flex min-h-svh flex-col items-center justify-center bg-[#090909] px-6 text-center text-[#eee]">
        <Eyebrow>AFTERFRAME / {category}</Eyebrow>
        <h1 className="mt-5 text-3xl font-semibold tracking-tight">
          This story isn't available.
        </h1>
        <p className="mt-3 max-w-md text-sm leading-relaxed text-[#88837b]">
          {error || "We couldn't find this title."}
        </p>
        <div className="mt-8 flex gap-3">
          <button
            onClick={() => window.location.reload()}
            className="border border-white/25 px-5 py-3 font-light text-[10px] uppercase tracking-widest transition hover:bg-white hover:text-black"
          >
            Try again
          </button>
          <button
            onClick={() => navigate("/")}
            className="border border-white/25 px-5 py-3 font-light text-[10px] uppercase tracking-widest transition hover:bg-white hover:text-black"
          >
            Home
          </button>
        </div>
      </main>
    );
  }

  // --------------------------------------------------
  // PRESENTATION DATA
  // --------------------------------------------------

  const title = getTitle(media);
  const poster = getPoster(media);
  const backdrop = getBackdrop(media);
  const overview = getOverview(media);
  const genres = getGenres(media);
  const year = getYear(media);
  const rating = getRating(media);
  const trailer = getTrailerUrl(media);

  const episodeCount =
    media.totalEpisodes ||
    media.number_of_episodes ||
    media.numberOfEpisodes ||
    episodes.length ||
    null;

  const visibleEpisodes = episodes.filter((episode) => {
    if (selectedSeason === "all") return true;
    return String(episode.season) === selectedSeason;
  });

  const displayedEpisodes = showAllEpisodes
    ? visibleEpisodes
    : visibleEpisodes.slice(0, 12);

  const studios = asArray(
    media.studios || media.production_companies
  )
    .map((studio) => typeof studio === "string" ? studio : studio?.name)
    .filter(Boolean);

  const formatLabel =
    category === "anime"
      ? String(media.format || "").toLowerCase() === "movie"
        ? "ANIME FILM"
        : "ANIME SERIES"
      : category === "movie"
        ? "FEATURE FILM"
        : "TELEVISION SERIES";

  const runtime =
    media.runtime ||
    media.averageRuntime ||
    media.episode_run_time?.[0] ||
    media.duration;

  const releaseDate =
    media.release_date ||
    media.first_air_date ||
    media.premiered ||
    media.aired ||
    media.releaseDate ||
    media.startDate?.year;

  const movieStatus = String(media.status || "").toLowerCase();
  const hasFutureReleaseDate =
    releaseDate &&
    /^\d{4}-\d{2}-\d{2}/.test(String(releaseDate)) &&
    String(releaseDate).slice(0, 10) > new Date().toISOString().slice(0, 10);
  const isUnreleasedMovie =
    category === "movie" &&
    (hasFutureReleaseDate || (movieStatus && movieStatus !== "released"));

  const country =
    media.origin_country?.join(", ") ||
    media.countryOfOrigin ||
    media.network?.country?.name ||
    media.webChannel?.country?.name ||
    (category === "anime" ? "Japan" : null);

  const network =
    media.networks?.map((item) => item.name).join(", ") ||
    media.network?.name ||
    media.webChannel?.name;

  const handleShare = async () => {
    try {
      if (navigator.share) {
        await navigator.share({
          title,
          url: window.location.href,
        });
      } else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(window.location.href);
      }
    } catch (err) {
      if (err?.name !== "AbortError") {
        console.error("Could not share this page:", err);
      }
    }
  };

  const watchPath = getWatchPath({
    category,
    provider: media.provider || routeProvider || (category === "movie" ? "tmdb" : category === "anime" ? "miruro" : "tvmaze"),
    providerId: id,
  });

  // --------------------------------------------------
  // RENDER
  // --------------------------------------------------

  return (
    <main className="min-h-svh overflow-hidden bg-[#090909] text-[#eee]">

      {/* NAVIGATION */}
      <header className="absolute left-0 right-0 top-0 z-30 flex items-center justify-between px-5 py-6 sm:px-10">
        <button
          onClick={() => navigate("/")}
          className="font-light text-[10px] tracking-[.25em] text-white/75 transition hover:text-white"
        >
          AFTERFRAME <span className="text-white/35">/ HOME</span>
        </button>

        <div className="flex items-center gap-2">
          <button
            onClick={onOpenSearch}
            className="border border-white/25 bg-black/20 px-4 py-2.5 font-light text-[12px] uppercase tracking-[.2em] text-white/80 backdrop-blur transition hover:border-[#D4A17B] hover:text-[#D4A17B]"
          >
            Search
          </button>
          <button
            onClick={handleShare}
            className="border border-white/25 bg-black/20 px-4 py-2.5 font-light text-[12px] uppercase tracking-[.2em] text-white/80 backdrop-blur transition hover:border-white/60 hover:text-white"
          >
            ↗ Share
          </button>
        </div>
      </header>

      {/* CINEMATIC HERO */}
      <section className="relative isolate flex min-h-[82svh] items-end overflow-hidden px-5 pb-12 pt-28 sm:px-10 sm:pb-16">
        {backdrop && (
          <img
            src={backdrop}
            alt=""
            fetchPriority="high"
            className="absolute inset-0 -z-30 h-full w-full object-cover object-center opacity-55"
          />
        )}

        <div className="absolute inset-0 -z-20 bg-gradient-to-t from-[#090909] via-[#090909]/65 to-[#090909]/30" />
        <div className="absolute inset-0 -z-20 bg-gradient-to-r from-[#090909]/90 via-[#090909]/45 to-transparent" />

        <div className="absolute bottom-0 left-0 right-0 -z-10 h-40 bg-gradient-to-t from-[#090909] to-transparent" />

        <div className="mx-auto grid w-full max-w-7xl items-end gap-8 md:grid-cols-[220px_minmax(0,1fr)] md:gap-12 lg:grid-cols-[260px_minmax(0,1fr)]">

          {/* POSTER */}
          <div className="hidden md:block">
            <div className="overflow-hidden rounded-sm border border-white/10 bg-[#1d1d1b] shadow-2xl shadow-black/60">
              {poster ? (
                <img
                  src={poster}
                  alt={`${title} poster`}
                  className="aspect-[2/3] w-full object-cover"
                />
              ) : (
                <div className="aspect-[2/3]" />
              )}
            </div>
          </div>

          {/* TITLE INFORMATION */}
          <div className="max-w-4xl">
            <div className="mb-5 flex flex-wrap items-center gap-3">
              <Eyebrow>{formatLabel}</Eyebrow>
              {year && (
                <>
                  <span className="text-white/25">/</span>
                  <Eyebrow>{year}</Eyebrow>
                </>
              )}
              {media.status && (
                <>
                  <span className="text-white/25">/</span>
                  <Eyebrow>{String(media.status).replaceAll("_", " ")}</Eyebrow>
                </>
              )}
            </div>

            <h1 className="max-w-4xl text-[clamp(2.8rem,7vw,6.8rem)] font-semibold leading-[.92] tracking-[-.07em]">
              {title}
            </h1>

            {media.tagline && (
              <p className="mt-5 max-w-2xl font-serif text-lg italic leading-relaxed text-white/65 sm:text-xl">
                {cleanText(media.tagline)}
              </p>
            )}

            <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-3 font-light text-[12px] uppercase tracking-[.15em] text-white/65">
              {rating && <span className="text-[#e8d4a4]">★ {rating}</span>}
              {runtime && (
                <span>{category === "anime" ? `${runtime} MIN / EP` : `${runtime} MIN`}</span>
              )}
              {episodeCount && <span>{episodeCount} EPISODES</span>}
              {media.format && category === "anime" && (
                <span>{String(media.format).replaceAll("_", " ")}</span>
              )}
              {category === "anime" && (
                <span className="text-white/40">
                  {media.metadataSource === "anilist" ? "ANILIST METADATA" : "MIRURO METADATA"} · MIRURO EPISODES
                </span>
              )}
            </div>

            {genres.length > 0 && (
              <div className="mt-6 flex flex-wrap gap-2">
                {genres.map((genre) => (
                  <span
                    key={genre}
                    className="border border-white/20 bg-black/10 px-3 py-1.5 font-light text-[8px] uppercase tracking-widest text-white/75 backdrop-blur-sm"
                  >
                    {genre}
                  </span>
                ))}
              </div>
            )}

            <div className="mt-8 flex flex-wrap gap-3">
              {trailer && (
                <a
                  href={trailer}
                  target="_blank"
                  rel="noreferrer"
                  className="border border-white/35 bg-black/15 px-7 py-4 font-light text-[10px] uppercase tracking-[.2em] text-white backdrop-blur-sm transition hover:border-white hover:bg-white/10"
                >
                  Watch trailer ↗
                </a>
              )}

              {!isUnreleasedMovie ? (
                <button
                  onClick={() => navigate(watchPath)}
                  className="bg-[#eeeae3] px-7 py-4 font-light text-[10px] uppercase tracking-[.2em] text-[#B47A4D] transition hover:bg-white hover:text-[#9B633B]"
                >
                  Watch now <span className="ml-2">→</span>
                </button>
              ) : (
                <span className="inline-flex items-center border border-[#D4A17B]/45 bg-[#D4A17B]/10 px-7 py-4 font-light text-[10px] uppercase tracking-[.2em] text-[#D4A17B]">
                  Coming soon
                </span>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* MAIN CONTENT */}
      <div className="mx-auto max-w-7xl space-y-24 px-5 py-16 sm:px-10 sm:py-20">

        {/* OVERVIEW + DETAILS */}
        <section className="grid gap-12 md:grid-cols-[minmax(0,1fr)_280px] md:gap-16">
          <div>
            <SectionHeading eyebrow="The story" title="Synopsis" />
            <p className="max-w-4xl text-sm leading-[2] text-[#aaa69e] sm:text-base">
              {overview || "An overview has not been added to this catalogue entry yet."}
            </p>
            {category === "anime" && media.metadataWarning && (
              <p className="mt-5 border-l-2 border-[#b89b68] pl-4 text-xs leading-relaxed text-[#b9aa91]">
                {media.metadataWarning}
              </p>
            )}
          </div>

          <aside className="border-t border-white/10 pt-6 md:border-l md:border-t-0 md:pl-8 md:pt-0">
            <Eyebrow>At a glance</Eyebrow>
            <dl className="mt-5 space-y-4">
              {[
                ["Release", releaseDate],
                ["Season", category === "anime" && media.season ? `${media.season} ${media.seasonYear || ""}`.trim() : null],
                ["Country", country],
                ["Language", media.language || media.original_language || (category === "anime" ? "Japanese" : null)],
                ["Source material", category === "anime" && media.source ? String(media.source).replaceAll("_", " ") : null],
                ["Network", category === "anime" ? null : network],
                ["Episodes", episodeCount],
                [category === "anime" ? "Episode length" : "Runtime", runtime ? `${runtime} min` : null],
              ]
                .filter(([, value]) => value)
                .map(([label, value]) => (
                  <div
                    key={label}
                    className="flex justify-between gap-4 border-b border-white/[.08] pb-3 text-xs"
                  >
                    <dt className="text-[#77716a]">{label}</dt>
                    <dd className="max-w-[65%] text-right leading-relaxed text-[#d5d1c9]">
                      {value}
                    </dd>
                  </div>
                ))}
            </dl>

            {studios.length > 0 && (
              <div className="mt-7">
                <Eyebrow>Production</Eyebrow>
                <p className="mt-3 text-xs leading-relaxed text-[#d5d1c9]">
                  {studios.join(" · ")}
                </p>
              </div>
            )}
          </aside>
        </section>

        {/* CAST / CHARACTERS */}
        {people.length > 0 && (
          <section>
            <SectionHeading
              eyebrow={category === "anime" ? "The characters" : "The performers"}
              title={category === "anime" ? "Characters & voice cast" : "Cast"}
              count={`${people.length} SHOWN`}
            />
            <div className="grid grid-cols-3 gap-x-4 gap-y-8 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8">
              {people.map((person, index) => (
                <PersonCard
                  key={person.id || `${person.name}-${index}`}
                  person={person}
                />
              ))}
            </div>
          </section>
        )}

        {/* CREW / STAFF */}
        {crew.length > 0 && (
          <section>
            <SectionHeading
              eyebrow="Behind the scenes"
              title={category === "anime" ? "Production staff" : "Directors & crew"}
              count={`${crew.length} SHOWN`}
            />
            <div className="grid grid-cols-3 gap-x-4 gap-y-8 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8">
              {crew.map((person, index) => (
                <PersonCard
                  key={person.id || `${person.name}-${index}`}
                  person={person}
                />
              ))}
            </div>
          </section>
        )}

        {/* EPISODES */}
        {(episodes.length > 0 || category === "anime") && (
          <section>
            <SectionHeading
              eyebrow="Continue the story"
              title={category === "anime" ? "Episode guide" : "Seasons & episodes"}
              count={`${episodes.length} LISTED`}
            />

            {category === "tv" && seasons.length > 0 && (
              <div className="mb-7 flex flex-wrap gap-2">
                <button
                  onClick={() => {
                    setSelectedSeason("all");
                    setShowAllEpisodes(false);
                  }}
                  className={`border px-4 py-2.5 font-light text-[12px] uppercase tracking-widest transition ${
                    selectedSeason === "all"
                      ? "border-[#eeeae3] bg-[#eeeae3] text-black"
                      : "border-white/15 text-white/55 hover:border-white/50 hover:text-white"
                  }`}
                >
                  All seasons
                </button>

                {seasons.map((season) => (
                  <button
                    key={season.id || season.number}
                    onClick={() => {
                      setSelectedSeason(String(season.number));
                      setShowAllEpisodes(false);
                    }}
                    className={`border px-4 py-2.5 font-light text-[12px] uppercase tracking-widest transition ${
                      selectedSeason === String(season.number)
                        ? "border-[#eeeae3] bg-[#eeeae3] text-black"
                        : "border-white/15 text-white/55 hover:border-white/50 hover:text-white"
                    }`}
                  >
                    {season.name || `Season ${season.number}`}
                  </button>
                ))}
              </div>
            )}

            {category === "anime" && media.episodeError && (
              <p className="mb-5 border border-white/10 px-4 py-3 text-xs leading-relaxed text-[#a39b8e]">
                Episode information is partially unavailable right now. The title details loaded successfully.
              </p>
            )}

            <div className="divide-y divide-white/[.08] border-y border-white/[.08]">
              {displayedEpisodes.map((episode, index) => {
                const number = getEpisodeNumber(episode, index);
                const image = getEpisodeImage(episode);
                const episodeTitle =
                  episode.name || episode.title || `Episode ${number}`;

                return (
                  <article
                    key={episode.id || episode.epId || `${number}-${index}`}
                    className="group grid gap-5 py-5 transition sm:grid-cols-[150px_minmax(0,1fr)] sm:gap-6"
                  >
                    <div className="relative aspect-video overflow-hidden rounded-sm bg-[#1d1d1b]">
                      {image ? (
                        <img
                          src={image}
                          alt=""
                          loading="lazy"
                          className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.04]"
                        />
                      ) : (
                        <div className="flex h-full items-center justify-center font-light text-[12px] tracking-widest text-[#777]">
                          EPISODE {number}
                        </div>
                      )}
                    </div>

                    <div className="flex min-w-0 flex-col justify-center">
                      <Eyebrow>
                        {category === "anime"
                          ? `EPISODE ${String(number).padStart(2, "0")}`
                          : `SEASON ${episode.season ?? 1} / EPISODE ${number}`}
                        {(episode.airdate || episode.air_date || episode.aired) &&
                          ` · ${episode.airdate || episode.air_date || episode.aired}`}
                      </Eyebrow>

                      <h3 className="mt-2 text-base font-medium text-[#e8e5df] transition group-hover:text-white">
                        {episodeTitle}
                      </h3>

                      <p className="mt-2 line-clamp-2 max-w-3xl text-xs leading-relaxed text-[#88837b]">
                        {cleanText(
                          episode.summary ||
                          episode.overview ||
                          episode.description ||
                          "Episode description unavailable."
                        )}
                      </p>
                    </div>
                  </article>
                );
              })}

              {displayedEpisodes.length === 0 && (
                <p className="py-10 text-sm text-[#88837b]">
                  {category === "anime"
                    ? "Miruro has not returned an episode list for this title yet."
                    : "No episodes are listed for this season."}
                </p>
              )}
            </div>

            {visibleEpisodes.length > 12 && (
              <button
                onClick={() => setShowAllEpisodes((value) => !value)}
                className="mt-6 border border-white/20 px-5 py-3 font-light text-[12px] uppercase tracking-widest text-white/65 transition hover:border-white/60 hover:text-white"
              >
                {showAllEpisodes
                  ? "Show fewer episodes ↑"
                  : `Show all ${visibleEpisodes.length} episodes ↓`}
              </button>
            )}
          </section>
        )}

        {/* RECOMMENDATIONS */}
        {recommendations.length > 0 && (
          <section>
            <SectionHeading
              eyebrow="Your next watch"
              title="You might also like"
              count={`${recommendations.length} TITLES`}
            />
            <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 md:grid-cols-5">
              {recommendations.map((item) => (
                <PosterCard
                  key={item.id}
                  item={item}
                  onClick={() => navigate(getMediaPath(item))}
                />
              ))}
            </div>
          </section>
        )}

        {/* RELATED ANIME */}
        {category === "anime" && related.length > 0 && (
          <section>
            <SectionHeading
              eyebrow="Connected stories"
              title="Related anime"
              count={`${related.length} TITLES`}
            />
            <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 md:grid-cols-5">
              {related.map((item) => (
                <PosterCard
                  key={item.id}
                  item={item}
                  onClick={() => navigate(getMediaPath(item))}
                />
              ))}
            </div>
          </section>
        )}

        {/* FOOTER */}
        <footer className="flex flex-wrap items-center justify-between gap-4 border-t border-white/10 pt-7">
          <p className="font-light text-[8px] uppercase tracking-[.22em] text-[#625d56]">
            AFTERFRAME · A story worth staying for
          </p>
          <button
            onClick={() => navigate("/")}
            className="font-light text-[8px] uppercase tracking-[.2em] text-[#827c73] transition hover:text-white"
          >
            Back to discovery ↑
          </button>
        </footer>
      </div>
    </main>
  );
};

export default MediaDetailsPage;
