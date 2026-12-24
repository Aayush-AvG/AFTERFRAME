import { genres } from "@/data/genres";
import { cachedRequest } from "@/services/request_cache";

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

const canonicalPath = (path) => {
  const [pathname, query = ""] = String(path).split("?", 2);
  if (!query) return pathname;
  const params = new URLSearchParams(query);
  params.sort();
  const search = params.get("query");
  if (search != null) params.set("query", search.trim().toLocaleLowerCase());
  return `${pathname}?${params.toString()}`;
};

const cachePolicyFor = (path) => {
  const pathname = path.split("?", 1)[0];

  if (/^\/search\//.test(pathname) || /^\/find\//.test(pathname)) {
    return { ttlMs: 90_000, staleTtlMs: 8 * 60_000 };
  }

  if (/^\/tv\/\d+\/season\/\d+$/.test(pathname)) {
    return { ttlMs: 3 * 60 * 60_000, staleTtlMs: 24 * 60 * 60_000 };
  }

  if (/^\/(movie|tv)\/\d+$/.test(pathname)) {
    return { ttlMs: 30 * 60_000, staleTtlMs: 24 * 60 * 60_000 };
  }

  if (/^\/(trending|discover)\//.test(pathname) || /\/(popular|upcoming)$/.test(pathname)) {
    return { ttlMs: 4 * 60_000, staleTtlMs: 30 * 60_000 };
  }

  return { ttlMs: 2 * 60_000, staleTtlMs: 10 * 60_000 };
};

const fetchTMDB = async (path) => {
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

const requestTMDB = (path, { signal, cache = true, ttlMs, staleTtlMs } = {}) => {
  const normalizedPath = canonicalPath(path);
  if (!cache) return fetchTMDB(normalizedPath);

  const policy = cachePolicyFor(normalizedPath);
  return cachedRequest(
    `tmdb:${normalizedPath}`,
    () => fetchTMDB(normalizedPath),
    {
      ttlMs: ttlMs ?? policy.ttlMs,
      staleTtlMs: staleTtlMs ?? policy.staleTtlMs,
      signal,
    }
  );
};

export const getTMDBImageUrl = (path, size = "w500") =>
  path
    ? `${TMDB_IMAGE_URL}/${size}${String(path).startsWith("/") ? path : `/${path}`}`
    : null;

export const searchMulti = async (query, options = {}) => {
  if (!query?.trim()) return [];
  const params = new URLSearchParams({
    include_adult: "false",
    page: "1",
    query: query.trim(),
  });
  const data = await requestTMDB(`/search/multi?${params.toString()}`, options);
  return (data.results ?? []).filter(
    (item) => item.media_type === "movie" || item.media_type === "tv"
  );
};

export const searchMovies = async (query, options = {}) => {
  if (!query?.trim()) return [];
  const params = new URLSearchParams({
    include_adult: "false",
    page: "1",
    query: query.trim(),
  });
  const data = await requestTMDB(`/search/movie?${params.toString()}`, options);
  return data.results ?? [];
};

export const getMovieDetails = async (movieId, options = {}) => {
  if (!movieId) throw new Error("A valid TMDB movie ID is required.");

  const append = "credits,images,videos,recommendations,release_dates,external_ids";
  const data = await requestTMDB(
    `/movie/${encodeURIComponent(movieId)}?append_to_response=${append}&include_image_language=en,null`,
    options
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
    recommendations: (data.recommendations?.results ?? []).map((item) => ({ ...item, media_type: "movie" })),
    source: "tmdb",
    sourceId: String(movieId),
  };
};

const aggregateCrewEntry = (person) => {
  const jobs = (person.jobs ?? []).map((job) => job.job).filter(Boolean);
  const job = jobs[0] || person.department || "Crew";
  return {
    ...person,
    job,
    type: jobs.join(" / ") || person.department || "Crew",
    person,
  };
};

export const getTMDBTVDetails = async (seriesId, options = {}) => {
  if (!seriesId) throw new Error("A valid TMDB series ID is required.");

  const append = "credits,aggregate_credits,images,videos,recommendations,content_ratings,external_ids";
  const data = await requestTMDB(
    `/tv/${encodeURIComponent(seriesId)}?append_to_response=${append}&include_image_language=en,null`,
    options
  );

  const aggregate = data.aggregate_credits || {};
  const baseCredits = data.credits || {};
  const aggregateCast = (aggregate.cast ?? []).map((person) => ({
    ...person,
    character: (person.roles ?? []).map((role) => role.character).filter(Boolean).join(" / "),
    episodeCount: person.total_episode_count ?? 0,
  }));
  const cast = aggregateCast.length ? aggregateCast : (baseCredits.cast ?? []);
  const aggregateCrew = (aggregate.crew ?? []).map(aggregateCrewEntry);
  const crew = aggregateCrew.length ? aggregateCrew : (baseCredits.crew ?? []).map((person) => ({ ...person, person }));
  const flattenedCrew = aggregateCrew.length
    ? aggregateCrew.map((entry) => ({ ...entry, job: entry.job || entry.type }))
    : (baseCredits.crew ?? []);

  return {
    ...data,
    media_type: "tv",
    category: "tv",
    format: "tv",
    cast,
    crew,
    creators: data.created_by ?? [],
    directors: flattenedCrew.filter((person) => person.job === "Director"),
    producers: flattenedCrew.filter((person) => person.job === "Producer"),
    writers: flattenedCrew.filter((person) => person.department === "Writing" || /writer/i.test(person.job || "")),
    backdrops: data.images?.backdrops ?? [],
    posters: data.images?.posters ?? [],
    videos: data.videos?.results ?? [],
    recommendations: (data.recommendations?.results ?? []).map((item) => ({ ...item, media_type: "tv" })),
    contentRatings: data.content_ratings?.results ?? [],
    source: "tmdb",
    sourceId: String(seriesId),
  };
};

export const getTMDBSeasonDetails = async (seriesId, seasonNumber, options = {}) => {
  if (!seriesId || seasonNumber === undefined || seasonNumber === null) {
    throw new Error("A valid TMDB series ID and season number are required.");
  }

  const data = await requestTMDB(
    `/tv/${encodeURIComponent(seriesId)}/season/${encodeURIComponent(seasonNumber)}?append_to_response=credits,images,videos`,
    options
  );

  return {
    ...data,
    episodes: data.episodes ?? [],
    episodeCount: data.episode_count ?? data.episodes?.length ?? 0,
    posters: data.images?.posters ?? [],
    backdrops: data.images?.backdrops ?? [],
  };
};

export const discoverMoviesByGenre = async (genre, options = {}) => {
  if (!genre?.movieGenreIds?.length) return [];
  const params = new URLSearchParams({
    sort_by: "popularity.desc",
    with_genres: genre.movieGenreIds.join("|"),
  });
  const data = await requestTMDB(`/discover/movie?${params.toString()}`, options);
  return data.results ?? [];
};

export const discoverTVByGenre = async (genre, options = {}) => {
  if (!genre?.tvGenreIds?.length) return [];
  const params = new URLSearchParams({
    sort_by: "popularity.desc",
    with_genres: genre.tvGenreIds.join("|"),
  });
  const data = await requestTMDB(`/discover/tv?${params.toString()}`, options);
  return data.results ?? [];
};

export const getTrendingMovies = async (timeWindow = "week", options = {}) => {
  if (!new Set(["day", "week"]).has(timeWindow)) {
    throw new Error("TMDB trending window must be day or week.");
  }
  const data = await requestTMDB(`/trending/movie/${timeWindow}`, options);
  return data.results ?? [];
};

export const getTrendingTV = async (timeWindow = "week", options = {}) => {
  if (!new Set(["day", "week"]).has(timeWindow)) {
    throw new Error("TMDB trending window must be day or week.");
  }
  const data = await requestTMDB(`/trending/tv/${timeWindow}`, options);
  return data.results ?? [];
};

export const getPopularMovies = async (options = {}) => {
  const data = await requestTMDB("/movie/popular", options);
  return data.results ?? [];
};

export const getUpcomingMovies = async (options = {}) => {
  const data = await requestTMDB("/movie/upcoming", options);
  return data.results ?? [];
};

export const getPopularTV = async (options = {}) => {
  const data = await requestTMDB("/tv/popular", options);
  return data.results ?? [];
};

export { genres };