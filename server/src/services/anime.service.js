import { createMemoryCache } from "./memory-cache.js";

const MIRURO_BASE_URL = (process.env.MIRURO_API_BASE_URL || "https://api.hiyori.tv").replace(/\/$/, "");
const cache = createMemoryCache({ maxEntries: 240 });

const canonicalizePath = (path) => {
  const [pathname, query = ""] = String(path).split("?", 2);
  if (!query) return pathname;
  const params = new URLSearchParams(query);
  params.sort();
  return `${pathname}?${params.toString()}`;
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
    const error = new Error(
      data?.message || data?.error || `Miruro API request failed (${response.status}).`
    );
    error.status = response.status;
    throw error;
  }

  return data;
};

const requestMiruro = async (path) => {
  const key = canonicalizePath(path);

  // Episode availability is relatively stable; watch URLs are volatile and never cached.
  if (key.startsWith("/watch/")) return fetchMiruro(key);

  return cache.getOrLoad(
    key,
    () => fetchMiruro(key),
    { ttlMs: 3 * 60_000, staleMs: 30 * 60_000 }
  );
};

export const getMiruroCacheStats = () => cache.stats();
export const getAnimeEpisodes = (id) =>
  requestMiruro(`/episodes/${encodeURIComponent(String(id))}`);
export const getAnimeWatch = (episodeId) =>
  requestMiruro(`/${String(episodeId).replace(/^\//, "")}`);