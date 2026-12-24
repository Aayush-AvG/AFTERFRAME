import { cachedRequest } from "@/services/request_cache";

const API_BASE = String(import.meta.env?.VITE_API_BASE_URL || "")
  .trim()
  .replace(/\/+$/, "");

const ANILIST_CACHE = {
  search: { ttlMs: 60_000, staleTtlMs: 3 * 60_000 },
  details: { ttlMs: 15 * 60_000, staleTtlMs: 45 * 60_000 },
  trending: { ttlMs: 2 * 60_000, staleTtlMs: 8 * 60_000 },
  airing: { ttlMs: 3 * 60_000, staleTtlMs: 10 * 60_000 },
  recent: { ttlMs: 5 * 60_000, staleTtlMs: 15 * 60_000 },
};

const MIRURO_CACHE = {
  episodes: { ttlMs: 4 * 60_000, staleTtlMs: 30 * 60_000 },
};

const combineSignals = (signal, timeoutMs = 18_000) => {
  const timeoutSignal = AbortSignal.timeout(timeoutMs);
  if (!signal) return timeoutSignal;
  if (typeof AbortSignal.any === "function") return AbortSignal.any([signal, timeoutSignal]);
  return signal;
};

const parseResponse = async (response, provider) => {
  const bodyText = await response.text();
  let payload = null;

  if (bodyText.trim()) {
    try {
      payload = JSON.parse(bodyText);
    } catch {
      throw new Error(`${provider} returned an invalid response. Check the AFTERFRAME API route.`);
    }
  }

  if (!response.ok) {
    const error = new Error(payload?.error || `${provider} request failed (${response.status}).`);
    error.status = response.status;
    error.provider = provider.toLowerCase();
    error.retryAfter = response.headers.get("retry-after");
    throw error;
  }

  return payload ?? {};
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

const requestJSON = async (url, provider, signal, timeoutMs = 18_000) => {
  let response;

  try {
    response = await fetch(url, {
      headers: { Accept: "application/json" },
      signal: combineSignals(signal, timeoutMs),
    });
  } catch (cause) {
    if (cause?.name === "TimeoutError") {
      throw new Error(`${provider} request timed out. Please retry.`, { cause });
    }
    if (cause?.name === "AbortError") throw cause;
    throw new Error(`Could not reach the AFTERFRAME API for ${provider}.`, { cause });
  }

  return parseResponse(response, provider);
};

const requestAniList = (path, { signal, cache = true, ttlMs, staleTtlMs } = {}) => {
  const normalizedPath = canonicalPath(path);
  const policy = path.startsWith("/search")
    ? ANILIST_CACHE.search
    : path.startsWith("/details/")
      ? ANILIST_CACHE.details
      : path.startsWith("/airing")
        ? ANILIST_CACHE.airing
        : path.startsWith("/recent")
          ? ANILIST_CACHE.recent
          : ANILIST_CACHE.trending;
  const url = `${API_BASE}/api/anilist${normalizedPath}`;
  const load = () => requestJSON(url, "AniList", undefined);

  if (!cache) return requestJSON(url, "AniList", signal);

  return cachedRequest(`anilist:${normalizedPath}`, load, {
    ttlMs: ttlMs ?? policy.ttlMs,
    staleTtlMs: staleTtlMs ?? policy.staleTtlMs,
    signal,
  });
};

const requestMiruro = (path, { signal, cache = true, ttlMs, staleTtlMs, timeoutMs = 18_000 } = {}) => {
  const normalizedPath = canonicalPath(path);
  const url = `${API_BASE}/api/anime${normalizedPath}`;
  const load = () => requestJSON(url, "Miruro", undefined, timeoutMs);

  if (!cache || normalizedPath.startsWith("/watch")) {
    return requestJSON(url, "Miruro", signal, timeoutMs);
  }

  const policy = MIRURO_CACHE.episodes;
  return cachedRequest(`miruro:${normalizedPath}`, load, {
    ttlMs: ttlMs ?? policy.ttlMs,
    staleTtlMs: staleTtlMs ?? policy.staleTtlMs,
    signal,
  });
};

const listFrom = (payload) => {
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload?.media)) return payload.media;
  if (Array.isArray(payload?.results)) return payload.results;
  if (Array.isArray(payload?.Page?.media)) return payload.Page.media;
  if (Array.isArray(payload?.data?.Page?.media)) return payload.data.Page.media;
  if (Array.isArray(payload?.items)) return payload.items;
  return [];
};

const connectionNodes = (value) => {
  if (Array.isArray(value)) return value;
  if (Array.isArray(value?.nodes)) return value.nodes;
  if (Array.isArray(value?.edges)) {
    return value.edges.map((edge) => edge?.node ? { ...edge.node, ...edge } : edge);
  }
  return [];
};

const personName = (person) => {
  if (typeof person?.name === "string") return person.name;
  return person?.name?.full || person?.name?.userPreferred || person?.name?.native || "Unknown";
};

const asImage = (image) => {
  if (!image) return null;
  if (typeof image === "string") return { original: image, large: image, medium: image };
  return image;
};

export const normalizeAnime = (item = {}) => {
  const id = item.id ?? item.anilistId ?? item.anilist_id;
  const rawTitle = item.title || {};
  const titleEnglish = rawTitle.english || rawTitle.userPreferred || rawTitle.romaji || item.name || "Untitled";
  const poster =
    item.coverImage?.extraLarge ||
    item.coverImage?.large ||
    item.coverImage?.medium ||
    item.poster ||
    item.image?.original ||
    item.image?.large ||
    (typeof item.image === "string" ? item.image : null) ||
    item.cover ||
    null;

  const startDate = item.startDate && typeof item.startDate === "object"
    ? item.startDate
    : item.startDate
      ? { year: Number(String(item.startDate).slice(0, 4)) || null }
      : null;
  const releaseDate = startDate?.year
    ? [startDate.year, startDate.month, startDate.day].filter(Boolean).join("-")
    : item.seasonYear
      ? String(item.seasonYear)
      : null;

  const characters = connectionNodes(item.characters).map((entry) => {
    const node = entry.node || entry;
    const japanese = connectionNodes(entry.japaneseVoiceActors || entry.voiceActors);
    const english = connectionNodes(entry.englishVoiceActors);
    const voiceActors = [...japanese, ...english]
      .filter((actor, index, actors) =>
        actors.findIndex((candidate) =>
          candidate.id === actor.id && candidate.language === actor.language
        ) === index
      )
      .map((actor) => ({
        ...actor,
        name: actor.name || personName(actor),
        image: asImage(actor.image),
      }));

    return {
      ...node,
      name: node.name || personName(node),
      role: entry.role || node.role || "Character",
      image: asImage(node.image),
      voiceActors,
    };
  });

  const staff = connectionNodes(item.staff).map((entry) => {
    const node = entry.node || entry;
    return {
      ...node,
      name: node.name || personName(node),
      role: entry.role || entry.roleNotes || node.role || "Staff",
      image: asImage(node.image),
    };
  });

  const studios = connectionNodes(item.studios)
    .map((studio) => typeof studio === "string" ? studio : studio?.name)
    .filter(Boolean);

  const recommendations = connectionNodes(item.recommendations)
    .map((entry) => entry.mediaRecommendation || entry.node || entry)
    .filter((entry) => entry?.id != null);

  const related = connectionNodes(item.relations)
    .map((entry) => ({
      ...(entry.node || entry),
      relationType: entry.relationType || entry.type || "RELATED",
    }))
    .filter((entry) => entry?.id != null);

  const averageScore = Number(item.averageScore ?? item.meanScore) || null;
  const format = String(item.format || item.type || "TV").toLowerCase();
  const mediaType = format === "movie" ? "movie" : "tv";
  const trailer = item.trailer?.id
    ? { key: item.trailer.id, site: String(item.trailer.site || "youtube").toLowerCase(), type: "Trailer" }
    : null;

  return {
    ...item,
    id: id == null ? null : String(id),
    anilistId: id == null ? null : String(id),
    provider: "anilist",
    providerId: id == null ? null : String(id),
    category: "anime",
    media_type: mediaType,
    format,
    name: titleEnglish,
    title: {
      english: rawTitle.english || titleEnglish,
      romaji: rawTitle.romaji || titleEnglish,
      native: rawTitle.native || "",
      userPreferred: rawTitle.userPreferred || titleEnglish,
    },
    originalTitle: rawTitle.native || rawTitle.romaji || titleEnglish,
    description: item.description || "",
    overview: item.description || "",
    poster,
    image: asImage(poster),
    coverImage: item.coverImage || { extraLarge: poster, large: poster, medium: poster },
    bannerImage: item.bannerImage || null,
    backdrop: item.bannerImage || poster,
    startDate,
    releaseDate,
    status: item.status || "",
    totalEpisodes: Number(item.episodes) || null,
    episodeCount: Number(item.episodes) || null,
    duration: Number(item.duration) || null,
    averageScore,
    rating: averageScore,
    genres: Array.isArray(item.genres) ? item.genres : [],
    characters,
    staff,
    studios,
    recommendations,
    related,
    videos: trailer ? [trailer] : [],
    trailer: item.trailer || null,
    lastEpisode: item.lastEpisode ?? item.episode ?? null,
    lastAiredAt: item.lastAiredAt ?? null,
    raw: item,
  };
};

const normalizeEpisode = (episode = {}, index = 0) => ({
  ...episode,
  id: episode.id,
  providerId: episode.id,
  number: Number(episode.number ?? episode.episodeNumber ?? episode.episode_number) || index + 1,
  episode: Number(episode.number ?? episode.episodeNumber ?? episode.episode_number) || index + 1,
  season: Number(episode.season ?? episode.seasonNumber ?? episode.season_number) || 1,
  title: episode.title || episode.name || `Episode ${episode.number || episode.episodeNumber || index + 1}`,
  name: episode.title || episode.name || `Episode ${episode.number || index + 1}`,
  audio: episode.audio || "sub",
  provider: episode.provider || "",
  image: asImage(episode.image || episode.thumbnail),
  raw: episode,
});

export const getAnimeSpotlight = async (options = {}) =>
  listFrom(await requestAniList("/trending", options)).map(normalizeAnime);

export const getTopAiringAnime = async (options = {}) =>
  listFrom(await requestAniList("/airing", options)).map(normalizeAnime);

export const getRecentAnimeEpisodes = async (options = {}) =>
  listFrom(await requestAniList("/recent", options)).map(normalizeAnime);

export const searchAnime = async (query, { signal, page = 1, perPage = 20 } = {}) => {
  if (!String(query || "").trim()) return [];
  const params = new URLSearchParams({
    query: String(query).trim(),
    page: String(page),
    perPage: String(perPage),
  });
  return listFrom(await requestAniList(`/search?${params.toString()}`, { signal })).map(normalizeAnime);
};

export const getAnimeInfo = async (id, options = {}) => {
  if (!id) throw new Error("A valid AniList anime ID is required.");
  const payload = await requestAniList(`/details/${encodeURIComponent(id)}`, options);
  // The AFTERFRAME backend returns the Media object directly, not a GraphQL envelope.
  const media = payload?.Media || payload?.data?.Media || payload;
  if (!media || typeof media !== "object" || media.id == null) {
    throw new Error("AniList could not find this anime title.");
  }
  return normalizeAnime(media);
};

// Miruro is retained only as the episode/source bridge. AniList media IDs are
// passed to the existing Miruro endpoint; episode watch IDs stay provider-specific.
export const getAnimeEpisodeProviders = async (id, options = {}) => {
  if (!id) throw new Error("A valid AniList anime ID is required.");
  const data = await requestMiruro(`/episodes/${encodeURIComponent(id)}`, options);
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
      a.number - b.number ||
      a.provider.localeCompare(b.provider) ||
      a.audio.localeCompare(b.audio)
    ),
    raw: data,
  };
};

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

export const getAnimeWatchSources = async (episodeId, { signal } = {}) => {
  if (!episodeId || !String(episodeId).startsWith("watch/")) {
    throw new Error("A valid Miruro episode ID is required.");
  }

  const params = new URLSearchParams({ id: episodeId });
  const data = await requestMiruro(`/watch?${params}`, { signal, cache: false });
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

  const sources = (Array.isArray(payload?.streams) ? payload.streams : [])
    .map((stream, index) => {
      const originalUrl = stream.url;
      const streamType = String(stream.type || "").toLowerCase();
      const isEmbed = streamType === "embed" || streamType === "iframe";
      const detectedType = streamType ||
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

  return { ...payload, sources, raw: data };
};