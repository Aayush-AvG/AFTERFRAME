const TMDB_BASE_URL = "https://api.themoviedb.org/3";
const REQUEST_TIMEOUT_MS = 12_000;
const CACHE_TTL_MS = 45_000;
const MAX_CACHE_ENTRIES = 250;

const cache = new Map();
const inFlight = new Map();

const readCache = (key) => {
  const entry = cache.get(key);
  if (!entry) return undefined;

  if (entry.expiresAt <= Date.now()) {
    cache.delete(key);
    return undefined;
  }

  // Refresh insertion order for a small LRU-style bound.
  cache.delete(key);
  cache.set(key, entry);
  return entry.data;
};

const writeCache = (key, data) => {
  cache.delete(key);
  cache.set(key, { data, expiresAt: Date.now() + CACHE_TTL_MS });

  while (cache.size > MAX_CACHE_ENTRIES) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey === undefined) break;
    cache.delete(oldestKey);
  }
};

const createUpstreamRequest = (path, token) => {
  const controller = new AbortController();
  const timer = setTimeout(() => {
    controller.abort(
      new DOMException("TMDB upstream request timed out.", "TimeoutError")
    );
  }, REQUEST_TIMEOUT_MS);

  const promise = (async () => {
    try {
      const url = new URL(`${TMDB_BASE_URL}${path}`);
      if (url.origin !== "https://api.themoviedb.org" || !url.pathname.startsWith("/3/")) {
        const error = new Error("Invalid TMDB API path.");
        error.status = 400;
        throw error;
      }

      const response = await fetch(url, {
        method: "GET",
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${token}`,
        },
        signal: controller.signal,
      });

      const body = await response.text();
      let data = null;

      if (body.trim()) {
        try {
          data = JSON.parse(body);
        } catch {
          const error = new Error("TMDB returned an invalid JSON response.");
          error.status = 502;
          error.code = "TMDB_INVALID_JSON";
          throw error;
        }
      }

      if (!response.ok) {
        const error = new Error(
          data?.status_message || `TMDB returned HTTP ${response.status}.`
        );
        error.status = response.status;
        error.code = "TMDB_HTTP_ERROR";
        throw error;
      }

      writeCache(path, data);
      return data;
    } catch (cause) {
      if (cause?.status) throw cause;

      if (
        controller.signal.aborted &&
        controller.signal.reason?.name === "TimeoutError"
      ) {
        const error = new Error(
          `TMDB did not respond within ${REQUEST_TIMEOUT_MS / 1000} seconds.`
        );
        error.status = 504;
        error.code = "TMDB_TIMEOUT";
        throw error;
      }

      if (controller.signal.aborted) throw controller.signal.reason || cause;

      const error = new Error("The AFTERFRAME backend could not reach TMDB.");
      error.status = 502;
      error.code = "TMDB_NETWORK_ERROR";
      error.cause = cause;
      throw error;
    } finally {
      clearTimeout(timer);
    }
  })();

  return { promise };
};

export const requestTMDB = async (path) => {
  const token = process.env.TMDB_API_READ_ACCESS_TOKEN;

  if (!token) {
    const error = new Error(
      "TMDB is not configured. Add TMDB_API_READ_ACCESS_TOKEN to the Render service environment."
    );
    error.status = 503;
    error.code = "TMDB_NOT_CONFIGURED";
    throw error;
  }

  if (typeof path !== "string" || !path.startsWith("/")) {
    const error = new Error("A valid TMDB API path is required.");
    error.status = 400;
    throw error;
  }

  const cached = readCache(path);
  if (cached !== undefined) return cached;

  let entry = inFlight.get(path);
  if (!entry) {
    entry = createUpstreamRequest(path, token);
    inFlight.set(path, entry);
  }

  try {
    return await entry.promise;
  } finally {
    if (inFlight.get(path) === entry) inFlight.delete(path);
  }
};
