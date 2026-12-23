import { useEffect, useMemo, useState } from "react";
import EmbedPlayer from "@/components/player/embedPlayer";
import VidPlayer from "@/components/player/vidPlayer";
import { getAnimeWatchSources } from "@/services/anime_api";
import { getMediaDetails, resolveTMDBTVId } from "@/services/media_router";
import { getTMDBSeasonDetails } from "@/services/tmdb";
import { getMediaStreamOptions } from "@/services/streaming/stream_resolver";
import { getMediaPath, navigate } from "@/utils/navigation";

const PROVIDERS = {
  movie: "tmdb-movie",
  tv: "tvmaze",
  anime: "miruro",
};

const getDisplayTitle = (media) => {
  if (typeof media?.title === "string") return media.title;
  return media?.title?.english || media?.title?.userPreferred || media?.title?.romaji || media?.name || media?.original_title || "Untitled";
};

export default function WatchPage({ id, category, provider: routeProvider, onOpenSearch }) {
  const [media, setMedia] = useState(null);
  const [tmdbId, setTmdbId] = useState(null);
  const [selectedStream, setSelectedStream] = useState(null);
  const [embed, setEmbed] = useState(null);
  const [diagnostics, setDiagnostics] = useState(null);
  const [selectedSeason, setSelectedSeason] = useState("");
  const [selectedEpisode, setSelectedEpisode] = useState("");
  const [loadedSeasonEpisodes, setLoadedSeasonEpisodes] = useState([]);
  const [seasonLoading, setSeasonLoading] = useState(false);
  const [seasonError, setSeasonError] = useState("");
  const [selectedAnimeEpisode, setSelectedAnimeEpisode] = useState("");
  const [animeSources, setAnimeSources] = useState([]);
  const [selectedAnimeSource, setSelectedAnimeSource] = useState("");
  const [animeAudio, setAnimeAudio] = useState("sub");
  const [animeServer, setAnimeServer] = useState("");
  const [loading, setLoading] = useState(true);
  const [resolvingTvId, setResolvingTvId] = useState(false);
  const [playbackLoading, setPlaybackLoading] = useState(false);
  const [error, setError] = useState("");

  const provider = routeProvider || PROVIDERS[category];
  const isTMDBTV = provider === "tmdb" || provider === "tmdb-tv";
  const detailsPath = getMediaPath({ category, provider, providerId: id });
  const title = getDisplayTitle(media);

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
      setLoadedSeasonEpisodes([]);
      setSeasonLoading(false);
      setSeasonError("");
      setSelectedAnimeEpisode("");
      setAnimeSources([]);
      setSelectedAnimeSource("");
      setSelectedStream(null);
      setEmbed(null);
      setDiagnostics(null);

      try {
        if (!provider) throw new Error("This media type is not supported yet.");
        const details = await getMediaDetails({ provider, providerId: id, category, signal: controller.signal });
        if (!active) return;
        setMedia(details);

        if (category === "anime") {
          const firstEpisode = details.episodes?.find((episode) => episode.audio === "sub") || details.episodes?.[0];
          if (firstEpisode?.id != null) {
            setSelectedAnimeEpisode(String(firstEpisode.id));
            setAnimeAudio(firstEpisode.audio || "sub");
            setAnimeServer(firstEpisode.provider || "");
          }
        }

        if (category === "tv") {
          setResolvingTvId(true);
          const resolvedId = isTMDBTV ? id : await resolveTMDBTVId(details, { signal: controller.signal });
          if (!active) return;
          setTmdbId(resolvedId);

          const seasons = (details.seasons ?? [])
            .filter((season) => Number.isInteger(Number(season.number)))
            .sort((a, b) => Number(a.number) - Number(b.number));
          const firstSeason = seasons.find((season) => Number(season.number) > 0) || seasons[0];
          if (firstSeason) {
            const seasonNumber = Number(firstSeason.number);
            setSelectedSeason(String(seasonNumber));
            const firstEpisode = (details.episodes ?? []).find((episode) =>
              Number(episode.season) === seasonNumber && Number(episode.number) > 0
            );
            if (firstEpisode) setSelectedEpisode(String(firstEpisode.number));
          }
        }
      } catch (requestError) {
        if (active && requestError.name !== "AbortError") {
          setError(requestError.message || "Unable to load this title.");
        }
      } finally {
        if (active) {
          setLoading(false);
          setResolvingTvId(false);
        }
      }
    };

    load();
    return () => {
      active = false;
      controller.abort();
    };
  }, [id, category, provider]);

  const seasons = useMemo(() => (media?.seasons ?? [])
    .filter((season) => Number.isInteger(Number(season.number)))
    .sort((a, b) => Number(a.number) - Number(b.number)), [media]);

  const episodes = useMemo(() => {
    if (!media || category !== "tv" || selectedSeason === "" || (isTMDBTV && seasonLoading)) return [];
    const source = isTMDBTV ? loadedSeasonEpisodes : (media.episodes ?? []);
    return source
      .filter((episode) => (isTMDBTV || Number(episode.season) === Number(selectedSeason)) && Number(episode.number) > 0)
      .sort((a, b) => Number(a.number) - Number(b.number));
  }, [media, category, selectedSeason, isTMDBTV, loadedSeasonEpisodes, seasonLoading]);

  useEffect(() => {
    if (category !== "tv" || !isTMDBTV || !media || selectedSeason === "") return undefined;
    const controller = new AbortController();
    setLoadedSeasonEpisodes([]);
    setSeasonLoading(true);
    setSeasonError("");
    getTMDBSeasonDetails(media.id || id, Number(selectedSeason), { signal: controller.signal })
      .then((season) => {
        if (!controller.signal.aborted) {
          setLoadedSeasonEpisodes(season.episodes || []);
          setSeasonLoading(false);
        }
      })
      .catch((requestError) => {
        if (!controller.signal.aborted) {
          setSeasonError(requestError.message || "Unable to load this season.");
          setSeasonLoading(false);
        }
      });
    return () => controller.abort();
  }, [category, isTMDBTV, media, id, selectedSeason]);

  useEffect(() => {
    if (!isTMDBTV || !episodes.length) return;
    if (!selectedEpisode || !episodes.some((episode) => String(episode.number) === String(selectedEpisode))) {
      setSelectedEpisode(String(episodes[0].number));
    }
  }, [isTMDBTV, episodes, selectedEpisode]);

  const animeEpisodes = useMemo(() => (media?.episodes || []).filter((episode) =>
    episode.audio === animeAudio && (!animeServer || episode.provider === animeServer)
  ), [media, animeAudio, animeServer]);
  const animeProviders = useMemo(() => [...new Set((media?.episodes || []).filter((episode) => episode.audio === animeAudio).map((episode) => episode.provider).filter(Boolean))], [media, animeAudio]);

  // Miruro returns provider-specific watch IDs; the ID itself identifies the provider, audio and episode.
  useEffect(() => {
    if (category !== "anime" || !media || loading || !selectedAnimeEpisode) return undefined;
    const controller = new AbortController();
    let active = true;

    const resolveAnimePlayback = async () => {
      setPlaybackLoading(true);
      setAnimeSources([]);
      setSelectedAnimeSource("");
      setEmbed(null);
      setDiagnostics(null);
      try {
        const result = await getAnimeWatchSources(selectedAnimeEpisode, { signal: controller.signal });
        if (!active) return;
        const sources = result.sources || [];
        setAnimeSources(sources);
        const preferredSource = sources.find((source) => source.type === "embed") || sources[0];
        setSelectedAnimeSource(preferredSource?.id || "");
        setDiagnostics(sources.length ? null : {
          status: "no-anime-sources",
          message: "The API did not return playable sources for this episode and audio selection.",
        });
      } catch (requestError) {
        if (active && requestError.name !== "AbortError") {
          setDiagnostics({ status: "anime-playback-error", message: requestError.message || "Unable to resolve this episode." });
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
  }, [category, media, loading, selectedAnimeEpisode, animeAudio, animeServer]);

  // Existing movie and TV stream resolution is intentionally unchanged.
  useEffect(() => {
    if (!media || loading || resolvingTvId || category === "anime") return undefined;
    const controller = new AbortController();
    let active = true;

    const loadPlayback = async () => {
      setEmbed(null);
      setSelectedStream(null);
      setDiagnostics(null);
      try {
        const result = await getMediaStreamOptions(media, {
          signal: controller.signal,
          tmdbId,
          seasonNumber: selectedSeason,
          episodeNumber: selectedEpisode,
        });
        if (!active) return;
        setEmbed(result.embed || null);
          setSelectedStream(result.streams?.[0] || null);
        setDiagnostics(result.diagnostics || null);
      } catch (requestError) {
        if (active && requestError.name !== "AbortError") {
          setDiagnostics({ status: "playback-error", message: requestError.message || "Unable to load a playback source." });
        }
      }
    };

    loadPlayback();
    return () => {
      active = false;
      controller.abort();
    };
  }, [media, category, loading, resolvingTvId, tmdbId, selectedSeason, selectedEpisode]);

  const handleSeasonChange = (event) => {
    const nextSeason = event.target.value;
    setSelectedSeason(nextSeason);
    if (isTMDBTV) {
      setSelectedEpisode("");
      setLoadedSeasonEpisodes([]);
      setSeasonLoading(true);
      return;
    }
    const firstEpisode = (media?.episodes ?? [])
      .filter((episode) => Number(episode.season) === Number(nextSeason) && Number(episode.number) > 0)
      .sort((a, b) => Number(a.number) - Number(b.number))[0];
    setSelectedEpisode(firstEpisode ? String(firstEpisode.number) : "");
  };

  if (loading) {
    return <main className="flex min-h-svh items-center justify-center bg-[#090909] text-[#eee]"><p className="font-light text-[10px] tracking-[.25em] text-white/50">LOADING TITLE...</p></main>;
  }

  if (error || !media) {
    return (
      <main className="flex min-h-svh flex-col items-center justify-center bg-[#090909] px-6 text-center text-[#eee]">
        <p className="font-light text-[12px] tracking-[.3em] text-white/40">AFTERFRAME / PLAYER</p>
        <h1 className="mt-5 text-3xl">Unable to load this title.</h1>
        <p className="mt-3 text-sm text-white/50">{error}</p>
        <button onClick={() => navigate(detailsPath)} className="mt-8 border border-white/25 px-5 py-3 font-light text-[10px] uppercase tracking-widest">Back to details</button>
      </main>
    );
  }

  const currentAnimeSource = animeSources.find((source) => String(source.id) === String(selectedAnimeSource)) || null;

  return (
    <main className="min-h-svh bg-[#090909] px-5 py-6 text-[#eee] sm:px-10">
      <div className="mx-auto max-w-6xl">
        <header className="mb-8 flex items-center justify-between gap-4">
          <button onClick={() => navigate(detailsPath)} className="font-light text-[10px] tracking-[.2em] text-white/60 hover:text-white">← BACK TO TITLE</button>
          <div className="flex items-center gap-4">
            <button onClick={onOpenSearch} className="font-light text-[12px] uppercase tracking-[.2em] text-[#D4A17B] transition hover:text-white">Search</button>
            <span className="font-light text-[12px] tracking-[.25em] text-white/35">AFTERFRAME / PLAYER</span>
          </div>
        </header>

        <h1 className="mb-5 text-2xl font-semibold sm:text-4xl">{title}</h1>

        {category === "tv" && (
          <section className="mb-6 flex flex-wrap gap-4">
            <label className="flex flex-col gap-2"><span className="font-light text-[12px] tracking-widest text-white/45">SEASON</span>
              <select value={selectedSeason} onChange={handleSeasonChange} className="min-w-40 border border-white/15 bg-[#151515] px-4 py-3 text-sm text-white outline-none">
                <option value="">Select season</option>
                {seasons.map((season) => <option key={season.id || season.number} value={season.number}>{season.name || `Season ${season.number}`}</option>)}
              </select>
            </label>
            <label className="flex flex-col gap-2"><span className="font-light text-[12px] tracking-widest text-white/45">EPISODE</span>
              <select value={selectedEpisode} onChange={(event) => setSelectedEpisode(event.target.value)} disabled={!episodes.length || seasonLoading} className="min-w-48 border border-white/15 bg-[#151515] px-4 py-3 text-sm text-white outline-none disabled:opacity-40">
                <option value="">Select episode</option>
                {seasonLoading ? <option value="">Loading episodes…</option> : episodes.map((episode) => <option key={episode.id || episode.number} value={episode.number}>{`Episode ${episode.number}: ${episode.name || "Untitled"}`}</option>)}
              </select>
              {seasonError && <p role="status" className="text-xs text-red-300">{seasonError}</p>}
            </label>
          </section>
        )}

        {category === "anime" && (
          <section className="mb-6 flex flex-wrap gap-4">
            <label className="flex flex-col gap-2"><span className="font-light text-[12px] tracking-widest text-white/45">EPISODE</span>
              <select value={selectedAnimeEpisode} onChange={(event) => setSelectedAnimeEpisode(event.target.value)} className="min-w-64 border border-white/15 bg-[#151515] px-4 py-3 text-sm text-white outline-none">
                {animeEpisodes.map((episode, index) => <option key={episode.id || index} value={episode.id}>{`Episode ${episode.number ?? index + 1}: ${episode.name || episode.title || "Untitled"}`}</option>)}
              </select>
            </label>
            <label className="flex flex-col gap-2"><span className="font-light text-[12px] tracking-widest text-white/45">AUDIO</span>
              <select value={animeAudio} onChange={(event) => {
                const nextAudio = event.target.value;
                const first = (media.episodes || []).find((episode) => episode.audio === nextAudio && (!animeServer || episode.provider === animeServer)) || (media.episodes || []).find((episode) => episode.audio === nextAudio);
                setAnimeAudio(nextAudio);
                if (first) { setAnimeServer(first.provider || ""); setSelectedAnimeEpisode(String(first.id)); }
              }} className="min-w-28 border border-white/15 bg-[#151515] px-4 py-3 text-sm text-white outline-none">
                <option value="sub">Sub</option><option value="dub">Dub</option>
              </select>
            </label>
            <label className="flex flex-col gap-2"><span className="font-light text-[12px] tracking-widest text-white/45">SERVER</span>
              <select value={animeServer} onChange={(event) => {
                const nextServer = event.target.value;
                const first = (media.episodes || []).find((episode) => episode.audio === animeAudio && (!nextServer || episode.provider === nextServer));
                setAnimeServer(nextServer);
                if (first) setSelectedAnimeEpisode(String(first.id));
              }} className="min-w-36 border border-white/15 bg-[#151515] px-4 py-3 text-sm text-white outline-none">
                <option value="">All servers</option>{animeProviders.map((name) => <option key={name} value={name}>{name}</option>)}
              </select>
            </label>
            {animeSources.length > 1 && <label className="flex flex-col gap-2"><span className="font-light text-[12px] tracking-widest text-white/45">QUALITY / SOURCE</span>
              <select value={selectedAnimeSource} onChange={(event) => setSelectedAnimeSource(event.target.value)} className="min-w-36 border border-white/15 bg-[#151515] px-4 py-3 text-sm text-white outline-none">
               
{animeSources.map((source) => (
  <option key={source.id} value={source.id}>
    {source.server} · {source.type.toUpperCase()} · {source.quality || "Auto"}
  </option>
))}

              </select>
            </label>}
          </section>
        )}

        {category === "anime" ? (
          currentAnimeSource ? (
            <>
              <VidPlayer source={currentAnimeSource} title={title} />
              <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-white/60">Miruro source · {currentAnimeSource.quality || "Auto"}</p>
                <span className="font-light text-[12px] tracking-widest text-white/35">{currentAnimeSource.type?.toUpperCase() || "VIDEO"}</span>
              </div>
            </>
          ) : (
            <section className="flex min-h-[45vh] flex-col items-center justify-center border border-white/10 px-6 text-center">
              <p className="font-light text-[12px] tracking-[.3em] text-white/35">{playbackLoading ? "RESOLVING SOURCE" : diagnostics?.status?.replaceAll("-", " ").toUpperCase() || "NO SOURCE FOUND"}</p>
              <h2 className="mt-5 text-2xl font-semibold">{playbackLoading ? "Finding a playable stream…" : "This episode has no playable source."}</h2>
              <p className="mt-3 max-w-md text-sm leading-7 text-white/50">{diagnostics?.message || (media.episodes?.length ? "Try another episode, audio type, or server." : "The anime API did not return an episode list for this title.")}</p>
              <button onClick={() => navigate(detailsPath)} className="mt-8 border border-white/25 px-5 py-3 font-light text-[10px] uppercase tracking-widest hover:bg-white hover:text-black">Return to details</button>
            </section>
          )
        ) : embed ? (
          <><EmbedPlayer source={embed} title={title} /><div className="mt-5 flex items-center justify-between gap-4"><p className="text-xs text-white/70">Source: {embed.provider}</p><span className="font-light text-[12px] tracking-widest text-white/35">AFTERFRAME / EMBED</span></div></>
        ) : selectedStream ? (
          <><VidPlayer source={selectedStream.file} title={title} /><div className="mt-5"><p className="text-xs text-white/70">Source: {selectedStream.provider}</p><p className="mt-1 text-[11px] text-white/40">{selectedStream.license}</p></div></>
        ) : (
          <section className="flex min-h-[45vh] flex-col items-center justify-center border border-white/10 px-6 text-center">
            <p className="font-light text-[12px] tracking-[.3em] text-white/35">{diagnostics?.status?.replaceAll("-", " ").toUpperCase() || "NO SOURCE FOUND"}</p>
            <h2 className="mt-5 text-2xl font-semibold">This title isn't available to stream here.</h2>
            <p className="mt-3 max-w-md text-sm leading-7 text-white/50">{diagnostics?.message || "We couldn't find a suitable source for this title."}</p>
            <button onClick={() => navigate(detailsPath)} className="mt-8 border border-white/25 px-5 py-3 font-light text-[10px] uppercase tracking-widest hover:bg-white hover:text-black">Return to details</button>
          </section>
        )}
      </div>
    </main>
  );
}