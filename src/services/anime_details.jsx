import {
  getAnimeEpisodeProviders,
  getAnimeInfo,
} from "@/services/anime_api";
import { getAniListAnimeInfo } from "@/services/anilist_api";

const buildEpisodeGuide = (episodes = []) => {
  const byNumber = new Map();

  for (const episode of episodes) {
    const number = Number(episode.number);
    if (!Number.isFinite(number) || number < 1) continue;

    const current = byNumber.get(number);
    if (!current || (episode.audio === "sub" && current.audio !== "sub")) {
      byNumber.set(number, {
        ...episode,
        number,
        availableAudio: [...new Set([...(current?.availableAudio || []), episode.audio].filter(Boolean))],
        availableProviders: [...new Set([...(current?.availableProviders || []), episode.provider].filter(Boolean))],
      });
    } else {
      current.availableAudio = [...new Set([...(current.availableAudio || []), episode.audio].filter(Boolean))];
      current.availableProviders = [...new Set([...(current.availableProviders || []), episode.provider].filter(Boolean))];
    }
  }

  return [...byNumber.values()].sort((a, b) => a.number - b.number);
};

export const getAnimeDetails = async (animeId, options = {}) => {
  const [metadataResult, episodeData] = await Promise.all([
    (async () => {
      try {
        return {
          info: await getAniListAnimeInfo(animeId, options),
          metadataSource: "anilist",
          metadataWarning: "",
        };
      } catch (anilistError) {
        console.warn("AniList metadata lookup failed; using Miruro info fallback:", anilistError);
        return {
          info: await getAnimeInfo(animeId, options),
          metadataSource: "miruro-fallback",
          metadataWarning: "AniList metadata is temporarily unavailable. Showing Miruro catalogue details instead.",
        };
      }
    })(),
    getAnimeEpisodeProviders(animeId, options).catch((error) => {
      console.warn("Miruro episode lookup failed:", error);
      return {
        episodes: [],
        providers: [],
        mappings: {},
        error: error.message,
      };
    }),
  ]);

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
