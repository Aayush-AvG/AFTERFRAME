const TMDB_BASE_URL = "https://api.themoviedb.org/3";

const TIMEOUT_MS = 12_000;
const CACHE_TTL_MS = 60_000;
const MAX_CACHE_ENTRIES = 250;

const cache = new Map();
const pending = new Map();

const cacheGet = (key) => {
  const item = cache.get(key);

  if (!item) return undefined;

  if (item.expiresAt <= Date.now()) {
    cache.delete(key);
    return undefined;
  }

  cache.delete(key);
  cache.set(key, item);

  return item.data;
};

const cacheSet = (key, data) => {
  cache.delete(key);

  cache.set(key, {
    data,
    expiresAt: Date.now() + CACHE_TTL_MS
  });

  while (cache.size > MAX_CACHE_ENTRIES) {
    cache.delete(cache.keys().next().value);
  }
};

const createEntry = (path, token) => {
  const controller = new AbortController();

  const entry = {
    controller,
    consumers: new Set(),
    done: false,
    promise: null
  };

  const timeout = setTimeout(() => {
    controller.abort(
      new DOMException(
        "TMDB upstream deadline exceeded.",
        "TimeoutError"
      )
    );
  }, TIMEOUT_MS);

  entry.promise = (async () => {
    try {
      const response = await fetch(
        `${TMDB_BASE_URL}${path}`,
        {
          headers: {
            Accept: "application/json",
            Authorization: `Bearer ${token}`
          },
          signal: controller.signal
        }
      );

      const body = await response.text();

      let data;

      try {
        data = body ? JSON.parse(body) : null;
      } catch {
        throw Object.assign(
          new Error("TMDB returned invalid JSON."),
          { status: 502 }
        );
      }

      if (!response.ok) {
        const error = new Error(
          data?.status_message ||
            `TMDB returned HTTP ${response.status}.`
        );

        error.status = response.status;

        throw error;
      }

      cacheSet(path, data);

      return data;
    } catch (cause) {
      if (cause?.status) {
        throw cause;
      }

      if (
        controller.signal.aborted &&
        controller.signal.reason?.name === "TimeoutError"
      ) {
        throw Object.assign(
          new Error(
            "TMDB did not respond before the 12-second deadline."
          ),
          {
            status: 504,
            code: "TMDB_TIMEOUT"
          }
        );
      }

      if (controller.signal.aborted) {
        throw controller.signal.reason || cause;
      }

      throw Object.assign(
        new Error(
          "The AFTERFRAME server could not reach TMDB."
        ),
        {
          status: 502,
          cause
        }
      );
    } finally {
      clearTimeout(timeout);

      entry.done = true;

      if (pending.get(path) === entry) {
        pending.delete(path);
      }
    }
  })();

  pending.set(path, entry);

  return entry;
};

const subscribe = (entry, signal) =>
  new Promise((resolve, reject) => {
    let settled = false;

    const release = () => {
      if (settled) return;

      settled = true;

      signal?.removeEventListener("abort", abort);
      entry.consumers.delete(release);

      if (
        !entry.done &&
        entry.consumers.size === 0
      ) {
        entry.controller.abort(
          new DOMException(
            "All TMDB callers disconnected.",
            "AbortError"
          )
        );
      }
    };

    const abort = () => {
      const reason =
        signal?.reason ||
        new DOMException("Request aborted.", "AbortError");

      release();
      reject(reason);
    };

    if (signal?.aborted) {
      abort();
      return;
    }

    entry.consumers.add(release);

    signal?.addEventListener("abort", abort, {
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

export const requestTMDB = async (
  path,
  { signal } = {}
) => {
  const token = process.env.TMDB_API_READ_ACCESS_TOKEN;

  if (!token) {
    throw Object.assign(
      new Error(
        "TMDB is not configured on the AFTERFRAME server. Set TMDB_API_READ_ACCESS_TOKEN."
      ),
      { status: 503 }
    );
  }

  if (signal?.aborted) {
    throw (
      signal.reason ||
      new DOMException("Request aborted.", "AbortError")
    );
  }

  const cached = cacheGet(path);

  if (cached !== undefined) {
    return cached;
  }

  // Discard stale entries before joining an in-flight request.
  let entry = pending.get(path);

  if (
    entry &&
    (entry.done || entry.controller.signal.aborted)
  ) {
    if (pending.get(path) === entry) {
      pending.delete(path);
    }

    entry = undefined;
  }

  entry ||= createEntry(path, token);

  return subscribe(entry, signal);
};