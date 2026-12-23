import { useEffect, useState } from "react";
import { getAnimeSpotlight, getTopAiringAnime, getRecentAnimeEpisodes } from "@/services/anime_api";
import { navigate } from "@/utils/navigation";

const AnimeCard = ({ item }) => {
  const title = item.title?.english || item.name || item.title || "Untitled";
  const image = item.poster || item.image?.original || item.image?.medium || item.bannerImage;
  return (
    <button type="button" onClick={() => item.providerId && navigate(`/anime/${encodeURIComponent(item.providerId)}`)} disabled={!item.providerId} className="group min-w-0 text-left disabled:cursor-default">
      <div className="aspect-2/3 overflow-hidden bg-[#20201f]">
        {image ? <img src={image} alt={title} loading="lazy" className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]" /> : <div className="flex h-full items-center justify-center font-light text-[12px] text-white/30">NO ARTWORK</div>}
      </div>
      <p className="mt-3 line-clamp-2 text-sm text-[#eee]">{title}</p>
      <p className="mt-1 font-light text-[12px] uppercase tracking-widest text-[#77716a]">{item.releaseDate || item.status || "ANIME"}</p>
    </button>
  );
};

const AnimeDiscovery = () => {
  const [spotlight, setSpotlight] = useState([]);
  const [topAiring, setTopAiring] = useState([]);
  const [recent, setRecent] = useState([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    Promise.allSettled([
      getAnimeSpotlight({ signal: controller.signal }),
      getTopAiringAnime({ signal: controller.signal }),
      getRecentAnimeEpisodes({ signal: controller.signal }),
    ]).then((results) => {
      if (!active) return;
      if (results[0].status === "fulfilled") setSpotlight(results[0].value.slice(0, 6));
      if (results[1].status === "fulfilled") setTopAiring(results[1].value.slice(0, 10));
      if (results[2].status === "fulfilled") setRecent(results[2].value.slice(0, 8));
      if (results.every((result) => result.status === "rejected")) {
        setError(results[0].reason?.message || "Anime discovery is temporarily unavailable.");
      }
      setLoading(false);
    });
    return () => { active = false; controller.abort(); };
  }, []);

  if (!loading && !spotlight.length && !topAiring.length && !recent.length && error) {
    return <section className="bg-[#090909] px-5 py-14 text-center text-sm text-white/40">Anime discovery is temporarily unavailable. {error}</section>;
  }

  return (
    <section className="bg-[#090909] px-5 py-16 text-[#eee] sm:px-10 sm:py-20">
      <div className="mx-auto max-w-7xl space-y-16">
        <div className="flex items-end justify-between gap-4 border-b border-white/10 pb-5">
          <div><p className="font-light text-[12px] uppercase tracking-[.3em] text-[#77716a]">AFTERFRAME / ANIME</p><h2 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">Stories beyond the frame.</h2></div>
          <span className="font-light text-[12px] tracking-widest text-white/35">MIRURO</span>
        </div>

        {spotlight.length > 0 && <section><div className="mb-5 flex items-center justify-between"><h3 className="font-light text-[10px] uppercase tracking-[.24em] text-white/65">Spotlight</h3><span className="font-light text-[12px] text-white/30">FEATURED</span></div><div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{spotlight.map((item) => <AnimeCard key={item.providerId || item.id} item={item} />)}</div></section>}

        {topAiring.length > 0 && <section><div className="mb-5 flex items-center justify-between"><h3 className="font-light text-[10px] uppercase tracking-[.24em] text-white/65">Top airing</h3><span className="font-light text-[12px] text-white/30">WHAT'S HOT</span></div><div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-5">{topAiring.map((item) => <AnimeCard key={item.providerId || item.id} item={item} />)}</div></section>}

        {recent.length > 0 && <section><div className="mb-5 flex items-center justify-between"><h3 className="font-light text-[10px] uppercase tracking-[.24em] text-white/65">Recently updated</h3><span className="font-light text-[12px] text-white/30">CURRENT SEASON</span></div><div className="grid grid-cols-2 gap-4 sm:grid-cols-4">{recent.map((episode, index) => <article key={episode.id || index} className="min-w-0"><div className="aspect-video overflow-hidden bg-[#20201f]">{(episode.coverImage?.extraLarge || episode.coverImage?.large || episode.poster) ? <img src={(episode.coverImage?.extraLarge || episode.coverImage?.large || episode.poster)} alt="" loading="lazy" className="h-full w-full object-cover" /> : <div className="flex h-full items-center justify-center font-light text-[12px] text-white/30">NEW EPISODE</div>}</div><p className="mt-3 line-clamp-2 text-sm text-[#eee]">{(episode.title?.english || episode.title?.romaji || episode.title || episode.name)}</p><p className="mt-1 font-light text-[12px] uppercase tracking-widest text-[#77716a]">{episode.status || "ANIME"}</p>{episode.id && <button onClick={() => navigate(`/anime/${encodeURIComponent(episode.id)}`)} className="mt-2 font-light text-[12px] uppercase tracking-widest text-white/55 hover:text-white">View anime ↗</button>}</article>)}</div></section>}

        {loading && <p className="font-light text-[12px] tracking-widest text-white/35">LOADING ANIME COLLECTION...</p>}
      </div>
    </section>
  );
};

export default AnimeDiscovery;
