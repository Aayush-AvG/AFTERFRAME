import { cachedRequest } from "@/services/request_cache";

const API_BASE = (import.meta.env?.VITE_API_BASE_URL || "").replace(/\/$/, "");

const proxyStreamUrl = (url) => {
  if (!url || typeof url !== "string") return url;

  try {
    const parsed = new URL(url);

    if (parsed.protocol !== "https:") return url;

    return `${API_BASE}/api/anime/proxy?url=${encodeURIComponent(parsed.href)}`;
  } catch {
    return url;
  }
};

const animeCachePolicy = (path) => {
  if (path.startsWith("/info/")) return { ttlMs: 6 * 60 * 60_000, staleTtlMs: 24 * 60 * 60_000 };
  if (path.startsWith("/episodes/")) return { ttlMs: 4 * 60_000, staleTtlMs: 30 * 60_000 };
  if (path.startsWith("/search")) return { ttlMs: 60_000, staleTtlMs: 5 * 60_000 };
  return { ttlMs: 3 * 60_000, staleTtlMs: 20 * 60_000 };
};

const fetchAnime = async (path, signal) => {
  const timeoutSignal = AbortSignal.timeout(20_000);
  const requestSignal = signal && typeof AbortSignal.any === "function"
    ? AbortSignal.any([signal, timeoutSignal])
    : signal || timeoutSignal;
  const response = await fetch(`${API_BASE}/api/anime${path}`, {
    headers: { Accept: "application/json" },
    signal: requestSignal,
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const error = new Error(data?.error || `Miruro request failed (${response.status}).`);
    error.status = response.status;
    throw error;
  }
  return data;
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

const request = (path, { signal, cache = true, ttlMs, staleTtlMs } = {}) => {
  if (!cache || path.startsWith("/watch")) return fetchAnime(path, signal);
  const key = canonicalPath(path);
  const policy = animeCachePolicy(key);
  return cachedRequest(`miruro:${key}`, () => fetchAnime(path), {
    ttlMs: ttlMs ?? policy.ttlMs,
    staleTtlMs: staleTtlMs ?? policy.staleTtlMs,
    signal,
  });
};

const listFrom = (payload) => {
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload?.results)) return payload.results;
  if (Array.isArray(payload?.data?.results)) return payload.data.results;
  if (Array.isArray(payload?.data)) return payload.data;
  if (Array.isArray(payload?.items)) return payload.items;
  return [];
};

const unwrapAnime = (payload) => {
  const candidates = [
    payload?.data?.Media,
    payload?.data?.media,
    payload?.data?.anime,
    payload?.data?.result,
    payload?.results?.Media,
    payload?.results?.media,
    payload?.result,
    payload?.anime,
    payload?.data,
    payload,
  ];
  return candidates.find((candidate) =>
    candidate && typeof candidate === "object" && !Array.isArray(candidate)
  ) || {};
};

const titleText = (title) =>
  typeof title === "string"
    ? title
    : title?.english || title?.userPreferred || title?.romaji || title?.native || "Untitled";

const nodesFrom = (value) => {
  if (Array.isArray(value)) return value;
  if (Array.isArray(value?.nodes)) return value.nodes;
  if (Array.isArray(value?.edges)) {
    return value.edges.map((edge) => edge?.node ? { ...edge.node, ...edge } : edge);
  }
  return [];
};

const normalizePersonName = (person) => {
  if (typeof person?.name === "string") return person.name;
  return person?.name?.full || person?.name?.userPreferred || person?.name?.native || "Unknown";
};

export const normalizeAnime = (item = {}) => {
  const id = item.id ?? item.anilistId ?? item.anilist_id;
  const rawTitle = item.title || item.name;
  const format = String(item.format || item.type || "TV").toUpperCase();
  const title = titleText(rawTitle);
  const poster =
    item.coverImage?.extraLarge ||
    item.coverImage?.large ||
    item.coverImage?.medium ||
    item.poster ||
    item.image?.original ||
    item.image ||
    item.cover ||
    null;
  const startYear =
    item.startDate?.year ||
    item.startDate ||
    item.seasonYear ||
    item.year ||
    null;

  const characters = nodesFrom(item.characters).map((entry) => {
    const node = entry.node || entry;
    const voiceActors = nodesFrom(entry.voiceActors).map((actor) => ({
      ...actor,
      name: actor.name || normalizePersonName(actor),
    }));
    return {
      ...node,
      name: node.name || normalizePersonName(node),
      role: entry.role || node.role || "Character",
      image: node.image || null,
      voiceActors,
    };
  });

  const staff = nodesFrom(item.staff).map((entry) => {
    const node = entry.node || entry;
    return {
      ...node,
      name: node.name || normalizePersonName(node),
      role: entry.role || entry.roleNotes || node.role || "Staff",
      image: node.image || null,
    };
  });

  const studios = nodesFrom(item.studios).map((studio) =>
    typeof studio === "string" ? studio : studio.name
  ).filter(Boolean);

  const recommendations = nodesFrom(item.recommendations).map((entry) => {
    const node = entry.node || entry;
    return node.mediaRecommendation || node.media || node;
  }).filter(Boolean);

  const related = nodesFrom(item.relations || item.related).map((entry) => ({
    ...(entry.node || entry),
    relationType: entry.relationType || entry.type || entry.node?.relationType || "RELATED",
  }));

  const score = Number(item.averageScore ?? item.meanScore ?? item.rating) || null;
  const episodeCount = Number(item.episodes ?? item.totalEpisodes) || null;
  const duration = Number(item.duration) || null;

  return {
    ...item,
    id,
    provider: "miruro",
    providerId: id,
    category: "anime",
    format: format === "MOVIE" ? "movie" : format.toLowerCase(),
    name: title,
    title: {
      english: rawTitle?.english || (typeof rawTitle === "string" ? rawTitle : null) || title,
      romaji: rawTitle?.romaji || title,
      native: rawTitle?.native || "",
      userPreferred: rawTitle?.userPreferred || title,
    },
    originalTitle: rawTitle?.native || rawTitle?.romaji || item.originalTitle || title,
    description: item.description || item.overview || "",
    overview: item.description || item.overview || "",
    poster,
    image: { original: poster, medium: poster },
    coverImage: item.coverImage || { large: poster, extraLarge: poster },
    bannerImage: item.bannerImage || item.banner || null,
    startDate: typeof item.startDate === "object" ? item.startDate : item.startDate ? { year: Number(String(item.startDate).slice(0, 4)) || null } : null,
    releaseDate: startYear ? String(typeof startYear === "object" ? startYear.year : startYear) : null,
    status: item.status || "",
    totalEpisodes: episodeCount,
    duration,
    averageScore: score,
    genres: Array.isArray(item.genres) ? item.genres : [],
    characters,
    staff,
    studios,
    recommendations,
    related,
    raw: item,
  };
};

export const normalizeEpisode = (episode = {}, index = 0) => ({
  ...episode,
  id: episode.id,
  providerId: episode.id,
  number: Number(episode.number ?? episode.episodeNumber ?? episode.episode_number) || index + 1,
  episode: Number(episode.number ?? episode.episodeNumber ?? episode.episode_number) || index + 1,
  season: Number(episode.season ?? episode.seasonNumber ?? episode.season_number) || 1,
  title: episode.title || `Episode ${episode.number || episode.episodeNumber || index + 1}`,
  name: episode.title || `Episode ${episode.number || index + 1}`,
  audio: episode.audio || "sub",
  provider: episode.provider || "",
  image: episode.image ? { original: episode.image, medium: episode.image } : null,
  raw: episode,
});

export const getAnimeSpotlight = async (options = {}) =>
  listFrom(await request("/spotlight", options)).map(normalizeAnime);

export const getTopAiringAnime = async (options = {}) =>
  listFrom(await request("/trending", options)).map(normalizeAnime);

export const getRecentAnimeEpisodes = async (options = {}) =>
  listFrom(await request("/recent", options)).map(normalizeAnime);

export const searchAnime = async (query, { signal, page = 1, perPage = 20 } = {}) => {
  if (!query?.trim()) return [];
  const params = new URLSearchParams({
    query: query.trim(),
    page: String(page),
    per_page: String(perPage),
  });
  return listFrom(await request(`/search?${params}`, { signal })).map(normalizeAnime);
};

export const getAnimeInfo = async (id, options = {}) => {
  if (!id) throw new Error("A valid Miruro anime identifier is required.");
  return normalizeAnime(unwrapAnime(await request(`/info/${encodeURIComponent(id)}`, options)));
};

export const getAnimeEpisodeProviders = async (id, options = {}) => {
  if (!id) throw new Error("A valid Miruro anime identifier is required.");
  const data = await request(`/episodes/${encodeURIComponent(id)}`, options);
  const providers = data?.providers || data?.results?.providers || data?.data?.providers || {};
  const episodes = [];

  for (const [providerName, providerData] of Object.entries(providers)) {
    const groups = providerData?.episodes || {};
    for (const audio of ["sub", "dub"]) {
      for (const episode of Array.isArray(groups[audio]) ? groups[audio] : []) {
        episodes.push(normalizeEpisode(
          { ...episode, provider: providerName, audio },
          episodes.length
        ));
      }
    }
  }

  return {
    mappings: data?.mappings || data?.results?.mappings || {},
    providers: Object.keys(providers),
    episodes: episodes.sort((a, b) =>
      a.number - b.number || a.provider.localeCompare(b.provider) || a.audio.localeCompare(b.audio)
    ),
    raw: data,
  };
};


export const getAnimeWatchSources = async (episodeId, { signal } = {}) => {
  if (!episodeId || !String(episodeId).startsWith("watch/")) {
    throw new Error("A valid Miruro episode ID is required.");
  }

  const params = new URLSearchParams({ id: episodeId });
  const data = await request(`/watch?${params}`, { signal, cache: false });

  const payload = data?.results || data?.data || data;

  const subtitles = (payload?.subtitles || []).map((track) => {
    const originalUrl = track.file || track.url || track.src;

    return {
      url: proxyStreamUrl(originalUrl),
      originalUrl,
      label: track.label || track.lang || "Subtitle",
      lang: track.lang || track.language || "und",
      default: track.default === true,
    };
  });

  const sources = (
    Array.isArray(payload?.streams) ? payload.streams : []
  )
    .map((stream, index) => {
      const originalUrl = stream.url;
      const streamType = String(stream.type || "").toLowerCase();

      const isEmbed =
        streamType === "embed" ||
        streamType === "iframe";

      const detectedType =
        streamType ||
        (/\.m3u8(?:$|[?#])/i.test(originalUrl || "")
          ? "hls"
          : /\.mp4(?:$|[?#])/i.test(originalUrl || "")
            ? "mp4"
            : "unknown");

      return {
        id: `${index}-${originalUrl}`,
        url: isEmbed ? originalUrl : proxyStreamUrl(originalUrl),
        originalUrl,
        type: detectedType,
        quality: stream.quality || "Auto",
        subtitles,
        server: stream.server || stream.provider || "",
      };
    })
    .filter((source) => source.url);

  return {
    ...payload,
    sources,
    raw: data,
  };
};
