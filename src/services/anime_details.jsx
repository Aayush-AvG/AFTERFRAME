import {
  getAnimeEpisodeProviders,
  getAnimeInfo,
} from "@/services/anime_api";

const buildEpisodeGuide = (episodes = []) => {
  const bySeasonAndNumber = new Map();

  for (const episode of episodes) {
    const number = Number(episode.number);
    const season = Number(episode.season) || 1;
    if (!Number.isFinite(number) || number < 1) continue;

    const key = `${season}:${number}`;
    const current = bySeasonAndNumber.get(key);

    if (!current) {
      bySeasonAndNumber.set(key, {
        ...episode,
        number,
        season,
        availableAudio: [...new Set([episode.audio].filter(Boolean))],
        availableProviders: [...new Set([episode.provider].filter(Boolean))],
      });
      continue;
    }

    current.availableAudio = [...new Set([
      ...(current.availableAudio || []),
      episode.audio,
    ].filter(Boolean))];
    current.availableProviders = [...new Set([
      ...(current.availableProviders || []),
      episode.provider,
    ].filter(Boolean))];

    if (episode.audio === "sub" && current.audio !== "sub") {
      Object.assign(current, episode);
    }
  }

  return [...bySeasonAndNumber.values()].sort((a, b) =>
    a.season - b.season || a.number - b.number
  );
};

export const getAnimeDetails = async (animeId, options = {}) => {
  if (!animeId) throw new Error("A valid AniList anime ID is required.");

  // AniList owns the title dossier. Miruro is optional here: a missing episode
  // bridge must never prevent the title, cast, staff, or recommendations loading.
  const [info, episodeData] = await Promise.all([
    getAnimeInfo(animeId, options),
    getAnimeEpisodeProviders(animeId, { ...options, timeoutMs: 7_000 }).catch((error) => ({
      episodes: [],
      providers: [],
      mappings: {},
      error: error?.message || "Miruro episode lookup failed.",
    })),
  ]);

  const episodes = episodeData.episodes || [];
  const episodeGuide = buildEpisodeGuide(episodes);

  return {
    ...info,
    id: String(info.id ?? animeId),
    anilistId: String(info.id ?? animeId),
    provider: "anilist",
    providerId: String(animeId),
    category: "anime",
    media_type: info.media_type || (info.format === "movie" ? "movie" : "tv"),
    episodes,
    episodeGuide,
    episodeProviders: episodeData.providers || [],
    episodeMappings: episodeData.mappings || {},
    episodeError: episodeData.error || "",
    metadataSource: "anilist",
    metadataWarning: "",
    playbackProvider: "miruro",
    miruroAnimeId: String(animeId),
    totalEpisodes: info.totalEpisodes || info.episodeCount || episodeGuide.length || null,
  };
};

export const getAnimeEpisodes = async (animeId, options = {}) =>
  (await getAnimeEpisodeProviders(animeId, options)).episodes;
