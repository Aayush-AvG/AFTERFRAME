const MIRURO_BASE_URL = (
  process.env.MIRURO_API_BASE_URL ||
  "https://api.hiyori.tv"
).replace(/\/$/, "");

const UPSTREAM_TIMEOUT_MS = 13_500;
const CACHE_TTL_MS = 45_000;
const MAX_CACHE_ENTRIES = 250;

const cache = new Map();
const inFlight = new Map();

const cacheRead = (key) => {
  const entry = cache.get(key);

  if (!entry) return undefined;

  if (entry.expiresAt <= Date.now()) {
    cache.delete(key);
    return undefined;
  }

  cache.delete(key);
  cache.set(key, entry);

  return entry.data;
};

const cacheWrite = (key, data, ttl = CACHE_TTL_MS) => {
  cache.delete(key);

  cache.set(key, {
    data,
    expiresAt: Date.now() + ttl
  });

  while (cache.size > MAX_CACHE_ENTRIES) {
    cache.delete(cache.keys().next().value);
  }
};

const parsePayload = async (response) => {
  const text = await response.text();

  if (/^\s*<(?:!doctype html|html)[\s>]/i.test(text)) {
    const error = new Error(
      "Miruro returned an HTML page instead of JSON."
    );

    error.status = 502;
    throw error;
  }

  if (!text.trim()) return null;

  try {
    return JSON.parse(text);
  } catch {
    const error = new Error(
      "Miruro returned malformed JSON."
    );

    error.status = 502;
    throw error;
  }
};

const createSharedRequest = (path, cacheMs) => {
  const controller = new AbortController();

  const timeout = setTimeout(() => {
    controller.abort(
      new DOMException(
        "Miruro timed out.",
        "TimeoutError"
      )
    );
  }, UPSTREAM_TIMEOUT_MS);

  const entry = {
    controller,
    consumers: new Set(),
    done: false,
    promise: null
  };

  entry.promise = (async () => {
    try {
      const response = await fetch(
        `${MIRURO_BASE_URL}${path}`,
        {
          headers: {
            Accept: "application/json"
          },
          signal: controller.signal
        }
      );

      const data = await parsePayload(response);

      if (!response.ok) {
        const error = new Error(
          data?.message ||
            data?.error ||
            `Miruro returned HTTP ${response.status}.`
        );

        error.status = response.status;
        throw error;
      }

      if (
        cacheMs > 0 &&
        !path.startsWith("/watch?")
      ) {
        cacheWrite(path, data, cacheMs);
      }

      return data;
    } catch (cause) {
      if (
        cause?.name === "TimeoutError" ||
        (controller.signal.aborted && !cause?.status)
      ) {
        const error = new Error(
          "Miruro did not respond before the 13.5-second upstream deadline."
        );

        error.status = 504;
        error.code = "MIRURO_TIMEOUT";

        throw error;
      }

      if (cause?.status) {
        throw cause;
      }

      const error = new Error(
        "The AFTERFRAME server could not reach Miruro."
      );

      error.status = 502;
      error.code = "MIRURO_NETWORK_ERROR";
      error.cause = cause;

      throw error;
    } finally {
      clearTimeout(timeout);

      entry.done = true;

      if (inFlight.get(path) === entry) {
        inFlight.delete(path);
      }
    }
  })();

  inFlight.set(path, entry);

  return entry;
};

const subscribe = (entry, signal) =>
  new Promise((resolve, reject) => {
    let settled = false;

    const release = () => {
      if (settled) return;

      settled = true;

      signal?.removeEventListener("abort", onAbort);
      entry.consumers.delete(release);

      if (
        !entry.done &&
        entry.consumers.size === 0
      ) {
        entry.controller.abort(
          new DOMException(
            "All Miruro callers disconnected.",
            "AbortError"
          )
        );
      }
    };

    const onAbort = () => {
      const reason =
        signal?.reason ||
        new DOMException("Request aborted.", "AbortError");

      release();
      reject(reason);
    };

    if (signal?.aborted) {
      onAbort();
      return;
    }

    entry.consumers.add(release);

    signal?.addEventListener("abort", onAbort, {
      once: true
    });

    entry.promise.then(
      (data) => {
        if (!settled) {
          release();
          resolve(data);
        }
      },
      (error) => {
        if (!settled) {
          release();
          reject(error);
        }
      }
    );
  });

export const requestMiruro = async (
  path,
  { signal, cacheMs = CACHE_TTL_MS } = {}
) => {
  if (signal?.aborted) {
    throw (
      signal.reason ||
      new DOMException("Request aborted.", "AbortError")
    );
  }

  const canCache =
    cacheMs > 0 && !path.startsWith("/watch?");

  if (canCache) {
    const cached = cacheRead(path);

    if (cached !== undefined) {
      return cached;
    }
  }

  // Never reuse a completed or aborted upstream request.
  let entry = inFlight.get(path);

  if (
    entry &&
    (entry.done || entry.controller.signal.aborted)
  ) {
    if (inFlight.get(path) === entry) {
      inFlight.delete(path);
    }

    entry = undefined;
  }

  entry ||= createSharedRequest(path, cacheMs);

  return subscribe(entry, signal);
};

const enc = (value) =>
  encodeURIComponent(String(value));

export const getSpotlight = (options) =>
  requestMiruro("/spotlight", options);

export const getTrending = (options) =>
  requestMiruro("/trending", options);

export const getRecent = (options) =>
  requestMiruro("/recent", options);

export const searchAnime = ({
  query,
  page = 1,
  perPage = 20,
  ...options
}) =>
  requestMiruro(
    `/search?${new URLSearchParams({
      query,
      page: String(page),
      per_page: String(perPage)
    })}`,
    {
      ...options,
      cacheMs: 15_000
    }
  );

export const getAnimeInfo = (id, options) =>
  requestMiruro(`/info/${enc(id)}`, options);

export const getAnimeEpisodes = (id, options) =>
  requestMiruro(`/episodes/${enc(id)}`, options);

export const getAnimeWatch = (episodeId, options) =>
  requestMiruro(`/${episodeId}`, {
    ...options,
    cacheMs: 0
  });