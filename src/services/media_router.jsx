import {
  discoverMoviesByGenre,
  discoverTVByGenre,
  findTMDBTVIdByExternalId,
  getMovieDetails,
  getTMDBTVDetails,
  getUpcomingMovies,
  getPopularMovies,
  getPopularTV,
  getTrendingMovies,
  getTrendingTV,
  searchMulti,
} from "@/services/tmdb";
import { searchTVShows, getTVShowDetails } from "@/services/tvmaze";
import { searchAnime } from "@/services/anime_api";
import { getAnimeDetails } from "@/services/anime_details";
import { normalizeMedia, normalizeMediaList } from "@/utils/media_normalizer";
import { getComparableTitle } from "@/utils/media_classifier";
import { isAbortError } from "@/services/http";

const PROVIDER_ORDER = ["tmdb", "tvmaze", "miruro"];

const mergeResults = (items) => {
  const unique = [];
  for (const item of items) {
    const title = getComparableTitle(item);
    const year = String(item.releaseDate ?? "").slice(0, 4);
    const duplicateIndex = unique.findIndex((existing) => {
      const existingYear = String(existing.releaseDate ?? "").slice(0, 4);
      return item.category === existing.category && title && title === getComparableTitle(existing) && (!year || !existingYear || year === existingYear);
    });

    if (duplicateIndex === -1) unique.push(item);
  }
  return unique;
};

export const resolveTMDBTVId = async (tvmazeShow, { signal } = {}) => {
  if (!tvmazeShow) throw new Error("TV show information is required.");
  const externals = tvmazeShow.externals ?? {};

  if (externals.imdb || externals.thetvdb) {
    try {
      const match = await findTMDBTVIdByExternalId({ imdbId: externals.imdb, tvdbId: externals.thetvdb }, { signal });
      if (match?.id) return match.id;
    } catch (error) {
      if (signal?.aborted || isAbortError(error)) throw error;
    }
  }

  const title = tvmazeShow.name;
  if (!title) return null;
  const results = await searchMulti(title, { signal });
  const comparableTitle = getComparableTitle(tvmazeShow);
  const tvmazeYear = String(tvmazeShow.premiered || "").slice(0, 4);
  const candidates = results.filter((item) => {
    if (item.media_type !== "tv" || getComparableTitle(item) !== comparableTitle) return false;
    const tmdbYear = String(item.first_air_date || "").slice(0, 4);
    return !(tvmazeYear && tmdbYear && tvmazeYear !== tmdbYear);
  });

  if (!candidates.length) return null;
  const exactYear = candidates.find((item) => tvmazeYear && String(item.first_air_date || "").slice(0, 4) === tvmazeYear);
  return (exactYear || candidates[0]).id;
};

export const searchMedia = async (query, options = {}) => {
  if (!query?.trim()) return [];

  const {
    includeMovies = true,
    includeTV = true,
    includeAnime = true,
    signal,
    onResults,
    onProviderStatus,
  } = options;

  const buckets = { tmdb: [], tvmaze: [], miruro: [] };
  const providerStates = {
    tmdb: (includeMovies || includeTV) ? { status: "loading", count: 0 } : { status: "skipped", count: 0 },
    tvmaze: includeTV ? { status: "loading", count: 0 } : { status: "skipped", count: 0 },
    miruro: includeAnime ? { status: "loading", count: 0 } : { status: "skipped", count: 0 },
  };

  const publish = () => {
    const merged = mergeResults(PROVIDER_ORDER.flatMap((provider) => buckets[provider]));
    onResults?.(merged, { ...providerStates });
    return merged;
  };

  const runProvider = async (key, fetcher, source) => {
    try {
      const raw = await fetcher();
      if (signal?.aborted) throw signal.reason || new DOMException("Search cancelled.", "AbortError");
      buckets[key] = source === "normalized" ? raw : normalizeMediaList(raw, source);
      providerStates[key] = { status: "success", count: buckets[key].length };
    } catch (error) {
      if (signal?.aborted || isAbortError(error)) throw error;
      providerStates[key] = { status: "error", count: 0, message: error.message || `${key} search failed.` };
    }
    onProviderStatus?.(key, providerStates[key]);
    publish();
  };

  const jobs = [];
  if (includeMovies || includeTV) {
    jobs.push(runProvider("tmdb", async () => {
      const results = await searchMulti(query, { signal });
      return [
        ...(includeMovies ? normalizeMediaList(results.filter((item) => item.media_type === "movie"), "tmdb-movie") : []),
        ...(includeTV ? normalizeMediaList(results.filter((item) => item.media_type === "tv"), "tmdb-tv") : []),
      ];
    }, "normalized"));
  }
  if (includeTV) jobs.push(runProvider("tvmaze", () => searchTVShows(query, { signal }), "tvmaze"));
  if (includeAnime) jobs.push(runProvider("miruro", () => searchAnime(query, { signal }), "miruro"));

  await Promise.all(jobs);
  const finalResults = publish();
  const allFailed = Object.values(providerStates).every((state) => state.status === "error" || state.status === "skipped");
  if (!finalResults.length && allFailed) {
    const details = Object.entries(providerStates)
      .filter(([, state]) => state.status === "error")
      .map(([provider, state]) => `${provider}: ${state.message}`)
      .join(" · ");
    const error = new Error(details || "All media providers are currently unavailable.");
    error.providerStates = providerStates;
    throw error;
  }

  return finalResults;
};

export const getMediaDetails = async (media) => {
  if (!media?.provider || media?.providerId == null) {
    throw new Error("Media must include its provider and providerId.");
  }

  const { provider, providerId, signal } = media;
  const category = media.category || (provider === "tmdb-tv" ? "tv" : provider === "tmdb-movie" ? "movie" : null);
  let details;

  switch (provider) {
    case "tmdb":
    case "tmdb-tv":
      details = category === "tv"
        ? await getTMDBTVDetails(providerId, { signal })
        : await getMovieDetails(providerId, { signal });
      break;
    case "tmdb-movie":
      details = await getMovieDetails(providerId, { signal });
      break;
    case "tvmaze":
      details = await getTVShowDetails(providerId, { signal });
      break;
    case "miruro":
    case "anime-rapidapi":
      details = await getAnimeDetails(providerId, { signal });
      break;
    default:
      throw new Error(`Unsupported media provider: ${provider}`);
  }

  const normalized = normalizeMedia(details, provider);
  return {
    ...details,
    ...(normalized || {}),
    provider,
    providerId,
    category: category || normalized?.category || details.category,
    raw: details,
  };
};

export const getMediaDetailsByProvider = (provider, providerId, options = {}) =>
  getMediaDetails({ provider, providerId, ...options });

export const getCatalogServices = () => ({
  getTrendingMovies,
  getTrendingTV,
  getPopularMovies,
  getPopularTV,
  getUpcomingMovies,
  discoverMoviesByGenre,
  discoverTVByGenre,
});
