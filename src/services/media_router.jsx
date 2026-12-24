import { searchMulti, getMovieDetails, getTMDBTVDetails } from "@/services/tmdb";
import { searchAnime } from "@/services/anime_api";
import { getAnimeDetails } from "@/services/anime_details";
import { normalizeMedia, normalizeMediaList } from "@/utils/media_normalizer";
import { getComparableTitle } from "@/utils/media_classifier";

const PROVIDER_TIMEOUT = 8_000;

const withTimeout = async (loader, provider) => {
  const controller = new AbortController();
  const timer = setTimeout(() => {
    controller.abort(new DOMException(`${provider} search timed out.`, "TimeoutError"));
  }, PROVIDER_TIMEOUT);

  try {
    return await loader({ signal: controller.signal });
  } catch (error) {
    if (controller.signal.aborted) {
      throw new Error(`${provider} search timed out.`, { cause: error });
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
};

const mergeResults = (items) => {
  const unique = [];

  for (const item of items) {
    const title = getComparableTitle(item);
    const year = String(item.releaseDate ?? "").slice(0, 4);
    const duplicateIndex = unique.findIndex((existing) => {
      const existingTitle = getComparableTitle(existing);
      const existingYear = String(existing.releaseDate ?? "").slice(0, 4);
      return item.category === existing.category && title && title === existingTitle &&
        (!year || !existingYear || year === existingYear);
    });

    if (duplicateIndex === -1) unique.push(item);
    else if (item.category === "anime" && unique[duplicateIndex].category !== "anime") {
      unique[duplicateIndex] = item;
    }
  }

  return unique;
};

export const searchMedia = async (query, options = {}) => {
  if (!query?.trim()) return [];

  const {
    includeMovies = true,
    includeTV = true,
    includeAnime = true,
    onResults,
  } = options;
  const results = [];

  const publish = () => {
    const merged = mergeResults(results);
    onResults?.(merged);
    return merged;
  };

  const jobs = [];

  if (includeMovies || includeTV) {
    jobs.push(
      withTimeout((requestOptions) => searchMulti(query, requestOptions), "TMDB")
        .then((items) => {
          const filtered = items.filter((item) =>
            item.media_type === "movie" ? includeMovies : includeTV
          );
          results.push(...normalizeMediaList(filtered, "tmdb"));
          return publish();
        })
    );
  }

  if (includeAnime) {
    jobs.push(
      withTimeout((requestOptions) => searchAnime(query, requestOptions), "AniList")
        .then((items) => {
          results.push(...normalizeMediaList(items, "anilist"));
          return publish();
        })
    );
  }

  const settled = await Promise.allSettled(jobs);
  const finalResults = publish();

  if (finalResults.length === 0 && settled.every((result) => result.status === "rejected")) {
    throw new Error("All media providers are currently unavailable.");
  }

  return finalResults;
};

export const getMediaDetails = async (media, options = {}) => {
  if (!media?.provider || media?.providerId == null) {
    throw new Error("Media must include its provider and providerId.");
  }

  let details;
  let canonicalProvider = media.provider;

  switch (media.provider) {
    case "tmdb":
      if (media.category === "tv" || media.media_type === "tv") {
        details = await getTMDBTVDetails(media.providerId, options);
        canonicalProvider = "tmdb-tv";
      } else {
        details = await getMovieDetails(media.providerId, options);
        canonicalProvider = "tmdb-movie";
      }
      break;

    case "tmdb-movie":
      details = await getMovieDetails(media.providerId, options);
      canonicalProvider = "tmdb-movie";
      break;

    case "tmdb-tv":
      details = await getTMDBTVDetails(media.providerId, options);
      canonicalProvider = "tmdb-tv";
      break;

    case "anilist":
    case "miruro":
    case "anime-rapidapi":
      details = await getAnimeDetails(media.providerId, options);
      canonicalProvider = "anilist";
      break;

    default:
      throw new Error(`Unsupported media provider: ${media.provider}`);
  }

  const normalized = normalizeMedia(details, canonicalProvider);

  return {
    ...details,
    ...normalized,
    id: String(media.providerId),
    provider: canonicalProvider,
    providerId: String(media.providerId),
    tmdbId: details.tmdbId || (canonicalProvider.startsWith("tmdb-") ? String(details.id) : null),
    anilistId: details.anilistId || (canonicalProvider === "anilist" ? String(details.id) : null),
    miruroAnimeId: details.miruroAnimeId || (canonicalProvider === "anilist" ? String(media.providerId) : null),
    raw: details,
  };
};

export const getMediaDetailsByProvider = (provider, providerId, options = {}) =>
  getMediaDetails({ provider, providerId }, options);
