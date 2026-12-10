
import { searchMovies, searchMulti } from "@/services/tmdb";
import { searchTVShows } from "@/services/tvmaze";
import { searchAnime } from "@/services/anime_api";
import { findTMDBTVIdByExternalId } from "@/services/tv_details";
import { getMovieDetails } from "@/services/movie_details";
import { getTVDetails } from "@/services/tv_details";
import { getAnimeDetails } from "@/services/anime_details";


import {
  normalizeMedia,
  normalizeMediaList,
} from "@/utils/media_normalizer";

import { getComparableTitle } from "@/utils/media_classifier";

const PROVIDER_TIMEOUT = 8000;

const withTimeout = (promise, provider) => {
  let timer;

  return Promise.race([
    promise,
    new Promise((_, reject) => {
      timer = setTimeout(() => {
        reject(new Error(`${provider} search timed out.`));
      }, PROVIDER_TIMEOUT);
    }),
  ]).finally(() => clearTimeout(timer));
};

const mergeResults = (items) => {
  const unique = [];

  for (const item of items) {
    const title = getComparableTitle(item);
    const year = String(item.releaseDate ?? "").slice(0, 4);

    const duplicateIndex = unique.findIndex((existing) => {
      const existingTitle = getComparableTitle(existing);
      const existingYear = String(
        existing.releaseDate ?? ""
      ).slice(0, 4);

      return (
        title &&
        title === existingTitle &&
        (!year || !existingYear || year === existingYear)
      );
    });

    if (duplicateIndex === -1) {
      unique.push(item);
    } else if (
      item.category === "anime" &&
      unique[duplicateIndex].category !== "anime"
    ) {
      unique[duplicateIndex] = item;
    }
  }

  return unique;
};



export const resolveTMDBTVId = async (tvmazeShow) => {
  if (!tvmazeShow) {
    throw new Error("TV show information is required.");
  }

  const externals = tvmazeShow.externals ?? {};

  // First: try matching by IMDb or TVDB ID.
  if (externals.imdb || externals.thetvdb) {
    try {
      const match = await findTMDBTVIdByExternalId({
        imdbId: externals.imdb,
        tvdbId: externals.thetvdb,
      });

      if (match?.id) return match.id;
    } catch (error) {
      console.warn("TMDB external ID lookup failed:", error);
    }
  }

  // Fallback: search TMDB using the TV show's title.
  const title = tvmazeShow.name;

  if (!title) return null;

  const results = await searchMulti(title);

  const comparableTitle = getComparableTitle(tvmazeShow);
  const tvmazeYear = String(
    tvmazeShow.premiered ?? ""
  ).slice(0, 4);

  const candidates = results.filter((item) => {
    if (item.media_type !== "tv") return false;

    if (getComparableTitle(item) !== comparableTitle) {
      return false;
    }

    const tmdbYear = String(
      item.first_air_date ?? ""
    ).slice(0, 4);

    // Reject conflicting years when both providers have a year.
    if (tvmazeYear && tmdbYear && tvmazeYear !== tmdbYear) {
      return false;
    }

    return true;
  });

  if (!candidates.length) return null;

  // Prefer an exact year match.
  const yearMatch = candidates.find((item) => {
    const tmdbYear = String(
      item.first_air_date ?? ""
    ).slice(0, 4);

    return tvmazeYear && tmdbYear === tvmazeYear;
  });

  return (yearMatch ?? candidates[0]).id;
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

  if (includeMovies) {
    jobs.push(
      withTimeout(searchMovies(query), "TMDB")
        .then((items) => {
          results.push(
            ...normalizeMediaList(items, "tmdb-movie")
          );
          return publish();
        })
    );
  }

  if (includeTV) {
    jobs.push(
      withTimeout(searchTVShows(query), "TVmaze")
        .then((items) => {
          results.push(
            ...normalizeMediaList(items, "tvmaze")
          );
          return publish();
        })
    );
  }

if (includeAnime) {
  jobs.push(
    withTimeout(searchAnime(query), "Miruro Anime")
      .then((items) => {
        results.push(
          ...normalizeMediaList(items, "miruro")
        );
        return publish();
      })
  );
}

  const settled = await Promise.allSettled(jobs);

  const finalResults = publish();

  if (
    finalResults.length === 0 &&
    settled.every((result) => result.status === "rejected")
  ) {
    throw new Error(
      "All media providers are currently unavailable."
    );
  }

  return finalResults;
};

export const getMediaDetails = async (media) => {
  if (!media?.provider || media?.providerId == null) {
    throw new Error(
      "Media must include its provider and providerId."
    );
  }

  let details;

  switch (media.provider) {
    case "tmdb":
    case "tmdb-movie":
      details = await getMovieDetails(media.providerId);
      break;

    case "tvmaze":
      details = await getTVDetails(media.providerId);
      break;

    case "miruro":
    case "anime-rapidapi":
      details = await getAnimeDetails(media.providerId);
      break;

    default:
      throw new Error(
        `Unsupported media provider: ${media.provider}`
      );
  }

  const normalized = normalizeMedia(details, media.provider);

  return {
    ...details,
    ...normalized,
    provider: media.provider,
    providerId: media.providerId,
    raw: details,
  };
};

export const getMediaDetailsByProvider = (
  provider,
  providerId
) => getMediaDetails({ provider, providerId });
