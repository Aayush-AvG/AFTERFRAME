import { requestJson } from "@/services/http";

const TVMAZE_URL = "https://api.tvmaze.com";

const requestTVmaze = (path, { signal, cacheMs = 45_000, timeoutMs = 10_000 } = {}) =>
  requestJson(`${TVMAZE_URL}${path}`, {
    provider: "TVmaze",
    signal,
    timeoutMs,
    retries: 1,
    cacheMs,
  });

export const searchTVShows = async (query, options = {}) => {
  if (!query?.trim()) return [];
  const results = await requestTVmaze(`/search/shows?q=${encodeURIComponent(query.trim())}`, {
    ...options,
    cacheMs: 20_000,
  });

  return (Array.isArray(results) ? results : []).flatMap(({ score, show }) => show ? [{
    ...show,
    searchScore: score,
    provider: "tvmaze",
    providerId: show.id,
    category: "tv",
    format: "tv",
  }] : []);
};

export const getTVShowDetails = async (showId, options = {}) => {
  if (!showId) throw new Error("A valid TVmaze show ID is required.");
  const data = await requestTVmaze(
    `/shows/${encodeURIComponent(showId)}?embed[]=cast&embed[]=episodes&embed[]=seasons&embed[]=crew&embed[]=akas`,
    options
  );
  const embedded = data._embedded ?? {};

  return {
    ...data,
    category: "tv",
    format: "tv",
    media_type: "tv",
    cast: (embedded.cast ?? []).map((entry) => ({
      ...entry.person,
      character: entry.character,
      voice: entry.voice,
    })),
    crew: embedded.crew ?? [],
    episodes: embedded.episodes ?? [],
    seasons: embedded.seasons ?? [],
    aliases: embedded.akas ?? [],
    source: "tvmaze",
    sourceId: showId,
  };
};

export const getTVSeasonDetails = async (seasonId, options = {}) => {
  if (!seasonId) throw new Error("A valid TVmaze season ID is required.");
  const data = await requestTVmaze(`/seasons/${encodeURIComponent(seasonId)}/episodes`, options);
  return {
    episodes: Array.isArray(data) ? data : [],
    episodeCount: Array.isArray(data) ? data.length : 0,
    source: "tvmaze",
    sourceId: seasonId,
  };
};

export const getTVEpisodeDetails = async (episodeId, options = {}) => {
  if (!episodeId) throw new Error("A valid TVmaze episode ID is required.");
  return requestTVmaze(`/episodes/${encodeURIComponent(episodeId)}`, options);
};

export const getTVSchedule = async (date, country = "US", options = {}) => {
  const params = new URLSearchParams();
  if (date) params.set("date", date);
  if (country) params.set("country", country);
  return requestTVmaze(`/schedule?${params}`, options);
};

export const getTVWebSchedule = async (date, options = {}) => {
  const suffix = date ? `?date=${encodeURIComponent(date)}` : "";
  return requestTVmaze(`/schedule/web${suffix}`, options);
};
