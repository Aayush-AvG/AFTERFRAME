import { createMemoryCache } from "./memory-cache.js";

const MIRURO_BASE_URL = (process.env.MIRURO_API_BASE_URL || "https://api.hiyori.tv").replace(/\/$/, "");
const cache = createMemoryCache({ maxEntries: 300 });

const canonicalizePath = (path) => {
  const [pathname, query = ""] = String(path).split("?", 2);
  if (!query) return pathname;
  const params = new URLSearchParams(query);
  params.sort();
  const search = params.get("query");
  if (search != null) params.set("query", search.trim().toLocaleLowerCase());
  return `${pathname}?${params.toString()}`;
};

const cachePolicyFor = (path) => {
  if (path.startsWith("/info/")) return { ttlMs: 6 * 60 * 60_000, staleMs: 24 * 60 * 60_000 };
  if (path.startsWith("/episodes/")) return { ttlMs: 3 * 60_000, staleMs: 30 * 60_000 };
  if (path.startsWith("/search")) return { ttlMs: 60_000, staleMs: 5 * 60_000 };
  return { ttlMs: 3 * 60_000, staleMs: 20 * 60_000 };
};

const fetchMiruro = async (path) => {
  const response = await fetch(`${MIRURO_BASE_URL}${path}`, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(20_000),
  });
  const text = await response.text();
  let data;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { message: text };
  }
  if (!response.ok) {
    const error = new Error(data?.message || data?.error || `Miruro API request failed (${response.status}).`);
    error.status = response.status;
    throw error;
  }
  return data;
};

export const requestMiruro = async (path) => {
  const key = canonicalizePath(path);
  // Playback URLs and temporary source tokens are volatile by design.
  if (key.startsWith("/watch/")) return fetchMiruro(key);
  return cache.getOrLoad(key, () => fetchMiruro(key), cachePolicyFor(key));
};

export const getMiruroCacheStats = () => cache.stats();

const enc = (value) => encodeURIComponent(String(value));
export const getSpotlight = () => requestMiruro("/spotlight");
export const getTrending = () => requestMiruro("/trending");
export const getRecent = () => requestMiruro("/recent");
export const searchAnime = ({ query, page = 1, perPage = 20 }) =>
  requestMiruro(`/search?${new URLSearchParams({ query, page: String(page), per_page: String(perPage) })}`);
export const getAnimeInfo = (id) => requestMiruro(`/info/${enc(id)}`);
export const getAnimeEpisodes = (id) => requestMiruro(`/episodes/${enc(id)}`);
export const getAnimeWatch = (episodeId) => requestMiruro(`/${episodeId}`);