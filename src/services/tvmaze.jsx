const TVMAZE_URL = "https://api.tvmaze.com";

const requestTVmaze = async (path) => {
  const response = await fetch(`${TVMAZE_URL}${path}`);

  if (response.status === 404) {
    throw new Error("TVmaze could not find that show or episode.");
  }
  if (!response.ok) {
    throw new Error(`TVmaze request failed: ${response.status}`);
  }
  return response.json();
};

export const searchTVShows = async (query) => {
  if (!query?.trim()) return [];
  const results = await requestTVmaze(
    `/search/shows?q=${encodeURIComponent(query.trim())}`
  );

  return results.map(({ score, show }) => ({
    ...show,
    searchScore: score,
    provider: "tvmaze",
    providerId: show.id,
    category: "tv",
    format: "tv",
  }));
};

export const getTVShowDetails = async (showId) => {
  if (!showId) throw new Error("A valid TVmaze show ID is required.");

  const data = await requestTVmaze(
    `/shows/${showId}?embed[]=cast&embed[]=episodes&embed[]=seasons&embed[]=crew&embed[]=akas`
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

export const getTVSeasonDetails = async (seasonId) => {
  if (!seasonId) throw new Error("A valid TVmaze season ID is required.");
  const data = await requestTVmaze(`/seasons/${seasonId}/episodes`);
  return {
    episodes: data,
    episodeCount: data.length,
    source: "tvmaze",
    sourceId: seasonId,
  };
};

export const getTVEpisodeDetails = async (episodeId) => {
  if (!episodeId) throw new Error("A valid TVmaze episode ID is required.");
  return requestTVmaze(`/episodes/${episodeId}`);
};

export const getTVSchedule = async (date, country = "US") => {
  const params = new URLSearchParams();
  if (date) params.set("date", date);
  if (country) params.set("country", country);
  return requestTVmaze(`/schedule?${params.toString()}`);
};

export const getTVWebSchedule = async (date) => {
  const suffix = date ? `?date=${encodeURIComponent(date)}` : "";
  return requestTVmaze(`/schedule/web${suffix}`);
};
