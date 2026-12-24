import { getAnimeEpisodeProviders, getAnimeInfo } from "@/services/anime_api";
import { searchMulti, getMovieDetails, getTMDBTVDetails } from "@/services/tmdb";

const normalizeTitle = (value = "") =>
  String(value)
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

const titleVariants = (info) => {
  const title = info?.title;
  return [...new Set([
    typeof title === "string" ? title : null,
    title?.english,
    title?.userPreferred,
    title?.romaji,
    info?.name,
  ].map((value) => String(value || "").trim()).filter(Boolean))];
};

const getYear = (info) => {
  const candidate = info?.releaseDate || info?.startDate?.year || info?.seasonYear || info?.year;
  return candidate ? String(typeof candidate === "object" ? candidate.year : candidate).slice(0, 4) : "";
};

const scoreCandidate = (candidate, title, expectedType, targetYear) => {
  if (candidate.media_type !== expectedType) return -1;

  const candidateTitle = normalizeTitle(candidate.name || candidate.title || candidate.original_name || candidate.original_title);
  const targetTitle = normalizeTitle(title);
  if (!candidateTitle || !targetTitle) return -1;

  let score = 0;
  if (candidateTitle === targetTitle) score = 100;
  else if (candidateTitle.startsWith(targetTitle) || targetTitle.startsWith(candidateTitle)) score = 82;
  else {
    const left = new Set(candidateTitle.split(" "));
    const right = new Set(targetTitle.split(" "));
    const overlap = [...left].filter((word) => right.has(word)).length;
    const union = new Set([...left, ...right]).size;
    score = union ? (overlap / union) * 78 : 0;
  }

  const date = candidate.release_date || candidate.first_air_date || "";
  const candidateYear = String(date).slice(0, 4);
  if (targetYear && candidateYear) {
    score += targetYear === candidateYear ? 18 : -45;
  }
  return score;
};

const findTMDBAnimeMatch = async (info, options) => {
  const variants = titleVariants(info);
  if (!variants.length) throw new Error("Miruro returned no usable anime title to match against TMDB.");

  const expectedType = String(info.format || "tv").toLowerCase() === "movie" ? "movie" : "tv";
  const targetYear = getYear(info);
  let best = null;

  // English title first, then one alternate title if the first search is inconclusive.
  for (const title of variants.slice(0, 2)) {
    const candidates = await searchMulti(title, options);
    const ranked = candidates
      .map((candidate) => ({ candidate, score: scoreCandidate(candidate, title, expectedType, targetYear) }))
      .filter((entry) => entry.score >= 0)
      .sort((a, b) => b.score - a.score);

    if (ranked[0] && (!best || ranked[0].score > best.score)) {
      best = { ...ranked[0], titleQuery: title };
    }

    if (best?.score >= 112) break;
  }

  if (!best || best.score < 82) {
    throw new Error(`We couldn't confidently match “${variants[0]}” to a TMDB title. The title has not been substituted with unrelated metadata.`);
  }

  return best.candidate;
};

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

    current.availableAudio = [...new Set([...(current.availableAudio || []), episode.audio].filter(Boolean))];
    current.availableProviders = [...new Set([...(current.availableProviders || []), episode.provider].filter(Boolean))];
    if (episode.audio === "sub" && current.audio !== "sub") Object.assign(current, episode);
  }

  return [...bySeasonAndNumber.values()].sort((a, b) =>
    a.season - b.season || a.number - b.number
  );
};

export const getAnimeDetails = async (animeId, options = {}) => {
  if (!animeId) throw new Error("A valid Miruro anime ID is required.");

  const [metadataResult, episodeData] = await Promise.all([
    (async () => {
      const info = await getAnimeInfo(animeId, options);
      const match = await findTMDBAnimeMatch(info, options);
      const tmdbDetails = match.media_type === "movie"
        ? await getMovieDetails(match.id, options)
        : await getTMDBTVDetails(match.id, options);
      return { info, match, tmdbDetails };
    })(),
    getAnimeEpisodeProviders(animeId, options).catch((error) => ({
      episodes: [],
      providers: [],
      mappings: {},
      error: error.message || "Miruro episode lookup failed.",
    })),
  ]);

  const { match, tmdbDetails } = metadataResult;
  const episodes = episodeData.episodes || [];
  const episodeGuide = buildEpisodeGuide(episodes);

  return {
    ...tmdbDetails,
    id: String(tmdbDetails.id),
    tmdbId: String(tmdbDetails.id),
    tmdbMediaType: match.media_type,
    provider: "miruro",
    providerId: String(animeId),
    category: "anime",
    format: match.media_type === "movie" ? "movie" : "tv",
    episodes,
    episodeGuide,
    episodeProviders: episodeData.providers || [],
    episodeMappings: episodeData.mappings || {},
    episodeError: episodeData.error || "",
    metadataSource: "tmdb",
    metadataWarning: "",
    totalEpisodes: tmdbDetails.number_of_episodes || tmdbDetails.episode_count || null,
    source: "tmdb",
    sourceId: String(tmdbDetails.id),
  };
};

export const getAnimeEpisodes = async (animeId, options = {}) =>
  (await getAnimeEpisodeProviders(animeId, options)).episodes;
