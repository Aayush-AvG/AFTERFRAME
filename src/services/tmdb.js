import { genres } from "@/data/genres";

const TMDB_URL = "https://api.themoviedb.org/3";
const TMDB_IMAGE_URL = "https://image.tmdb.org/t/p";

const TMDB_API_KEY = import.meta.env.VITE_TMDB_API_KEY;

const API_OPT = {
  method: "GET",
  headers: {
    accept: "application/json",
    authorization: `Bearer ${TMDB_API_KEY}`,
  },
};



export const findTMDBTVIdByExternalId = async ({
  imdbId,
  tvdbId,
} = {}) => {
  const externalIds = [
    { id: imdbId, source: "imdb_id" },
    { id: tvdbId, source: "tvdb_id" },
  ].filter((item) => item.id);

  for (const external of externalIds) {
    const params = new URLSearchParams({
      external_source: external.source,
    });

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




const requestTMDB = async (path) => {
  if (!TMDB_API_KEY) {
    throw new Error("Missing VITE_TMDB_API_KEY environment variable.");
  }

  const response = await fetch(`${TMDB_URL}${path}`, API_OPT);

  if (!response.ok) {
    throw new Error(`TMDB request failed: ${response.status}`);
  }

  return response.json();
};

export const getTMDBImageUrl = (path, size = "w500") =>
  path ? `${TMDB_IMAGE_URL}/${size}${path}` : null;

export const searchMulti = async (query) => {
  if (!query?.trim()) return [];

  const data = await requestTMDB(
    `/search/multi?include_adult=false&page=1&query=${encodeURIComponent(query.trim())}`
  );

  return (data.results ?? []).filter(
    (item) => item.media_type === "movie" || item.media_type === "tv"
  );
};

export const searchMovies = async (query) => {
  if (!query?.trim()) return [];
  const data = await requestTMDB(
    `/search/movie?include_adult=false&page=1&query=${encodeURIComponent(query.trim())}`
  );
  return data.results ?? [];
};

export const getMovieDetails = async (movieId) => {
  if (!movieId) throw new Error("A valid movie ID is required.");

  const append = "credits,images,videos,recommendations,release_dates,external_ids";
  const data = await requestTMDB(
    `/movie/${movieId}?append_to_response=${append}&include_image_language=en,null`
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
    `/tv/${seriesId}?append_to_response=${append}&include_image_language=en,null`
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
    `/tv/${seriesId}/season/${seasonNumber}?append_to_response=credits,images,videos`
  );

  return {
    ...data,
    episodes: data.episodes ?? [],
    episodeCount: data.episode_count ?? data.episodes?.length ?? 0,
    posters: data.images?.posters ?? [],
    backdrops: data.images?.backdrops ?? [],
  };
};

// Discovery helpers used by genre/discovery screens.
export const discoverMoviesByGenre = async (genre) => {
  if (!genre?.movieGenreIds?.length) return [];
  const data = await requestTMDB(
    `/discover/movie?sort_by=popularity.desc&with_genres=${genre.movieGenreIds.join("|")}`
  );
  return data.results ?? [];
};

export const discoverTVByGenre = async (genre) => {
  if (!genre?.tvGenreIds?.length) return [];
  const data = await requestTMDB(
    `/discover/tv?sort_by=popularity.desc&with_genres=${genre.tvGenreIds.join("|")}`
  );
  return data.results ?? [];
};

export const getTrendingMovies = async (timeWindow = "week") => {
  const data = await requestTMDB(`/trending/movie/${timeWindow}`);
  return data.results ?? [];
};

export const getTrendingTV = async (timeWindow = "week") => {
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
