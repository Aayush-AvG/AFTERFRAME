
import { useEffect, useMemo, useState } from "react";
import { getMediaDetails } from "@/services/media_router";
import { getTMDBImageUrl, getTMDBSeasonDetails } from "@/services/tmdb";
import { getMediaPath, navigate } from "@/utils/navigation";
import { AfterframeLoadingScene } from "@/components/AfterframeMediaScenes";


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

const getTitle = (media = {}) =>
  media.title?.english ||
  media.title?.userPreferred ||
  media.title?.romaji ||
  (typeof media.title === "string" ? media.title : null) ||
  media.name ||
  media.original_title ||
  media.original_name ||
  "Untitled";

const getPoster = (media = {}) =>
  media.poster ||
  media.coverImage?.extraLarge ||
  media.coverImage?.large ||
  media.coverImage?.medium ||
  tmdbImage(media.poster_path, "w500") ||
  media.image?.original ||
  media.image?.medium ||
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
  const date = media.release_date || media.first_air_date || media.releaseDate || media.startDate?.year;
  return date ? String(date).slice(0, 4) : "";
};

const getDisplayNames = (media = {}) => {
  const locale = typeof navigator !== "undefined" ? navigator.language || "en" : "en";
  const languageNames = typeof Intl !== "undefined" && Intl.DisplayNames
    ? new Intl.DisplayNames([locale], { type: "language" })
    : null;
  const regionNames = typeof Intl !== "undefined" && Intl.DisplayNames
    ? new Intl.DisplayNames([locale], { type: "region" })
    : null;

  let language = null;
  if (media.original_language) {
    try { language = languageNames?.of(media.original_language) || media.original_language.toUpperCase(); }
    catch { language = String(media.original_language).toUpperCase(); }
  }

  const countryCodes = [
    ...asArray(media.origin_country),
    ...(media.countryOfOrigin ? [media.countryOfOrigin] : []),
  ];
  const country = countryCodes.map((code) => {
    try { return regionNames?.of(code) || code; }
    catch { return code; }
  }).filter(Boolean).join(", ") || null;

  if (!language && media.countryOfOrigin === "JP") language = "Japanese";
  return { country, language };
};


const getRating = (media = {}, category) => {
  if (Number(media.vote_average) > 0) {
    return `${Number(media.vote_average).toFixed(1)} / 10`;
  }
  if (category === "anime" && Number(media.averageScore) > 0) {
    return `${Math.round(Number(media.averageScore))} / 100`;
  }
  return null;
};

const getPersonName = (person) =>
  typeof person?.name === "string"
    ? person.name
    : person?.name?.full || person?.name?.userPreferred || person?.name?.native || "Unknown";

const getPeople = (media, category) => {
  if (category === "anime") {
    return asArray(media.characters).slice(0, 24).map((person) => {
      const voiceActors = asArray(person.voiceActors);
      const japaneseVoiceActor = voiceActors.find((actor) =>
        String(actor.language || actor.languageV2 || "").toUpperCase().includes("JAPANESE")
      );
      const englishVoiceActor = voiceActors.find((actor) =>
        String(actor.language || actor.languageV2 || "").toUpperCase().includes("ENGLISH")
      );
      const voiceLabels = [
        japaneseVoiceActor ? `JP · ${getPersonName(japaneseVoiceActor)}` : null,
        englishVoiceActor ? `EN · ${getPersonName(englishVoiceActor)}` : null,
      ].filter(Boolean);
      return {
        id: person.id,
        name: getPersonName(person),
        role: person.role || "Character",
        image: person.image?.large || person.image?.medium || null,
        secondary: voiceLabels.join(" / ") || person.role || "Character",
      };
    });
  }

  return asArray(media.cast).slice(0, 16).map((person) => ({
    id: person.id,
    name: person.name || "Unknown",
    role: person.character || person.roles?.map((role) => role.character).filter(Boolean).join(" / ") || "Cast",
    image: tmdbImage(person.profile_path, "w185"),
    secondary: person.character || person.roles?.map((role) => role.character).filter(Boolean).join(" / ") || "Cast",
  }));
};

const getCrew = (media, category) => {
  if (category === "anime") {
    return asArray(media.staff).slice(0, 24).map((person) => ({
      id: person.id,
      name: getPersonName(person),
      role: person.role || "Production staff",
      image: person.image?.large || person.image?.medium || null,
      secondary: person.role || "Production staff",
    }));
  }

  const entries = [
    ...asArray(media.directors).map((person) => ({ ...person, role: person.job || "Director" })),
    ...asArray(media.producers).map((person) => ({ ...person, role: person.job || "Producer" })),
    ...asArray(media.writers).map((person) => ({ ...person, role: person.job || "Writer" })),
    ...asArray(media.creators).map((person) => ({ ...person, role: "Creator" })),
    ...asArray(media.crew).map((entry) => ({
      ...(entry.person || entry),
      role: entry.job || entry.type || entry.department || "Crew",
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
      image: tmdbImage(person.profile_path, "w185"),
      secondary: person.role || "Crew",
    }));
};

const getTrailerUrl = (media) => {
  const video = asArray(media.videos).find(
    (item) => item.key && item.site?.toLowerCase() === "youtube" && /trailer/i.test(item.type || "")
  );
  return video ? `https://www.youtube.com/watch?v=${video.key}` : null;
};

const getEpisodeNumber = (episode, index) =>
  episode.episode_number ?? episode.number ?? episode.episode ?? index + 1;

const getEpisodeImage = (episode) =>
  episode.image?.original ||
  episode.image?.large ||
  episode.image?.medium ||
  episode.thumbnail ||
  tmdbImage(episode.still_path, "w300");

const getRecommendationTitle = (item) =>
  item.title?.english ||
  item.title?.userPreferred ||
  item.title?.romaji ||
  (typeof item.title === "string" ? item.title : null) ||
  item.name ||
  item.original_title ||
  item.original_name ||
  "Untitled";

// --------------------------------------------------
// UI COMPONENTS
// --------------------------------------------------

const Eyebrow = ({ children }) => (
  <p className="font-mono text-[9px] uppercase tracking-[.28em] text-[#827c73]">
    {children}
  </p>
);

const SectionHeading = ({ eyebrow, title, count }) => (
  <div className="af-detail-section-heading mb-7 flex items-end justify-between gap-4">
    <div>
      <Eyebrow>{eyebrow}</Eyebrow>
      <h2 className="mt-2 text-2xl font-semibold tracking-[-.045em] text-[#eeeae3] sm:text-3xl">
        {title}
      </h2>
    </div>
    {count != null && (
      <span className="pb-1 font-mono text-[9px] tracking-widest text-[#77716a]">
        {count}
      </span>
    )}
  </div>
);

const PersonCard = ({ person }) => (
  <article className="af-person-card min-w-0">
    <div className="af-person-art aspect-[3/4] overflow-hidden rounded-sm bg-[#1d1d1b]">
      {person.image ? (
        <img
          src={person.image}
          alt={person.name}
          loading="lazy"
          className="h-full w-full object-cover transition duration-500 hover:scale-[1.04]"
        />
      ) : (
        <div className="flex h-full items-center justify-center font-mono text-[9px] tracking-widest text-[#777]">
          NO IMAGE
        </div>
      )}
    </div>
    <p className="af-person-name mt-3 truncate text-xs font-medium text-[#e8e5df]">
      {person.name}
    </p>
    <p className="af-person-role mt-1 line-clamp-2 text-[10px] leading-relaxed text-[#77716a]">
      {person.secondary || person.role}
    </p>
  </article>
);

const PosterCard = ({ item, onClick }) => (
  <button onClick={onClick} className="af-related-card group min-w-0 text-left">
    <div className="af-related-art relative aspect-[2/3] overflow-hidden rounded-sm bg-[#1d1d1b]">
      {item.poster ? (
        <img
          src={item.poster}
          alt={item.title}
          loading="lazy"
          className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.045] group-hover:opacity-70"
        />
      ) : (
        <div className="flex h-full items-center justify-center font-mono text-[9px] text-[#777]">
          NO POSTER
        </div>
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-black/50 to-transparent opacity-0 transition group-hover:opacity-100" />
    </div>
    <p className="mt-3 line-clamp-2 text-xs leading-relaxed text-[#e8e5df] transition group-hover:text-white">
      {item.title}
    </p>
    {item.subtitle && (
      <p className="mt-1 font-mono text-[8px] uppercase tracking-widest text-[#77716a]">
        {item.subtitle}
      </p>
    )}
  </button>
);

const LoadingPage = () => (
  <main className="af-details-loading" aria-busy="true" role="status">
    <AfterframeLoadingScene
      variant="detail"
      className="af-details-loading-scene"
      label="Opening the title file"
      detail="Gathering the artwork, credits and story notes."
    />

    <div className="af-details-loading-shell">
      <div className="af-details-skeleton-topline">
        <span className="af-details-skeleton-bar af-details-skeleton-brand" />
        <span className="af-details-skeleton-bar af-details-skeleton-short" />
      </div>

      <section className="af-details-skeleton-hero">
        <div className="af-details-skeleton-poster" />

        <div className="af-details-skeleton-copy">
          <span className="af-details-skeleton-bar af-details-skeleton-kicker" />
          <span className="af-details-skeleton-bar af-details-skeleton-title" />
          <span className="af-details-skeleton-bar af-details-skeleton-title af-details-skeleton-title-short" />
          <span className="af-details-skeleton-bar af-details-skeleton-subtitle" />

          <div className="af-details-skeleton-tags">
            <span className="af-details-skeleton-bar" />
            <span className="af-details-skeleton-bar" />
            <span className="af-details-skeleton-bar" />
            <span className="af-details-skeleton-bar" />
          </div>

          <div className="af-details-skeleton-actions">
            <span className="af-details-skeleton-bar af-details-skeleton-action" />
            <span className="af-details-skeleton-bar af-details-skeleton-action" />
          </div>
        </div>

        <aside className="af-details-skeleton-side">
          <span className="af-details-skeleton-bar af-details-skeleton-side-heading" />
          <span className="af-details-skeleton-bar" />
          <span className="af-details-skeleton-bar" />
          <span className="af-details-skeleton-bar" />
          <span className="af-details-skeleton-bar" />
          <span className="af-details-skeleton-bar af-details-skeleton-side-last" />
        </aside>
      </section>

      <section className="af-details-skeleton-overview">
        <div className="af-details-skeleton-overview-copy">
          <span className="af-details-skeleton-bar af-details-skeleton-section-title" />
          <span className="af-details-skeleton-bar" />
          <span className="af-details-skeleton-bar" />
          <span className="af-details-skeleton-bar" />
          <span className="af-details-skeleton-bar af-details-skeleton-overview-short" />
        </div>

        <div className="af-details-skeleton-stats">
          <span className="af-details-skeleton-bar af-details-skeleton-section-title" />

          <div className="af-details-skeleton-stat-grid">
            {Array.from({ length: 4 }, (_, index) => (
              <div className="af-details-skeleton-stat" key={index}>
                <span className="af-details-skeleton-bar" />
                <span className="af-details-skeleton-bar" />
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="af-details-skeleton-section">
        <div className="af-details-skeleton-section-heading">
          <span className="af-details-skeleton-bar af-details-skeleton-section-title" />
          <span className="af-details-skeleton-bar af-details-skeleton-short" />
        </div>

        <div className="af-details-skeleton-person-grid">
          {Array.from({ length: 6 }, (_, index) => (
            <div className="af-details-skeleton-person-card" key={index}>
              <span className="af-details-skeleton-bar af-details-skeleton-person-art" />
              <span className="af-details-skeleton-bar af-details-skeleton-person-line" />
              <span className="af-details-skeleton-bar af-details-skeleton-person-line-short" />
            </div>
          ))}
        </div>
      </section>

      <section className="af-details-skeleton-section af-details-skeleton-episodes">
        <div className="af-details-skeleton-section-heading">
          <span className="af-details-skeleton-bar af-details-skeleton-section-title" />
          <span className="af-details-skeleton-bar af-details-skeleton-short" />
        </div>

        <div className="af-details-skeleton-episode-grid">
          {Array.from({ length: 3 }, (_, index) => (
            <div className="af-details-skeleton-episode" key={index}>
              <span className="af-details-skeleton-bar af-details-skeleton-episode-art" />
              <div>
                <span className="af-details-skeleton-bar" />
                <span className="af-details-skeleton-bar" />
                <span className="af-details-skeleton-bar" />
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  </main>
);

// --------------------------------------------------
// MAIN PAGE
// --------------------------------------------------

const MediaDetailsPage = ({ category, id }) => {
  
  const [media, setMedia] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedSeason, setSelectedSeason] = useState("");
  const [seasonEpisodes, setSeasonEpisodes] = useState([]);
  const [seasonLoading, setSeasonLoading] = useState(false);
  const [seasonError, setSeasonError] = useState("");
  const [showAllEpisodes, setShowAllEpisodes] = useState(false);

  // TMDB owns films and live-action series. AniList owns anime metadata;
  // Miruro contributes only provider-specific episode IDs for playback.
  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    const loadDetails = async () => {
      setLoading(true);
      setError("");
      setMedia(null);
      setSelectedSeason("");
      setSeasonEpisodes([]);
      setSeasonError("");
      setShowAllEpisodes(false);

      try {
        if (!id) throw new Error("No media ID was provided.");

        const data =
          await getMediaDetails({
            provider: category === "movie" ? "tmdb-movie" : category === "tv" ? "tmdb-tv" : "anilist",
            providerId: id,
          }, { signal: controller.signal });

        if (!active) return;

        if (!data || typeof data !== "object") {
          throw new Error("The provider returned an invalid title.");
        }

        const episodeGuide = asArray(data.episodeGuide);
        const seasons = asArray(data.seasons);
        const firstSeason = seasons
          .filter((season) => Number.isInteger(Number(season.season_number ?? season.number)))
          .sort((a, b) => Number(a.season_number ?? a.number) - Number(b.season_number ?? b.number))
          .find((season) => Number(season.season_number ?? season.number) > 0)
          || seasons.find((season) => Number.isInteger(Number(season.season_number ?? season.number)));
        const firstSeasonNumber = firstSeason ? String(firstSeason.season_number ?? firstSeason.number) : "";

        setMedia({
          ...data,
          id: String(data.id ?? id),
          tmdbId: String(data.tmdbId || data.sourceId || (category !== "anime" ? data.id : "") || ""),
          providerId: String(data.providerId ?? id),
          category,
          episodeGuide,
          episodes: [],
          totalEpisodes:
            data.number_of_episodes ||
            (category === "anime" ? data.totalEpisodes || data.episodeCount : null) ||
            null,
        });
        setSelectedSeason(firstSeasonNumber);

      } catch (err) {
        if (!active || err?.name === "AbortError") return;
        console.error(`[${category} details]`, err);
        setError(err?.message || "We couldn't load this title.");
      } finally {
        if (active) setLoading(false);
      }
    };

    loadDetails();

    return () => {
      active = false;
      controller.abort();
    };
  }, [category, id]);

  const isEpisodicTitle =
  category === "tv" ||
  (
    category === "anime" &&
    String(media?.format || media?.media_type || "").toLowerCase() !== "movie"
  );

  useEffect(() => {
    if (!media || category === "anime" || !isEpisodicTitle || !selectedSeason || !media.tmdbId) {
      setSeasonEpisodes([]);
      setSeasonError("");
      setSeasonLoading(false);
      return undefined;
    }

    const controller = new AbortController();
    let active = true;
    setSeasonLoading(true);
    setSeasonError("");
    setSeasonEpisodes([]);

    const loadSeason = async () => {
      try {
        const season = await getTMDBSeasonDetails(media.tmdbId, Number(selectedSeason), {
          signal: controller.signal,
        });
        if (!active) return;

        const seasonNumber = Number(season.season_number ?? selectedSeason);
        const guideBySeasonAndNumber = new Map(
          asArray(media.episodeGuide).map((episode) => [
            `${Number(episode.season) || 1}:${Number(episode.number)}`,
            episode,
          ])
        );
        const guideByNumber = new Map(
          asArray(media.episodeGuide).map((episode) => [Number(episode.number), episode])
        );
        const globalEpisodeOffset = asArray(media.seasons)
          .filter((entry) => Number(entry.season_number ?? entry.number) > 0 && Number(entry.season_number ?? entry.number) < seasonNumber)
          .reduce((total, entry) => total + (Number(entry.episode_count) || 0), 0);

        const mergedEpisodes = asArray(season.episodes).map((episode) => {
          const number = Number(episode.episode_number ?? episode.number);
          const guideEntry =
            guideBySeasonAndNumber.get(`${seasonNumber}:${number}`) ||
            guideByNumber.get(globalEpisodeOffset + number) ||
            (seasonNumber === 1 ? guideByNumber.get(number) : null);
          return {
            ...episode,
            number,
            season: seasonNumber,
            watchProviderEpisodeId: guideEntry?.id || null,
            availableAudio: guideEntry?.availableAudio || [],
            availableProviders: guideEntry?.availableProviders || [],
          };
        }).filter((episode) => episode.number > 0);

        setSeasonEpisodes(mergedEpisodes);
      } catch (requestError) {
        if (active && requestError?.name !== "AbortError") {
          setSeasonError(requestError?.message || "TMDB could not load this season.");
        }
      } finally {
        if (active) setSeasonLoading(false);
      }
    };

    loadSeason();
    return () => {
      active = false;
      controller.abort();
    };
  }, [media, category, isEpisodicTitle, selectedSeason]);

  const people = useMemo(() => media ? getPeople(media, category) : [], [media, category]);
  const crew = useMemo(() => media ? getCrew(media, category) : [], [media, category]);

  const seasons = useMemo(
    () => asArray(media?.seasons).filter((season) => season.season_number != null || season.number != null),
    [media]
  );

  // Live-action episodes are loaded lazily from a TMDB season.
  // Anime episode/provider IDs come from Miruro and stay separate from AniList metadata.
  const episodes = category === "anime" ? asArray(media?.episodeGuide) : seasonEpisodes;

  const recommendations = useMemo(() => {
    return asArray(media?.recommendations)
      .map((entry) => {
        const providerId = entry.providerId ?? entry.id;
        return {
          id: providerId,
          providerId,
          category: category === "anime"
            ? "anime"
            : entry.media_type || media.media_type || (media.format === "movie" ? "movie" : "tv"),
          title: getRecommendationTitle(entry),
          poster: category === "anime"
            ? entry.coverImage?.extraLarge || entry.coverImage?.large || entry.coverImage?.medium || null
            : tmdbImage(entry.poster_path, "w342"),
        };
      })
      .filter((entry) => entry.id != null && entry.title !== "Untitled")
      .slice(0, 10);
  }, [media, category]);



  if (loading) return <LoadingPage />;

  if (error || !media) {
    return (
      <main className="af-details-error flex min-h-svh flex-col items-center justify-center bg-[#090909] px-6 text-center text-[#eee]">
        <h1 className="mt-5 text-3xl font-semibold tracking-tight">
          This story isn't available.
        </h1>
        <p className="mt-3 max-w-md text-sm leading-relaxed text-[#88837b]">
          {error || "We couldn't find this title."}
        </p>
        <div className="mt-8 flex gap-3">
          <button
            onClick={() => window.location.reload()}
            className="border border-white/25 px-5 py-3 font-mono text-[10px] uppercase tracking-widest transition hover:bg-white hover:text-black"
          >
            Try again
          </button>
          <button
            onClick={() => navigate("/")}
            className="border border-white/25 px-5 py-3 font-mono text-[10px] uppercase tracking-widest transition hover:bg-white hover:text-black"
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
  const rating = getRating(media, category);
  const trailer = getTrailerUrl(media);

  const episodeCount = media.number_of_episodes || media.totalEpisodes || media.episodeCount || null;

  const visibleEpisodes = episodes;

  const displayedEpisodes = showAllEpisodes
    ? visibleEpisodes
    : visibleEpisodes.slice(0, 12);

  const studios = category === "anime"
    ? asArray(media.studios).map((studio) => typeof studio === "string" ? studio : studio?.name).filter(Boolean)
    : asArray(media.production_companies).map((studio) => typeof studio === "string" ? studio : studio?.name).filter(Boolean);

  const formatLabel =
    category === "anime"
      ? String(media.format || "").toLowerCase() === "movie"
        ? "ANIME FILM"
        : "ANIME SERIES"
      : category === "movie"
        ? "FEATURE FILM"
        : "TELEVISION SERIES";

  const runtime = media.runtime || media.duration || media.episode_run_time?.[0] || null;

  const releaseDate = media.release_date || media.first_air_date || media.releaseDate || null;

  const movieStatus = String(media.status || "").toLowerCase();
  const hasFutureReleaseDate =
    releaseDate &&
    /^\d{4}-\d{2}-\d{2}/.test(String(releaseDate)) &&
    String(releaseDate).slice(0, 10) > new Date().toISOString().slice(0, 10);
  const isUnreleasedMovie =
    category === "movie" &&
    (hasFutureReleaseDate || (movieStatus && movieStatus !== "released"));

  const { country, language } = getDisplayNames(media);

  const network = media.networks?.map((item) => item.name).filter(Boolean).join(", ") || null;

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

  const watchPath = `/watch/${category}/${encodeURIComponent(id)}`;

  // --------------------------------------------------
  // RENDER
  // --------------------------------------------------

  return (
    <main className="af-details-page min-h-svh overflow-hidden bg-[#090909] text-[#eee]" data-category={category}>
      {/* The primary archive navigation is shared with every non-player route. */}
      <div className="af-details-context">
        <button type="button" onClick={() => navigate(category === "movie" ? "/movies" : category === "tv" ? "/tv" : "/anime")}>
          <span aria-hidden="true">←</span> Back to {category === "movie" ? "films" : category === "tv" ? "series" : "anime"}
        </button>
        <button type="button" className="af-details-share" onClick={handleShare}>Share <span aria-hidden="true">↗</span></button>
      </div>

      {/* CINEMATIC HERO */}
      <section className="af-details-hero relative isolate flex min-h-[82svh] items-end overflow-hidden px-5 pb-12 pt-28 sm:px-10 sm:pb-16">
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

        <div className="af-details-hero-grid mx-auto grid w-full max-w-7xl items-end gap-8 md:grid-cols-[220px_minmax(0,1fr)] md:gap-12 lg:grid-cols-[260px_minmax(0,1fr)]">

          {/* POSTER */}
          <div className="af-details-poster hidden md:block">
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
          <div className="af-details-info max-w-4xl">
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

            <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-3 font-mono text-[9px] uppercase tracking-[.15em] text-white/65">
              {rating && <span className="text-[#e8d4a4]">★ {rating}</span>}
              {runtime && (
                <span>{category === "anime" ? `${runtime} MIN / EP` : `${runtime} MIN`}</span>
              )}
              {episodeCount && <span>{episodeCount} EPISODES</span>}
              {media.format && category === "anime" && (
                <span>{String(media.format).replaceAll("_", " ")}</span>
              )}
             
            </div>

            {genres.length > 0 && (
              <div className="mt-6 flex flex-wrap gap-2">
                {genres.map((genre) => (
                  <span
                    key={genre}
                    className="border border-white/20 bg-black/10 px-3 py-1.5 font-mono text-[8px] uppercase tracking-widest text-white/75 backdrop-blur-sm"
                  >
                    {genre}
                  </span>
                ))}
              </div>
            )}

            <div className="af-details-actions mt-8 flex flex-wrap gap-3">
              {trailer && (
                <a
                  href={trailer}
                  target="_blank"
                  rel="noreferrer"
                  className="border border-white/35 bg-black/15 px-7 py-4 font-mono text-[10px] uppercase tracking-[.2em] text-white backdrop-blur-sm transition hover:border-white hover:bg-white/10"
                >
                  Watch trailer ↗
                </a>
              )}

              {!isUnreleasedMovie ? (
               <>
 {!isUnreleasedMovie ? (
  <button
    type="button"
    onClick={() => navigate(watchPath)}
    className="bg-[#eeeae3] px-7 py-4 font-mono text-[10px] uppercase tracking-[.2em] text-[#B47A4D] transition hover:bg-white hover:text-[#9B633B]"
  >
    Watch now <span className="ml-2">→</span>
  </button>
) : (
  <span className="inline-flex items-center border border-[#D4A17B]/45 bg-[#D4A17B]/10 px-7 py-4 font-mono text-[10px] uppercase tracking-[.2em] text-[#D4A17B]">
    Coming soon
  </span>
)}

  <button
    type="button"
    className="af-download-detail-action"
    onClick={() => setDownloadDialogOpen(true)}
    aria-haspopup="dialog"
    aria-label={`Download ${title} for offline viewing`}
  >
    <span aria-hidden="true">↓</span> Download
  </button>
</>
              ) : (
                <span className="inline-flex items-center border border-[#D4A17B]/45 bg-[#D4A17B]/10 px-7 py-4 font-mono text-[10px] uppercase tracking-[.2em] text-[#D4A17B]">
                  Coming soon
                </span>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* MAIN CONTENT */}
      <div className="af-details-content mx-auto max-w-7xl space-y-24 px-5 py-16 sm:px-10 sm:py-20">

        {/* OVERVIEW + DETAILS */}
        <section className="grid gap-12 md:grid-cols-[minmax(0,1fr)_280px] md:gap-16">
          <div>
            <SectionHeading eyebrow="The story" title="Synopsis" />
            <p className="max-w-4xl text-sm leading-[2] text-[#aaa69e] sm:text-base">
              {overview || "An overview has not been added to this catalogue entry yet."}
            </p>

          </div>

          <aside className="border-t border-white/10 pt-6 md:border-l md:border-t-0 md:pl-8 md:pt-0">
            <Eyebrow>At a glance</Eyebrow>
            <dl className="mt-5 space-y-4">
              {[
                ["Release", releaseDate],
                ["Country", country],
                ["Language", language],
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
              eyebrow={category === "anime" ? "Behind the animation" : "Behind the scenes"}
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
        {(episodes.length > 0 || (isEpisodicTitle && (seasons.length > 0 || seasonLoading))) && (
          <section>
            <SectionHeading
              eyebrow="Continue the story"
              title={category === "anime" ? "Episode guide" : "Seasons & episodes"}
              count={seasonLoading ? "LOADING" : `${episodes.length} LISTED`}
            />

            {isEpisodicTitle && seasons.length > 0 && (
              <div className="mb-7 flex flex-wrap gap-2">
                {seasons.map((season) => {
                  const seasonNumber = String(season.season_number ?? season.number);
                  return (
                    <button
                      key={season.id || seasonNumber}
                      onClick={() => {
                        setSelectedSeason(seasonNumber);
                        setShowAllEpisodes(false);
                      }}
                      className={`border px-4 py-2.5 font-mono text-[9px] uppercase tracking-widest transition ${
                        selectedSeason === seasonNumber
                          ? "border-[#eeeae3] bg-[#eeeae3] text-black"
                          : "border-white/15 text-white/55 hover:border-white/50 hover:text-white"
                      }`}
                    >
                      {season.name || `Season ${seasonNumber}`}
                    </button>
                  );
                })}
              </div>
            )}

            {seasonLoading && (
              <p className="mb-5 text-sm text-[#aaa69e]" role="status">Opening this season’s episode guide…</p>
            )}
            {seasonError && !seasonLoading && (
              <p className="mb-5 border border-white/10 px-4 py-3 text-xs leading-relaxed text-[#a39b8e]">
                {seasonError}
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
                        <div className="flex h-full items-center justify-center font-mono text-[9px] tracking-widest text-[#777]">
                          EPISODE {number}
                        </div>
                      )}
                    </div>

                    <div className="flex min-w-0 flex-col justify-center">
                      <Eyebrow>
                        {category === "anime"
                          ? `EPISODE ${String(number).padStart(2, "0")}`
                          : `SEASON ${episode.season ?? 1} / EPISODE ${number}`}
                        {episode.air_date && ` · ${episode.air_date}`}
                      </Eyebrow>

                      <h3 className="mt-2 text-base font-medium text-[#e8e5df] transition group-hover:text-white">
                        {episodeTitle}
                      </h3>

                      <p className="mt-2 line-clamp-2 max-w-3xl text-xs leading-relaxed text-[#88837b]">
                        {cleanText(
                          episode.overview ||
                          "Episode description unavailable."
                        )}
                      </p>
                    </div>
                  </article>
                );
              })}

              {displayedEpisodes.length === 0 && (
                <p className="py-10 text-sm text-[#88837b]">
                  {seasonLoading
                    ? "Loading this season…"
                    : category === "anime"
                      ? "Miruro has not returned an episode list for this title yet."
                      : "TMDB has not listed episodes for this season yet."}
                </p>
              )}
            </div>

            {visibleEpisodes.length > 12 && (
              <button
                onClick={() => setShowAllEpisodes((value) => !value)}
                className="mt-6 border border-white/20 px-5 py-3 font-mono text-[9px] uppercase tracking-widest text-white/65 transition hover:border-white/60 hover:text-white"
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

       
      </div>

    

    </main>
  );
};

export default MediaDetailsPage;
