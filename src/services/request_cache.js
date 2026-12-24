const entries = new Map();
const inFlight = new Map();
const failures = new Map();
const MAX_CACHE_ENTRIES = 240;

const touch = (key, entry) => {
  entries.delete(key);
  entries.set(key, entry);
};

const trimCache = () => {
  while (entries.size > MAX_CACHE_ENTRIES) {
    const oldest = entries.keys().next().value;
    if (oldest === undefined) break;
    entries.delete(oldest);
  }
  while (failures.size > MAX_CACHE_ENTRIES) {
    const oldest = failures.keys().next().value;
    if (oldest === undefined) break;
    failures.delete(oldest);
  }
};

const abortError = (signal) => {
  if (signal?.reason instanceof Error) return signal.reason;
  return new DOMException('The request was cancelled.', 'AbortError');
};

const observeWithSignal = (promise, signal) => {
  if (!signal) return promise;
  if (signal.aborted) return Promise.reject(abortError(signal));

  return new Promise((resolve, reject) => {
    const onAbort = () => reject(abortError(signal));
    signal.addEventListener('abort', onAbort, { once: true });

    promise.then(resolve, reject).finally(() => {
      signal.removeEventListener('abort', onAbort);
    });
  });
};

const loadAndStore = (key, loader, ttlMs, staleTtlMs) => {
  const existing = inFlight.get(key);
  if (existing) return existing;

  const task = Promise.resolve()
    .then(loader)
    .then((data) => {
      failures.delete(key);
      const now = Date.now();
      touch(key, {
        data,
        expiresAt: now + Math.max(0, ttlMs),
        staleUntil: now + Math.max(ttlMs, ttlMs + staleTtlMs),
      });
      trimCache();
      return data;
    })
    .catch((error) => {
      const cooldownMs = error?.status === 429 ? 30_000 : 5_000;
      failures.delete(key);
      failures.set(key, { error, retryAt: Date.now() + cooldownMs });
      trimCache();
      throw error;
    })
    .finally(() => {
      if (inFlight.get(key) === task) inFlight.delete(key);
    });

  inFlight.set(key, task);
  return task;
};

/**
 * Browser-session GET cache with in-flight deduplication and stale-while-revalidate.
 * Caller aborts detach that caller only; the shared loader remains alive so another
 * route/component can still consume and cache its result.
 */
export const cachedRequest = (
  key,
  loader,
  { ttlMs = 60_000, staleTtlMs = 5 * 60_000, signal } = {}
) => {
  if (typeof loader !== 'function') {
    return Promise.reject(new TypeError('cachedRequest requires a loader function.'));
  }

  const now = Date.now();
  const entry = entries.get(key);

  if (entry && now < entry.expiresAt) {
    touch(key, entry);
    return observeWithSignal(Promise.resolve(entry.data), signal);
  }

  if (entry && now < entry.staleUntil) {
    touch(key, entry);
    const failure = failures.get(key);
    if (!failure || now >= failure.retryAt) {
      loadAndStore(key, loader, ttlMs, staleTtlMs).catch(() => {});
    }
    return observeWithSignal(Promise.resolve(entry.data), signal);
  }

  if (entry) entries.delete(key);
  const failure = failures.get(key);
  if (failure && now >= failure.retryAt) failures.delete(key);
  if (failure && now < failure.retryAt) {
    return observeWithSignal(Promise.reject(failure.error), signal);
  }

  return observeWithSignal(
    loadAndStore(key, loader, ttlMs, staleTtlMs),
    signal
  );
};

export const clearRequestCache = (prefix = '') => {
  for (const key of entries.keys()) {
    if (!prefix || key.startsWith(prefix)) entries.delete(key);
  }
  for (const key of failures.keys()) {
    if (!prefix || key.startsWith(prefix)) failures.delete(key);
  }
};

export const getRequestCacheStats = () => ({
  entries: entries.size,
  inFlight: inFlight.size,
});