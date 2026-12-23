const responseCache = new Map();
const inFlightRequests = new Map();
const MAX_CACHE_ENTRIES = 300;

export class ApiError extends Error {
  constructor(message, {
    status = 0,
    provider = "API",
    code = "REQUEST_FAILED",
    retryAfter = null,
    cause
  } = {}) {
    super(message, cause ? { cause } : undefined);
    this.name = "ApiError";
    this.status = status;
    this.provider = provider;
    this.code = code;
    this.retryAfter = retryAfter;
    this.retryable =
      (code !== "TIMEOUT" &&
        [408, 425, 429, 500, 502, 503].includes(status)) ||
      code === "NETWORK_ERROR";
  }
}

export const isAbortError = (error) =>
  error?.name === "AbortError" ||
  error?.name === "TimeoutError" ||
  error?.code === "REQUEST_ABORTED";

const createRequestSignal = (parentSignal, timeoutMs, provider) => {
  const controller = new AbortController();
  let timedOut = false;
  let timeoutId = null;

  const abortFromParent = () =>
    controller.abort(
      parentSignal?.reason ||
        new DOMException("Request aborted.", "AbortError")
    );

  if (parentSignal?.aborted) {
    abortFromParent();
  } else {
    parentSignal?.addEventListener("abort", abortFromParent, {
      once: true
    });
  }

  if (timeoutMs > 0) {
    timeoutId = globalThis.setTimeout(() => {
      timedOut = true;
      controller.abort(
        new DOMException(
          `${provider} request timed out.`,
          "TimeoutError"
        )
      );
    }, timeoutMs);
  }

  return {
    signal: controller.signal,
    didTimeout: () => timedOut,
    cleanup: () => {
      if (timeoutId !== null) {
        globalThis.clearTimeout(timeoutId);
      }

      parentSignal?.removeEventListener(
        "abort",
        abortFromParent
      );
    }
  };
};

const abortableDelay = (duration, signal) =>
  new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(
        signal.reason ||
          new DOMException("Request aborted.", "AbortError")
      );
      return;
    }

    const timer = globalThis.setTimeout(() => {
      signal?.removeEventListener("abort", abort);
      resolve();
    }, duration);

    function abort() {
      globalThis.clearTimeout(timer);
      reject(
        signal.reason ||
          new DOMException("Request aborted.", "AbortError")
      );
    }

    signal?.addEventListener("abort", abort, {
      once: true
    });
  });

const readResponse = async (response, provider) => {
  const text = await response.text();
  const trimmed = text.trim();

  if (/^(<!doctype html|<html[\s>])/i.test(trimmed)) {
    throw new ApiError(
      `${provider} returned HTML instead of JSON. Check the production API URL and route configuration.`,
      {
        status: response.status,
        provider,
        code: "HTML_RESPONSE"
      }
    );
  }

  if (!trimmed) return null;

  try {
    return JSON.parse(trimmed);
  } catch (cause) {
    throw new ApiError(
      `${provider} returned invalid JSON.`,
      {
        status: response.status,
        provider,
        code: "INVALID_JSON",
        cause
      }
    );
  }
};

const cacheRead = (key) => {
  const entry = responseCache.get(key);

  if (!entry) return undefined;

  if (entry.expiresAt <= Date.now()) {
    responseCache.delete(key);
    return undefined;
  }

  responseCache.delete(key);
  responseCache.set(key, entry);

  return entry.data;
};

const cacheWrite = (key, data, ttl) => {
  responseCache.delete(key);

  responseCache.set(key, {
    data,
    expiresAt: Date.now() + ttl
  });

  while (responseCache.size > MAX_CACHE_ENTRIES) {
    responseCache.delete(responseCache.keys().next().value);
  }
};

const parseRetryAfter = (value) => {
  if (!value) return null;

  const seconds = Number(value);

  if (Number.isFinite(seconds)) {
    return Math.max(0, seconds * 1000);
  }

  const timestamp = Date.parse(value);

  return Number.isFinite(timestamp)
    ? Math.max(0, timestamp - Date.now())
    : null;
};

const performRequest = async (url, options, parentSignal) => {
  const {
    method = "GET",
    headers = {},
    body,
    timeoutMs = 12_000,
    retries = 1,
    cacheMs = 0,
    provider = "API",
    credentials
  } = options;

  const normalizedMethod = method.toUpperCase();
  const request = createRequestSignal(
    parentSignal,
    timeoutMs,
    provider
  );

  let lastError;

  try {
    for (let attempt = 0; attempt <= retries; attempt += 1) {
      try {
        const response = await fetch(url, {
          method: normalizedMethod,
          headers: {
            Accept: "application/json",
            ...headers
          },
          ...(body !== undefined ? { body } : {}),
          ...(credentials ? { credentials } : {}),
          signal: request.signal
        });

        const data = await readResponse(response, provider);

        if (!response.ok) {
          throw new ApiError(
            data?.error ||
              data?.message ||
              `${provider} request failed (${response.status}).`,
            {
              status: response.status,
              provider,
              code: "HTTP_ERROR",
              retryAfter: parseRetryAfter(
                response.headers.get("retry-after")
              )
            }
          );
        }

        return data;
      } catch (error) {
        if (parentSignal?.aborted) {
          throw (
            parentSignal.reason ||
            new DOMException("Request aborted.", "AbortError")
          );
        }

        if (request.didTimeout()) {
          throw new ApiError(
            `${provider} request timed out after ${Math.round(
              timeoutMs / 1000
            )} seconds.`,
            {
              status: 408,
              provider,
              code: "TIMEOUT",
              cause: error
            }
          );
        }

        if (isAbortError(error)) {
          throw error;
        }

        lastError =
          error instanceof ApiError
            ? error
            : new ApiError(
                `${provider} could not be reached. Check the network connection and provider status.`,
                {
                  provider,
                  code: "NETWORK_ERROR",
                  cause: error
                }
              );

        if (attempt >= retries || !lastError.retryable) {
          throw lastError;
        }

        const retryDelay =
          lastError.retryAfter != null
            ? Math.min(lastError.retryAfter, 2_000)
            : 300 * (attempt + 1);

        await abortableDelay(
          retryDelay,
          request.signal
        );
      }
    }

    throw (
      lastError ||
      new ApiError(`${provider} request failed.`, {
        provider
      })
    );
  } finally {
    request.cleanup();
  }
};

const subscribeToSharedRequest = (entry, signal) =>
  new Promise((resolve, reject) => {
    let settled = false;

    const release = () => {
      if (settled) return;

      settled = true;

      signal?.removeEventListener("abort", abort);
      entry.consumers.delete(release);

      if (!entry.done && entry.consumers.size === 0) {
        entry.controller.abort(
          new DOMException(
            "All callers cancelled the request.",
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

export const clearRequestCache = () => {
  responseCache.clear();
};

export async function requestJson(input, options = {}) {
  const {
    method = "GET",
    signal,
    cacheMs = 0
  } = options;

  const url = String(input);
  const normalizedMethod = method.toUpperCase();
  const cacheKey = `${normalizedMethod}:${url}`;

  const canShare = normalizedMethod === "GET";
  const canCache = canShare && cacheMs > 0;

  if (signal?.aborted) {
    throw (
      signal.reason ||
      new DOMException("Request aborted.", "AbortError")
    );
  }

  if (canCache) {
    const cached = cacheRead(cacheKey);

    if (cached !== undefined) {
      return cached;
    }
  }

  if (!canShare) {
    return performRequest(url, options, signal);
  }

  let entry = inFlightRequests.get(cacheKey);

  // Critical fix:
  // React StrictMode can abort an effect and immediately run it again.
  // The second effect must never reuse an already-aborted request.
  if (
    entry &&
    (entry.done || entry.controller.signal.aborted)
  ) {
    if (inFlightRequests.get(cacheKey) === entry) {
      inFlightRequests.delete(cacheKey);
    }

    entry = undefined;
  }

  if (!entry) {
    const controller = new AbortController();

    entry = {
      controller,
      consumers: new Set(),
      done: false,
      promise: null
    };

    inFlightRequests.set(cacheKey, entry);

    entry.promise = performRequest(
      url,
      options,
      controller.signal
    )
      .then((data) => {
        if (
          canCache &&
          data !== null &&
          !controller.signal.aborted
        ) {
          cacheWrite(cacheKey, data, cacheMs);
        }

        return data;
      })
      .finally(() => {
        entry.done = true;

        // An old request must never delete a newer replacement.
        if (inFlightRequests.get(cacheKey) === entry) {
          inFlightRequests.delete(cacheKey);
        }
      });
  }

  return subscribeToSharedRequest(entry, signal);
}