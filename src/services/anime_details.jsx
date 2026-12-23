import { getAnimeEpisodeProviders, getAnimeInfo } from "@/services/anime_api";
import { getAniListAnimeInfo } from "@/services/anilist_api";
import { isAbortError } from "@/services/http";

const buildEpisodeGuide = (episodes = []) => {
  const byNumber = new Map();
  for (const episode of episodes) {
    const number = Number(episode.number);
    if (!Number.isFinite(number) || number < 1) continue;
    const current = byNumber.get(number);
    if (!current) {
      byNumber.set(number, {
        ...episode,
        number,
        availableAudio: [...new Set([episode.audio].filter(Boolean))],
        availableProviders: [...new Set([episode.provider].filter(Boolean))],
      });
      continue;
    }
    current.availableAudio = [...new Set([...(current.availableAudio || []), episode.audio].filter(Boolean))];
    current.availableProviders = [...new Set([...(current.availableProviders || []), episode.provider].filter(Boolean))];
    if (episode.audio === "sub" && current.audio !== "sub") Object.assign(current, episode);
  }
  return [...byNumber.values()].sort((a, b) => a.number - b.number);
};

export const getAnimeDetails = async (animeId, options = {}) => {
  const { signal } = options;
  const metadataPromise = (async () => {
    try {
      const info = await getAniListAnimeInfo(animeId, { signal });
      return { info, metadataSource: "anilist", metadataWarning: "" };
    } catch (anilistError) {
      if (signal?.aborted || isAbortError(anilistError)) throw anilistError;
      try {
        const info = await getAnimeInfo(animeId, { signal, timeoutMs: 14_000 });
        return {
          info,
          metadataSource: "miruro-fallback",
          metadataWarning: "AniList metadata is temporarily unavailable. Showing catalogue details instead.",
        };
      } catch (fallbackError) {
        if (signal?.aborted || isAbortError(fallbackError)) throw fallbackError;
        throw new Error(`Anime metadata unavailable from AniList and Miruro. ${fallbackError.message || ""}`.trim());
      }
    }
  })();

  const episodesPromise = getAnimeEpisodeProviders(animeId, { signal, cacheMs: 20_000 }).catch((error) => {
    if (signal?.aborted || isAbortError(error)) throw error;
    return { episodes: [], providers: [], mappings: {}, error: error.message };
  });

  const [metadataResult, episodeData] = await Promise.all([metadataPromise, episodesPromise]);
  const { info, metadataSource, metadataWarning } = metadataResult;
  const episodes = episodeData.episodes || [];
  const episodeGuide = buildEpisodeGuide(episodes);

  return {
    ...info,
    id: String(info.id ?? animeId),
    provider: "miruro",
    providerId: String(animeId),
    category: "anime",
    episodes,
    episodeGuide,
    metadataSource,
    metadataWarning,
    episodeProviders: episodeData.providers || [],
    episodeMappings: episodeData.mappings || {},
    episodeError: episodeData.error || "",
    totalEpisodes: info.totalEpisodes || info.episodes || episodeGuide.length || null,
  };
};

export const getAnimeEpisodes = async (animeId, options = {}) =>
  (await getAnimeEpisodeProviders(animeId, options)).episodes;
