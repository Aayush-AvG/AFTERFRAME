import { genres } from "@/data/genres";
import { apiUrl } from "@/services/api_url";
import { requestJson } from "@/services/http";

const TMDB_IMAGE_URL = "https://image.tmdb.org/t/p";
const CACHE_TTL = 45_000;

const requestTMDB = (path, { signal, cacheMs = CACHE_TTL, timeoutMs = 14_000 } = {}) =>
  requestJson(apiUrl(`/api/tmdb${path}`), {
    provider: "TMDB",
    signal,
    cacheMs,
    timeoutMs,
    retries: 1,
  });

export const getTMDBImageUrl = (path, size = "w500") =>
  path ? `${TMDB_IMAGE_URL}/${size}${String(path).startsWith("/") ? path : `/${path}`}` : null;

export const findTMDBTVIdByExternalId = async ({ imdbId, tvdbId } = {}, options = {}) => {
  const externalIds = [
    { id: imdbId, source: "imdb_id" },
    { id: tvdbId, source: "tvdb_id" },
  ].filter((item) => item.id);

  for (const external of externalIds) {
    const params = new URLSearchParams({ external_source: external.source });
    const data = await requestTMDB(`/find/${encodeURIComponent(external.id)}?${params}`, options);
    const match = data?.tv_results?.[0];
    if (match?.id) return { id: match.id, name: match.name, source: external.source };
  }
  return null;
};

export const searchMulti = async (query, options = {}) => {
  if (!query?.trim()) return [];
  const params = new URLSearchParams({ include_adult: "false", page: "1", query: query.trim() });
  const data = await requestTMDB(`/search/multi?${params}`, { ...options, cacheMs: 20_000 });
  return (data?.results ?? []).filter((item) => item.media_type === "movie" || item.media_type === "tv");
};

export const searchMovies = async (query, options = {}) => {
  if (!query?.trim()) return [];
  const params = new URLSearchParams({ include_adult: "false", page: "1", query: query.trim() });
  const data = await requestTMDB(`/search/movie?${params}`, { ...options, cacheMs: 20_000 });
  return data?.results ?? [];
};

const append = (fields) => encodeURIComponent(fields);

export const getMovieDetails = async (movieId, options = {}) => {
  if (!movieId) throw new Error("A valid movie ID is required.");
  const fields = "credits,images,videos,recommendations,release_dates,external_ids";
  const data = await requestTMDB(`/movie/${encodeURIComponent(movieId)}?append_to_response=${append(fields)}&include_image_language=en,null`, options);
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

export const getTMDBTVDetails = async (seriesId, options = {}) => {
  if (!seriesId) throw new Error("A valid TV series ID is required.");
  const fields = "aggregate_credits,credits,images,videos,recommendations,content_ratings,external_ids";
  const data = await requestTMDB(`/tv/${encodeURIComponent(seriesId)}?append_to_response=${append(fields)}&include_image_language=en,null`, options);
  const crew = data.credits?.crew ?? [];

  return {
    ...data,
    media_type: "tv",
    category: "tv",
    format: "tv",
    cast: data.credits?.cast ?? data.aggregate_credits?.cast ?? [],
    creators: data.created_by ?? [],
    directors: crew.filter((person) => person.job === "Director"),
    producers: crew.filter((person) => person.job === "Producer"),
    writers: crew.filter((person) => person.department === "Writing"),
    backdrops: data.images?.backdrops ?? [],
    posters: data.images?.posters ?? [],
    videos: data.videos?.results ?? [],
    recommendations: data.recommendations?.results ?? [],
    contentRatings: data.content_ratings?.results ?? [],
    seasons: (data.seasons ?? []).map((season) => ({ ...season, number: season.season_number })),
    source: "tmdb",
    sourceId: seriesId,
  };
};

export const getTMDBSeasonDetails = async (seriesId, seasonNumber, options = {}) => {
  if (!seriesId || seasonNumber === undefined || seasonNumber === null) {
    throw new Error("A valid series ID and season number are required.");
  }
  const data = await requestTMDB(`/tv/${encodeURIComponent(seriesId)}/season/${encodeURIComponent(seasonNumber)}?append_to_response=credits,images,videos`, options);
  const episodes = (data.episodes ?? []).map((episode) => ({
    ...episode,
    id: episode.id,
    number: episode.episode_number,
    season: Number(seasonNumber),
    name: episode.name,
    still_path: episode.still_path,
    air_date: episode.air_date,
  }));

  return {
    ...data,
    episodes,
    episodeCount: data.episode_count ?? episodes.length,
    posters: data.images?.posters ?? [],
    backdrops: data.images?.backdrops ?? [],
  };
};

export const discoverMoviesByGenre = async (genre, options = {}) => {
  if (!genre?.movieGenreIds?.length) return [];
  const params = new URLSearchParams({ sort_by: "popularity.desc", with_genres: genre.movieGenreIds.join("|") });
  const data = await requestTMDB(`/discover/movie?${params}`, options);
  return data?.results ?? [];
};

export const discoverTVByGenre = async (genre, options = {}) => {
  if (!genre?.tvGenreIds?.length) return [];
  const params = new URLSearchParams({ sort_by: "popularity.desc", with_genres: genre.tvGenreIds.join("|") });
  const data = await requestTMDB(`/discover/tv?${params}`, options);
  return data?.results ?? [];
};

export const getTrendingMovies = async (timeWindow = "week", options = {}) => {
  const data = await requestTMDB(`/trending/movie/${timeWindow === "day" ? "day" : "week"}`, options);
  return data?.results ?? [];
};

export const getTrendingTV = async (timeWindow = "week", options = {}) => {
  const data = await requestTMDB(`/trending/tv/${timeWindow === "day" ? "day" : "week"}`, options);
  return data?.results ?? [];
};

export const getPopularMovies = async (options = {}) => {
  const data = await requestTMDB("/movie/popular", options);
  return data?.results ?? [];
};

export const getUpcomingMovies = async (options = {}) => {
  const data = await requestTMDB("/movie/upcoming", options);
  return data?.results ?? [];
};

export const getPopularTV = async (options = {}) => {
  const data = await requestTMDB("/tv/popular", options);
  return data?.results ?? [];
};

export { genres };
