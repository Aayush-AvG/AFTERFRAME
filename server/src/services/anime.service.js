/* global process */
const MIRURO_BASE_URL = (process.env.MIRURO_API_BASE_URL || "https://api.hiyori.tv").replace(/\/$/, "");
const CACHE_TTL_MS = 45_000;
const cache = new Map();
export const requestMiruro = async (path) => {
  const cached = cache.get(path);
  if (cached && cached.expiresAt > Date.now()) return cached.data;
  const response = await fetch(`${MIRURO_BASE_URL}${path}`, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(20_000) });
  const text = await response.text();
  let data;
  try { data = text ? JSON.parse(text) : null; } catch { data = { message: text }; }
  if (!response.ok) { const error = new Error(data?.message || data?.error || `Miruro API request failed (${response.status}).`); error.status = response.status; throw error; }
  cache.set(path, { data, expiresAt: Date.now() + CACHE_TTL_MS });
  return data;
};
const enc = (value) => encodeURIComponent(String(value));
export const getSpotlight = () => requestMiruro("/spotlight");
export const getTrending = () => requestMiruro("/trending");
export const getRecent = () => requestMiruro("/recent");
export const searchAnime = ({ query, page = 1, perPage = 20 }) => requestMiruro(`/search?${new URLSearchParams({ query, page: String(page), per_page: String(perPage) })}`);
export const getAnimeInfo = (id) => requestMiruro(`/info/${enc(id)}`);
export const getAnimeEpisodes = (id) => requestMiruro(`/episodes/${enc(id)}`);
export const getAnimeWatch = (episodeId) => requestMiruro(`/${episodeId}`);
