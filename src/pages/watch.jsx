
import { useEffect, useMemo, useState } from "react";
import EmbedPlayer from "@/components/player/embedPlayer";
import VidPlayer from "@/components/player/vidPlayer";
import { getAnimeWatchSources } from "@/services/anime_api";
import { getMediaDetails } from "@/services/media_router";
import { getTMDBSeasonDetails } from "@/services/tmdb";
import { getMediaStreamOptions } from "@/services/streaming/stream_resolver";
import { navigate } from "@/utils/navigation";

const PROVIDERS = {
  movie: "tmdb-movie",
  tv: "tmdb-tv",
  anime: "anilist",
};

const getDisplayTitle = (media) => {
  if (typeof media?.title === "string") return media.title;

  return (
    media?.title?.english ||
    media?.title?.userPreferred ||
    media?.title?.romaji ||
    media?.name ||
    media?.original_title ||
    "Untitled"
  );
};

export default function WatchPage({ id, category, onOpenSearch }) {
  const [media, setMedia] = useState(null);
  const [tmdbId, setTmdbId] = useState(null);

  const [selectedStream, setSelectedStream] = useState(null);
  const [embed, setEmbed] = useState(null);
  const [diagnostics, setDiagnostics] = useState(null);

  const [selectedSeason, setSelectedSeason] = useState("");
  const [selectedEpisode, setSelectedEpisode] = useState("");
  const [seasonEpisodes, setSeasonEpisodes] = useState([]);
  const [seasonLoading, setSeasonLoading] = useState(false);

  const [selectedAnimeEpisode, setSelectedAnimeEpisode] = useState("");
  const [animeSources, setAnimeSources] = useState([]);
  const [selectedAnimeSource, setSelectedAnimeSource] = useState("");
  const [animeAudio, setAnimeAudio] = useState("sub");
  const [animeServer, setAnimeServer] = useState("");

  const [loading, setLoading] = useState(true);
  const [playbackLoading, setPlaybackLoading] = useState(false);
  const [error, setError] = useState("");

  const provider = PROVIDERS[category];
  const detailsPath = `/${category}/${encodeURIComponent(id)}`;
  const title = getDisplayTitle(media);

  // Load title metadata.
  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    const load = async () => {
      setLoading(true);
      setError("");
      setMedia(null);
      setTmdbId(null);

      setSelectedSeason("");
      setSelectedEpisode("");
      setSeasonEpisodes([]);
      setSeasonLoading(false);

      setSelectedAnimeEpisode("");
      setAnimeSources([]);
      setSelectedAnimeSource("");
      setAnimeAudio("sub");
      setAnimeServer("");

      setSelectedStream(null);
      setEmbed(null);
      setDiagnostics(null);

      try {
        if (!provider) {
          throw new Error("This media type is not supported yet.");
        }

        const details = await getMediaDetails(
          { provider, providerId: id },
          { signal: controller.signal }
        );

        if (!active) return;

        if (!details || typeof details !== "object") {
          throw new Error("The media provider returned invalid title data.");
        }

        setMedia(details);

        if (category === "anime") {
          const firstEpisode =
            details.episodes?.find((episode) => episode.audio === "sub") ||
            details.episodes?.[0];

          if (firstEpisode?.id != null) {
            setSelectedAnimeEpisode(String(firstEpisode.id));
            setAnimeAudio(firstEpisode.audio || "sub");
            setAnimeServer(firstEpisode.provider || "");
          }
        }

        if (category === "tv") {
          const resolvedId = String(
            details.tmdbId ||
            details.sourceId ||
            details.id ||
            id
          );

          setTmdbId(resolvedId);

          const seasons = (details.seasons ?? [])
            .filter((season) =>
              Number.isInteger(
                Number(season.season_number ?? season.number)
              )
            )
            .sort(
              (a, b) =>
                Number(a.season_number ?? a.number) -
                Number(b.season_number ?? b.number)
            );

          const firstSeason =
            seasons.find(
              (season) =>
                Number(season.season_number ?? season.number) > 0
            ) || seasons[0];

          if (firstSeason) {
            setSelectedSeason(
              String(firstSeason.season_number ?? firstSeason.number)
            );
          }
        }
      } catch (requestError) {
        if (active && requestError?.name !== "AbortError") {
          setError(
            requestError.message || "Unable to load this title."
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    load();

    return () => {
      active = false;
      controller.abort();
    };
  }, [id, category, provider]);

  const seasons = useMemo(
    () =>
      (media?.seasons ?? [])
        .filter((season) =>
          Number.isInteger(
            Number(season.season_number ?? season.number)
          )
        )
        .sort(
          (a, b) =>
            Number(a.season_number ?? a.number) -
            Number(b.season_number ?? b.number)
        ),
    [media]
  );

  const episodes = seasonEpisodes;

  // Load the selected TMDB season.
  useEffect(() => {
    if (
      category !== "tv" ||
      !media ||
      loading ||
      !tmdbId ||
      !selectedSeason
    ) {
      setSeasonEpisodes([]);
      setSeasonLoading(false);
      return undefined;
    }

    const controller = new AbortController();
    let active = true;

    setSeasonLoading(true);
    setSeasonEpisodes([]);
    setSelectedEpisode("");
    setDiagnostics(null);

    const loadSeason = async () => {
      try {
        const season = await getTMDBSeasonDetails(
          tmdbId,
          Number(selectedSeason),
          { signal: controller.signal }
        );

        if (!active) return;

        const nextEpisodes = (season.episodes || [])
          .filter(
            (episode) =>
              Number(episode.episode_number ?? episode.number) > 0
          )
          .sort(
            (a, b) =>
              Number(a.episode_number ?? a.number) -
              Number(b.episode_number ?? b.number)
          );

        setSeasonEpisodes(nextEpisodes);

        const firstEpisode = nextEpisodes[0];

        if (firstEpisode) {
          setSelectedEpisode(
            String(
              firstEpisode.episode_number ?? firstEpisode.number
            )
          );
        } else {
          setDiagnostics({
            status: "no-episodes-in-season",
            message:
              "TMDB has no playable episode listing for this season.",
          });
        }
      } catch (requestError) {
        if (
          active &&
          requestError?.name !== "AbortError"
        ) {
          setDiagnostics({
            status: "season-load-error",
            message:
              requestError.message ||
              "TMDB could not load the selected season.",
          });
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
  }, [category, media, loading, tmdbId, selectedSeason]);

  // Anime episode and server choices.
  const animeEpisodes = useMemo(
    () =>
      (media?.episodes || []).filter(
        (episode) =>
          episode.audio === animeAudio &&
          (!animeServer || episode.provider === animeServer)
      ),
    [media, animeAudio, animeServer]
  );

  const animeProviders = useMemo(
    () => [
      ...new Set(
        (media?.episodes || [])
          .filter((episode) => episode.audio === animeAudio)
          .map((episode) => episode.provider)
          .filter(Boolean)
      ),
    ],
    [media, animeAudio]
  );

  // Resolve anime playback sources through Miruro.
  useEffect(() => {
    if (
      category !== "anime" ||
      !media ||
      loading ||
      !selectedAnimeEpisode
    ) {
      return undefined;
    }

    const controller = new AbortController();
    let active = true;

    const resolveAnimePlayback = async () => {
      setPlaybackLoading(true);
      setAnimeSources([]);
      setSelectedAnimeSource("");
      setEmbed(null);
      setDiagnostics(null);

      try {
        const result = await getAnimeWatchSources(
          selectedAnimeEpisode,
          { signal: controller.signal }
        );

        if (!active) return;

        const sources = Array.isArray(result?.sources)
          ? result.sources
          : [];

        setAnimeSources(sources);

        // Keep the provider's returned order.
        // Do not filter sources using download-specific logic.
        const preferredSource = sources[0] || null;

        setSelectedAnimeSource(
          preferredSource?.id != null
            ? String(preferredSource.id)
            : ""
        );

        setDiagnostics(
          sources.length
            ? null
            : {
                status: "no-anime-sources",
                message:
                  "The API did not return playable sources for this episode and audio selection.",
              }
        );
      } catch (requestError) {
        if (
          active &&
          requestError?.name !== "AbortError"
        ) {
          setDiagnostics({
            status: "anime-playback-error",
            message:
              requestError.message ||
              "Unable to resolve this episode.",
          });
        }
      } finally {
        if (active) setPlaybackLoading(false);
      }
    };

    resolveAnimePlayback();

    return () => {
      active = false;
      controller.abort();
    };
  }, [
    category,
    media,
    loading,
    selectedAnimeEpisode,
    animeAudio,
    animeServer,
  ]);

  // Resolve movie and live-action TV playback.
  useEffect(() => {
    if (!media || loading || category === "anime") {
      return undefined;
    }

    if (
      category === "tv" &&
      (seasonLoading || !selectedEpisode)
    ) {
      return undefined;
    }

    const controller = new AbortController();
    let active = true;

    const loadPlayback = async () => {
      setPlaybackLoading(true);
      setEmbed(null);
      setSelectedStream(null);
      setDiagnostics(null);

      try {
        const result = await getMediaStreamOptions(media, {
          signal: controller.signal,
          tmdbId:
            tmdbId ||
            media.tmdbId ||
            media.sourceId ||
            media.providerId,
          seasonNumber: selectedSeason,
          episodeNumber: selectedEpisode,
        });

        if (!active) return;

        setEmbed(result.embed || null);
        setSelectedStream(result.streams?.[0] || null);
        setDiagnostics(result.diagnostics || null);
      } catch (requestError) {
        if (
          active &&
          requestError?.name !== "AbortError"
        ) {
          setDiagnostics({
            status: "playback-error",
            message:
              requestError.message ||
              "Unable to load a playback source.",
          });
        }
      } finally {
        if (active) setPlaybackLoading(false);
      }
    };

    loadPlayback();

    return () => {
      active = false;
      controller.abort();
    };
  }, [
    media,
    category,
    loading,
    tmdbId,
    selectedSeason,
    selectedEpisode,
    seasonLoading,
  ]);

  const handleSeasonChange = (event) => {
    setSelectedSeason(event.target.value);
    setSelectedEpisode("");
    setSeasonEpisodes([]);
  };

  if (loading) {
    return (
      <main className="af-watch-page af-watch-loading flex min-h-svh items-center justify-center bg-[#090909] text-[#eee]">
        <p className="font-mono text-[10px] tracking-[.25em] text-white/50">
          LOADING TITLE...
        </p>
      </main>
    );
  }

  if (error || !media) {
    return (
      <main className="af-watch-page af-watch-error flex min-h-svh flex-col items-center justify-center bg-[#090909] px-6 text-center text-[#eee]">
        <h1 className="mt-5 text-3xl">
          Unable to load this title.
        </h1>

        <p className="mt-3 text-sm text-white/50">
          {error}
        </p>

        <button
          onClick={() => navigate(detailsPath)}
          className="mt-8 border border-white/25 px-5 py-3 font-mono text-[10px] uppercase tracking-widest"
        >
          Back to details
        </button>
      </main>
    );
  }

  const currentAnimeSource =
    animeSources.find(
      (source) =>
        String(source.id) === String(selectedAnimeSource)
    ) || null;

  return (
    <main className="af-watch-page min-h-svh bg-[#090909] px-5 py-6 text-[#eee] sm:px-10">
      <div className="af-watch-shell mx-auto max-w-6xl">
        <header className="af-watch-header mb-8 flex items-center justify-between gap-4">
          <button
            onClick={() => navigate(detailsPath)}
            className="font-mono text-[10px] tracking-[.2em] text-white/60 hover:text-white"
          >
            ← BACK TO TITLE
          </button>

          <div className="flex items-center gap-4">
            <button
              onClick={onOpenSearch}
              className="font-mono text-[9px] uppercase tracking-[.2em] text-[#D4A17B] transition hover:text-white"
            >
              Search
            </button>
          </div>
        </header>

        <div className="mb-5">
          <h1 className="af-watch-title text-2xl font-semibold sm:text-4xl">
            {title}
          </h1>
        </div>

        {category === "tv" && (
          <section className="af-watch-selectors mb-6 flex flex-wrap gap-4">
            <label className="af-watch-control flex flex-col gap-2">
              <span className="font-mono text-[9px] tracking-widest text-white/45">
                SEASON
              </span>

              <select
                value={selectedSeason}
                onChange={handleSeasonChange}
                className="af-watch-select min-w-40 border border-white/15 bg-[#151515] px-4 py-3 text-sm text-white outline-none"
              >
                <option value="">Select season</option>

                {seasons.map((season) => {
                  const seasonNumber =
                    season.season_number ?? season.number;

                  return (
                    <option
                      key={season.id || seasonNumber}
                      value={seasonNumber}
                    >
                      {season.name || `Season ${seasonNumber}`}
                    </option>
                  );
                })}
              </select>
            </label>

            <label className="af-watch-control flex flex-col gap-2">
              <span className="font-mono text-[9px] tracking-widest text-white/45">
                EPISODE
              </span>

              <select
                value={selectedEpisode}
                onChange={(event) =>
                  setSelectedEpisode(event.target.value)
                }
                disabled={seasonLoading || !episodes.length}
                className="af-watch-select min-w-48 border border-white/15 bg-[#151515] px-4 py-3 text-sm text-white outline-none disabled:opacity-40"
              >
                <option value="">
                  {seasonLoading
                    ? "Loading episodes…"
                    : "Select episode"}
                </option>

                {episodes.map((episode) => {
                  const episodeNumber =
                    episode.episode_number ?? episode.number;

                  return (
                    <option
                      key={episode.id || episodeNumber}
                      value={episodeNumber}
                    >
                      {`Episode ${episodeNumber}: ${episode.name || "Untitled"}`}
                    </option>
                  );
                })}
              </select>
            </label>
          </section>
        )}

        {category === "anime" && (
          <section className="af-watch-selectors mb-6 flex flex-wrap gap-4">
            <label className="af-watch-control flex flex-col gap-2">
              <span className="font-mono text-[9px] tracking-widest text-white/45">
                EPISODE
              </span>

              <select
                value={selectedAnimeEpisode}
                onChange={(event) =>
                  setSelectedAnimeEpisode(event.target.value)
                }
                className="af-watch-select min-w-64 border border-white/15 bg-[#151515] px-4 py-3 text-sm text-white outline-none"
              >
                {animeEpisodes.map((episode, index) => (
                  <option
                    key={episode.id || index}
                    value={episode.id}
                  >
                    {`Episode ${episode.number ?? index + 1}: ${episode.name || episode.title || "Untitled"}`}
                  </option>
                ))}
              </select>
            </label>

            <label className="af-watch-control flex flex-col gap-2">
              <span className="font-mono text-[9px] tracking-widest text-white/45">
                AUDIO
              </span>

              <select
                value={animeAudio}
                onChange={(event) => {
                  const nextAudio = event.target.value;

                  const first =
                    (media.episodes || []).find(
                      (episode) =>
                        episode.audio === nextAudio &&
                        (!animeServer ||
                          episode.provider === animeServer)
                    ) ||
                    (media.episodes || []).find(
                      (episode) => episode.audio === nextAudio
                    );

                  setAnimeAudio(nextAudio);

                  if (first) {
                    setAnimeServer(first.provider || "");
                    setSelectedAnimeEpisode(String(first.id));
                  } else {
                    setSelectedAnimeEpisode("");
                  }
                }}
                className="af-watch-select min-w-28 border border-white/15 bg-[#151515] px-4 py-3 text-sm text-white outline-none"
              >
                <option value="sub">Sub</option>
                <option value="dub">Dub</option>
              </select>
            </label>

            <label className="af-watch-control flex flex-col gap-2">
              <span className="font-mono text-[9px] tracking-widest text-white/45">
                SERVER
              </span>

              <select
                value={animeServer}
                onChange={(event) => {
                  const nextServer = event.target.value;

                  const first = (media.episodes || []).find(
                    (episode) =>
                      episode.audio === animeAudio &&
                      (!nextServer ||
                        episode.provider === nextServer)
                  );

                  setAnimeServer(nextServer);
                  setSelectedAnimeEpisode(
                    first?.id != null ? String(first.id) : ""
                  );
                }}
                className="af-watch-select min-w-36 border border-white/15 bg-[#151515] px-4 py-3 text-sm text-white outline-none"
              >
                <option value="">All servers</option>

                {animeProviders.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </label>

            {animeSources.length > 1 && (
              <label className="af-watch-control flex flex-col gap-2">
                <span className="font-mono text-[9px] tracking-widest text-white/45">
                  QUALITY / SOURCE
                </span>

                <select
                  value={selectedAnimeSource}
                  onChange={(event) =>
                    setSelectedAnimeSource(event.target.value)
                  }
                  className="af-watch-select min-w-36 border border-white/15 bg-[#151515] px-4 py-3 text-sm text-white outline-none"
                >
                  {animeSources.map((source) => (
                    <option
                      key={source.id}
                      value={source.id}
                    >
                      {source.server} · {String(source.type || "").toUpperCase()} · {source.quality || "Auto"}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </section>
        )}

        <div className="af-watch-stage">
          {category === "anime" ? (
            currentAnimeSource ? (
              <VidPlayer
                source={currentAnimeSource}
                title={title}
              />
            ) : (
              <section className="flex min-h-[45vh] flex-col items-center justify-center border border-white/10 px-6 text-center">
                <p className="font-mono text-[9px] tracking-[.3em] text-white/35">
                  {playbackLoading
                    ? "RESOLVING SOURCE"
                    : diagnostics?.status
                        ?.replaceAll("-", " ")
                        .toUpperCase() || "NO SOURCE FOUND"}
                </p>

                <h2 className="mt-5 text-2xl font-semibold">
                  {playbackLoading
                    ? "Finding a playable stream…"
                    : "This episode has no playable source."}
                </h2>

                <p className="mt-3 max-w-md text-sm leading-7 text-white/50">
                  {diagnostics?.message ||
                    (media.episodes?.length
                      ? "Try another episode, audio type, or server."
                      : "The anime API did not return an episode list for this title.")}
                </p>

                <button
                  onClick={() => navigate(detailsPath)}
                  className="mt-8 border border-white/25 px-5 py-3 font-mono text-[10px] uppercase tracking-widest hover:bg-white hover:text-black"
                >
                  Return to details
                </button>
              </section>
            )
          ) : embed ? (
            <>
              <EmbedPlayer source={embed} title={title} />

              <div className="mt-5 flex items-center justify-between gap-4">
                <p className="text-xs text-white/70">
                  Source: {embed.provider}
                </p>
              </div>
            </>
          ) : selectedStream ? (
            <>
              <VidPlayer
                source={selectedStream.file}
                title={title}
              />

              <div className="mt-5">
                <p className="text-xs text-white/70">
                  Source: {selectedStream.provider}
                </p>

                {selectedStream.license && (
                  <p className="mt-1 text-[11px] text-white/40">
                    {selectedStream.license}
                  </p>
                )}
              </div>
            </>
          ) : playbackLoading ||
            seasonLoading ||
            (category === "tv" &&
              Boolean(selectedSeason) &&
              !selectedEpisode &&
              !diagnostics?.status) ? (
            <section
              className="af-watch-resolving flex min-h-[45vh] flex-col items-center justify-center border border-white/10 px-6 text-center"
              role="status"
              aria-live="polite"
            >
              <span
                className="af-watch-loader-mark"
                aria-hidden="true"
              />

              <h2 className="mt-4 text-2xl font-semibold">
                {seasonLoading
                  ? "Opening the season…"
                  : "Finding your stream…"}
              </h2>

              <p className="mt-3 max-w-md text-sm leading-7 text-white/50">
                Checking the selected episode and preparing the screening room.
              </p>
            </section>
          ) : (
            <section className="flex min-h-[45vh] flex-col items-center justify-center border border-white/10 px-6 text-center">
              <p className="font-mono text-[9px] tracking-[.3em] text-white/35">
                {diagnostics?.status
                  ?.replaceAll("-", " ")
                  .toUpperCase() || "NO SOURCE FOUND"}
              </p>

              <h2 className="mt-5 text-2xl font-semibold">
                This title isn't available to stream here.
              </h2>

              <p className="mt-3 max-w-md text-sm leading-7 text-white/50">
                {diagnostics?.message ||
                  "We couldn't find a suitable source for this title."}
              </p>

              <button
                onClick={() => navigate(detailsPath)}
                className="mt-8 border border-white/25 px-5 py-3 font-mono text-[10px] uppercase tracking-widest hover:bg-white hover:text-black"
              >
                Return to details
              </button>
            </section>
          )}
        </div>
      </div>
    </main>
  );
}
