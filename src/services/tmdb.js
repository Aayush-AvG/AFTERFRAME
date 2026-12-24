import { genres } from "@/data/genres";

const TMDB_IMAGE_URL = "https://image.tmdb.org/t/p";
const API_BASE_URL = String(import.meta.env?.VITE_API_BASE_URL || "")
  .trim()
  .replace(/\/+$/, "");
const REQUEST_TIMEOUT_MS = 15_000;

const tmdbUrl = (path) => {
  if (import.meta.env?.PROD && !API_BASE_URL) {
    throw new Error(
      "Missing VITE_API_BASE_URL. Set it to https://afterframe-backend.onrender.com in the Cloudflare build variables, then redeploy."
    );
  }

  return `${API_BASE_URL}/api/tmdb${path}`;
};

const requestTMDB = async (path) => {
  let response;

  try {
    response = await fetch(tmdbUrl(path), {
      method: "GET",
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (cause) {
    if (cause?.name === "TimeoutError") {
      throw new Error("TMDB request timed out. Please retry.", { cause });
    }
    throw new Error(
      "Could not reach the AFTERFRAME API. Check VITE_API_BASE_URL and backend availability.",
      { cause }
    );
  }

  const text = await response.text();
  let data = null;

  if (text.trim()) {
    try {
      data = JSON.parse(text);
    } catch (cause) {
      throw new Error(
        "The AFTERFRAME API returned a non-JSON response. Check its route and deployment.",
        { cause }
      );
    }
  }

  if (!response.ok) {
    const error = new Error(
      data?.error || data?.status_message || `TMDB request failed (${response.status}).`
    );
    error.status = response.status;
    error.provider = "tmdb";
    throw error;
  }

  return data ?? {};
};

export const getTMDBImageUrl = (path, size = "w500") =>
  path
    ? `${TMDB_IMAGE_URL}/${size}${String(path).startsWith("/") ? path : `/${path}`}`
    : null;

export const findTMDBTVIdByExternalId = async ({ imdbId, tvdbId } = {}) => {
  const externalIds = [
    { id: imdbId, source: "imdb_id" },
    { id: tvdbId, source: "tvdb_id" },
  ].filter((item) => item.id);

  for (const external of externalIds) {
    const params = new URLSearchParams({ external_source: external.source });
    const data = await requestTMDB(
      `/find/${encodeURIComponent(external.id)}?${params.toString()}`
    );
    const match = data.tv_results?.[0];

    if (match?.id) {
      return {
        id: match.id,
        name: match.name,
        source: external.source,
      };
    }
  }

  return null;
};

export const searchMulti = async (query) => {
  if (!query?.trim()) return [];
  const params = new URLSearchParams({
    include_adult: "false",
    page: "1",
    query: query.trim(),
  });
  const data = await requestTMDB(`/search/multi?${params.toString()}`);
  return (data.results ?? []).filter(
    (item) => item.media_type === "movie" || item.media_type === "tv"
  );
};

export const searchMovies = async (query) => {
  if (!query?.trim()) return [];
  const params = new URLSearchParams({
    include_adult: "false",
    page: "1",
    query: query.trim(),
  });
  const data = await requestTMDB(`/search/movie?${params.toString()}`);
  return data.results ?? [];
};

export const getMovieDetails = async (movieId) => {
  if (!movieId) throw new Error("A valid movie ID is required.");

  const append = "credits,images,videos,recommendations,release_dates,external_ids";
  const data = await requestTMDB(
    `/movie/${encodeURIComponent(movieId)}?append_to_response=${append}&include_image_language=en,null`
  );
  const crew = data.credits?.crew ?? [];

  return {
    ...data,
    media_type: "movie",
    category: "movie",
    format: "movie",
    cast: data.credits?.cast ?? [],
    directors: crew.filter((person) => person.job === "Director"),
    producers: crew.filter((person) => person.job === "Producer"),
    writers: crew.filter((person) => person.department === "Writing"),
    backdrops: data.images?.backdrops ?? [],
    posters: data.images?.posters ?? [],
    videos: data.videos?.results ?? [],
    recommendations: data.recommendations?.results ?? [],
    source: "tmdb",
    sourceId: movieId,
  };
};

export const getTMDBTVDetails = async (seriesId) => {
  if (!seriesId) throw new Error("A valid TV series ID is required.");

  const append = "credits,images,videos,recommendations,content_ratings,external_ids";
  const data = await requestTMDB(
    `/tv/${encodeURIComponent(seriesId)}?append_to_response=${append}&include_image_language=en,null`
  );
  const crew = data.credits?.crew ?? [];

  return {
    ...data,
    media_type: "tv",
    category: "tv",
    format: "tv",
    cast: data.credits?.cast ?? [],
    creators: data.created_by ?? [],
    directors: crew.filter((person) => person.job === "Director"),
    producers: crew.filter((person) => person.job === "Producer"),
    writers: crew.filter((person) => person.department === "Writing"),
    backdrops: data.images?.backdrops ?? [],
    posters: data.images?.posters ?? [],
    videos: data.videos?.results ?? [],
    recommendations: data.recommendations?.results ?? [],
    contentRatings: data.content_ratings?.results ?? [],
    source: "tmdb",
    sourceId: seriesId,
  };
};

export const getTMDBSeasonDetails = async (seriesId, seasonNumber) => {
  if (!seriesId || seasonNumber === undefined || seasonNumber === null) {
    throw new Error("A valid series ID and season number are required.");
  }

  const data = await requestTMDB(
    `/tv/${encodeURIComponent(seriesId)}/season/${encodeURIComponent(seasonNumber)}?append_to_response=credits,images,videos`
  );

  return {
    ...data,
    episodes: data.episodes ?? [],
    episodeCount: data.episode_count ?? data.episodes?.length ?? 0,
    posters: data.images?.posters ?? [],
    backdrops: data.images?.backdrops ?? [],
  };
};

export const discoverMoviesByGenre = async (genre) => {
  if (!genre?.movieGenreIds?.length) return [];
  const params = new URLSearchParams({
    sort_by: "popularity.desc",
    with_genres: genre.movieGenreIds.join("|"),
  });
  const data = await requestTMDB(`/discover/movie?${params.toString()}`);
  return data.results ?? [];
};

export const discoverTVByGenre = async (genre) => {
  if (!genre?.tvGenreIds?.length) return [];
  const params = new URLSearchParams({
    sort_by: "popularity.desc",
    with_genres: genre.tvGenreIds.join("|"),
  });
  const data = await requestTMDB(`/discover/tv?${params.toString()}`);
  return data.results ?? [];
};

export const getTrendingMovies = async (timeWindow = "week") => {
  if (!new Set(["day", "week"]).has(timeWindow)) {
    throw new Error("TMDB trending window must be day or week.");
  }
  const data = await requestTMDB(`/trending/movie/${timeWindow}`);
  return data.results ?? [];
};

export const getTrendingTV = async (timeWindow = "week") => {
  if (!new Set(["day", "week"]).has(timeWindow)) {
    throw new Error("TMDB trending window must be day or week.");
  }
  const data = await requestTMDB(`/trending/tv/${timeWindow}`);
  return data.results ?? [];
};

export const getPopularMovies = async () => {
  const data = await requestTMDB("/movie/popular");
  return data.results ?? [];
};

export const getUpcomingMovies = async () => {
  const data = await requestTMDB("/movie/upcoming");
  return data.results ?? [];
};

export const getPopularTV = async () => {
  const data = await requestTMDB("/tv/popular");
  return data.results ?? [];
};

export { genres };
