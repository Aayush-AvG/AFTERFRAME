import { createMemoryCache } from "./memory-cache.js";

const TMDB_BASE_URL = "https://api.themoviedb.org/3";
const REQUEST_TIMEOUT_MS = 12_000;
const cache = createMemoryCache({ maxEntries: 400 });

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
  const pathname = path.split("?", 1)[0];

  if (/^\/search\//.test(pathname) || /^\/find\//.test(pathname)) {
    return { ttlMs: 90_000, staleMs: 8 * 60_000 };
  }
  if (/^\/tv\/\d+\/season\/\d+$/.test(pathname)) {
    return { ttlMs: 3 * 60 * 60_000, staleMs: 24 * 60 * 60_000 };
  }
  if (/^\/(movie|tv)\/\d+$/.test(pathname)) {
    return { ttlMs: 30 * 60_000, staleMs: 24 * 60 * 60_000 };
  }
  if (/^\/(trending|discover)\//.test(pathname) || /\/(popular|upcoming)$/.test(pathname)) {
    return { ttlMs: 4 * 60_000, staleMs: 30 * 60_000 };
  }
  return { ttlMs: 2 * 60_000, staleMs: 10 * 60_000 };
};

export const getTMDBCacheControl = (path) => {
  const pathname = String(path).split("?", 1)[0];
  if (/^\/search\//.test(pathname) || /^\/find\//.test(pathname)) {
    return "public, max-age=45, stale-while-revalidate=180";
  }
  if (/^\/tv\/\d+\/season\/\d+$/.test(pathname)) {
    return "public, max-age=300, stale-while-revalidate=7200";
  }
  if (/^\/(movie|tv)\/\d+$/.test(pathname)) {
    return "public, max-age=300, stale-while-revalidate=3600";
  }
  return "public, max-age=120, stale-while-revalidate=600";
};

const createUpstreamRequest = async (path, token) => {
  const controller = new AbortController();
  const timer = setTimeout(() => {
    controller.abort(new DOMException("TMDB upstream request timed out.", "TimeoutError"));
  }, REQUEST_TIMEOUT_MS);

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
      const error = new Error(data?.status_message || `TMDB returned HTTP ${response.status}.`);
      error.status = response.status;
      error.code = response.status === 429 ? "TMDB_RATE_LIMITED" : "TMDB_HTTP_ERROR";
      throw error;
    }

    return data;
  } catch (cause) {
    if (cause?.status) throw cause;
    if (controller.signal.aborted && controller.signal.reason?.name === "TimeoutError") {
      const error = new Error(`TMDB did not respond within ${REQUEST_TIMEOUT_MS / 1000} seconds.`);
      error.status = 504;
      error.code = "TMDB_TIMEOUT";
      throw error;
    }
    const error = new Error("The AFTERFRAME backend could not reach TMDB.");
    error.status = 502;
    error.code = "TMDB_NETWORK_ERROR";
    error.cause = cause;
    throw error;
  } finally {
    clearTimeout(timer);
  }
};

export const requestTMDB = async (path) => {
  const token = process.env.TMDB_API_READ_ACCESS_TOKEN;
  if (!token) {
    const error = new Error("TMDB is not configured. Add TMDB_API_READ_ACCESS_TOKEN to the Render service environment.");
    error.status = 503;
    error.code = "TMDB_NOT_CONFIGURED";
    throw error;
  }

  if (typeof path !== "string" || !path.startsWith("/")) {
    const error = new Error("A valid TMDB API path is required.");
    error.status = 400;
    throw error;
  }

  const key = canonicalizePath(path);
  const policy = cachePolicyFor(key);
  return cache.getOrLoad(key, () => createUpstreamRequest(key, token), policy);
};

export const getTMDBCacheStats = () => cache.stats();